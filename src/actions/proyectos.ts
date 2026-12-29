'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getCurrentUserAuth } from '@/actions/auth';
import {
  ProyectoEstado,
  ProyectoMoneda,
  ItemCategoria,
  FacturaEstadoPago,
  PROYECTO_ESTADOS,
  calcularMontosProyecto,
  toInputDate,
  ProyectoCard,
  ProyectoDetalle,
  ProyectoItem,
  ProyectoFactura,
  CobranzaResumenRow,
} from '@/types/proyectos';

const VALID_CATEGORIAS: ItemCategoria[] = ['MATERIALES', 'PERSONAL', 'PERMISOS', 'OTROS'];
const VALID_ESTADOS_PAGO: FacturaEstadoPago[] = ['PENDIENTE', 'EN_ESPERA', 'PARCIAL', 'PAGADO'];
const VALID_BANCOS = ['SANTANDER', 'EFECTIVO'];

let facturaColumnsChecked = false;

async function ensureFacturaBancoColumns() {
  if (facturaColumnsChecked) return;
  const [cols] = await pool.query(`SHOW COLUMNS FROM proyecto_facturas LIKE 'banco_pago'`);
  if ((cols as any[]).length === 0) {
    try {
      await pool.query(
        'ALTER TABLE proyecto_facturas ADD COLUMN banco_pago VARCHAR(100) NULL AFTER estado_pago'
      );
    } catch (err: any) {
      if (err?.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  }
  const [flujoCols] = await pool.query(
    `SHOW COLUMNS FROM proyecto_facturas LIKE 'flujo_movimiento_id'`
  );
  if ((flujoCols as any[]).length === 0) {
    try {
      await pool.query(
        'ALTER TABLE proyecto_facturas ADD COLUMN flujo_movimiento_id INT NULL AFTER banco_pago'
      );
    } catch (err: any) {
      if (err?.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  }
  facturaColumnsChecked = true;
}

function revalidateFacturacionPaths(proyectoId?: number) {
  revalidatePath('/dashboard/proyectos');
  if (proyectoId) revalidatePath(`/dashboard/proyectos/${proyectoId}`);
  revalidatePath('/dashboard/flujo');
  revalidatePath('/dashboard');
}

async function syncFacturaFlujo(params: {
  facturaId: number;
  proyectoId: number;
  numeroFactura: string | null;
  descripcion: string | null;
  fecha: string;
  montoPagado: number;
  estadoPago: FacturaEstadoPago;
  bancoPago: string | null;
  registrarEnFlujo: boolean;
  existingFlujoId: number | null;
  userId: number | null;
}) {
  const {
    facturaId,
    proyectoId,
    numeroFactura,
    descripcion,
    fecha,
    montoPagado,
    estadoPago,
    bancoPago,
    registrarEnFlujo,
    existingFlujoId,
    userId,
  } = params;

  const hasPayment = montoPagado > 0 && (estadoPago === 'PARCIAL' || estadoPago === 'PAGADO');
  const shouldHaveFlujo =
    registrarEnFlujo && hasPayment && Boolean(bancoPago && VALID_BANCOS.includes(bancoPago));

  if (shouldHaveFlujo && bancoPago) {
    const [pRows] = await pool.query(
      `SELECT p.nombre, COALESCE(c.razon_social, p.cliente_nombre) AS cliente_nombre
       FROM proyectos p
       LEFT JOIN clientes c ON p.cliente_id = c.id
       WHERE p.id = ?
       LIMIT 1`,
      [proyectoId]
    );
    const pRow = (pRows as any[])[0];
    const proyectoNombre = pRow?.nombre ? String(pRow.nombre) : `Proyecto #${proyectoId}`;
    const clienteNombre = pRow?.cliente_nombre ? String(pRow.cliente_nombre) : '';
    const facturaLabel = numeroFactura ? `Factura ${numeroFactura}` : `Cobro #${facturaId}`;
    const proyectoLabel = clienteNombre ? `${proyectoNombre} (${clienteNombre})` : proyectoNombre;
    const detalle = `${facturaLabel} - ${proyectoLabel}${descripcion ? ` · ${descripcion}` : ''}`.slice(
      0,
      500
    );

    if (existingFlujoId) {
      const [existingRows] = await pool.query(
        'SELECT id FROM flujo_movimientos WHERE id = ? LIMIT 1',
        [existingFlujoId]
      );
      if ((existingRows as any[]).length > 0) {
        await pool.query(
          `UPDATE flujo_movimientos
           SET banco = ?, monto = ?, movimiento = 'INGRESO', detalle = ?, fecha = ?
           WHERE id = ?`,
          [bancoPago, montoPagado, detalle, fecha, existingFlujoId]
        );
        return existingFlujoId;
      }
    }

    const [insRes] = await pool.query(
      `INSERT INTO flujo_movimientos (
        banco, monto, movimiento, detalle, fecha, destacado, creado_por
      ) VALUES (?, ?, 'INGRESO', ?, ?, 0, ?)`,
      [bancoPago, montoPagado, detalle, fecha, userId]
    );
    const newFlujoId = Number((insRes as any).insertId);
    await pool.query('UPDATE proyecto_facturas SET flujo_movimiento_id = ? WHERE id = ?', [
      newFlujoId,
      facturaId,
    ]);
    return newFlujoId;
  }

  if (existingFlujoId) {
    await pool.query('UPDATE proyecto_facturas SET flujo_movimiento_id = NULL WHERE id = ?', [
      facturaId,
    ]);
    await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [existingFlujoId]);
  }
  return null;
}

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
    authenticated: auth.isAdmin || auth.permisos.proyectos.ver,
    session: auth,
    isAdmin: auth.isAdmin || auth.permisos.proyectos.ver_costos,
    canCreate: auth.isAdmin || auth.permisos.proyectos.crear,
    canEdit: auth.isAdmin || auth.permisos.proyectos.editar,
    canDelete: auth.isAdmin || auth.permisos.proyectos.eliminar,
    canChangeOthersStatus: auth.isAdmin || auth.permisos.proyectos.cambiar_estado_otros,
  };
}

function serializeDate(val: any): string | null {
  const s = toInputDate(val);
  return s || null;
}

function deriveEstadoPago(
  total: number,
  montoPagado: number,
  requestedEstado?: FacturaEstadoPago
): FacturaEstadoPago {
  if (total > 0 && montoPagado >= total) return 'PAGADO';
  if (montoPagado > 0 && montoPagado < total) return 'PARCIAL';
  if (requestedEstado === 'EN_ESPERA') return 'EN_ESPERA';
  if (requestedEstado === 'PAGADO' && total === 0) return 'PAGADO';
  return 'PENDIENTE';
}

export async function getProyectosKanban(options?: { incluirArchivados?: boolean }) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado', data: [] as ProyectoCard[] };
    }

    const incluirArchivados = Boolean(options?.incluirArchivados);
    const whereClause = incluirArchivados ? '1=1' : 'p.archivado = 0';

    if (auth.isAdmin) {
      const [rows] = await pool.query(`
        SELECT
          p.*,
          COALESCE(c.razon_social, p.cliente_nombre) AS cliente_nombre_resuelto,
          COALESCE(u.nombre, p.encargado_nombre) AS encargado_nombre_resuelto,
          COALESCE(items_agg.items_total, 0) AS items_total,
          COALESCE(items_agg.items_completados, 0) AS items_completados,
          COALESCE(items_agg.costo_total, 0) AS costo_total,
          COALESCE(fact_agg.facturas_count, 0) AS facturas_count,
          COALESCE(fact_agg.total_facturado, 0) AS total_facturado,
          COALESCE(fact_agg.total_pagado, 0) AS total_pagado,
          COALESCE(fact_agg.pendiente_pago, 0) AS pendiente_pago,
          fact_agg.numeros_factura AS numeros_factura
        FROM proyectos p
        LEFT JOIN clientes c ON p.cliente_id = c.id
        LEFT JOIN usuarios u ON p.encargado_id = u.id
        LEFT JOIN (
          SELECT
            proyecto_id,
            COUNT(*) AS items_total,
            SUM(CASE WHEN completado = 1 THEN 1 ELSE 0 END) AS items_completados,
            COALESCE(SUM(costo), 0) AS costo_total
          FROM proyecto_items
          GROUP BY proyecto_id
        ) items_agg ON items_agg.proyecto_id = p.id
        LEFT JOIN (
          SELECT
            proyecto_id,
            COUNT(*) AS facturas_count,
            COALESCE(SUM(total), 0) AS total_facturado,
            COALESCE(SUM(CASE WHEN estado_pago = 'PAGADO' THEN GREATEST(total, monto_pagado) ELSE monto_pagado END), 0) AS total_pagado,
            COALESCE(SUM(CASE WHEN estado_pago != 'PAGADO' THEN GREATEST(total - monto_pagado, 0) ELSE 0 END), 0) AS pendiente_pago,
            GROUP_CONCAT(NULLIF(TRIM(numero_factura), '') ORDER BY id ASC SEPARATOR ', ') AS numeros_factura
          FROM proyecto_facturas
          GROUP BY proyecto_id
        ) fact_agg ON fact_agg.proyecto_id = p.id
        WHERE ${whereClause}
        ORDER BY p.orden_kanban ASC, p.id DESC
      `);

      const data: ProyectoCard[] = (rows as any[]).map((r) => ({
        id: Number(r.id),
        nombre: String(r.nombre || ''),
        estado: r.estado as ProyectoEstado,
        orden_kanban: Number(r.orden_kanban || 0),
        encargado_id: r.encargado_id ? Number(r.encargado_id) : null,
        encargado_nombre: r.encargado_nombre_resuelto || null,
        presupuesto_id: r.presupuesto_id ? Number(r.presupuesto_id) : null,
        cliente_id: r.cliente_id ? Number(r.cliente_id) : null,
        cliente_nombre: r.cliente_nombre_resuelto || null,
        direccion: r.direccion || null,
        fecha_solicitud: serializeDate(r.fecha_solicitud),
        fecha_inicio: serializeDate(r.fecha_inicio),
        fecha_fin: serializeDate(r.fecha_fin),
        moneda: (r.moneda === 'UF' ? 'UF' : 'CLP') as ProyectoMoneda,
        valor_uf: r.valor_uf !== null && r.valor_uf !== undefined ? Number(r.valor_uf) : null,
        monto_neto: Number(r.monto_neto || 0),
        aplica_iva: Boolean(r.aplica_iva),
        iva_porcentaje: Number(r.iva_porcentaje ?? 19),
        iva_monto: Number(r.iva_monto || 0),
        total: Number(r.total || 0),
        notas: r.notas || null,
        archivado: Boolean(r.archivado),
        items_total: Number(r.items_total || 0),
        items_completados: Number(r.items_completados || 0),
        costo_total: Number(r.costo_total || 0),
        facturas_count: Number(r.facturas_count || 0),
        total_facturado: Number(r.total_facturado || 0),
        total_pagado: Number(r.total_pagado || 0),
        pendiente_pago: Number(r.pendiente_pago || 0),
        numeros_factura: r.numeros_factura || null,
      }));

      return { success: true, data };
    }

    // Rol VENDEDOR: nunca exponer costos, ganancias ni facturación/cobranza
    const [rows] = await pool.query(`
      SELECT
        p.id,
        p.nombre,
        p.estado,
        p.orden_kanban,
        p.encargado_id,
        p.encargado_nombre,
        p.presupuesto_id,
        p.cliente_id,
        p.cliente_nombre,
        p.direccion,
        p.fecha_solicitud,
        p.fecha_inicio,
        p.fecha_fin,
        p.moneda,
        p.valor_uf,
        p.monto_neto,
        p.aplica_iva,
        p.iva_porcentaje,
        p.iva_monto,
        p.total,
        p.notas,
        p.archivado,
        COALESCE(c.razon_social, p.cliente_nombre) AS cliente_nombre_resuelto,
        COALESCE(u.nombre, p.encargado_nombre) AS encargado_nombre_resuelto,
        COALESCE(items_agg.items_total, 0) AS items_total,
        COALESCE(items_agg.items_completados, 0) AS items_completados
      FROM proyectos p
      LEFT JOIN clientes c ON p.cliente_id = c.id
      LEFT JOIN usuarios u ON p.encargado_id = u.id
      LEFT JOIN (
        SELECT
          proyecto_id,
          COUNT(*) AS items_total,
          SUM(CASE WHEN completado = 1 THEN 1 ELSE 0 END) AS items_completados
        FROM proyecto_items
        GROUP BY proyecto_id
      ) items_agg ON items_agg.proyecto_id = p.id
      WHERE ${whereClause}
      ORDER BY p.orden_kanban ASC, p.id DESC
    `);

    const data: ProyectoCard[] = (rows as any[]).map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre || ''),
      estado: r.estado as ProyectoEstado,
      orden_kanban: Number(r.orden_kanban || 0),
      encargado_id: r.encargado_id ? Number(r.encargado_id) : null,
      encargado_nombre: r.encargado_nombre_resuelto || null,
      presupuesto_id: r.presupuesto_id ? Number(r.presupuesto_id) : null,
      cliente_id: r.cliente_id ? Number(r.cliente_id) : null,
      cliente_nombre: r.cliente_nombre_resuelto || null,
      direccion: r.direccion || null,
      fecha_solicitud: serializeDate(r.fecha_solicitud),
      fecha_inicio: serializeDate(r.fecha_inicio),
      fecha_fin: serializeDate(r.fecha_fin),
      moneda: (r.moneda === 'UF' ? 'UF' : 'CLP') as ProyectoMoneda,
      valor_uf: r.valor_uf !== null && r.valor_uf !== undefined ? Number(r.valor_uf) : null,
      monto_neto: Number(r.monto_neto || 0),
      aplica_iva: Boolean(r.aplica_iva),
      iva_porcentaje: Number(r.iva_porcentaje ?? 19),
      iva_monto: Number(r.iva_monto || 0),
      total: Number(r.total || 0),
      notas: r.notas || null,
      archivado: Boolean(r.archivado),
      items_total: Number(r.items_total || 0),
      items_completados: Number(r.items_completados || 0),
      costo_total: null,
      facturas_count: 0,
      total_facturado: null,
      total_pagado: null,
      pendiente_pago: null,
      numeros_factura: null,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching proyectos kanban:', error);
    return { success: false, error: error.message, data: [] as ProyectoCard[] };
  }
}

