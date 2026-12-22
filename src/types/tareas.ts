export type TareaStatus = 'PENDIENTE' | 'EN_CURSO' | 'COMPLETADA' | 'CANCELADA';
export type TareaPrioridad = 'BAJA' | 'MEDIA' | 'ALTA';

export const TAREA_STATUSES: {
  value: TareaStatus;
  label: string;
  dotColor: string;
}[] = [
  { value: 'PENDIENTE', label: 'Pendiente', dotColor: 'bg-zinc-400' },
  { value: 'EN_CURSO', label: 'En curso', dotColor: 'bg-blue-500' },
  { value: 'COMPLETADA', label: 'Completada', dotColor: 'bg-emerald-500' },
  { value: 'CANCELADA', label: 'Cancelada', dotColor: 'bg-rose-500' },
];

export const TAREA_PRIORIDADES: {
  value: TareaPrioridad;
  label: string;
  badgeClass: string;
}[] = [
  { value: 'BAJA', label: 'Baja', badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
  { value: 'MEDIA', label: 'Media', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'ALTA', label: 'Alta', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
];

export interface Tarea {
  id: number;
  titulo: string;
  descripcion: string | null;
  fecha: string;
  fecha_realizacion: string | null;
  status: TareaStatus;
  prioridad: TareaPrioridad;
  asignado_id: number | null;
  asignado_nombre: string | null;
  creado_por: number | null;
  creado_por_nombre: string | null;
  created_at?: string;
}
