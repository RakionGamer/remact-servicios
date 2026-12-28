export type ProyectoEstado =
  | 'COTIZADO'
  | 'EN_PROCESO'
  | 'STAND_BY'
  | 'CULMINADO'
  | 'FACTURADO'
  | 'COBRADO';

export type ProyectoMoneda = 'CLP' | 'UF';

export type ItemCategoria = 'MATERIALES' | 'PERSONAL' | 'PERMISOS' | 'OTROS';

export type FacturaEstadoPago = 'PENDIENTE' | 'EN_ESPERA' | 'PARCIAL' | 'PAGADO';

export const PROYECTO_ESTADOS: ProyectoEstado[] = [
  'COTIZADO',
  'EN_PROCESO',
  'STAND_BY',
  'CULMINADO',
  'FACTURADO',
  'COBRADO',
];

export interface KanbanColumnConfig {
  id: ProyectoEstado;
  label: string;
  dotColor: string;
  headerBg: string;
  badgeClass: string;
  borderAccent: string;
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  {
    id: 'COTIZADO',
    label: 'Cotizado',
    dotColor: 'bg-zinc-500',
    headerBg: 'bg-zinc-100/80',
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-300',
    borderAccent: 'border-t-zinc-400',
  },
  {
    id: 'EN_PROCESO',
    label: 'En proceso',
    dotColor: 'bg-blue-500',
    headerBg: 'bg-blue-50/80',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    borderAccent: 'border-t-blue-500',
  },
  {
    id: 'STAND_BY',
    label: 'Stand by',
    dotColor: 'bg-amber-500',
    headerBg: 'bg-amber-50/80',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    borderAccent: 'border-t-amber-500',
  },
  {
    id: 'CULMINADO',
    label: 'Culminado',
    dotColor: 'bg-purple-500',
    headerBg: 'bg-purple-50/80',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    borderAccent: 'border-t-purple-500',
  },
  {
    id: 'FACTURADO',
    label: 'Facturado',
    dotColor: 'bg-indigo-500',
    headerBg: 'bg-indigo-50/80',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    borderAccent: 'border-t-indigo-500',
  },
  {
    id: 'COBRADO',
    label: 'Cobrado',
    dotColor: 'bg-emerald-500',
    headerBg: 'bg-emerald-50/80',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    borderAccent: 'border-t-emerald-500',
  },
];