export async function getProyectoById(id: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado' };
    }

    const [rows] = await pool.query(
      `
      SELECT
        p.*,
        COALESCE(c.razon_social, p.cliente_nombre) AS cliente_nombre_resuelto,
        COALESCE(u.nombre, p.encargado_nombre) AS encargado_nombre_resuelto,
        pr.estado AS presupuesto_estado,
        pr.motivo_servicio AS presupuesto_motivo
      FROM proyectos p
      LEFT JOIN clientes c ON p.cliente_id = c.id
      LEFT JOIN usuarios u ON p.encargado_id = u.id
      LEFT JOIN presupuestos pr ON p.presupuesto_id = pr.id
      WHERE p.id = ?
      LIMIT 1
      `,
      [id]
    );

    const list = rows as any[];
    if (list.length === 0) {
      return { success: false, error: 'Proyecto no encontrado' };
    }

    const r = list[0];

    const [itemRows] = await pool.query(
      auth.isAdmin
        ? `SELECT id, proyecto_id, categoria, descripcion, completado, costo, notas, created_at
           FROM proyecto_items
           WHERE proyecto_id = ?
           ORDER BY completado ASC, id ASC`
        : `SELECT id, proyecto_id, categoria, descripcion, completado, notas, created_at
           FROM proyecto_items
           WHERE proyecto_id = ?
           ORDER BY completado ASC, id ASC`,
      [id]
    );

    const items: ProyectoItem[] = (itemRows as any[]).map((it) => ({
      id: Number(it.id),
      proyecto_id: Number(it.proyecto_id),
      categoria: it.categoria as ItemCategoria,
      descripcion: String(it.descripcion || ''),
      completado: Boolean(it.completado),
      costo: auth.isAdmin ? Number(it.costo || 0) : null,
      notas: it.notas || null,
      created_at: it.created_at ? new Date(it.created_at).toISOString() : undefined,
    }));

    let facturas: ProyectoFactura[] = [];
    if (auth.isAdmin) {
      await ensureFacturaBancoColumns();
      const [facturaRows] = await pool.query(
        `SELECT *
         FROM proyecto_facturas
         WHERE proyecto_id = ?
         ORDER BY COALESCE(fecha_emision, DATE(created_at)) ASC, id ASC`,
        [id]
      );

      facturas = (facturaRows as any[]).map((f) => ({
        id: Number(f.id),
        proyecto_id: Number(f.proyecto_id),
        numero_factura: f.numero_factura || null,
        descripcion: f.descripcion || null,
        fecha_emision: serializeDate(f.fecha_emision),
        monto_neto: Number(f.monto_neto || 0),
        aplica_iva: Boolean(f.aplica_iva),
        iva_monto: Number(f.iva_monto || 0),
        total: Number(f.total || 0),
        monto_pagado: Number(f.monto_pagado || 0),
        estado_pago: f.estado_pago as FacturaEstadoPago,
        banco_pago: f.banco_pago ? String(f.banco_pago).toUpperCase() : null,
        flujo_movimiento_id: f.flujo_movimiento_id ? Number(f.flujo_movimiento_id) : null,
        notas: f.notas || null,
        created_at: f.created_at ? new Date(f.created_at).toISOString() : undefined,
        updated_at: f.updated_at ? new Date(f.updated_at).toISOString() : undefined,
      }));
    }

    const costoTotal = auth.isAdmin
      ? items.reduce((acc, it) => acc + Number(it.costo || 0), 0)
      : null;

    const totalFacturado = auth.isAdmin
      ? facturas.reduce((acc, f) => acc + Number(f.total || 0), 0)
      : null;
    const totalPagado = auth.isAdmin
      ? facturas.reduce(
          (acc, f) =>
            acc +
            (f.estado_pago === 'PAGADO'
              ? Math.max(Number(f.total || 0), Number(f.monto_pagado || 0))
              : Number(f.monto_pagado || 0)),
          0
        )
      : null;
    const pendientePago = auth.isAdmin
      ? facturas.reduce(
          (acc, f) =>
            acc + (f.estado_pago !== 'PAGADO' ? Math.max(f.total - f.monto_pagado, 0) : 0),
          0
        )
      : null;

    const data: ProyectoDetalle = {
      id: Number(r.id),
      nombre: String(r.nombre || ''),
      estado: r.estado as ProyectoEstado,
      orden_kanban: Number(r.orden_kanban || 0),
      encargado_id: r.encargado_id ? Number(r.encargado_id) : null,
      encargado_nombre: r.encargado_nombre_resuelto || null,
      presupuesto_id: r.presupuesto_id ? Number(r.presupuesto_id) : null,
      presupuesto_estado: r.presupuesto_estado || null,
      presupuesto_motivo: r.presupuesto_motivo || null,
      cliente_id: r.cliente_id ? Number(r.cliente_id) : null,
      cliente_nombre: r.cliente_nombre_resuelto || null,
      direccion: r.direccion || null,
      fecha_solicitud: serializeDate(r.fecha_solicitud),
      fecha_inicio: serializeDate(r.fecha_inicio),
      fecha_fin: serializeDate(r.fecha_fin),
      moneda: (r.moneda === 'UF' ? 'UF' : 'CLP') as ProyectoMoneda,
      valor_uf: r.valor_uf !== null && r.valor_uf !== undefined ? Number(r.valor_uf) : null,
      monto_neto: Number(r.monto_neto || 0),
      aplica_iva: Boolean(r.aplica_iva),
      iva_porcentaje: Number(r.iva_porcentaje ?? 19),
      iva_monto: Number(r.iva_monto || 0),
      total: Number(r.total || 0),
      notas: r.notas || null,
      archivado: Boolean(r.archivado),
      items_total: items.length,
      items_completados: items.filter((it) => it.completado).length,
      costo_total: costoTotal,
      facturas_count: facturas.length,
      total_facturado: totalFacturado,
      total_pagado: totalPagado,
      pendiente_pago: pendientePago,
      numeros_factura: auth.isAdmin
        ? facturas
            .map((f) => f.numero_factura?.trim())
            .filter(Boolean)
            .join(', ') || null
        : null,
      items,
      facturas,
    };

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching proyecto by id:', error);
    return { success: false, error: error.message };
  }
}

