import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRUT(rut: string) {
  let value = rut.replace(/[^0-9kK]/g, '');
  if (value.length === 0) return '';
  const dv = value.slice(-1).toUpperCase();
  const body = value.slice(0, -1);
  if (body.length === 0) return dv;
  const formatBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatBody}-${dv}`;
}

export function getAssignableUsers<T extends { nombre: string; rol: string }>(
  usuarios: T[]
): T[] {
  return usuarios
    .filter(
      (u) =>
        (u.rol === 'ADMIN' ||
          u.rol === 'SUPERVISOR' ||
          u.rol === 'VENDEDOR' ||
          u.rol === 'EMPLEADO') &&
        !u.nombre.toLowerCase().includes('ricardo valera')
    )
    .sort((a, b) => {
      const aAudomar = a.nombre.toLowerCase().includes('audomar artigas');
      const bAudomar = b.nombre.toLowerCase().includes('audomar artigas');
      if (aAudomar && !bAudomar) return -1;
      if (!aAudomar && bAudomar) return 1;
      return a.nombre.localeCompare(b.nombre, 'es');
    });
}

export function formatCLPInput(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return new Intl.NumberFormat('es-CL', {
    maximumFractionDigits: 0,
  }).format(num);
}

export function parseCLPInput(formatted: string): number {
  const digits = String(formatted || '').replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? num : 0;
}
