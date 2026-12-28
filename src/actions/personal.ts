'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';

export interface PersonalRecord {
  id: number;
  usuario_id: number | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  cuenta_pagar: string | null;
  sueldo_diario: number;
  sueldo_mensual: number;
  activo: boolean;
  usuario_nombre?: string | null;
  usuario_email?: string | null;
  usuario_rol?: string | null;
}

export interface UsuarioVincularOption {
  id: number;
  nombre: string;
  email: string;
  rol: string;
}

export async function getPersonal() {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.personal.ver && !auth.permisos.nominas.ver)) {
      return { success: false, error: 'No autorizado', data: [] as PersonalRecord[] };
    }

    const [rows] = await pool.query(`
      SELECT p.*,
             u.nombre AS usuario_nombre,
             u.email AS usuario_email,
             u.rol AS usuario_rol
      FROM personal p
      LEFT JOIN usuarios u ON p.usuario_id = u.id AND u.eliminado = 0
      WHERE p.eliminado = 0
      ORDER BY p.id DESC
    `);

    const data: PersonalRecord[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      usuario_id: r.usuario_id ? Number(r.usuario_id) : null,
      nombre: String(r.nombre || ''),
      telefono: r.telefono ? String(r.telefono) : null,
      correo: r.correo ? String(r.correo) : null,
      direccion: r.direccion ? String(r.direccion) : null,
      cuenta_pagar: r.cuenta_pagar ? String(r.cuenta_pagar) : null,
      sueldo_diario: Number(r.sueldo_diario || 0),
      sueldo_mensual: Number(r.sueldo_mensual || 0),
      activo: Boolean(r.activo),
      usuario_nombre: r.usuario_nombre ? String(r.usuario_nombre) : null,
      usuario_email: r.usuario_email ? String(r.usuario_email) : null,
      usuario_rol: r.usuario_rol ? String(r.usuario_rol) : null,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching personal:', error);
    return { success: false, error: error.message, data: [] as PersonalRecord[] };
  }
}

export async function getUsuariosParaVincular() {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.personal.ver)) {
      return { success: false, error: 'No autorizado', data: [] as (UsuarioVincularOption & { linked_personal_id: number | null })[] };
    }

    const [rows] = await pool.query(`
      SELECT u.id, u.nombre, u.email, u.rol, p.id AS linked_personal_id
      FROM usuarios u
      LEFT JOIN personal p ON p.usuario_id = u.id AND p.eliminado = 0
      WHERE u.eliminado = 0
      ORDER BY u.nombre ASC
    `);

    const data = (rows as any[]).map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre || ''),
      email: String(r.email || ''),
      rol: String(r.rol || ''),
      linked_personal_id: r.linked_personal_id ? Number(r.linked_personal_id) : null,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching usuarios para vincular:', error);
    return { success: false, error: error.message, data: [] as (UsuarioVincularOption & { linked_personal_id: number | null })[] };
  }
}

export async function createPersonal(data: {
  usuario_id?: number | null;
  nombre: string;
  telefono?: string | null;
  correo?: string | null;
  direccion?: string | null;
  cuenta_pagar?: string | null;
  sueldo_diario: number;
  sueldo_mensual: number;
}) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.personal.crear)) {
      return { success: false, error: 'No tienes permiso para crear personal' };
    }

    const nombre = (data.nombre || '').trim();
    if (!nombre) return { success: false, error: 'El nombre es obligatorio' };

    const sueldoDiario = Math.max(0, Number(data.sueldo_diario) || 0);
    const sueldoMensual = Math.max(0, Number(data.sueldo_mensual) || 0);
    const usuarioId = data.usuario_id ? Number(data.usuario_id) : null;

    if (usuarioId) {
      const [existing] = await pool.query(
        'SELECT id FROM personal WHERE usuario_id = ? AND eliminado = 0 LIMIT 1',
        [usuarioId]
      );
      if ((existing as any[]).length > 0) {
        return { success: false, error: 'Ese usuario ya está vinculado a otra ficha de personal' };
      }
    }

    const [result] = await pool.query(
      `INSERT INTO personal (usuario_id, nombre, telefono, correo, direccion, cuenta_pagar, sueldo_diario, sueldo_mensual)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        usuarioId,
        nombre,
        data.telefono?.trim() || null,
        data.correo?.trim() || null,
        data.direccion?.trim() || null,
        data.cuenta_pagar?.trim() || null,
        sueldoDiario,
        sueldoMensual,
      ]
    );

    revalidatePath('/dashboard/personal');
    revalidatePath('/dashboard/usuarios');
    return { success: true, insertId: Number((result as any).insertId) };
  } catch (error: any) {
    console.error('Error creating personal:', error);
    return { success: false, error: error.message };
  }
}

export async function updatePersonal(
  id: number,
  data: {
    usuario_id?: number | null;
    nombre: string;
    telefono?: string | null;
    correo?: string | null;
    direccion?: string | null;
    cuenta_pagar?: string | null;
    sueldo_diario: number;
    sueldo_mensual: number;
  }
) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.personal.editar)) {
      return { success: false, error: 'No tienes permiso para editar personal' };
    }

    const nombre = (data.nombre || '').trim();
    if (!nombre) return { success: false, error: 'El nombre es obligatorio' };

    const sueldoDiario = Math.max(0, Number(data.sueldo_diario) || 0);
    const sueldoMensual = Math.max(0, Number(data.sueldo_mensual) || 0);
    const usuarioId = data.usuario_id ? Number(data.usuario_id) : null;

    if (usuarioId) {
      const [existing] = await pool.query(
        'SELECT id FROM personal WHERE usuario_id = ? AND id != ? AND eliminado = 0 LIMIT 1',
        [usuarioId, id]
      );
      if ((existing as any[]).length > 0) {
        return { success: false, error: 'Ese usuario ya está vinculado a otra ficha de personal' };
      }
    }

    await pool.query(
      `UPDATE personal
       SET usuario_id = ?, nombre = ?, telefono = ?, correo = ?, direccion = ?, cuenta_pagar = ?, sueldo_diario = ?, sueldo_mensual = ?
       WHERE id = ?`,
      [
        usuarioId,
        nombre,
        data.telefono?.trim() || null,
        data.correo?.trim() || null,
        data.direccion?.trim() || null,
        data.cuenta_pagar?.trim() || null,
        sueldoDiario,
        sueldoMensual,
        id,
      ]
    );

    revalidatePath('/dashboard/personal');
    revalidatePath('/dashboard/usuarios');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating personal:', error);
    return { success: false, error: error.message };
  }
}

export async function deletePersonal(id: number) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.personal.eliminar)) {
      return { success: false, error: 'No tienes permiso para eliminar personal' };
    }

    await pool.query('UPDATE personal SET eliminado = 1, usuario_id = NULL WHERE id = ?', [id]);
    revalidatePath('/dashboard/personal');
    revalidatePath('/dashboard/usuarios');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
