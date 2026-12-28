'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import { FlujoMovimiento, FlujoTipoMovimiento } from '@/types/flujo';
import { toInputDate } from '@/types/proyectos';

const VALID_MOVIMIENTOS: FlujoTipoMovimiento[] = ['INGRESO', 'EGRESO'];

async function getFlujoContext(action: 'ver' | 'crear' | 'editar' | 'eliminar') {
  const auth = await getCurrentUserAuth();
  if (!auth || (!auth.isAdmin && !auth.permisos.flujo[action])) {
    return { authorized: false as const, session: null };
  }
  return { authorized: true as const, session: auth };
}

export async function getFlujoMovimientos() {
  try {
    const auth = await getFlujoContext('ver');
    if (!auth.authorized) {
      return { success: false, error: 'No autorizado', data: [] as FlujoMovimiento[] };
    }

    const [rows] = await pool.query(`
      SELECT *
      FROM flujo_movimientos
      ORDER BY fecha DESC, (numero_movimiento IS NULL) ASC, numero_movimiento DESC, id DESC
    `);

    const data: FlujoMovimiento[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      banco: String(r.banco || 'SANTANDER').toUpperCase(),
      monto: Number(r.monto || 0),
      movimiento: (VALID_MOVIMIENTOS.includes(r.movimiento)
        ? r.movimiento
        : 'EGRESO') as FlujoTipoMovimiento,
      detalle: String(r.detalle || ''),
      fecha: toInputDate(r.fecha),
      destacado: Boolean(r.destacado),
      numero_movimiento: r.numero_movimiento ? String(r.numero_movimiento) : null,
      numero_documento: r.numero_documento ? String(r.numero_documento) : null,
      sucursal: r.sucursal ? String(r.sucursal) : null,
      saldo_cartola: r.saldo_cartola !== null && r.saldo_cartola !== undefined ? Number(r.saldo_cartola) : null,
      creado_por: r.creado_por ? Number(r.creado_por) : null,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching flujo movimientos:', error);
    return { success: false, error: error.message, data: [] as FlujoMovimiento[] };
  }
}

export async function createFlujoMovimiento(data: {
  banco: string;
  monto: number;
  movimiento: FlujoTipoMovimiento;
  detalle: string;
  fecha: string;
  destacado?: boolean;
}) {
  try {
    const auth = await getFlujoContext('crear');
    if (!auth.authorized || !auth.session) {
      return { success: false, error: 'No tienes permisos para crear movimientos' };
    }

    const banco = (data.banco || '').trim().toUpperCase();
    const monto = Number(data.monto);
    const detalle = (data.detalle || '').trim();
    const fecha = (data.fecha || '').trim();
    const movimiento = data.movimiento;

    if (!banco) return { success: false, error: 'El banco o cuenta es obligatorio' };
    if (!Number.isFinite(monto) || monto <= 0) {
      return { success: false, error: 'El monto debe ser mayor a 0' };
    }
    if (!VALID_MOVIMIENTOS.includes(movimiento)) {
      return { success: false, error: 'Tipo de movimiento inválido' };
    }
    if (!detalle) return { success: false, error: 'El detalle es obligatorio' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    const [result] = await pool.query(
      `INSERT INTO flujo_movimientos (
        banco, monto, movimiento, detalle, fecha, destacado, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        banco,
        monto,
        movimiento,
        detalle,
        fecha,
        data.destacado ? 1 : 0,
        Number(auth.session.id) || null,
      ]
    );

    revalidatePath('/dashboard/flujo');
    return { success: true, insertId: Number((result as any).insertId) };
  } catch (error: any) {
    console.error('Error creating flujo movimiento:', error);
    return { success: false, error: error.message };
  }
}

export async function updateFlujoMovimiento(
  id: number,
  data: {
    banco: string;
    monto: number;
    movimiento: FlujoTipoMovimiento;
    detalle: string;
    fecha: string;
    destacado?: boolean;
  }
) {
  try {
    const auth = await getFlujoContext('editar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permisos para editar movimientos' };
    }

    const banco = (data.banco || '').trim().toUpperCase();
    const monto = Number(data.monto);
    const detalle = (data.detalle || '').trim();
    const fecha = (data.fecha || '').trim();
    const movimiento = data.movimiento;

    if (!banco) return { success: false, error: 'El banco o cuenta es obligatorio' };
    if (!Number.isFinite(monto) || monto <= 0) {
      return { success: false, error: 'El monto debe ser mayor a 0' };
    }
    if (!VALID_MOVIMIENTOS.includes(movimiento)) {
      return { success: false, error: 'Tipo de movimiento inválido' };
    }
    if (!detalle) return { success: false, error: 'El detalle es obligatorio' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    await pool.query(
      `UPDATE flujo_movimientos
       SET
         banco = ?,
         monto = ?,
         movimiento = ?,
         detalle = ?,
         fecha = ?,
         destacado = ?
       WHERE id = ?`,
      [banco, monto, movimiento, detalle, fecha, data.destacado ? 1 : 0, id]
    );

    revalidatePath('/dashboard/flujo');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating flujo movimiento:', error);
    return { success: false, error: error.message };
  }
}

export async function toggleFlujoDestacado(id: number, destacado: boolean) {
  try {
    const auth = await getFlujoContext('editar');
    if (!auth.authorized) return { success: false, error: 'No tienes permisos para editar movimientos' };

    await pool.query('UPDATE flujo_movimientos SET destacado = ? WHERE id = ?', [
      destacado ? 1 : 0,
      id,
    ]);
    revalidatePath('/dashboard/flujo');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteFlujoMovimiento(id: number) {
  try {
    const auth = await getFlujoContext('eliminar');
    if (!auth.authorized) {
      return { success: false, error: 'No tienes permisos para eliminar movimientos' };
    }

    await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [id]);
    revalidatePath('/dashboard/flujo');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