export async function getPresupuestoPrefillData(presupuestoId: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated) {
      return { success: false, error: 'No autorizado' };
    }

    const [rows] = await pool.query(
      `
      SELECT
        p.id,
        p.cliente_id,
        COALESCE(p.cliente_razon_social, c.razon_social) AS cliente_nombre,
        COALESCE(
          p.direccion_historica,
          (SELECT direccion FROM direcciones_cliente dc WHERE dc.cliente_id = p.cliente_id ORDER BY es_principal DESC LIMIT 1)
        ) AS direccion,
        p.fecha_emision,
        p.motivo_servicio,
        p.tipo_documento,
        p.subtotal,
        p.descuento_porcentaje,
        p.descuento_valor,
        p.impuesto_total,
        p.total
      FROM presupuestos p
      LEFT JOIN clientes c ON p.cliente_id = c.id
      WHERE p.id = ?
      LIMIT 1
      `,
      [presupuestoId]
    );

    const list = rows as any[];
    if (list.length === 0) {
      return { success: false, error: 'Cotización no encontrada' };
    }

    const p = list[0];
    const [detalles] = await pool.query(
      `
      SELECT pd.total_linea, COALESCE(pd.servicio_unidad_medida, s.unidad_medida) AS unidad_medida
      FROM presupuestos_detalle pd
      LEFT JOIN servicios s ON pd.servicio_id = s.id
      WHERE pd.presupuestos_id = ?
      `,
      [presupuestoId]
    );

    const detList = detalles as any[];
    const hasUF = detList.some((d) => d.unidad_medida === 'UF');
    const moneda: ProyectoMoneda = hasUF ? 'UF' : 'CLP';
    const aplicaIva = p.tipo_documento === 'FACTURA';

    let montoNeto = Number(p.subtotal || 0);
    if (hasUF && detList.length > 0) {
      const sub1 = detList.reduce((acc, d) => acc + Number(d.total_linea || 0), 0);
      const desc = sub1 * (Number(p.descuento_porcentaje || 0) / 100);
      montoNeto = Math.round((sub1 - desc) * 100) / 100;
    }

    const montos = calcularMontosProyecto(montoNeto, aplicaIva, moneda, 19);

    return {
      success: true,
      data: {
        presupuesto_id: Number(p.id),
        cliente_id: p.cliente_id ? Number(p.cliente_id) : null,
        cliente_nombre: p.cliente_nombre || '',
        direccion: p.direccion || '',
        fecha_solicitud: serializeDate(p.fecha_emision),
        nombre: p.motivo_servicio || `Proyecto Cotización #${p.id}`,
        moneda,
        aplica_iva: aplicaIva,
        monto_neto: montos.monto_neto,
        iva_monto: montos.iva_monto,
        total: montos.total,
      },
    };
  } catch (error: any) {
    console.error('Error getting presupuesto prefill:', error);
    return { success: false, error: error.message };
  }
}

