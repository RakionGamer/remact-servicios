export type FlujoTipoMovimiento = 'INGRESO' | 'EGRESO';

export const FLUJO_BANCOS_DEFAULT = ['SANTANDER', 'EFECTIVO'] as const;

export const FLUJO_MOVIMIENTOS: {
  value: FlujoTipoMovimiento;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: 'INGRESO',
    label: 'Ingreso',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'EGRESO',
    label: 'Egreso',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
];

export interface FlujoMovimiento {
  id: number;
  banco: string;
  monto: number;
  movimiento: FlujoTipoMovimiento;
  detalle: string;
  fecha: string;
  destacado: boolean;
  numero_movimiento?: string | null;
  numero_documento?: string | null;
  sucursal?: string | null;
  saldo_cartola?: number | null;
  creado_por: number | null;
  created_at?: string;
}
