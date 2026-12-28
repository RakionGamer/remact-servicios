import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { revalidatePath } from 'next/cache';
import pool from '@/lib/db';
import { getCurrentUserAuth } from '@/actions/auth';

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function parseExcelNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const str = String(raw ?? '').trim();
  if (!str) return null;

  let cleaned = str.replace(/\s+/g, '').replace(/\$/g, '');
  if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseExcelDate(raw: unknown): string | null {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0');
    const d = String(raw.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().substring(0, 10);
    }
  }

  const str = String(raw).trim();
  const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.flujo.crear)) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: 'Debes adjuntar un archivo Excel (.xlsx o .xls)' },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
      return NextResponse.json(
        { error: 'Formato no soportado. Sube la cartola en formato .xlsx o .xls' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });

    const sheetName =
      workbook.SheetNames.find((n) => n === 'Movimientos CtaCte') ||
      workbook.SheetNames[0];

    if (!sheetName) {
      return NextResponse.json(
        { error: 'El archivo Excel no contiene hojas válidas' },
        { status: 400 }
      );
    }

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });

    // Buscar fila de encabezados (hasta fila 35)
    let headerRowIndex = -1;
    const colMap: Record<string, number> = {};

    const maxScan = Math.min(rows.length, 35);
    for (let r = 0; r < maxScan; r++) {
      const row = rows[r] || [];
      const found: Record<string, number> = {};

      for (let c = 0; c < row.length; c++) {
        const text = normalizeHeader(row[c]);
        if (!text) continue;
        if (text === 'MONTO') found.monto = c;
        else if (text.includes('DESCRIPCION')) found.descripcion = c;
        else if (text === 'FECHA') found.fecha = c;
        else if (text === 'SALDO') found.saldo = c;
        else if (text.includes('DOCUMENTO')) found.documento = c;
        else if (text === 'SUCURSAL') found.sucursal = c;
        else if (text.includes('CARGO/ABONO') || text === 'CARGO ABONO') {
          found.cargoAbono = c;
        } else if (
          text.includes('N° MOVIMIENTO') ||
          text.includes('N MOVIMIENTO') ||
          text.includes('NO MOVIMIENTO') ||
          text === 'N° MOV'
        ) {
          found.numeroMovimiento = c;
        }
      }

      if (
        found.monto !== undefined &&
        found.descripcion !== undefined &&
        found.fecha !== undefined &&
        found.numeroMovimiento !== undefined
      ) {
        headerRowIndex = r;
        Object.assign(colMap, found);
        break;
      }
    }

    if (headerRowIndex === -1) {
      return NextResponse.json(
        {
          error:
            'No se encontraron las columnas esperadas (MONTO, DESCRIPCIÓN MOVIMIENTO, FECHA, N° MOVIMIENTO)',
        },
        { status: 400 }
      );
    }

    interface ParsedMovement {
      banco: string;
      monto: number;
      movimiento: 'INGRESO' | 'EGRESO';
      detalle: string;
      fecha: string;
      numero_movimiento: string;
      numero_documento: string | null;
      sucursal: string | null;
      saldo_cartola: number | null;
    }

    const parsedRows: ParsedMovement[] = [];

    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const rawMonto = parseExcelNumber(row[colMap.monto]);
      const detalle = String(row[colMap.descripcion] ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      const fecha = parseExcelDate(row[colMap.fecha]);
      const numeroMovimiento = String(row[colMap.numeroMovimiento] ?? '').trim();

      if (rawMonto === null || !detalle || !fecha || !numeroMovimiento) {
        continue;
      }

      const absMonto = Math.abs(rawMonto);
      if (absMonto <= 0) continue;

      let tipoMovimiento: 'INGRESO' | 'EGRESO' = rawMonto >= 0 ? 'INGRESO' : 'EGRESO';
      if (colMap.cargoAbono !== undefined) {
        const ca = normalizeHeader(row[colMap.cargoAbono]);
        if (ca === 'A' || ca === 'ABONO') tipoMovimiento = 'INGRESO';
        else if (ca === 'C' || ca === 'CARGO') tipoMovimiento = 'EGRESO';
      }

      const numeroDocumento =
        colMap.documento !== undefined
          ? String(row[colMap.documento] ?? '').trim() || null
          : null;
      const sucursal =
        colMap.sucursal !== undefined
          ? String(row[colMap.sucursal] ?? '').trim() || null
          : null;
      const saldoCartola =
        colMap.saldo !== undefined ? parseExcelNumber(row[colMap.saldo]) : null;

      parsedRows.push({
        banco: 'SANTANDER',
        monto: absMonto,
        movimiento: tipoMovimiento,
        detalle,
        fecha,
        numero_movimiento: numeroMovimiento,
        numero_documento: numeroDocumento,
        sucursal,
        saldo_cartola: saldoCartola,
      });
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: 'No se encontraron movimientos válidos en la cartola' },
        { status: 400 }
      );
    }

    let insertados = 0;
    let duplicados = 0;
    const creadoPor = Number(auth.id) || null;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      for (const item of parsedRows) {
        const [result] = await conn.query(
          `INSERT IGNORE INTO flujo_movimientos (
            banco, monto, movimiento, detalle, fecha, destacado,
            numero_movimiento, numero_documento, sucursal, saldo_cartola, creado_por
          ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
          [
            item.banco,
            item.monto,
            item.movimiento,
            item.detalle,
            item.fecha,
            item.numero_movimiento,
            item.numero_documento,
            item.sucursal,
            item.saldo_cartola,
            creadoPor,
          ]
        );

        if ((result as any).affectedRows > 0) {
          insertados += 1;
        } else {
          duplicados += 1;
        }
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    revalidatePath('/dashboard/flujo');
    revalidatePath('/dashboard');

    return NextResponse.json({
      success: true,
      totalLeidos: parsedRows.length,
      insertados,
      duplicados,
    });
  } catch (error: any) {
    console.error('Error importing cartola:', error);
    return NextResponse.json(
      { error: error.message || 'Error al procesar la cartola' },
      { status: 500 }
    );
  }
}
