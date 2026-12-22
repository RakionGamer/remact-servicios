'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import { Tarea, TareaPrioridad, TareaStatus } from '@/types/tareas';
import { toInputDate } from '@/types/proyectos';

const VALID_STATUSES: TareaStatus[] = ['PENDIENTE', 'EN_CURSO', 'COMPLETADA', 'CANCELADA'];
const VALID_PRIORIDADES: TareaPrioridad[] = ['BAJA', 'MEDIA', 'ALTA'];

async function getAuthContext() {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    return {
      authenticated: false as const,
      session: null,
      isAdmin: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canChangeOthersStatus: false,
    };
  }
  return {
    authenticated: auth.isAdmin || auth.permisos.tareas.ver,
    session: auth,
    isAdmin: auth.isAdmin,
    canCreate: auth.isAdmin || auth.permisos.tareas.crear,
    canEdit: auth.isAdmin || auth.permisos.tareas.editar,
    canDelete: auth.isAdmin || auth.permisos.tareas.eliminar,
    canChangeOthersStatus: auth.isAdmin || auth.permisos.tareas.cambiar_estado_otros,
  };
}

export async function getTareas() {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado', data: [] as Tarea[] };
    }

    const [rows] = await pool.query(`
      SELECT
        t.*,
        COALESCE(ua.nombre, t.asignado_nombre) AS asignado_resuelto,
        uc.nombre AS creado_por_nombre
      FROM tareas t
      LEFT JOIN usuarios ua ON t.asignado_id = ua.id
      LEFT JOIN usuarios uc ON t.creado_por = uc.id
      ORDER BY
        CASE WHEN t.status IN ('PENDIENTE', 'EN_CURSO') THEN 0 ELSE 1 END ASC,
        COALESCE(t.fecha_realizacion, t.fecha) ASC,
        t.id DESC
    `);

    const data: Tarea[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      titulo: String(r.titulo || ''),
      descripcion: r.descripcion || null,
      fecha: toInputDate(r.fecha),
      fecha_realizacion: r.fecha_realizacion ? toInputDate(r.fecha_realizacion) : null,
      status: (VALID_STATUSES.includes(r.status) ? r.status : 'PENDIENTE') as TareaStatus,
      prioridad: (VALID_PRIORIDADES.includes(r.prioridad) ? r.prioridad : 'MEDIA') as TareaPrioridad,
      asignado_id: r.asignado_id ? Number(r.asignado_id) : null,
      asignado_nombre: r.asignado_resuelto || null,
      creado_por: r.creado_por ? Number(r.creado_por) : null,
      creado_por_nombre: r.creado_por_nombre || null,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching tareas:', error);
    return { success: false, error: error.message, data: [] as Tarea[] };
  }
}

export async function createTarea(data: {
  titulo: string;
  descripcion?: string | null;
  fecha: string;
  fecha_realizacion?: string | null;
  status?: TareaStatus;
  prioridad?: TareaPrioridad;
  asignado_id?: number | null;
  asignado_nombre?: string | null;
}) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session || !auth.canCreate) {
      return { success: false, error: 'No tienes permiso para crear tareas' };
    }

    const titulo = (data.titulo || '').trim();
    const fecha = (data.fecha || '').trim();
    const fechaRealizacion = data.fecha_realizacion?.trim() || null;

    if (!titulo) return { success: false, error: 'El título de la tarea es obligatorio' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    let resolvedAsignadoNombre = data.asignado_nombre?.trim() || null;
    if (data.asignado_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.asignado_id,
      ]);
      if ((uRows as any[]).length > 0) {
        resolvedAsignadoNombre = (uRows as any[])[0].nombre;
      }
    }

    const status: TareaStatus =
      data.status && VALID_STATUSES.includes(data.status) ? data.status : 'PENDIENTE';
    const prioridad: TareaPrioridad =
      data.prioridad && VALID_PRIORIDADES.includes(data.prioridad) ? data.prioridad : 'MEDIA';

    const [result] = await pool.query(
      `INSERT INTO tareas (
        titulo, descripcion, fecha, fecha_realizacion,
        status, prioridad, asignado_id, asignado_nombre, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        titulo,
        data.descripcion?.trim() || null,
        fecha,
        fechaRealizacion,
        status,
        prioridad,
        data.asignado_id || null,
        resolvedAsignadoNombre,
        Number(auth.session.id) || null,
      ]
    );

    revalidatePath('/dashboard/tareas');
    return { success: true, insertId: Number((result as any).insertId) };
  } catch (error: any) {
    console.error('Error creating tarea:', error);
    return { success: false, error: error.message };
  }
}

export async function updateTarea(
  id: number,
  data: {
    titulo: string;
    descripcion?: string | null;
    fecha: string;
    fecha_realizacion?: string | null;
    status?: TareaStatus;
    prioridad?: TareaPrioridad;
    asignado_id?: number | null;
    asignado_nombre?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permiso para editar tareas' };
    }

    const titulo = (data.titulo || '').trim();
    const fecha = (data.fecha || '').trim();
    const fechaRealizacion = data.fecha_realizacion?.trim() || null;

    if (!titulo) return { success: false, error: 'El título de la tarea es obligatorio' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    let resolvedAsignadoNombre = data.asignado_nombre?.trim() || null;
    if (data.asignado_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.asignado_id,
      ]);
      if ((uRows as any[]).length > 0) {
        resolvedAsignadoNombre = (uRows as any[])[0].nombre;
      }
    }

    const status: TareaStatus =
      data.status && VALID_STATUSES.includes(data.status) ? data.status : 'PENDIENTE';
    const prioridad: TareaPrioridad =
      data.prioridad && VALID_PRIORIDADES.includes(data.prioridad) ? data.prioridad : 'MEDIA';

    await pool.query(
      `UPDATE tareas
       SET
         titulo = ?,
         descripcion = ?,
         fecha = ?,
         fecha_realizacion = ?,
         status = ?,
         prioridad = ?,
         asignado_id = ?,
         asignado_nombre = ?
       WHERE id = ?`,
      [
        titulo,
        data.descripcion?.trim() || null,
        fecha,
        fechaRealizacion,
        status,
        prioridad,
        data.asignado_id || null,
        resolvedAsignadoNombre,
        id,
      ]
    );

    revalidatePath('/dashboard/tareas');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating tarea:', error);
    return { success: false, error: error.message };
  }
}

export async function updateTareaStatus(id: number, status: TareaStatus) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session) return { success: false, error: 'No autorizado' };
    if (!VALID_STATUSES.includes(status)) return { success: false, error: 'Estado inválido' };

    if (!auth.canChangeOthersStatus) {
      const [rows] = await pool.query('SELECT asignado_id FROM tareas WHERE id = ? LIMIT 1', [id]);
      const tarea = (rows as any[])[0];
      if (!tarea) return { success: false, error: 'Tarea no encontrada' };
      if (Number(tarea.asignado_id) !== auth.session.id) {
        return {
          success: false,
          error: 'No tienes permiso para cambiar el estatus de tareas asignadas a otros usuarios',
        };
      }
    }

    await pool.query('UPDATE tareas SET status = ? WHERE id = ?', [status, id]);
    revalidatePath('/dashboard/tareas');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteTarea(id: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canDelete) {
      return { success: false, error: 'No tienes permiso para eliminar tareas' };
    }

    await pool.query('DELETE FROM tareas WHERE id = ?', [id]);
    revalidatePath('/dashboard/tareas');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