export const CATEGORIAS_ITEMS: {
  value: ItemCategoria;
  label: string;
  badgeClass: string;
}[] = [
  { value: 'MATERIALES', label: 'Materiales', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  { value: 'PERSONAL', label: 'Personal', badgeClass: 'bg-violet-50 text-violet-700 border-violet-200' },
  { value: 'PERMISOS', label: 'Permisos', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'OTROS', label: 'Otros', badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
];

export const ESTADOS_PAGO: {
  value: FacturaEstadoPago;
  label: string;
  badgeClass: string;
}[] = [
  { value: 'PENDIENTE', label: 'Pendiente por pago', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'EN_ESPERA', label: 'En espera', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'PARCIAL', label: 'Abono parcial', badgeClass: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'PAGADO', label: 'Pagado', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
];

export interface ProyectoItem {
  id: number;
  proyecto_id: number;
  categoria: ItemCategoria;
  descripcion: string;
  completado: boolean;
  costo: number | null; // null cuando el usuario no es ADMIN
  notas: string | null;
  created_at?: string;
}

export interface ProyectoFactura {
  id: number;
  proyecto_id: number;
  numero_factura: string | null;
  descripcion: string | null;
  fecha_emision: string | null;
  monto_neto: number;
  aplica_iva: boolean;
  iva_monto: number;
  total: number;
  monto_pagado: number;
  estado_pago: FacturaEstadoPago;
  banco_pago: string | null;
  flujo_movimiento_id: number | null;
  notas: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProyectoCard {
  id: number;
  nombre: string;
  estado: ProyectoEstado;
  orden_kanban: number;
  encargado_id: number | null;
  encargado_nombre: string | null;
  presupuesto_id: number | null;
  cliente_id: number | null;
  cliente_nombre: string | null;
  direccion: string | null;
  fecha_solicitud: string | null;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  moneda: ProyectoMoneda;
  valor_uf: number | null;
  monto_neto: number;
  aplica_iva: boolean;
  iva_porcentaje: number;
  iva_monto: number;
  total: number;
  notas: string | null;
  archivado: boolean;
  items_total: number;
  items_completados: number;
  // Campos exclusivos para ADMIN (null cuando VENDEDOR)
  costo_total: number | null;
  facturas_count: number;
  total_facturado: number | null;
  total_pagado: number | null;
  pendiente_pago: number | null;
  numeros_factura: string | null;
}

export interface ProyectoDetalle extends ProyectoCard {
  presupuesto_estado?: string | null;
  presupuesto_motivo?: string | null;
  items: ProyectoItem[];
  facturas: ProyectoFactura[];
}

export interface CobranzaResumenRow {
  id: number;
  proyecto_id: number;
  proyecto_nombre: string;
  proyecto_estado: ProyectoEstado;
  presupuesto_id: number | null;
  cliente_nombre: string | null;
  numero_factura: string | null;
  descripcion: string | null;
  fecha_emision: string | null;
  monto_neto: number;
  aplica_iva: boolean;
  iva_monto: number;
  total: number;
  monto_pagado: number;
  saldo_pendiente: number;
  estado_pago: FacturaEstadoPago;
  banco_pago: string | null;
  notas: string | null;
}

export function calcularMontosProyecto(
  montoNeto: number,
  aplicaIva: boolean,
  moneda: ProyectoMoneda = 'CLP',
  ivaPorcentaje: number = 19
) {
  const safeNeto = Number.isFinite(montoNeto) && montoNeto >= 0 ? montoNeto : 0;
  const rate = aplicaIva ? ivaPorcentaje / 100 : 0;

  if (moneda === 'UF') {
    const neto = Math.round(safeNeto * 100) / 100;
    const ivaMonto = Math.round(neto * rate * 100) / 100;
    const total = Math.round((neto + ivaMonto) * 100) / 100;
    return { monto_neto: neto, iva_monto: ivaMonto, total };
  }

  const neto = Math.round(safeNeto);
  const ivaMonto = Math.round(neto * rate);
  const total = neto + ivaMonto;
  return { monto_neto: neto, iva_monto: ivaMonto, total };
}

export function calcularRentabilidadProyecto(params: {
  moneda: ProyectoMoneda;
  valor_uf: number | null;
  monto_neto: number;
  costo_total: number;
}) {
  const { moneda, valor_uf, monto_neto, costo_total } = params;

  if (moneda === 'UF') {
    if (!valor_uf || valor_uf <= 0) {
      return {
        ingresoNetoClp: null as number | null,
        costoTotalClp: costo_total,
        gananciaClp: null as number | null,
        margenPorcentaje: null as number | null,
        requiereValorUf: true,
      };
    }
    const ingresoNetoClp = Math.round(monto_neto * valor_uf);
    const gananciaClp = ingresoNetoClp - costo_total;
    const margenPorcentaje =
      ingresoNetoClp > 0 ? Math.round((gananciaClp / ingresoNetoClp) * 1000) / 10 : 0;
    return {
      ingresoNetoClp,
      costoTotalClp: costo_total,
      gananciaClp,
      margenPorcentaje,
      requiereValorUf: false,
    };
  }

  const ingresoNetoClp = monto_neto;
  const gananciaClp = ingresoNetoClp - costo_total;
  const margenPorcentaje =
    ingresoNetoClp > 0 ? Math.round((gananciaClp / ingresoNetoClp) * 1000) / 10 : 0;
  return {
    ingresoNetoClp,
    costoTotalClp: costo_total,
    gananciaClp,
    margenPorcentaje,
    requiereValorUf: false,
  };
}

export function formatCLP(value: number | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatUF(value: number | null | undefined): string {
  const num = Number(value || 0);
  return (
    'UF ' +
    new Intl.NumberFormat('es-CL', {
      style: 'decimal',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num)
  );
}

export function formatMonedaProyecto(
  value: number | null | undefined,
  moneda: ProyectoMoneda
): string {
  return moneda === 'UF' ? formatUF(value) : formatCLP(value);
}

export function toInputDate(dateValue: string | Date | null | undefined): string {
  if (!dateValue) return '';
  if (typeof dateValue === 'string') {
    const match = dateValue.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().substring(0, 10);
}

export function formatDateCL(dateValue: string | Date | null | undefined): string {
  const iso = toInputDate(dateValue);
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function getColumnConfig(estado: ProyectoEstado): KanbanColumnConfig {
  return KANBAN_COLUMNS.find((c) => c.id === estado) || KANBAN_COLUMNS[0];
}
