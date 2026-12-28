'use server';

import pool from '@/lib/db';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';

export interface InsumoRecord {
  id: number;
  material_servicio: string;
  precio: number;
  proveedor_id: number | null;
  proveedor_nombre: string;
  nota: string | null;
  creado_por: number | null;
  creado_por_nombre: string;
  fecha_registro: string;
  created_at?: string;
  updated_at?: string;
}

interface InsumoRow extends RowDataPacket {
  id: number;
  material_servicio: string;
  precio: number | string;
  proveedor_id: number | null;
  proveedor_nombre: string;
  proveedor_resuelto: string | null;
  nota: string | null;
  creado_por: number | null;
  creado_por_nombre: string | null;
  registrado_por_resuelto: string | null;
  fecha_registro: Date | string | null;
  created_at: Date | string | null;
  updated_at: Date | string | null;
}

interface ProveedorLookupRow extends RowDataPacket {
  id: number;
  nombre: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Error inesperado';
}

export async function getInsumos() {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.insumos.ver)) {
      return { success: false, error: 'No autorizado', data: [] as InsumoRecord[] };
    }

    const [rows] = await pool.query<InsumoRow[]>(`
      SELECT i.*,
             COALESCE(p.nombre, i.proveedor_nombre) AS proveedor_resuelto,
             COALESCE(u.nombre, i.creado_por_nombre, 'Sistema') AS registrado_por_resuelto
      FROM insumos i
      LEFT JOIN proveedores p ON i.proveedor_id = p.id AND p.eliminado = 0
      LEFT JOIN usuarios u ON i.creado_por = u.id
      WHERE i.eliminado = 0
      ORDER BY i.fecha_registro DESC, i.id DESC
    `);

    const data: InsumoRecord[] = rows.map((r) => ({
      id: Number(r.id),
      material_servicio: String(r.material_servicio || ''),
      precio: Number(r.precio || 0),
      proveedor_id: r.proveedor_id ? Number(r.proveedor_id) : null,
      proveedor_nombre: String(r.proveedor_resuelto || r.proveedor_nombre || ''),
      nota: r.nota ? String(r.nota) : null,
      creado_por: r.creado_por ? Number(r.creado_por) : null,
      creado_por_nombre: String(r.registrado_por_resuelto || 'Sistema'),
      fecha_registro: r.fecha_registro
        ? new Date(r.fecha_registro).toISOString()
        : r.created_at
          ? new Date(r.created_at).toISOString()
          : new Date().toISOString(),
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
    }));

    return { success: true, data };
  } catch (error: unknown) {
    console.error('Error fetching insumos:', error);
    return { success: false, error: getErrorMessage(error), data: [] as InsumoRecord[] };
  }
}

export async function createInsumo(data: {
  material_servicio: string;
  precio: number;
  proveedor_id: number;
  nota?: string | null;
}) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.insumos.crear)) {
      return { success: false, error: 'No tienes permiso para crear insumos' };
    }

    const materialServicio = (data.material_servicio || '').trim();
    if (!materialServicio) {
      return { success: false, error: 'El material o servicio es obligatorio' };
    }

    const precio = Number(data.precio);
    if (!Number.isFinite(precio) || precio <= 0) {
      return { success: false, error: 'Debes ingresar un precio válido mayor a 0' };
    }

    const proveedorId = Number(data.proveedor_id);
    if (!proveedorId || !Number.isFinite(proveedorId)) {
      return { success: false, error: 'Debes seleccionar un proveedor' };
    }

    const [provRows] = await pool.query<ProveedorLookupRow[]>(
      'SELECT id, nombre FROM proveedores WHERE id = ? AND eliminado = 0 LIMIT 1',
      [proveedorId]
    );
    const proveedor = provRows[0];
    if (!proveedor) {
      return { success: false, error: 'El proveedor seleccionado no existe o fue eliminado' };
    }

    const nota = (data.nota || '').trim() || null;

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO insumos (
        material_servicio,
        precio,
        proveedor_id,
        proveedor_nombre,
        nota,
        creado_por,
        creado_por_nombre,
        fecha_registro
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        materialServicio,
        precio,
        proveedorId,
        String(proveedor.nombre),
        nota,
        auth.id,
        auth.nombre || auth.email || 'Usuario',
      ]
    );

    revalidatePath('/dashboard/insumos');
    revalidatePath('/dashboard/proveedores');
    return { success: true, insertId: Number(result.insertId) };
  } catch (error: unknown) {
    console.error('Error creating insumo:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}

export async function updateInsumo(
  id: number,
  data: {
    material_servicio: string;
    precio: number;
    proveedor_id: number | null;
    proveedor_nombre?: string;
    nota?: string | null;
  }
) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.insumos.editar)) {
      return { success: false, error: 'No tienes permiso para editar insumos' };
    }

    const materialServicio = (data.material_servicio || '').trim();
    if (!materialServicio) {
      return { success: false, error: 'El material o servicio es obligatorio' };
    }

    const precio = Number(data.precio);
    if (!Number.isFinite(precio) || precio <= 0) {
      return { success: false, error: 'Debes ingresar un precio válido mayor a 0' };
    }

    const finalProveedorId: number | null = data.proveedor_id ? Number(data.proveedor_id) : null;
    let finalProveedorNombre = (data.proveedor_nombre || '').trim();

    if (finalProveedorId) {
      const [provRows] = await pool.query<ProveedorLookupRow[]>(
        'SELECT id, nombre FROM proveedores WHERE id = ? AND eliminado = 0 LIMIT 1',
        [finalProveedorId]
      );
      const proveedor = provRows[0];
      if (!proveedor) {
        return { success: false, error: 'El proveedor seleccionado no existe o fue eliminado' };
      }
      finalProveedorNombre = String(proveedor.nombre);
    } else if (!finalProveedorNombre) {
      return { success: false, error: 'Debes seleccionar un proveedor' };
    }

    const nota = (data.nota || '').trim() || null;

    // Preservar fecha_registro, creado_por y creado_por_nombre originales
    await pool.query(
      `UPDATE insumos
       SET material_servicio = ?, precio = ?, proveedor_id = ?, proveedor_nombre = ?, nota = ?
       WHERE id = ? AND eliminado = 0`,
      [materialServicio, precio, finalProveedorId, finalProveedorNombre, nota, id]
    );

    revalidatePath('/dashboard/insumos');
    revalidatePath('/dashboard/proveedores');
    return { success: true };
  } catch (error: unknown) {
    console.error('Error updating insumo:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}

export async function deleteInsumo(id: number) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.insumos.eliminar)) {
      return { success: false, error: 'No tienes permiso para eliminar insumos' };
    }

    await pool.query('UPDATE insumos SET eliminado = 1 WHERE id = ?', [id]);
    revalidatePath('/dashboard/insumos');
    revalidatePath('/dashboard/proveedores');
    return { success: true };
  } catch (error: unknown) {
    console.error('Error deleting insumo:', error);
    return { success: false, error: getErrorMessage(error) };
  }
}
