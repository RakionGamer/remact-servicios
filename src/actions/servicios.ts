'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';

export async function getServicios() {
  try {
    const [rows] = await pool.query('SELECT * FROM servicios ORDER BY id DESC');
    return { success: true, data: rows as any[] };
  } catch (error: any) {
    console.error('Error fetching servicios:', error);
    return { success: false, error: error.message };
  }
}

export async function createServicio(data: any) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.servicios.crear)) {
      return { success: false, error: 'No tienes permisos para crear servicios' };
    }

    const { item, caracteristica, zona, unidad_medida, valor_unitario } = data;
    const [result] = await pool.query(
      `INSERT INTO servicios (item, caracteristica, zona, unidad_medida, valor_unitario) 
       VALUES (?, ?, ?, ?, ?)`,
      [item, caracteristica, zona, unidad_medida, valor_unitario]
    );
    revalidatePath('/dashboard/servicios');
    return { success: true, insertId: (result as any).insertId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateServicio(id: number, data: any) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.servicios.editar)) {
      return { success: false, error: 'No tienes permisos para editar servicios' };
    }

    const { item, caracteristica, zona, unidad_medida, valor_unitario } = data;
    await pool.query(
      `UPDATE servicios 
       SET item = ?, caracteristica = ?, zona = ?, unidad_medida = ?, valor_unitario = ?
       WHERE id = ?`,
      [item, caracteristica, zona, unidad_medida, valor_unitario, id]
    );
    // No revalidatePath aquí — el cliente llama router.refresh() después de cerrar el modal
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteServicio(id: number) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth || (!auth.isAdmin && !auth.permisos.servicios.eliminar)) {
      return { success: false, error: 'No tienes permisos para eliminar servicios' };
    }

    await pool.query('DELETE FROM servicios WHERE id = ?', [id]);
    revalidatePath('/dashboard/servicios');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
