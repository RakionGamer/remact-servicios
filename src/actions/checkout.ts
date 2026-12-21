'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/actions/auth';
import { CheckoutStatus, CheckoutVisita } from '@/types/checkout';
import { toInputDate } from '@/types/proyectos';

const VALID_STATUSES: CheckoutStatus[] = ['PENDIENTE', 'EN_CURSO', 'COMPLETADO', 'CANCELADO'];

async function getAuthContext() {
  const session = await getSession();
  if (!session) {
    return { authenticated: false as const, session: null, isAdmin: false };
  }
  const rol = String(session.rol || '');
  return {
    authenticated: rol === 'ADMIN' || rol === 'VENDEDOR',
    session,
    isAdmin: rol === 'ADMIN',
  };
}

export async function getCheckoutVisitas() {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado', data: [] as CheckoutVisita[] };
    }

    const [rows] = await pool.query(`
      SELECT
        cv.*,
        COALESCE(c.razon_social, cv.cliente_nombre) AS cliente_nombre_resuelto,
        COALESCE(u.nombre, cv.persona_asignada_nombre) AS persona_asignada_resuelta
      FROM checkout_visitas cv
      LEFT JOIN clientes c ON cv.cliente_id = c.id
      LEFT JOIN usuarios u ON cv.persona_asignada_id = u.id
      ORDER BY cv.fecha DESC, cv.id DESC
    `);

    const data: CheckoutVisita[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      cliente_id: r.cliente_id ? Number(r.cliente_id) : null,
      cliente_nombre: String(r.cliente_nombre_resuelto || ''),
      direccion: String(r.direccion || ''),
      telefono_contacto: r.telefono_contacto || null,
      persona_asignada_id: r.persona_asignada_id ? Number(r.persona_asignada_id) : null,
      persona_asignada_nombre: r.persona_asignada_resuelta || null,
      fecha: toInputDate(r.fecha),
      status: (VALID_STATUSES.includes(r.status) ? r.status : 'PENDIENTE') as CheckoutStatus,
      candado: Boolean(r.candado),
      notas: r.notas || null,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching checkout visitas:', error);
    return { success: false, error: error.message, data: [] as CheckoutVisita[] };
  }
}

export async function createCheckoutVisita(data: {
  cliente_id?: number | null;
  cliente_nombre: string;
  direccion: string;
  telefono_contacto?: string | null;
  persona_asignada_id?: number | null;
  persona_asignada_nombre?: string | null;
  fecha: string;
  status?: CheckoutStatus;
  candado?: boolean;
  notas?: string | null;
}) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session) {
      return { success: false, error: 'No autorizado' };
    }

    const clienteNombre = (data.cliente_nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    const fecha = (data.fecha || '').trim();

    if (!clienteNombre) return { success: false, error: 'El cliente es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    let resolvedClienteNombre = clienteNombre;
    if (data.cliente_id) {
      const [cRows] = await pool.query('SELECT razon_social FROM clientes WHERE id = ?', [
        data.cliente_id,
      ]);
      if ((cRows as any[]).length > 0) {
        resolvedClienteNombre = (cRows as any[])[0].razon_social;
      }
    }

    let resolvedPersonaNombre = data.persona_asignada_nombre?.trim() || null;
    if (data.persona_asignada_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.persona_asignada_id,
      ]);
      if ((uRows as any[]).length > 0) {
        resolvedPersonaNombre = (uRows as any[])[0].nombre;
      }
    }

    const status: CheckoutStatus =
      data.status && VALID_STATUSES.includes(data.status) ? data.status : 'PENDIENTE';

    const [result] = await pool.query(
      `INSERT INTO checkout_visitas (
        cliente_id, cliente_nombre, direccion, telefono_contacto,
        persona_asignada_id, persona_asignada_nombre,
        fecha, status, candado, notas, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.cliente_id || null,
        resolvedClienteNombre,
        direccion,
        data.telefono_contacto?.trim() || null,
        data.persona_asignada_id || null,
        resolvedPersonaNombre,
        fecha,
        status,
        data.candado ? 1 : 0,
        data.notas?.trim() || null,
        Number(auth.session.id) || null,
      ]
    );

    revalidatePath('/dashboard/checkout');
    return { success: true, insertId: Number((result as any).insertId) };
  } catch (error: any) {
    console.error('Error creating checkout visita:', error);
    return { success: false, error: error.message };
  }
}

export async function updateCheckoutVisita(
  id: number,
  data: {
    cliente_id?: number | null;
    cliente_nombre: string;
    direccion: string;
    telefono_contacto?: string | null;
    persona_asignada_id?: number | null;
    persona_asignada_nombre?: string | null;
    fecha: string;
    status?: CheckoutStatus;
    candado?: boolean;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado' };
    }

    const clienteNombre = (data.cliente_nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    const fecha = (data.fecha || '').trim();

    if (!clienteNombre) return { success: false, error: 'El cliente es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };

    let resolvedClienteNombre = clienteNombre;
    if (data.cliente_id) {
      const [cRows] = await pool.query('SELECT razon_social FROM clientes WHERE id = ?', [
        data.cliente_id,
      ]);
      if ((cRows as any[]).length > 0) {
        resolvedClienteNombre = (cRows as any[])[0].razon_social;
      }
    }

    let resolvedPersonaNombre = data.persona_asignada_nombre?.trim() || null;
    if (data.persona_asignada_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.persona_asignada_id,
      ]);
      if ((uRows as any[]).length > 0) {
        resolvedPersonaNombre = (uRows as any[])[0].nombre;
      }
    }

    const status: CheckoutStatus =
      data.status && VALID_STATUSES.includes(data.status) ? data.status : 'PENDIENTE';

    await pool.query(
      `UPDATE checkout_visitas
       SET
         cliente_id = ?,
         cliente_nombre = ?,
         direccion = ?,
         telefono_contacto = ?,
         persona_asignada_id = ?,
         persona_asignada_nombre = ?,
         fecha = ?,
         status = ?,
         candado = ?,
         notas = ?
       WHERE id = ?`,
      [
        data.cliente_id || null,
        resolvedClienteNombre,
        direccion,
        data.telefono_contacto?.trim() || null,
        data.persona_asignada_id || null,
        resolvedPersonaNombre,
        fecha,
        status,
        data.candado ? 1 : 0,
        data.notas?.trim() || null,
        id,
      ]
    );

    revalidatePath('/dashboard/checkout');
    return { success: true };
  } catch (error: any) {
    console.error('Error updating checkout visita:', error);
    return { success: false, error: error.message };
  }
}

export async function updateCheckoutStatus(id: number, status: CheckoutStatus) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) return { success: false, error: 'No autorizado' };
    if (!VALID_STATUSES.includes(status)) return { success: false, error: 'Estado inválido' };

    await pool.query('UPDATE checkout_visitas SET status = ? WHERE id = ?', [status, id]);
    revalidatePath('/dashboard/checkout');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleCheckoutCandado(id: number, candado: boolean) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) return { success: false, error: 'No autorizado' };

    await pool.query('UPDATE checkout_visitas SET candado = ? WHERE id = ?', [
      candado ? 1 : 0,
      id,
    ]);
    revalidatePath('/dashboard/checkout');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCheckoutVisita(id: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin) {
      return { success: false, error: 'Solo administradores pueden eliminar visitas' };
    }

    await pool.query('DELETE FROM checkout_visitas WHERE id = ?', [id]);
    revalidatePath('/dashboard/checkout');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
