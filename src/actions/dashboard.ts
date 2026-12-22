'use server';

import pool from '@/lib/db';
import { toInputDate } from '@/types/proyectos';

export async function getDashboardStats(isAdmin: boolean = false) {
  try {
    const [ingresosResult] = await pool.query(
      'SELECT SUM(total) as totalIngresos FROM presupuestos'
    );
    const totalIngresos = (ingresosResult as any)[0]?.totalIngresos || 0;

    const [clientesResult] = await pool.query(
      'SELECT COUNT(*) as totalClientes FROM clientes'
    );
    const totalClientes = (clientesResult as any)[0]?.totalClientes || 0;

    const [serviciosResult] = await pool.query(
      'SELECT COUNT(*) as totalServicios FROM servicios'
    );
    const totalServicios = (serviciosResult as any)[0]?.totalServicios || 0;

    const [presupuestosResult] = await pool.query(
      'SELECT COUNT(*) as totalPresupuestos FROM presupuestos'
    );
    const totalPresupuestos = (presupuestosResult as any)[0]?.totalPresupuestos || 0;

    // Datos del gráfico de presupuestos (últimos 6 meses)
    const [chartRows] = await pool.query(`
      SELECT 
        DATE_FORMAT(fecha_emision, '%Y-%m') AS month_raw,
        DATE_FORMAT(fecha_emision, '%b') AS month,
        COUNT(id) AS presupuestos,
        COALESCE(SUM(total), 0) AS ingresos
      FROM presupuestos
      WHERE fecha_emision >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      GROUP BY month_raw, month
      ORDER BY month_raw ASC
    `);

    // Resumen de tareas
    const [tareasKpiRows] = await pool.query(`
      SELECT
        SUM(CASE WHEN status IN ('PENDIENTE', 'EN_CURSO') THEN 1 ELSE 0 END) AS pendientes,
        SUM(CASE WHEN status IN ('PENDIENTE', 'EN_CURSO') AND fecha_realizacion IS NOT NULL AND fecha_realizacion < CURDATE() THEN 1 ELSE 0 END) AS atrasadas
      FROM tareas
    `);
    const tareasPendientes = Number((tareasKpiRows as any)[0]?.pendientes || 0);
    const tareasAtrasadas = Number((tareasKpiRows as any)[0]?.atrasadas || 0);

    const [proximasTareasRows] = await pool.query(`
      SELECT
        t.id,
        t.titulo,
        t.fecha,
        t.fecha_realizacion,
        t.status,
        t.prioridad,
        COALESCE(u.nombre, t.asignado_nombre) AS asignado_nombre
      FROM tareas t
      LEFT JOIN usuarios u ON t.asignado_id = u.id
      WHERE t.status IN ('PENDIENTE', 'EN_CURSO')
      ORDER BY COALESCE(t.fecha_realizacion, t.fecha) ASC, t.id DESC
      LIMIT 5
    `);

    const proximasTareas = (proximasTareasRows as any[]).map((r) => ({
      id: Number(r.id),
      titulo: String(r.titulo || ''),
      fecha: toInputDate(r.fecha),
      fecha_realizacion: r.fecha_realizacion ? toInputDate(r.fecha_realizacion) : null,
      status: String(r.status || 'PENDIENTE'),
      prioridad: String(r.prioridad || 'MEDIA'),
      asignado_nombre: r.asignado_nombre ? String(r.asignado_nombre) : null,
    }));

    // Datos de Flujo de Caja (Solo ADMIN)
    let flujo = {
      saldoTotal: 0,
      saldoSantander: 0,
      saldoEfectivo: 0,
      ingresosMes: 0,
      egresosMes: 0,
      flujoChartData: [] as {
        month: string;
        ingresos: number;
        egresos: number;
      }[],
      ultimosMovimientos: [] as {
        id: number;
        banco: string;
        monto: number;
        movimiento: 'INGRESO' | 'EGRESO';
        detalle: string;
        fecha: string;
      }[],
    };

    if (isAdmin) {
      const [saldosRows] = await pool.query(`
        SELECT
          COALESCE(SUM(CASE WHEN movimiento = 'INGRESO' THEN monto ELSE -monto END), 0) AS saldo_total,
          COALESCE(SUM(CASE WHEN banco = 'SANTANDER' THEN (CASE WHEN movimiento = 'INGRESO' THEN monto ELSE -monto END) ELSE 0 END), 0) AS saldo_santander,
          COALESCE(SUM(CASE WHEN banco = 'EFECTIVO' THEN (CASE WHEN movimiento = 'INGRESO' THEN monto ELSE -monto END) ELSE 0 END), 0) AS saldo_efectivo,
          COALESCE(SUM(CASE WHEN movimiento = 'INGRESO' AND DATE_FORMAT(fecha, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN monto ELSE 0 END), 0) AS ingresos_mes,
          COALESCE(SUM(CASE WHEN movimiento = 'EGRESO' AND DATE_FORMAT(fecha, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN monto ELSE 0 END), 0) AS egresos_mes
        FROM flujo_movimientos
      `);

      const sRow = (saldosRows as any)[0] || {};

      const [flujoChartRows] = await pool.query(`
        SELECT
          DATE_FORMAT(fecha, '%Y-%m') AS month_raw,
          DATE_FORMAT(fecha, '%b') AS month,
          COALESCE(SUM(CASE WHEN movimiento = 'INGRESO' THEN monto ELSE 0 END), 0) AS ingresos,
          COALESCE(SUM(CASE WHEN movimiento = 'EGRESO' THEN monto ELSE 0 END), 0) AS egresos
        FROM flujo_movimientos
        WHERE fecha >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
        GROUP BY month_raw, month
        ORDER BY month_raw ASC
      `);

      const [ultimosRows] = await pool.query(`
        SELECT id, banco, monto, movimiento, detalle, fecha
        FROM flujo_movimientos
        ORDER BY fecha DESC, id DESC
        LIMIT 5
      `);

      flujo = {
        saldoTotal: Number(sRow.saldo_total || 0),
        saldoSantander: Number(sRow.saldo_santander || 0),
        saldoEfectivo: Number(sRow.saldo_efectivo || 0),
        ingresosMes: Number(sRow.ingresos_mes || 0),
        egresosMes: Number(sRow.egresos_mes || 0),
        flujoChartData: (flujoChartRows as any[]).map((r) => ({
          month: String(r.month),
          ingresos: Number(r.ingresos || 0),
          egresos: Number(r.egresos || 0),
        })),
        ultimosMovimientos: (ultimosRows as any[]).map((r) => ({
          id: Number(r.id),
          banco: String(r.banco || 'SANTANDER'),
          monto: Number(r.monto || 0),
          movimiento: r.movimiento === 'INGRESO' ? 'INGRESO' : 'EGRESO',
          detalle: String(r.detalle || ''),
          fecha: toInputDate(r.fecha),
        })),
      };
    }

    return {
      success: true,
      data: {
        ingresos: parseFloat(totalIngresos),
        clientes: parseInt(totalClientes, 10),
        servicios: parseInt(totalServicios, 10),
        presupuestos: parseInt(totalPresupuestos, 10),
        chartData: (chartRows as any[]).map((row) => ({
          month: row.month,
          presupuestos: parseInt(row.presupuestos, 10),
          ingresos: parseFloat(row.ingresos),
        })),
        tareasPendientes,
        tareasAtrasadas,
        proximasTareas,
        flujo,
      },
    };
  } catch (error: any) {
    console.error('Error fetching dashboard stats:', error);
    return { success: false, error: error.message };
  }
}