export async function createProyecto(data: {
  nombre: string;
  estado?: ProyectoEstado;
  encargado_id?: number | null;
  encargado_nombre?: string | null;
  presupuesto_id?: number | null;
  cliente_id?: number | null;
  cliente_nombre?: string | null;
  direccion?: string | null;
  fecha_solicitud?: string | null;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  moneda?: ProyectoMoneda;
  valor_uf?: number | null;
  monto_neto?: number;
  aplica_iva?: boolean;
  notas?: string | null;
}) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session || !auth.canCreate) {
      return { success: false, error: 'No tienes permisos para crear proyectos' };
    }

    const nombre = (data.nombre || '').trim();
    if (!nombre) {
      return { success: false, error: 'El nombre del proyecto es obligatorio' };
    }

    const estado: ProyectoEstado =
      data.estado && PROYECTO_ESTADOS.includes(data.estado) ? data.estado : 'COTIZADO';
    const moneda: ProyectoMoneda = data.moneda === 'UF' ? 'UF' : 'CLP';
    const aplicaIva = data.aplica_iva !== undefined ? Boolean(data.aplica_iva) : true;
    const valorUf =
      moneda === 'UF' && data.valor_uf && Number(data.valor_uf) > 0
        ? Number(data.valor_uf)
        : null;

    const { monto_neto, iva_monto, total } = calcularMontosProyecto(
      Number(data.monto_neto || 0),
      aplicaIva,
      moneda,
      19
    );

    let clienteNombre = data.cliente_nombre?.trim() || null;
    if (data.cliente_id) {
      const [cRows] = await pool.query('SELECT razon_social FROM clientes WHERE id = ?', [
        data.cliente_id,
      ]);
      if ((cRows as any[]).length > 0) {
        clienteNombre = (cRows as any[])[0].razon_social;
      }
    }

    let encargadoNombre = data.encargado_nombre?.trim() || null;
    if (data.encargado_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.encargado_id,
      ]);
      if ((uRows as any[]).length > 0) {
        encargadoNombre = (uRows as any[])[0].nombre;
      }
    }

    const [result] = await pool.query(
      `
      INSERT INTO proyectos (
        nombre, estado, orden_kanban,
        encargado_id, encargado_nombre,
        presupuesto_id, cliente_id, cliente_nombre, direccion,
        fecha_solicitud, fecha_inicio, fecha_fin,
        moneda, valor_uf, monto_neto, aplica_iva, iva_porcentaje, iva_monto, total,
        notas, creado_por
      )
      VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 19.00, ?, ?, ?, ?)
      `,
      [
        nombre,
        estado,
        data.encargado_id || null,
        encargadoNombre,
        data.presupuesto_id || null,
        data.cliente_id || null,
        clienteNombre,
        data.direccion?.trim() || null,
        data.fecha_solicitud || null,
        data.fecha_inicio || null,
        data.fecha_fin || null,
        moneda,
        valorUf,
        monto_neto,
        aplicaIva ? 1 : 0,
        iva_monto,
        total,
        data.notas?.trim() || null,
        Number(auth.session.id) || null,
      ]
    );

    const insertId = Number((result as any).insertId);
    revalidatePath('/dashboard/proyectos');
    revalidatePath('/dashboard/presupuestos');
    if (data.presupuesto_id) {
      revalidatePath(`/dashboard/presupuestos/${data.presupuesto_id}`);
    }
    return { success: true, insertId };
  } catch (error: any) {
    console.error('Error creating proyecto:', error);
    return { success: false, error: error.message };
  }
}

