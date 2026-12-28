'use server';

import pool from '@/lib/db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import { formatRUT } from '@/lib/utils';

export interface ProveedorRecord {
  id: number;
  nombre: string;
  rut: string | null;
  direccion: string;
  telefono: string | null;
  correo: string | null;
  cuenta_pagar: string | null;
  creado_por: number | null;
  creado_por_nombre: string | null;
  insumos_count: number;
  created_at?: string;
}

interface ProveedorRow extends RowDataPacket {
  id: number;
  nombre: string;
  rut: string | null;
  direccion: string;
  telefono: string | null;
  correo: string | null;
  cuenta_pagar: string | null;
  creado_por: number | null;
  creado_por_nombre: string | null;
  insumos_count: number;
  created_at: Date | string | null;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export async function getProveedores() {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.proveedores.ver && !auth.permisos.insumos.ver)) {
      return { success: false, error: 'No autorizado', data: [] as ProveedorRecord[] };
    }

    const [rows] = await pool.query<ProveedorRow[]>(`
      SELECT p.*,
             u.nombre AS creado_por_nombre,
             (SELECT COUNT(*) FROM insumos i WHERE i.proveedor_id = p.id AND i.eliminado = 0) AS insumos_count
      FROM proveedores p
      LEFT JOIN usuarios u ON p.creado_por = u.id
      WHERE p.eliminado = 0
      ORDER BY p.id DESC
    `);

    const data: ProveedorRecord[] = rows.map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre || ''),
      rut: r.rut ? String(r.rut) : null,
      direccion: String(r.direccion || ''),
      telefono: r.telefono ? String(r.telefono) : null,
      correo: r.correo ? String(r.correo) : null,
      cuenta_pagar: r.cuenta_pagar ? String(r.cuenta_pagar) : null,
      creado_por: r.creado_por ? Number(r.creado_por) : null,
      creado_por_nombre: r.creado_por_nombre ? String(r.creado_por_nombre) : null,
      insumos_count: Number(r.insumos_count || 0),
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    }));

    return { success: true, data };
  } catch (error: unknown) {
    console.error('Error fetching proveedores:', error);
    return { success: false, error: getErrorMessage(error), data: [] as ProveedorRecord[] };
  }
}

export async function createProveedor(data: {
  nombre: string;
  rut?: string | null;
  direccion: string;
  telefono?: string | null;
  correo?: string | null;
  cuenta_pagar?: string | null;
}) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.proveedores.crear)) {
      return { success: false, error: 'No tienes permiso para crear proveedores' };
    }

    const nombre = (data.nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    if (!nombre) return { success: false, error: 'El nombre del proveedor es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };

    const rawRut = (data.rut || '').trim();
    const rut = rawRut ? formatRUT(rawRut) : null;
    const telefono = (data.telefono || '').trim() || null;
    const correo = (data.correo || '').trim() || null;
    const cuentaPagar = (data.cuenta_pagar || '').trim() || null;

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO proveedores (nombre, rut, direccion, telefono, correo, cuenta_pagar, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nombre, rut, direccion, telefono, correo, cuentaPagar, auth.id]
    );

    revalidatePath('/dashboard/proveedores');
    revalidatePath('/dashboard/insumos');
    return { success: true, insertId: Number(result.insertId), nombre };
  } catch (error: unknown) {
    console.error('Error creating proveedor:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}

export async function updateProveedor(
  id: number,
  data: {
    nombre: string;
    rut?: string | null;
    direccion: string;
    telefono?: string | null;
    correo?: string | null;
    cuenta_pagar?: string | null;
  }
) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.proveedores.editar)) {
      return { success: false, error: 'No tienes permiso para editar proveedores' };
    }

    const nombre = (data.nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    if (!nombre) return { success: false, error: 'El nombre del proveedor es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };

    const rawRut = (data.rut || '').trim();
    const rut = rawRut ? formatRUT(rawRut) : null;
    const telefono = (data.telefono || '').trim() || null;
    const correo = (data.correo || '').trim() || null;
    const cuentaPagar = (data.cuenta_pagar || '').trim() || null;

    await pool.query(
      `UPDATE proveedores
       SET nombre = ?, rut = ?, direccion = ?, telefono = ?, correo = ?, cuenta_pagar = ?
       WHERE id = ? AND eliminado = 0`,
      [nombre, rut, direccion, telefono, correo, cuentaPagar, id]
    );

    // Mantener sincronizado el nombre snapshot en insumos vinculados
    await pool.query(
      `UPDATE insumos SET proveedor_nombre = ? WHERE proveedor_id = ?`,
      [nombre, id]
    );

    revalidatePath('/dashboard/proveedores');
    revalidatePath('/dashboard/insumos');
    return { success: true };
  } catch (error: unknown) {
    console.error('Error updating proveedor:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}

export async function deleteProveedor(id: number) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.proveedores.eliminar)) {
      return { success: false, error: 'No tienes permiso para eliminar proveedores' };
    }

    await pool.query('UPDATE proveedores SET eliminado = 1 WHERE id = ?', [id]);
    revalidatePath('/dashboard/proveedores');
    revalidatePath('/dashboard/insumos');
    return { success: true };
  } catch (error: unknown) {
    console.error('Error deleting proveedor:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}
