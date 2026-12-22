export type CheckoutStatus = 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADO' | 'CANCELADO';

export const CHECKOUT_STATUSES: {
  value: CheckoutStatus;
  label: string;
  dotColor: string;
}[] = [
  { value: 'PENDIENTE', label: 'Pendiente', dotColor: 'bg-zinc-400' },
  { value: 'EN_CURSO', label: 'En curso', dotColor: 'bg-blue-500' },
  { value: 'COMPLETADO', label: 'Completado', dotColor: 'bg-emerald-500' },
  { value: 'CANCELADO', label: 'Cancelado', dotColor: 'bg-rose-500' },
];

export interface CheckoutVisita {
  id: number;
  cliente_id: number | null;
  cliente_nombre: string;
  direccion: string;
  telefono_contacto: string | null;
  persona_asignada_id: number | null;
  persona_asignada_nombre: string | null;
  fecha: string;
  status: CheckoutStatus;
  candado: boolean;
  precio: number;
  pagado: boolean;
  banco_pago: string | null;
  flujo_movimiento_id: number | null;
  notas: string | null;
  created_at?: string;
}