export async function updateProyecto(
  id: number,
  data: {
    nombre: string;
    estado?: ProyectoEstado;
    encargado_id?: number | null;
    encargado_nombre?: string | null;
    presupuesto_id?: number | null;
    cliente_id?: number | null;
    cliente_nombre?: string | null;
    direccion?: string | null;
    fecha_solicitud?: string | null;
    fecha_inicio?: string | null;
    fecha_fin?: string | null;
    moneda?: ProyectoMoneda;
    valor_uf?: number | null;
    monto_neto?: number;
    aplica_iva?: boolean;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para editar proyectos' };
    }

    const nombre = (data.nombre || '').trim();
    if (!nombre) {
      return { success: false, error: 'El nombre del proyecto es obligatorio' };
    }

    const estado: ProyectoEstado =
      data.estado && PROYECTO_ESTADOS.includes(data.estado) ? data.estado : 'COTIZADO';
    const moneda: ProyectoMoneda = data.moneda === 'UF' ? 'UF' : 'CLP';
    const aplicaIva = data.aplica_iva !== undefined ? Boolean(data.aplica_iva) : true;
    const valorUf =
      moneda === 'UF' && data.valor_uf && Number(data.valor_uf) > 0
        ? Number(data.valor_uf)
        : null;

    const { monto_neto, iva_monto, total } = calcularMontosProyecto(
      Number(data.monto_neto || 0),
      aplicaIva,
      moneda,
      19
    );

    let clienteNombre = data.cliente_nombre?.trim() || null;
    if (data.cliente_id) {
      const [cRows] = await pool.query('SELECT razon_social FROM clientes WHERE id = ?', [
        data.cliente_id,
      ]);
      if ((cRows as any[]).length > 0) {
        clienteNombre = (cRows as any[])[0].razon_social;
      }
    }

    let encargadoNombre = data.encargado_nombre?.trim() || null;
    if (data.encargado_id) {
      const [uRows] = await pool.query('SELECT nombre FROM usuarios WHERE id = ?', [
        data.encargado_id,
      ]);
      if ((uRows as any[]).length > 0) {
        encargadoNombre = (uRows as any[])[0].nombre;
      }
    }

    await pool.query(
      `
      UPDATE proyectos
      SET
        nombre = ?,
        estado = ?,
        encargado_id = ?,
        encargado_nombre = ?,
        presupuesto_id = ?,
        cliente_id = ?,
        cliente_nombre = ?,
        direccion = ?,
        fecha_solicitud = ?,
        fecha_inicio = ?,
        fecha_fin = ?,
        moneda = ?,
        valor_uf = ?,
        monto_neto = ?,
        aplica_iva = ?,
        iva_monto = ?,
        total = ?,
        notas = ?
      WHERE id = ?
      `,
      [
        nombre,
        estado,
        data.encargado_id || null,
        encargadoNombre,
        data.presupuesto_id || null,
        data.cliente_id || null,
        clienteNombre,
        data.direccion?.trim() || null,
        data.fecha_solicitud || null,
        data.fecha_inicio || null,
        data.fecha_fin || null,
        moneda,
        valorUf,
        monto_neto,
        aplicaIva ? 1 : 0,
        iva_monto,
        total,
        data.notas?.trim() || null,
        id,
      ]
    );

    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${id}`);
    revalidatePath('/dashboard/presupuestos');
    if (data.presupuesto_id) {
      revalidatePath(`/dashboard/presupuestos/${data.presupuesto_id}`);
    }
    return { success: true };
  } catch (error: any) {
    console.error('Error updating proyecto:', error);
    return { success: false, error: error.message };
  }
}

export async function updateProyectoEstado(
  id: number,
  nuevoEstado: ProyectoEstado,
  nuevoOrden?: number
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session) {
      return { success: false, error: 'No autorizado' };
    }

    if (!PROYECTO_ESTADOS.includes(nuevoEstado)) {
      return { success: false, error: 'Estado inválido' };
    }

    if (!auth.canChangeOthersStatus) {
      const [rows] = await pool.query('SELECT encargado_id FROM proyectos WHERE id = ? LIMIT 1', [id]);
      const proy = (rows as any[])[0];
      if (!proy) return { success: false, error: 'Proyecto no encontrado' };
      if (Number(proy.encargado_id) !== auth.session.id) {
        return {
          success: false,
          error: 'No tienes permiso para cambiar el estatus de proyectos asignados a otros usuarios',
        };
      }
    }

    if (typeof nuevoOrden === 'number') {
      await pool.query('UPDATE proyectos SET estado = ?, orden_kanban = ? WHERE id = ?', [
        nuevoEstado,
        nuevoOrden,
        id,
      ]);
    } else {
      await pool.query('UPDATE proyectos SET estado = ? WHERE id = ?', [nuevoEstado, id]);
    }

    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${id}`);
    return { success: true };
  } catch (error: any) {
    console.error('Error updating proyecto estado:', error);
    return { success: false, error: error.message };
  }
}

export async function reorderProyectosKanban(
  updates: { id: number; estado: ProyectoEstado; orden_kanban: number }[]
) {
  const connection = await pool.getConnection();
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.session) {
      return { success: false, error: 'No autorizado' };
    }

    if (!Array.isArray(updates) || updates.length === 0) {
      return { success: true };
    }

    if (!auth.canChangeOthersStatus) {
      const ids = updates.map((u) => Number(u.id)).filter(Boolean);
      if (ids.length > 0) {
        const [rows] = await connection.query(
          `SELECT id, estado, encargado_id FROM proyectos WHERE id IN (${ids.map(() => '?').join(',')})`,
          ids
        );
        const byId = new Map<number, { estado: string; encargado_id: number | null }>();
        for (const r of rows as any[]) {
          byId.set(Number(r.id), {
            estado: String(r.estado),
            encargado_id: r.encargado_id ? Number(r.encargado_id) : null,
          });
        }
        for (const item of updates) {
          const existing = byId.get(Number(item.id));
          if (existing && existing.estado !== item.estado && existing.encargado_id !== auth.session.id) {
            return {
              success: false,
              error: 'No tienes permiso para cambiar el estatus de proyectos asignados a otros usuarios',
            };
          }
        }
      }
    }

    await connection.beginTransaction();

    for (const item of updates) {
      if (!PROYECTO_ESTADOS.includes(item.estado)) continue;
      await connection.query(
        'UPDATE proyectos SET estado = ?, orden_kanban = ? WHERE id = ?',
        [item.estado, Math.max(0, Math.floor(Number(item.orden_kanban) || 0)), item.id]
      );
    }

    await connection.commit();
    revalidatePath('/dashboard/proyectos');
    return { success: true };
  } catch (error: any) {
    await connection.rollback();
    console.error('Error reordering proyectos kanban:', error);
    return { success: false, error: error.message };
  } finally {
    connection.release();
  }
}

