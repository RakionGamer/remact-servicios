export type NominaTipo = 'SEMANAL' | 'MENSUAL' | 'CONTRATO';
export type NominaModoMensual = 'FIJO' | 'POR_DIA';
export type NominaEstado = 'BORRADOR' | 'CERRADA' | 'PAGADA';

export interface NominaRecord {
  id: number;
  titulo: string;
  tipo: NominaTipo;
  modo_mensual: NominaModoMensual;
  fecha_inicio: string;
  fecha_fin: string;
  estado: NominaEstado;
  notas: string | null;
  creado_por: number | null;
  created_at?: string;
  total_trabajadores?: number;
  total_pagados?: number;
  monto_total?: number;
}

export interface NominaAsistenciaRecord {
  id: number;
  nomina_detalle_id: number;
  fecha: string;
  asistio: boolean;
  horas_extras: number;
  monto_horas_extras: number;
  adicional: number;
  nota: string | null;
}

export interface NominaPagoRecord {
  id: number;
  nomina_detalle_id: number;
  monto: number;
  fecha_pago: string;
  banco: string;
  nota: string | null;
  flujo_movimiento_id: number | null;
  created_at?: string;
}

export interface NominaDetalleRecord {
  id: number;
  nomina_id: number;
  personal_id: number;
  personal_nombre: string;
  personal_telefono: string | null;
  sueldo_diario_snapshot: number;
  sueldo_mensual_snapshot: number;
  cuenta_pagar_snapshot: string | null;
  dias_trabajados: number;
  subtotal_sueldo: number;
  total_horas_extras_qty: number;
  total_horas_extras_monto: number;
  total_adicional: number;
  monto_contrato: number;
  total_pagar: number;
  monto_pagado: number;
  pagado: boolean;
  fecha_pago: string | null;
  banco_pago: string | null;
  flujo_movimiento_id: number | null;
  asistencias: NominaAsistenciaRecord[];
  pagos: NominaPagoRecord[];
}

export function enumerateDateRange(startIso: string, endIso: string): string[] {
  if (!startIso || !endIso) return [];
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return [];

  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }

  const dates: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 62) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

export const NOMINA_ESTADOS: Record<NominaEstado, { label: string; badgeClass: string }> = {
  BORRADOR: {
    label: 'Abierta',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  CERRADA: {
    label: 'Cerrada',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  PAGADA: {
    label: 'Pagada',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};
