'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import { CheckoutStatus, CheckoutVisita } from '@/types/checkout';
import { toInputDate } from '@/types/proyectos';

const VALID_STATUSES: CheckoutStatus[] = ['PENDIENTE', 'EN_CURSO', 'COMPLETADO', 'CANCELADO'];
const VALID_BANCOS = ['SANTANDER', 'EFECTIVO'];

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
    };
  }
  return {
    authenticated: auth.isAdmin || auth.permisos.checkout.ver,
    session: auth,
    isAdmin: auth.isAdmin,
    canCreate: auth.isAdmin || auth.permisos.checkout.crear,
    canEdit: auth.isAdmin || auth.permisos.checkout.editar,
    canDelete: auth.isAdmin || auth.permisos.checkout.eliminar,
  };
}

function revalidateCheckoutAndFlujo() {
  revalidatePath('/dashboard/checkout');
  revalidatePath('/dashboard/flujo');
  revalidatePath('/dashboard');
}

async function syncCheckoutFlujo(params: {
  visitaId: number;
  clienteNombre: string;
  direccion: string;
  fecha: string;
  precio: number;
  pagado: boolean;
  bancoPago: string | null;
  existingFlujoId: number | null;
  userId: number | null;
}) {
  const {
    visitaId,
    clienteNombre,
    direccion,
    fecha,
    precio,
    pagado,
    bancoPago,
    existingFlujoId,
    userId,
  } = params;

  const shouldHaveFlujo =
    pagado && precio > 0 && Boolean(bancoPago && VALID_BANCOS.includes(bancoPago));

  if (shouldHaveFlujo && bancoPago) {
    const detalle = `Checkout #${visitaId} - ${clienteNombre} (${direccion})`.slice(0, 500);

    if (existingFlujoId) {
      const [existingRows] = await pool.query(
        'SELECT id FROM flujo_movimientos WHERE id = ?',
        [existingFlujoId]
      );
      if ((existingRows as any[]).length > 0) {
        await pool.query(
          `UPDATE flujo_movimientos
           SET banco = ?, monto = ?, movimiento = 'INGRESO', detalle = ?, fecha = ?
           WHERE id = ?`,
          [bancoPago, precio, detalle, fecha, existingFlujoId]
        );
        return existingFlujoId;
      }
    }

    const [insRes] = await pool.query(
      `INSERT INTO flujo_movimientos (
        banco, monto, movimiento, detalle, fecha, destacado, creado_por
      ) VALUES (?, ?, 'INGRESO', ?, ?, 0, ?)`,
      [bancoPago, precio, detalle, fecha, userId]
    );
    const newFlujoId = Number((insRes as any).insertId);
    await pool.query(
      'UPDATE checkout_visitas SET flujo_movimiento_id = ? WHERE id = ?',
      [newFlujoId, visitaId]
    );
    return newFlujoId;
  }

  if (existingFlujoId) {
    await pool.query('UPDATE checkout_visitas SET flujo_movimiento_id = NULL WHERE id = ?', [
      visitaId,
    ]);
    await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [existingFlujoId]);
  }
  return null;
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
      precio: Number(r.precio || 0),
      pagado: Boolean(r.pagado),
      banco_pago: r.banco_pago ? String(r.banco_pago).toUpperCase() : null,
      flujo_movimiento_id: r.flujo_movimiento_id ? Number(r.flujo_movimiento_id) : null,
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
  precio?: number;
  pagado?: boolean;
  banco_pago?: string | null;
  notas?: string | null;
}) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session || !auth.canCreate) {
      return { success: false, error: 'No tienes permisos para crear visitas' };
    }

    const clienteNombre = (data.cliente_nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    const fecha = (data.fecha || '').trim();
    const precio = Math.max(0, Number(data.precio || 0));
    const pagado = Boolean(data.pagado);
    const bancoPago = data.banco_pago ? data.banco_pago.trim().toUpperCase() : null;

    if (!clienteNombre) return { success: false, error: 'El cliente es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };
    if (pagado && precio <= 0) {
      return { success: false, error: 'Para marcar como pagado, el precio debe ser mayor a 0' };
    }
    if (pagado && (!bancoPago || !VALID_BANCOS.includes(bancoPago))) {
      return { success: false, error: 'Selecciona la cuenta donde ingresa el pago (Santander o Efectivo)' };
    }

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
    const userId = Number(auth.session.id) || null;

    const [result] = await pool.query(
      `INSERT INTO checkout_visitas (
        cliente_id, cliente_nombre, direccion, telefono_contacto,
        persona_asignada_id, persona_asignada_nombre,
        fecha, status, candado, precio, pagado, banco_pago, notas, creado_por
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        precio,
        pagado ? 1 : 0,
        pagado ? bancoPago : null,
        data.notas?.trim() || null,
        userId,
      ]
    );

    const insertId = Number((result as any).insertId);

    await syncCheckoutFlujo({
      visitaId: insertId,
      clienteNombre: resolvedClienteNombre,
      direccion,
      fecha,
      precio,
      pagado,
      bancoPago: pagado ? bancoPago : null,
      existingFlujoId: null,
      userId,
    });

    revalidateCheckoutAndFlujo();
    return { success: true, insertId };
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
    precio?: number;
    pagado?: boolean;
    banco_pago?: string | null;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para editar visitas' };
    }

    const clienteNombre = (data.cliente_nombre || '').trim();
    const direccion = (data.direccion || '').trim();
    const fecha = (data.fecha || '').trim();
    const precio = Math.max(0, Number(data.precio || 0));
    const pagado = Boolean(data.pagado);
    const bancoPago = data.banco_pago ? data.banco_pago.trim().toUpperCase() : null;

    if (!clienteNombre) return { success: false, error: 'El cliente es obligatorio' };
    if (!direccion) return { success: false, error: 'La dirección es obligatoria' };
    if (!fecha) return { success: false, error: 'La fecha es obligatoria' };
    if (pagado && precio <= 0) {
      return { success: false, error: 'Para marcar como pagado, el precio debe ser mayor a 0' };
    }
    if (pagado && (!bancoPago || !VALID_BANCOS.includes(bancoPago))) {
      return { success: false, error: 'Selecciona la cuenta donde ingresa el pago (Santander o Efectivo)' };
    }

    const [currentRows] = await pool.query(
      'SELECT flujo_movimiento_id FROM checkout_visitas WHERE id = ?',
      [id]
    );
    const existingFlujoId =
      (currentRows as any[])[0]?.flujo_movimiento_id
        ? Number((currentRows as any[])[0].flujo_movimiento_id)
        : null;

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
         precio = ?,
         pagado = ?,
         banco_pago = ?,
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
        precio,
        pagado ? 1 : 0,
        pagado ? bancoPago : null,
        data.notas?.trim() || null,
        id,
      ]
    );

    await syncCheckoutFlujo({
      visitaId: id,
      clienteNombre: resolvedClienteNombre,
      direccion,
      fecha,
      precio,
      pagado,
      bancoPago: pagado ? bancoPago : null,
      existingFlujoId,
      userId: Number(auth.session.id) || null,
    });

    revalidateCheckoutAndFlujo();
    return { success: true };
  } catch (error: any) {
    console.error('Error updating checkout visita:', error);
    return { success: false, error: error.message };
  }
}

export async function updateCheckoutPago(
  id: number,
  data: { precio: number; pagado: boolean; banco_pago: string | null }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para editar pagos de visitas' };
    }

    const precio = Math.max(0, Number(data.precio || 0));
    const pagado = Boolean(data.pagado);
    const bancoPago = data.banco_pago ? data.banco_pago.trim().toUpperCase() : null;

    if (pagado && precio <= 0) {
      return { success: false, error: 'El precio debe ser mayor a 0 para marcar como pagado' };
    }
    if (pagado && (!bancoPago || !VALID_BANCOS.includes(bancoPago))) {
      return { success: false, error: 'Selecciona Santander o Efectivo' };
    }

    const [rows] = await pool.query(
      `SELECT cv.cliente_nombre, cv.direccion, cv.fecha, cv.flujo_movimiento_id,
              COALESCE(c.razon_social, cv.cliente_nombre) AS cliente_resuelto
       FROM checkout_visitas cv
       LEFT JOIN clientes c ON cv.cliente_id = c.id
       WHERE cv.id = ?`,
      [id]
    );
    const row = (rows as any[])[0];
    if (!row) return { success: false, error: 'Visita no encontrada' };

    const existingFlujoId = row.flujo_movimiento_id ? Number(row.flujo_movimiento_id) : null;

    await pool.query(
      'UPDATE checkout_visitas SET precio = ?, pagado = ?, banco_pago = ? WHERE id = ?',
      [precio, pagado ? 1 : 0, pagado ? bancoPago : null, id]
    );

    await syncCheckoutFlujo({
      visitaId: id,
      clienteNombre: String(row.cliente_resuelto || row.cliente_nombre || ''),
      direccion: String(row.direccion || ''),
      fecha: toInputDate(row.fecha),
      precio,
      pagado,
      bancoPago: pagado ? bancoPago : null,
      existingFlujoId,
      userId: Number(auth.session.id) || null,
    });

    revalidateCheckoutAndFlujo();
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateCheckoutStatus(id: number, status: CheckoutStatus) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para cambiar el estado de visitas' };
    }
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
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para editar visitas' };
    }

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
    if (!auth.authenticated || !auth.canDelete) {
      return { success: false, error: 'No tienes permisos para eliminar visitas' };
    }

    const [rows] = await pool.query(
      'SELECT flujo_movimiento_id FROM checkout_visitas WHERE id = ?',
      [id]
    );
    const flujoId = (rows as any[])[0]?.flujo_movimiento_id
      ? Number((rows as any[])[0].flujo_movimiento_id)
      : null;

    await pool.query('DELETE FROM checkout_visitas WHERE id = ?', [id]);
    if (flujoId) {
      await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [flujoId]);
    }

    revalidateCheckoutAndFlujo();
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