export async function toggleArchivarProyecto(id: number, archivado: boolean) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para archivar proyectos' };
    }

    await pool.query('UPDATE proyectos SET archivado = ? WHERE id = ?', [archivado ? 1 : 0, id]);
    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${id}`);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteProyecto(id: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canDelete) {
      return { success: false, error: 'No tienes permisos para eliminar proyectos' };
    }

    await ensureFacturaBancoColumns();
    const [flujoRows] = await pool.query(
      'SELECT flujo_movimiento_id FROM proyecto_facturas WHERE proyecto_id = ? AND flujo_movimiento_id IS NOT NULL',
      [id]
    );
    const flujoIds = (flujoRows as any[])
      .map((r) => Number(r.flujo_movimiento_id))
      .filter((n) => Number.isFinite(n) && n > 0);

    await pool.query('DELETE FROM proyectos WHERE id = ?', [id]);
    if (flujoIds.length > 0) {
      await pool.query('DELETE FROM flujo_movimientos WHERE id IN (?)', [flujoIds]);
    }
    revalidateFacturacionPaths();
    revalidatePath('/dashboard/presupuestos');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ==========================================
// REQUERIMIENTOS Y COSTOS (proyecto_items)
// ==========================================

export async function createProyectoItem(
  proyectoId: number,
  data: {
    categoria: ItemCategoria;
    descripcion: string;
    costo?: number;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para agregar requerimientos' };
    }

    const descripcion = (data.descripcion || '').trim();
    if (!descripcion) {
      return { success: false, error: 'La descripción es obligatoria' };
    }

    const categoria: ItemCategoria = VALID_CATEGORIAS.includes(data.categoria)
      ? data.categoria
      : 'MATERIALES';

    // Solo ADMIN puede establecer costo; VENDEDOR siempre guarda 0
    const costo = auth.isAdmin ? Math.max(0, Number(data.costo || 0)) : 0;

    const [result] = await pool.query(
      `INSERT INTO proyecto_items (proyecto_id, categoria, descripcion, completado, costo, notas)
       VALUES (?, ?, ?, 0, ?, ?)`,
      [proyectoId, categoria, descripcion, costo, data.notas?.trim() || null]
    );

    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${proyectoId}`);
    return { success: true, insertId: Number((result as any).insertId) };
  } catch (error: any) {
    console.error('Error creating proyecto item:', error);
    return { success: false, error: error.message };
  }
}

export async function updateProyectoItem(
  itemId: number,
  proyectoId: number,
  data: {
    categoria?: ItemCategoria;
    descripcion?: string;
    completado?: boolean;
    costo?: number;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para editar requerimientos' };
    }

    const fields: string[] = [];
    const params: any[] = [];

    if (data.categoria && VALID_CATEGORIAS.includes(data.categoria)) {
      fields.push('categoria = ?');
      params.push(data.categoria);
    }
    if (data.descripcion !== undefined) {
      const desc = data.descripcion.trim();
      if (!desc) return { success: false, error: 'La descripción no puede quedar vacía' };
      fields.push('descripcion = ?');
      params.push(desc);
    }
    if (data.completado !== undefined) {
      fields.push('completado = ?');
      params.push(data.completado ? 1 : 0);
    }
    if (data.notas !== undefined) {
      fields.push('notas = ?');
      params.push(data.notas?.trim() || null);
    }
    if (data.costo !== undefined) {
      if (!auth.isAdmin) {
        return { success: false, error: 'Solo administradores pueden modificar costos' };
      }
      fields.push('costo = ?');
      params.push(Math.max(0, Number(data.costo || 0)));
    }

    if (fields.length === 0) {
      return { success: true };
    }

    params.push(itemId, proyectoId);
    await pool.query(
      `UPDATE proyecto_items SET ${fields.join(', ')} WHERE id = ? AND proyecto_id = ?`,
      params
    );

    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${proyectoId}`);
    return { success: true };
  } catch (error: any) {
    console.error('Error updating proyecto item:', error);
    return { success: false, error: error.message };
  }
}

export async function toggleProyectoItemCompletado(
  itemId: number,
  proyectoId: number,
  completado: boolean
) {
  return updateProyectoItem(itemId, proyectoId, { completado });
}

export async function deleteProyectoItem(itemId: number, proyectoId: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.canEdit) {
      return { success: false, error: 'No tienes permisos para eliminar requerimientos' };
    }

    await pool.query('DELETE FROM proyecto_items WHERE id = ? AND proyecto_id = ?', [
      itemId,
      proyectoId,
    ]);

    revalidatePath('/dashboard/proyectos');
    revalidatePath(`/dashboard/proyectos/${proyectoId}`);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ==========================================
// FACTURACIÓN Y COBRANZA (proyecto_facturas - SOLO ADMIN)
// ==========================================

export async function createProyectoFactura(
  proyectoId: number,
  data: {
    numero_factura?: string | null;
    descripcion?: string | null;
    fecha_emision?: string | null;
    monto_neto: number;
    aplica_iva?: boolean;
    monto_pagado?: number;
    estado_pago?: FacturaEstadoPago;
    banco_pago?: string | null;
    fecha_pago?: string | null;
    registrar_en_flujo?: boolean;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin || !auth.session) {
      return { success: false, error: 'Solo administradores pueden gestionar facturación' };
    }

    await ensureFacturaBancoColumns();

    const aplicaIva = data.aplica_iva !== undefined ? Boolean(data.aplica_iva) : true;
    const { monto_neto, iva_monto, total } = calcularMontosProyecto(
      Number(data.monto_neto || 0),
      aplicaIva,
      'CLP',
      19
    );

    let montoPagado = Math.max(0, Math.round(Number(data.monto_pagado || 0)));
    const requestedEstado =
      data.estado_pago && VALID_ESTADOS_PAGO.includes(data.estado_pago)
        ? data.estado_pago
        : undefined;
    if (requestedEstado === 'PENDIENTE' || requestedEstado === 'EN_ESPERA') {
      montoPagado = 0;
    } else if (requestedEstado === 'PARCIAL' && montoPagado <= 0) {
      return {
        success: false,
        error: 'Para marcar como Abono parcial, ingresa el monto abonado mayor a $0',
      };
    } else if (requestedEstado === 'PAGADO' && total > 0 && montoPagado < total) {
      montoPagado = total;
    }
    const estadoPago = requestedEstado ?? deriveEstadoPago(total, montoPagado);

    const normalizedBanco = data.banco_pago ? data.banco_pago.trim().toUpperCase() : null;
    const hasPayment = montoPagado > 0 && (estadoPago === 'PARCIAL' || estadoPago === 'PAGADO');
    if (hasPayment && (!normalizedBanco || !VALID_BANCOS.includes(normalizedBanco))) {
      return {
        success: false,
        error: 'Selecciona a dónde ingresó el pago (Santander o Efectivo)',
      };
    }
    const finalBancoPago = hasPayment ? normalizedBanco : null;
    const numeroFactura = data.numero_factura?.trim() || null;
    const descripcion = data.descripcion?.trim() || null;
    const fechaEmision = data.fecha_emision || null;
    const fechaFlujo =
      (data.fecha_pago || '').trim() ||
      fechaEmision ||
      new Date().toISOString().substring(0, 10);

    const [result] = await pool.query(
      `
      INSERT INTO proyecto_facturas (
        proyecto_id, numero_factura, descripcion, fecha_emision,
        monto_neto, aplica_iva, iva_monto, total, monto_pagado, estado_pago, banco_pago, notas
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        proyectoId,
        numeroFactura,
        descripcion,
        fechaEmision,
        monto_neto,
        aplicaIva ? 1 : 0,
        iva_monto,
        total,
        montoPagado,
        estadoPago,
        finalBancoPago,
        data.notas?.trim() || null,
      ]
    );

    const insertId = Number((result as any).insertId);

    await syncFacturaFlujo({
      facturaId: insertId,
      proyectoId,
      numeroFactura,
      descripcion,
      fecha: fechaFlujo,
      montoPagado,
      estadoPago,
      bancoPago: finalBancoPago,
      registrarEnFlujo: Boolean(data.registrar_en_flujo),
      existingFlujoId: null,
      userId: Number(auth.session.id) || null,
    });

    revalidateFacturacionPaths(proyectoId);
    return { success: true, insertId };
  } catch (error: any) {
    console.error('Error creating proyecto factura:', error);
    return { success: false, error: error.message };
  }
}

