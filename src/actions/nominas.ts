'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import { toInputDate } from '@/types/proyectos';
import {
  NominaAsistenciaRecord,
  NominaDetalleRecord,
  NominaEstado,
  NominaModoMensual,
  NominaRecord,
  NominaTipo,
} from '@/types/nominas';

const VALID_TIPOS: NominaTipo[] = ['SEMANAL', 'MENSUAL'];
const VALID_MODOS_MENSUAL: NominaModoMensual[] = ['FIJO', 'POR_DIA'];
const VALID_ESTADOS: NominaEstado[] = ['BORRADOR', 'CERRADA', 'PAGADA'];

async function checkNominasPermission(action: 'ver' | 'crear' | 'editar' | 'eliminar') {
  const auth = await getCurrentUserAuth();
  if (!auth || (!auth.isAdmin && !auth.permisos.nominas?.[action])) {
    return { authorized: false as const, session: null };
  }
  return { authorized: true as const, session: auth };
}

async function recalculateDetalle(detalleId: number) {
  const [detalleRows] = await pool.query(
    `SELECT d.id, d.nomina_id, d.sueldo_diario_snapshot, d.sueldo_mensual_snapshot,
            n.tipo, n.modo_mensual, n.fecha_inicio, n.fecha_fin
     FROM nomina_detalles d
     INNER JOIN nominas n ON n.id = d.nomina_id
     WHERE d.id = ?
     LIMIT 1`,
    [detalleId]
  );

  const detalle = (detalleRows as any[])[0];
  if (!detalle) return null;

  const [aggRows] = await pool.query(
    `SELECT
       COALESCE(SUM(CASE WHEN asistio = 1 THEN 1 ELSE 0 END), 0) AS dias_trabajados,
       COALESCE(SUM(horas_extras), 0) AS total_horas_extras_qty,
       COALESCE(SUM(monto_horas_extras), 0) AS total_horas_extras_monto,
       COALESCE(SUM(adicional), 0) AS total_adicional
     FROM nomina_asistencia_diaria
     WHERE nomina_detalle_id = ?
       AND fecha BETWEEN ? AND ?`,
    [detalleId, toInputDate(detalle.fecha_inicio), toInputDate(detalle.fecha_fin)]
  );

  const agg = (aggRows as any[])[0] || {};
  const diasTrabajados = Number(agg.dias_trabajados || 0);
  const totalHorasQty = Number(agg.total_horas_extras_qty || 0);
  const totalHorasMonto = Number(agg.total_horas_extras_monto || 0);
  const totalAdicional = Number(agg.total_adicional || 0);

  const sueldoDiario = Number(detalle.sueldo_diario_snapshot || 0);
  const sueldoMensual = Number(detalle.sueldo_mensual_snapshot || 0);

  let subtotalSueldo = 0;
  if (detalle.tipo === 'MENSUAL' && detalle.modo_mensual === 'FIJO') {
    subtotalSueldo = sueldoMensual;
  } else {
    subtotalSueldo = diasTrabajados * sueldoDiario;
  }

  const totalPagar = Math.max(0, subtotalSueldo + totalHorasMonto + totalAdicional);

  await pool.query(
    `UPDATE nomina_detalles
     SET dias_trabajados = ?,
         subtotal_sueldo = ?,
         total_horas_extras_qty = ?,
         total_horas_extras_monto = ?,
         total_adicional = ?,
         total_pagar = ?
     WHERE id = ?`,
    [
      diasTrabajados,
      subtotalSueldo,
      totalHorasQty,
      totalHorasMonto,
      totalAdicional,
      totalPagar,
      detalleId,
    ]
  );

  return {
    dias_trabajados: diasTrabajados,
    subtotal_sueldo: subtotalSueldo,
    total_horas_extras_qty: totalHorasQty,
    total_horas_extras_monto: totalHorasMonto,
    total_adicional: totalAdicional,
    total_pagar: totalPagar,
  };
}

