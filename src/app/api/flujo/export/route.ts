import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import pool from '@/lib/db';
import { getCurrentUserAuth } from '@/actions/auth';
import { formatDateCL } from '@/types/proyectos';

export async function GET(request: NextRequest) {
  const auth = await getCurrentUserAuth();
  if (!auth || (!auth.isAdmin && !auth.permisos.flujo.ver)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const banco = searchParams.get('banco');
  const movimiento = searchParams.get('movimiento');
  const q = searchParams.get('q')?.trim();
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const conditions: string[] = [];
  const params: any[] = [];

  if (banco && banco !== 'ALL') {
    conditions.push('banco = ?');
    params.push(banco.toUpperCase());
  }
  if (movimiento && movimiento !== 'ALL') {
    conditions.push('movimiento = ?');
    params.push(movimiento.toUpperCase());
  }
  if (q) {
    conditions.push('(detalle LIKE ? OR banco LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (from) {
    conditions.push('fecha >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('fecha <= ?');
    params.push(to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await pool.query(
    `SELECT banco, monto, movimiento, detalle, fecha, destacado
     FROM flujo_movimientos
     ${whereClause}
     ORDER BY fecha DESC, (numero_movimiento IS NULL) ASC, numero_movimiento DESC, id DESC`,
    params
  );

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('SALDO');

  sheet.columns = [
    { header: 'Banco', key: 'banco', width: 18 },
    { header: 'Monto', key: 'monto', width: 16 },
    { header: 'Movimiento', key: 'movimiento', width: 14 },
    { header: 'Detalle', key: 'detalle', width: 48 },
    { header: 'Fecha', key: 'fecha', width: 15 },
  ];

  sheet.getRow(1).font = { bold: true };

  for (const r of rows as any[]) {
    const row = sheet.addRow({
      banco: String(r.banco || ''),
      monto: Number(r.monto || 0),
      movimiento: String(r.movimiento || ''),
      detalle: String(r.detalle || ''),
      fecha: formatDateCL(r.fecha),
    });
    row.getCell('monto').numFmt = '#,##0';
    if (r.destacado) {
      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFD1FAE5' },
        };
      });
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="flujo-caja.xlsx"',
    },
  });
}