export async function updateProyectoFactura(
  facturaId: number,
  proyectoId: number,
  data: {
    numero_factura?: string | null;
    descripcion?: string | null;
    fecha_emision?: string | null;
    monto_neto: number;
    aplica_iva?: boolean;
    monto_pagado?: number;
    estado_pago?: FacturaEstadoPago;
    banco_pago?: string | null;
    fecha_pago?: string | null;
    registrar_en_flujo?: boolean;
    notas?: string | null;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin || !auth.session) {
      return { success: false, error: 'Solo administradores pueden gestionar facturación' };
    }

    await ensureFacturaBancoColumns();

    const [currentRows] = await pool.query(
      'SELECT flujo_movimiento_id FROM proyecto_facturas WHERE id = ? AND proyecto_id = ? LIMIT 1',
      [facturaId, proyectoId]
    );
    const existingFlujoId = (currentRows as any[])[0]?.flujo_movimiento_id
      ? Number((currentRows as any[])[0].flujo_movimiento_id)
      : null;

    const aplicaIva = data.aplica_iva !== undefined ? Boolean(data.aplica_iva) : true;
    const { monto_neto, iva_monto, total } = calcularMontosProyecto(
      Number(data.monto_neto || 0),
      aplicaIva,
      'CLP',
      19
    );

    let montoPagado = Math.max(0, Math.round(Number(data.monto_pagado || 0)));
    const requestedEstado =
      data.estado_pago && VALID_ESTADOS_PAGO.includes(data.estado_pago)
        ? data.estado_pago
        : undefined;
    if (requestedEstado === 'PENDIENTE' || requestedEstado === 'EN_ESPERA') {
      montoPagado = 0;
    } else if (requestedEstado === 'PARCIAL' && montoPagado <= 0) {
      return {
        success: false,
        error: 'Para marcar como Abono parcial, ingresa el monto abonado mayor a $0',
      };
    } else if (requestedEstado === 'PAGADO' && total > 0 && montoPagado < total) {
      montoPagado = total;
    }
    const estadoPago = requestedEstado ?? deriveEstadoPago(total, montoPagado);

    const normalizedBanco = data.banco_pago ? data.banco_pago.trim().toUpperCase() : null;
    const hasPayment = montoPagado > 0 && (estadoPago === 'PARCIAL' || estadoPago === 'PAGADO');
    if (hasPayment && (!normalizedBanco || !VALID_BANCOS.includes(normalizedBanco))) {
      return {
        success: false,
        error: 'Selecciona a dónde ingresó el pago (Santander o Efectivo)',
      };
    }
    const finalBancoPago = hasPayment ? normalizedBanco : null;
    const numeroFactura = data.numero_factura?.trim() || null;
    const descripcion = data.descripcion?.trim() || null;
    const fechaEmision = data.fecha_emision || null;
    const fechaFlujo =
      (data.fecha_pago || '').trim() ||
      fechaEmision ||
      new Date().toISOString().substring(0, 10);

    await pool.query(
      `
      UPDATE proyecto_facturas
      SET
        numero_factura = ?,
        descripcion = ?,
        fecha_emision = ?,
        monto_neto = ?,
        aplica_iva = ?,
        iva_monto = ?,
        total = ?,
        monto_pagado = ?,
        estado_pago = ?,
        banco_pago = ?,
        notas = ?
      WHERE id = ? AND proyecto_id = ?
      `,
      [
        numeroFactura,
        descripcion,
        fechaEmision,
        monto_neto,
        aplicaIva ? 1 : 0,
        iva_monto,
        total,
        montoPagado,
        estadoPago,
        finalBancoPago,
        data.notas?.trim() || null,
        facturaId,
        proyectoId,
      ]
    );

    await syncFacturaFlujo({
      facturaId,
      proyectoId,
      numeroFactura,
      descripcion,
      fecha: fechaFlujo,
      montoPagado,
      estadoPago,
      bancoPago: finalBancoPago,
      registrarEnFlujo:
        data.registrar_en_flujo !== undefined
          ? Boolean(data.registrar_en_flujo)
          : Boolean(existingFlujoId),
      existingFlujoId,
      userId: Number(auth.session.id) || null,
    });

    revalidateFacturacionPaths(proyectoId);
    return { success: true };
  } catch (error: any) {
    console.error('Error updating proyecto factura:', error);
    return { success: false, error: error.message };
  }
}

