import { NextRequest, NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { getCurrentUserAuth } from '@/actions/auth';
import { getCobranzaGlobal } from '@/actions/proyectos';
import { ESTADOS_PAGO, formatDateCL } from '@/types/proyectos';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (!auth.isAdmin && !auth.permisos.proyectos.ver_costos) {
      return NextResponse.json(
        { error: 'No tienes permisos para exportar cobranza' },
        { status: 403 }
      );
    }

    const filtroParam = (request.nextUrl.searchParams.get('filtro') || 'PENDIENTES').toUpperCase();
    const filtro = (
      ['PENDIENTES', 'EN_ESPERA', 'PAGADO', 'TODAS'].includes(filtroParam)
        ? filtroParam
        : 'PENDIENTES'
    ) as 'PENDIENTES' | 'EN_ESPERA' | 'PAGADO' | 'TODAS';

    const res = await getCobranzaGlobal(filtro);
    if (!res.success) {
      return NextResponse.json({ error: res.error || 'Error obteniendo datos' }, { status: 500 });
    }

    const rows = res.data || [];

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Remact Servicios';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Cobranza Proyectos');

    sheet.columns = [
      { header: 'Factura', key: 'factura', width: 15 },
      { header: 'Cliente', key: 'cliente', width: 26 },
      { header: 'Proyecto / Detalle', key: 'proyecto', width: 38 },
      { header: 'Cotización', key: 'cotizacion', width: 13 },
      { header: 'Fecha', key: 'fecha', width: 14 },
      { header: 'Monto Neto', key: 'monto_neto', width: 16 },
      { header: 'IVA 19%', key: 'iva_monto', width: 15 },
      { header: 'Total', key: 'total', width: 16 },
      { header: 'Pagado', key: 'monto_pagado', width: 16 },
      { header: 'Pendiente', key: 'saldo_pendiente', width: 16 },
      { header: 'Status', key: 'status', width: 20 },
      { header: 'Cuenta / Medio', key: 'banco_pago', width: 16 },
      { header: 'Notas', key: 'notas', width: 34 },
    ];

    // Estilo cabecera (azul suave corporativo similar al Excel del cliente)
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 24;

    let sumNeto = 0;
    let sumIva = 0;
    let sumTotal = 0;
    let sumPagado = 0;
    let sumPendiente = 0;

    for (const r of rows) {
      const statusLabel =
        ESTADOS_PAGO.find((e) => e.value === r.estado_pago)?.label || r.estado_pago;

      const detalleProyecto = r.descripcion
        ? `${r.proyecto_nombre} — ${r.descripcion}`
        : r.proyecto_nombre;

      const bancoLabel =
        (r.estado_pago === 'PARCIAL' || r.estado_pago === 'PAGADO') && r.banco_pago
          ? r.banco_pago === 'EFECTIVO'
            ? 'Efectivo'
            : 'Santander'
          : '—';

      const added = sheet.addRow({
        factura: r.numero_factura || 'Sin N°',
        cliente: r.cliente_nombre || 'Sin cliente',
        proyecto: detalleProyecto,
        cotizacion: r.presupuesto_id ? `#${r.presupuesto_id}` : 'N/A',
        fecha: r.fecha_emision ? formatDateCL(r.fecha_emision) : 'Sin fecha',
        monto_neto: r.monto_neto,
        iva_monto: r.iva_monto,
        total: r.total,
        monto_pagado: r.monto_pagado,
        saldo_pendiente: r.saldo_pendiente,
        status: statusLabel,
        banco_pago: bancoLabel,
        notas: r.notas || '',
      });

      sumNeto += r.monto_neto;
      sumIva += r.iva_monto;
      sumTotal += r.total;
      sumPagado += r.monto_pagado;
      sumPendiente += r.saldo_pendiente;

      // Formatos de moneda CLP
      ['monto_neto', 'iva_monto', 'total', 'monto_pagado', 'saldo_pendiente'].forEach((colKey) => {
        const cell = added.getCell(colKey);
        cell.numFmt = '$#,##0';
        cell.alignment = { horizontal: 'right' };
      });

      const statusCell = added.getCell('status');
      if (r.estado_pago === 'PENDIENTE') {
        statusCell.font = { color: { argb: 'FFBE123C' }, bold: true };
      } else if (r.estado_pago === 'EN_ESPERA') {
        statusCell.font = { color: { argb: 'FFB45309' }, bold: true };
      } else if (r.estado_pago === 'PARCIAL') {
        statusCell.font = { color: { argb: 'FF1D4ED8' }, bold: true };
      } else if (r.estado_pago === 'PAGADO') {
        statusCell.font = { color: { argb: 'FF047857' }, bold: true };
      }
    }

    // Fila de totales al pie
    const totalRow = sheet.addRow({
      factura: '',
      cliente: '',
      proyecto: 'TOTALES',
      cotizacion: '',
      fecha: '',
      monto_neto: sumNeto,
      iva_monto: sumIva,
      total: sumTotal,
      monto_pagado: sumPagado,
      saldo_pendiente: sumPendiente,
      status: '',
      banco_pago: '',
      notas: '',
    });

    totalRow.font = { bold: true, size: 11 };
    totalRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
    ['monto_neto', 'iva_monto', 'total', 'monto_pagado', 'saldo_pendiente'].forEach((colKey) => {
      const cell = totalRow.getCell(colKey);
      cell.numFmt = '$#,##0';
      cell.alignment = { horizontal: 'right' };
    });

    // Bordes sutiles a todas las filas usadas
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const today = new Date().toISOString().substring(0, 10);
    const filename = `cobranza-proyectos-${filtro.toLowerCase()}-${today}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error: any) {
    console.error('Error exporting cobranza excel:', error);
    return NextResponse.json({ error: error.message || 'Error exportando Excel' }, { status: 500 });
  }
}