export async function getNominas() {
  try {
    const auth = await checkNominasPermission('ver');
    if (!auth.authorized) {
      return { success: false, error: 'No autorizado', data: [] as NominaRecord[] };
    }

    const [rows] = await pool.query(`
      SELECT n.*,
             COUNT(d.id) AS total_trabajadores,
             COALESCE(SUM(CASE WHEN d.pagado = 1 THEN 1 ELSE 0 END), 0) AS total_pagados,
             COALESCE(SUM(d.total_pagar), 0) AS monto_total
      FROM nominas n
      LEFT JOIN nomina_detalles d ON d.nomina_id = n.id
      WHERE n.eliminado = 0
      GROUP BY n.id
      ORDER BY n.fecha_inicio DESC, n.id DESC
    `);

    const data: NominaRecord[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      titulo: String(r.titulo || ''),
      tipo: (VALID_TIPOS.includes(r.tipo) ? r.tipo : 'SEMANAL') as NominaTipo,
      modo_mensual: (VALID_MODOS_MENSUAL.includes(r.modo_mensual)
        ? r.modo_mensual
        : 'POR_DIA') as NominaModoMensual,
      fecha_inicio: toInputDate(r.fecha_inicio),
      fecha_fin: toInputDate(r.fecha_fin),
      estado: (VALID_ESTADOS.includes(r.estado) ? r.estado : 'BORRADOR') as NominaEstado,
      notas: r.notas ? String(r.notas) : null,
      creado_por: r.creado_por ? Number(r.creado_por) : null,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      total_trabajadores: Number(r.total_trabajadores || 0),
      total_pagados: Number(r.total_pagados || 0),
      monto_total: Number(r.monto_total || 0),
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching nominas:', error);
    return { success: false, error: error.message, data: [] as NominaRecord[] };
  }
}

export async function getNominaById(id: number) {
  try {
    const auth = await checkNominasPermission('ver');
    if (!auth.authorized) {
      return { success: false, error: 'No autorizado', nomina: null, detalles: [] as NominaDetalleRecord[] };
    }

    const [nominaRows] = await pool.query(
      'SELECT * FROM nominas WHERE id = ? AND eliminado = 0 LIMIT 1',
      [id]
    );

    const n = (nominaRows as any[])[0];
    if (!n) {
      return { success: false, error: 'Nómina no encontrada', nomina: null, detalles: [] as NominaDetalleRecord[] };
    }

    const nomina: NominaRecord = {
      id: Number(n.id),
      titulo: String(n.titulo || ''),
      tipo: (VALID_TIPOS.includes(n.tipo) ? n.tipo : 'SEMANAL') as NominaTipo,
      modo_mensual: (VALID_MODOS_MENSUAL.includes(n.modo_mensual)
        ? n.modo_mensual
        : 'POR_DIA') as NominaModoMensual,
      fecha_inicio: toInputDate(n.fecha_inicio),
      fecha_fin: toInputDate(n.fecha_fin),
      estado: (VALID_ESTADOS.includes(n.estado) ? n.estado : 'BORRADOR') as NominaEstado,
      notas: n.notas ? String(n.notas) : null,
      creado_por: n.creado_por ? Number(n.creado_por) : null,
      created_at: n.created_at ? new Date(n.created_at).toISOString() : undefined,
    };

    const [detalleRows] = await pool.query(
      `SELECT d.*, p.nombre AS personal_nombre, p.telefono AS personal_telefono
       FROM nomina_detalles d
       INNER JOIN personal p ON p.id = d.personal_id
       WHERE d.nomina_id = ?
       ORDER BY p.nombre ASC`,
      [id]
    );

    const detalleIds = (detalleRows as any[]).map((d) => Number(d.id));
    const asistenciasByDetalle = new Map<number, NominaAsistenciaRecord[]>();

    if (detalleIds.length > 0) {
      const [asistRows] = await pool.query(
        `SELECT * FROM nomina_asistencia_diaria
         WHERE nomina_detalle_id IN (?)
         ORDER BY fecha ASC`,
        [detalleIds]
      );

      for (const a of asistRows as any[]) {
        const detId = Number(a.nomina_detalle_id);
        const list = asistenciasByDetalle.get(detId) || [];
        list.push({
          id: Number(a.id),
          nomina_detalle_id: detId,
          fecha: toInputDate(a.fecha),
          asistio: Boolean(a.asistio),
          horas_extras: Number(a.horas_extras || 0),
          monto_horas_extras: Number(a.monto_horas_extras || 0),
          adicional: Number(a.adicional || 0),
          nota: a.nota ? String(a.nota) : null,
        });
        asistenciasByDetalle.set(detId, list);
      }
    }

    const detalles: NominaDetalleRecord[] = (detalleRows as any[]).map((d) => ({
      id: Number(d.id),
      nomina_id: Number(d.nomina_id),
      personal_id: Number(d.personal_id),
      personal_nombre: String(d.personal_nombre || ''),
      personal_telefono: d.personal_telefono ? String(d.personal_telefono) : null,
      sueldo_diario_snapshot: Number(d.sueldo_diario_snapshot || 0),
      sueldo_mensual_snapshot: Number(d.sueldo_mensual_snapshot || 0),
      cuenta_pagar_snapshot: d.cuenta_pagar_snapshot ? String(d.cuenta_pagar_snapshot) : null,
      dias_trabajados: Number(d.dias_trabajados || 0),
      subtotal_sueldo: Number(d.subtotal_sueldo || 0),
      total_horas_extras_qty: Number(d.total_horas_extras_qty || 0),
      total_horas_extras_monto: Number(d.total_horas_extras_monto || 0),
      total_adicional: Number(d.total_adicional || 0),
      total_pagar: Number(d.total_pagar || 0),
      pagado: Boolean(d.pagado),
      fecha_pago: d.fecha_pago ? toInputDate(d.fecha_pago) : null,
      banco_pago: d.banco_pago ? String(d.banco_pago) : null,
      flujo_movimiento_id: d.flujo_movimiento_id ? Number(d.flujo_movimiento_id) : null,
      asistencias: asistenciasByDetalle.get(Number(d.id)) || [],
    }));

    return { success: true, nomina, detalles };
  } catch (error: any) {
    console.error('Error fetching nomina detail:', error);
    return { success: false, error: error.message, nomina: null, detalles: [] as NominaDetalleRecord[] };
  }
}

export async function createNomina(data: {
  titulo: string;
  tipo: NominaTipo;
  modo_mensual?: NominaModoMensual;
  fecha_inicio: string;
  fecha_fin: string;
  personal_ids: number[];
  notas?: string | null;
}) {
  try {
    const auth = await checkNominasPermission('crear');
    if (!auth.authorized || !auth.session) {
      return { success: false, error: 'No tienes permiso para crear nóminas' };
    }

    const titulo = (data.titulo || '').trim();
    const tipo = data.tipo;
    const modoMensual: NominaModoMensual =
      tipo === 'MENSUAL' && data.modo_mensual && VALID_MODOS_MENSUAL.includes(data.modo_mensual)
        ? data.modo_mensual
        : 'POR_DIA';
    const fechaInicio = (data.fecha_inicio || '').trim();
    const fechaFin = (data.fecha_fin || '').trim();
    const personalIds = Array.from(new Set((data.personal_ids || []).map(Number).filter((n) => n > 0)));

    if (!titulo) return { success: false, error: 'El título es obligatorio' };
    if (!VALID_TIPOS.includes(tipo)) return { success: false, error: 'Tipo de nómina inválido' };
    if (!fechaInicio || !fechaFin) return { success: false, error: 'Las fechas de inicio y fin son obligatorias' };
    if (fechaInicio > fechaFin) return { success: false, error: 'La fecha de inicio no puede ser posterior al término' };
    if (personalIds.length === 0) return { success: false, error: 'Selecciona al menos un trabajador' };

    const [res] = await pool.query(
      `INSERT INTO nominas (titulo, tipo, modo_mensual, fecha_inicio, fecha_fin, estado, notas, creado_por)
       VALUES (?, ?, ?, ?, ?, 'BORRADOR', ?, ?)`,
      [
        titulo,
        tipo,
        modoMensual,
        fechaInicio,
        fechaFin,
        data.notas?.trim() || null,
        Number(auth.session.id) || null,
      ]
    );

    const nominaId = Number((res as any).insertId);

    const [personalRows] = await pool.query(
      `SELECT id, sueldo_diario, sueldo_mensual, cuenta_pagar
       FROM personal
       WHERE id IN (?) AND eliminado = 0`,
      [personalIds]
    );

    for (const p of personalRows as any[]) {
      const sueldoDiario = Number(p.sueldo_diario || 0);
      const sueldoMensual = Number(p.sueldo_mensual || 0);
      const initialSubtotal = tipo === 'MENSUAL' && modoMensual === 'FIJO' ? sueldoMensual : 0;

      await pool.query(
        `INSERT INTO nomina_detalles (
          nomina_id, personal_id, sueldo_diario_snapshot, sueldo_mensual_snapshot,
          cuenta_pagar_snapshot, subtotal_sueldo, total_pagar
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          nominaId,
          Number(p.id),
          sueldoDiario,
          sueldoMensual,
          p.cuenta_pagar ? String(p.cuenta_pagar) : null,
          initialSubtotal,
          initialSubtotal,
        ]
      );
    }

    revalidatePath('/dashboard/nominas');
    return { success: true, insertId: nominaId };
  } catch (error: any) {
    console.error('Error creating nomina:', error);
    return { success: false, error: error.message };
  }
}

export async function saveAsistenciaDiaria(
  nominaId: number,
  detalleId: number,
  fecha: string,
  payload: {
    asistio: boolean;
    horas_extras: number;
    monto_horas_extras: number;
    adicional: number;
    nota?: string | null;
  }
) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para editar nóminas' };
    }

    const asistio = payload.asistio ? 1 : 0;
    const horasExtras = Math.max(0, Number(payload.horas_extras) || 0);
    const montoHorasExtras = Math.max(0, Number(payload.monto_horas_extras) || 0);
    const adicional = Math.max(0, Number(payload.adicional) || 0);
    const nota = payload.nota?.trim() || null;

    await pool.query(
      `INSERT INTO nomina_asistencia_diaria (
        nomina_detalle_id, fecha, asistio, horas_extras, monto_horas_extras, adicional, nota
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        asistio = VALUES(asistio),
        horas_extras = VALUES(horas_extras),
        monto_horas_extras = VALUES(monto_horas_extras),
        adicional = VALUES(adicional),
        nota = VALUES(nota)`,
      [detalleId, fecha, asistio, horasExtras, montoHorasExtras, adicional, nota]
    );

    const totals = await recalculateDetalle(detalleId);

    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    return { success: true, totals };
  } catch (error: any) {
    console.error('Error saving asistencia diaria:', error);
    return { success: false, error: error.message };
  }
}

export async function updateNominaModoMensual(nominaId: number, modo: NominaModoMensual) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para editar nóminas' };
    }
    if (!VALID_MODOS_MENSUAL.includes(modo)) {
      return { success: false, error: 'Modo inválido' };
    }

    await pool.query('UPDATE nominas SET modo_mensual = ? WHERE id = ?', [modo, nominaId]);
    const [detRows] = await pool.query('SELECT id FROM nomina_detalles WHERE nomina_id = ?', [nominaId]);
    for (const d of detRows as any[]) {
      await recalculateDetalle(Number(d.id));
    }

    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function registrarPagoDetalle(payload: {
  nominaId: number;
  detalleId: number;
  banco: string;
  fecha_pago: string;
  registrar_en_flujo: boolean;
}) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized || !auth.session) {
      return { success: false, error: 'No tienes permiso para registrar pagos' };
    }

    const banco = (payload.banco || 'SANTANDER').trim().toUpperCase();
    const fechaPago = (payload.fecha_pago || '').trim() || new Date().toISOString().slice(0, 10);

    const [rows] = await pool.query(
      `SELECT d.*, p.nombre AS personal_nombre, n.titulo AS nomina_titulo
       FROM nomina_detalles d
       INNER JOIN personal p ON p.id = d.personal_id
       INNER JOIN nominas n ON n.id = d.nomina_id
       WHERE d.id = ? AND d.nomina_id = ?
       LIMIT 1`,
      [payload.detalleId, payload.nominaId]
    );

    const det = (rows as any[])[0];
    if (!det) return { success: false, error: 'Detalle de nómina no encontrado' };
    if (det.pagado) return { success: false, error: 'Este trabajador ya fue marcado como pagado' };

    const monto = Number(det.total_pagar || 0);
    let flujoId: number | null = null;

    if (payload.registrar_en_flujo && monto > 0) {
      const detalleTexto = `Pago nómina: ${det.personal_nombre} (${det.nomina_titulo})`;
      const [flujoRes] = await pool.query(
        `INSERT INTO flujo_movimientos (banco, monto, movimiento, detalle, fecha, destacado, creado_por)
         VALUES (?, ?, 'EGRESO', ?, ?, 0, ?)`,
        [banco, monto, detalleTexto, fechaPago, Number(auth.session.id) || null]
      );
      flujoId = Number((flujoRes as any).insertId);
    }

    await pool.query(
      `UPDATE nomina_detalles
       SET pagado = 1, fecha_pago = ?, banco_pago = ?, flujo_movimiento_id = ?
       WHERE id = ?`,
      [fechaPago, banco, flujoId, payload.detalleId]
    );

    // Si todos los trabajadores de la nómina están pagados, actualizar estado de la nómina a PAGADA
    const [pendingRows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM nomina_detalles WHERE nomina_id = ? AND pagado = 0',
      [payload.nominaId]
    );
    if (Number((pendingRows as any[])[0]?.cnt || 0) === 0) {
      await pool.query("UPDATE nominas SET estado = 'PAGADA' WHERE id = ?", [payload.nominaId]);
    }

    revalidatePath(`/dashboard/nominas/${payload.nominaId}`);
    revalidatePath('/dashboard/nominas');
    revalidatePath('/dashboard/flujo');
    return { success: true, flujo_movimiento_id: flujoId };
  } catch (error: any) {
    console.error('Error registrando pago de nomina:', error);
    return { success: false, error: error.message };
  }
}

export async function revertirPagoDetalle(nominaId: number, detalleId: number) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para revertir pagos' };
    }

    const [rows] = await pool.query(
      'SELECT flujo_movimiento_id FROM nomina_detalles WHERE id = ? AND nomina_id = ? LIMIT 1',
      [detalleId, nominaId]
    );
    const det = (rows as any[])[0];
    if (!det) return { success: false, error: 'Registro no encontrado' };

    if (det.flujo_movimiento_id) {
      await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [det.flujo_movimiento_id]);
    }

    await pool.query(
      `UPDATE nomina_detalles
       SET pagado = 0, fecha_pago = NULL, banco_pago = NULL, flujo_movimiento_id = NULL
       WHERE id = ?`,
      [detalleId]
    );

    await pool.query(
      "UPDATE nominas SET estado = 'BORRADOR' WHERE id = ? AND estado = 'PAGADA'",
      [nominaId]
    );

    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    revalidatePath('/dashboard/flujo');
    return { success: true };
  } catch (error: any) {
    console.error('Error revirtiendo pago:', error);
    return { success: false, error: error.message };
  }
}

export async function updateNominaEstado(nominaId: number, estado: NominaEstado) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para cambiar el estado' };
    }
    if (!VALID_ESTADOS.includes(estado)) {
      return { success: false, error: 'Estado inválido' };
    }

    await pool.query('UPDATE nominas SET estado = ? WHERE id = ?', [estado, nominaId]);
    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function bulkSaveAsistencia(
  nominaId: number,
  updates: { detalleId: number; fecha: string; asistio: boolean }[]
) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para editar nóminas' };
    }

    if (!updates || updates.length === 0) {
      return { success: true };
    }

    const touchedDetalles = new Set<number>();

    for (const item of updates) {
      const asistio = item.asistio ? 1 : 0;
      await pool.query(
        `INSERT INTO nomina_asistencia_diaria (
          nomina_detalle_id, fecha, asistio, horas_extras, monto_horas_extras, adicional
        ) VALUES (?, ?, ?, 0, 0, 0)
        ON DUPLICATE KEY UPDATE
          asistio = VALUES(asistio)`,
        [item.detalleId, item.fecha, asistio]
      );
      touchedDetalles.add(item.detalleId);
    }

    for (const detId of touchedDetalles) {
      await recalculateDetalle(detId);
    }

    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    return { success: true };
  } catch (error: any) {
    console.error('Error en bulkSaveAsistencia:', error);
    return { success: false, error: error.message };
  }
}

export async function updateNominaPeriodo(
  nominaId: number,
  data: {
    titulo: string;
    fecha_inicio: string;
    fecha_fin: string;
    notas?: string | null;
  }
) {
  try {
    const auth = await checkNominasPermission('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para editar nóminas' };
    }

    const titulo = (data.titulo || '').trim();
    const fechaInicio = (data.fecha_inicio || '').trim();
    const fechaFin = (data.fecha_fin || '').trim();

    if (!titulo) return { success: false, error: 'El título es obligatorio' };
    if (!fechaInicio || !fechaFin) {
      return { success: false, error: 'Las fechas de inicio y término son obligatorias' };
    }
    if (fechaInicio > fechaFin) {
      return { success: false, error: 'La fecha de inicio no puede ser posterior al término' };
    }

    await pool.query(
      'UPDATE nominas SET titulo = ?, fecha_inicio = ?, fecha_fin = ?, notas = ? WHERE id = ?',
      [titulo, fechaInicio, fechaFin, data.notas?.trim() || null, nominaId]
    );

    const [detRows] = await pool.query('SELECT id FROM nomina_detalles WHERE nomina_id = ?', [
      nominaId,
    ]);
    for (const d of detRows as any[]) {
      await recalculateDetalle(Number(d.id));
    }

    revalidatePath(`/dashboard/nominas/${nominaId}`);
    revalidatePath('/dashboard/nominas');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating nomina periodo:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteNomina(nominaId: number) {
  try {
    const auth = await checkNominasPermission('eliminar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permiso para eliminar nóminas' };
    }

    await pool.query('UPDATE nominas SET eliminado = 1 WHERE id = ?', [nominaId]);
    revalidatePath('/dashboard/nominas');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