export async function registrarPagoFactura(
  facturaId: number,
  proyectoId: number,
  montoPagadoTotal: number,
  notas?: string | null,
  options?: {
    banco_pago?: string | null;
    fecha_pago?: string | null;
    registrar_en_flujo?: boolean;
  }
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin || !auth.session) {
      return { success: false, error: 'Solo administradores pueden registrar pagos' };
    }

    await ensureFacturaBancoColumns();

    const [rows] = await pool.query(
      `SELECT numero_factura, descripcion, fecha_emision, total, notas, banco_pago, flujo_movimiento_id
       FROM proyecto_facturas
       WHERE id = ? AND proyecto_id = ?
       LIMIT 1`,
      [facturaId, proyectoId]
    );
    const list = rows as any[];
    if (list.length === 0) {
      return { success: false, error: 'Factura no encontrada' };
    }

    const row = list[0];
    const total = Number(row.total || 0);
    const pagado = Math.max(0, Math.round(Number(montoPagadoTotal || 0)));
    const estadoPago = deriveEstadoPago(total, pagado);
    const finalNotas = notas !== undefined ? notas?.trim() || null : row.notas;

    const requestedBanco =
      options?.banco_pago !== undefined
        ? options.banco_pago
          ? options.banco_pago.trim().toUpperCase()
          : null
        : row.banco_pago
        ? String(row.banco_pago).toUpperCase()
        : null;

    const hasPayment = pagado > 0 && (estadoPago === 'PARCIAL' || estadoPago === 'PAGADO');
    if (hasPayment && (!requestedBanco || !VALID_BANCOS.includes(requestedBanco))) {
      return {
        success: false,
        error: 'Selecciona a dónde ingresó el pago (Santander o Efectivo)',
      };
    }
    const finalBancoPago = hasPayment ? requestedBanco : null;
    const existingFlujoId = row.flujo_movimiento_id ? Number(row.flujo_movimiento_id) : null;
    const fechaFlujo =
      (options?.fecha_pago || '').trim() ||
      serializeDate(row.fecha_emision) ||
      new Date().toISOString().substring(0, 10);

    await pool.query(
      `UPDATE proyecto_facturas
       SET monto_pagado = ?, estado_pago = ?, banco_pago = ?, notas = ?
       WHERE id = ? AND proyecto_id = ?`,
      [pagado, estadoPago, finalBancoPago, finalNotas, facturaId, proyectoId]
    );

    await syncFacturaFlujo({
      facturaId,
      proyectoId,
      numeroFactura: row.numero_factura || null,
      descripcion: row.descripcion || null,
      fecha: fechaFlujo,
      montoPagado: pagado,
      estadoPago,
      bancoPago: finalBancoPago,
      registrarEnFlujo:
        options?.registrar_en_flujo !== undefined
          ? Boolean(options.registrar_en_flujo)
          : Boolean(existingFlujoId),
      existingFlujoId,
      userId: Number(auth.session.id) || null,
    });

    revalidateFacturacionPaths(proyectoId);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteProyectoFactura(facturaId: number, proyectoId: number) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin) {
      return { success: false, error: 'Solo administradores pueden eliminar facturas' };
    }

    await ensureFacturaBancoColumns();

    const [rows] = await pool.query(
      'SELECT flujo_movimiento_id FROM proyecto_facturas WHERE id = ? AND proyecto_id = ? LIMIT 1',
      [facturaId, proyectoId]
    );
    const flujoId = (rows as any[])[0]?.flujo_movimiento_id
      ? Number((rows as any[])[0].flujo_movimiento_id)
      : null;

    await pool.query('DELETE FROM proyecto_facturas WHERE id = ? AND proyecto_id = ?', [
      facturaId,
      proyectoId,
    ]);

    if (flujoId) {
      await pool.query('DELETE FROM flujo_movimientos WHERE id = ?', [flujoId]);
    }

    revalidateFacturacionPaths(proyectoId);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getCobranzaGlobal(
  filtro: 'PENDIENTES' | 'EN_ESPERA' | 'PAGADO' | 'TODAS' = 'TODAS'
) {
  try {
    const auth = await getAuthContext();
    if (!auth.authenticated || !auth.isAdmin) {
      return { success: false, error: 'Solo administradores pueden ver la cobranza', data: [] as CobranzaResumenRow[] };
    }

    await ensureFacturaBancoColumns();

    let where = '1=1';
    if (filtro === 'PENDIENTES') {
      where = `f.estado_pago IN ('PENDIENTE', 'PARCIAL', 'EN_ESPERA')`;
    } else if (filtro === 'EN_ESPERA') {
      where = `f.estado_pago = 'EN_ESPERA'`;
    } else if (filtro === 'PAGADO') {
      where = `f.estado_pago = 'PAGADO'`;
    }

    const [rows] = await pool.query(`
      SELECT
        f.*,
        p.nombre AS proyecto_nombre,
        p.estado AS proyecto_estado,
        p.presupuesto_id,
        COALESCE(c.razon_social, p.cliente_nombre) AS cliente_nombre_resuelto
      FROM proyecto_facturas f
      INNER JOIN proyectos p ON f.proyecto_id = p.id
      LEFT JOIN clientes c ON p.cliente_id = c.id
      WHERE ${where}
      ORDER BY
        CASE f.estado_pago
          WHEN 'PENDIENTE' THEN 1
          WHEN 'PARCIAL' THEN 2
          WHEN 'EN_ESPERA' THEN 3
          ELSE 4
        END ASC,
        COALESCE(f.fecha_emision, DATE(f.created_at)) DESC,
        f.id DESC
    `);

    const data: CobranzaResumenRow[] = (rows as any[]).map((r) => {
      const total = Number(r.total || 0);
      const pagado = Number(r.monto_pagado || 0);
      const saldo = r.estado_pago === 'PAGADO' ? 0 : Math.max(total - pagado, 0);
      return {
        id: Number(r.id),
        proyecto_id: Number(r.proyecto_id),
        proyecto_nombre: String(r.proyecto_nombre || ''),
        proyecto_estado: r.proyecto_estado as ProyectoEstado,
        presupuesto_id: r.presupuesto_id ? Number(r.presupuesto_id) : null,
        cliente_nombre: r.cliente_nombre_resuelto || null,
        numero_factura: r.numero_factura || null,
        descripcion: r.descripcion || null,
        fecha_emision: serializeDate(r.fecha_emision),
        monto_neto: Number(r.monto_neto || 0),
        aplica_iva: Boolean(r.aplica_iva),
        iva_monto: Number(r.iva_monto || 0),
        total,
        monto_pagado: pagado,
        saldo_pendiente: saldo,
        estado_pago: r.estado_pago as FacturaEstadoPago,
        banco_pago: r.banco_pago ? String(r.banco_pago).toUpperCase() : null,
        notas: r.notas || null,
      };
    });

    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching cobranza global:', error);
    return { success: false, error: error.message, data: [] as CobranzaResumenRow[] };
  }
}
