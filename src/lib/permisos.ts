export type UserRole = 'ADMIN' | 'SUPERVISOR' | 'VENDEDOR' | 'EMPLEADO';

export interface UserPermissions {
  inicio: { ver: boolean; ver_finanzas: boolean };
  clientes: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  proveedores: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  servicios: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  insumos: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  presupuestos: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean; aprobar: boolean };
  proyectos: {
    ver: boolean;
    crear: boolean;
    editar: boolean;
    eliminar: boolean;
    ver_costos: boolean;
    cambiar_estado_otros: boolean;
  };
  checkout: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  tareas: {
    ver: boolean;
    crear: boolean;
    editar: boolean;
    eliminar: boolean;
    cambiar_estado_otros: boolean;
  };
  flujo: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  informes: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  personal: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  nominas: { ver: boolean; crear: boolean; editar: boolean; eliminar: boolean };
  configuracion: { ver: boolean; editar_empresa: boolean };
}

export type ModuloKey = keyof UserPermissions;

export interface MatrixSpecialAction {
  key: 'ver_finanzas' | 'aprobar' | 'ver_costos' | 'cambiar_estado_otros' | 'editar_empresa';
  label: string;
}

export interface MatrixRowConfig {
  modulo: ModuloKey;
  label: string;
  hasCrear?: boolean;
  hasEditar?: boolean;
  hasEliminar?: boolean;
  especiales?: MatrixSpecialAction[];
}

export const PERMISOS_MATRIZ_CONFIG: MatrixRowConfig[] = [
  {
    modulo: 'inicio',
    label: 'Inicio',
    especiales: [{ key: 'ver_finanzas', label: 'Ver saldos y flujo' }],
  },
  { modulo: 'clientes', label: 'Clientes', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'proveedores', label: 'Proveedores', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'servicios', label: 'Servicios', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'insumos', label: 'Insumos', hasCrear: true, hasEditar: true, hasEliminar: true },
  {
    modulo: 'presupuestos',
    label: 'Presupuestos',
    hasCrear: true,
    hasEditar: true,
    hasEliminar: true,
    especiales: [{ key: 'aprobar', label: 'Aprobar / Rechazar' }],
  },
  {
    modulo: 'proyectos',
    label: 'Proyectos',
    hasCrear: true,
    hasEditar: true,
    hasEliminar: true,
    especiales: [
      { key: 'ver_costos', label: 'Ver costos y facturación' },
      { key: 'cambiar_estado_otros', label: 'Cambiar estatus de otros' },
    ],
  },
  { modulo: 'checkout', label: 'Checkout', hasCrear: true, hasEditar: true, hasEliminar: true },
  {
    modulo: 'tareas',
    label: 'Tareas',
    hasCrear: true,
    hasEditar: true,
    hasEliminar: true,
    especiales: [{ key: 'cambiar_estado_otros', label: 'Cambiar estatus de otros' }],
  },
  { modulo: 'flujo', label: 'Flujo de Caja', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'informes', label: 'Informes', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'personal', label: 'Personal', hasCrear: true, hasEditar: true, hasEliminar: true },
  { modulo: 'nominas', label: 'Nóminas', hasCrear: true, hasEditar: true, hasEliminar: true },
  {
    modulo: 'configuracion',
    label: 'Configuración',
    especiales: [{ key: 'editar_empresa', label: 'Editar datos empresa' }],
  },
];

export const FULL_PERMISSIONS: UserPermissions = {
  inicio: { ver: true, ver_finanzas: true },
  clientes: { ver: true, crear: true, editar: true, eliminar: true },
  proveedores: { ver: true, crear: true, editar: true, eliminar: true },
  servicios: { ver: true, crear: true, editar: true, eliminar: true },
  insumos: { ver: true, crear: true, editar: true, eliminar: true },
  presupuestos: { ver: true, crear: true, editar: true, eliminar: true, aprobar: true },
  proyectos: {
    ver: true,
    crear: true,
    editar: true,
    eliminar: true,
    ver_costos: true,
    cambiar_estado_otros: true,
  },
  checkout: { ver: true, crear: true, editar: true, eliminar: true },
  tareas: { ver: true, crear: true, editar: true, eliminar: true, cambiar_estado_otros: true },
  flujo: { ver: true, crear: true, editar: true, eliminar: true },
  informes: { ver: true, crear: true, editar: true, eliminar: true },
  personal: { ver: true, crear: true, editar: true, eliminar: true },
  nominas: { ver: true, crear: true, editar: true, eliminar: true },
  configuracion: { ver: true, editar_empresa: true },
};

export function getDefaultPermissionsForRole(rol: string): UserPermissions {
  const normalizedRol = String(rol || 'EMPLEADO').trim().toUpperCase();
  switch (normalizedRol) {
    case 'ADMIN':
      return structuredClone(FULL_PERMISSIONS);
    case 'SUPERVISOR':
      return {
        inicio: { ver: true, ver_finanzas: true },
        clientes: { ver: true, crear: true, editar: true, eliminar: true },
        proveedores: { ver: true, crear: true, editar: true, eliminar: false },
        servicios: { ver: true, crear: true, editar: true, eliminar: true },
        insumos: { ver: true, crear: true, editar: true, eliminar: false },
        presupuestos: { ver: true, crear: true, editar: true, eliminar: true, aprobar: true },
        proyectos: {
          ver: true,
          crear: true,
          editar: true,
          eliminar: true,
          ver_costos: true,
          cambiar_estado_otros: true,
        },
        checkout: { ver: true, crear: true, editar: true, eliminar: true },
        tareas: { ver: true, crear: true, editar: true, eliminar: true, cambiar_estado_otros: true },
        flujo: { ver: true, crear: true, editar: true, eliminar: false },
        informes: { ver: true, crear: true, editar: true, eliminar: true },
        personal: { ver: true, crear: true, editar: true, eliminar: false },
        nominas: { ver: true, crear: true, editar: true, eliminar: false },
        configuracion: { ver: true, editar_empresa: false },
      };
    case 'VENDEDOR':
      return {
        inicio: { ver: true, ver_finanzas: false },
        clientes: { ver: true, crear: true, editar: true, eliminar: false },
        proveedores: { ver: true, crear: true, editar: true, eliminar: false },
        servicios: { ver: false, crear: false, editar: false, eliminar: false },
        insumos: { ver: true, crear: true, editar: true, eliminar: false },
        presupuestos: { ver: true, crear: true, editar: true, eliminar: true, aprobar: false },
        proyectos: {
          ver: true,
          crear: true,
          editar: true,
          eliminar: false,
          ver_costos: false,
          cambiar_estado_otros: true,
        },
        checkout: { ver: true, crear: true, editar: true, eliminar: false },
        tareas: { ver: true, crear: true, editar: true, eliminar: false, cambiar_estado_otros: true },
        flujo: { ver: false, crear: false, editar: false, eliminar: false },
        informes: { ver: true, crear: true, editar: true, eliminar: false },
        personal: { ver: false, crear: false, editar: false, eliminar: false },
        nominas: { ver: false, crear: false, editar: false, eliminar: false },
        configuracion: { ver: true, editar_empresa: false },
      };
    case 'EMPLEADO':
    default:
      return {
        inicio: { ver: true, ver_finanzas: false },
        clientes: { ver: false, crear: false, editar: false, eliminar: false },
        proveedores: { ver: false, crear: false, editar: false, eliminar: false },
        servicios: { ver: false, crear: false, editar: false, eliminar: false },
        insumos: { ver: false, crear: false, editar: false, eliminar: false },
        presupuestos: { ver: false, crear: false, editar: false, eliminar: false, aprobar: false },
        proyectos: {
          ver: true,
          crear: false,
          editar: false,
          eliminar: false,
          ver_costos: false,
          cambiar_estado_otros: false,
        },
        checkout: { ver: false, crear: false, editar: false, eliminar: false },
        tareas: {
          ver: true,
          crear: false,
          editar: false,
          eliminar: false,
          cambiar_estado_otros: false,
        },
        flujo: { ver: false, crear: false, editar: false, eliminar: false },
        informes: { ver: false, crear: false, editar: false, eliminar: false },
        personal: { ver: false, crear: false, editar: false, eliminar: false },
        nominas: { ver: false, crear: false, editar: false, eliminar: false },
        configuracion: { ver: true, editar_empresa: false },
      };
  }
}

export function resolvePermissions(rol: string, rawPermisos?: unknown): UserPermissions {
  const normalizedRol = String(rol || 'EMPLEADO').trim().toUpperCase();
  if (normalizedRol === 'ADMIN') {
    return structuredClone(FULL_PERMISSIONS);
  }

  const base = getDefaultPermissionsForRole(normalizedRol);
  if (!rawPermisos) return base;

  let parsed: any = rawPermisos;
  if (parsed instanceof Uint8Array) {
    try {
      parsed = JSON.parse(new TextDecoder().decode(parsed));
    } catch {
      return base;
    }
  } else if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return base;
    }
  }

  if (!parsed || typeof parsed !== 'object') return base;

  const resolved = structuredClone(base);
  for (const mod of Object.keys(resolved) as ModuloKey[]) {
    const incomingMod = parsed[mod];
    if (incomingMod && typeof incomingMod === 'object') {
      const targetMod = resolved[mod] as Record<string, boolean>;
      for (const actionKey of Object.keys(targetMod)) {
        if (typeof incomingMod[actionKey] === 'boolean') {
          targetMod[actionKey] = incomingMod[actionKey];
        }
      }
    }
  }

  return resolved;
}

export function hasPermission(
  permisos: UserPermissions,
  modulo: ModuloKey,
  accion: string
): boolean {
  const mod = permisos[modulo] as Record<string, boolean> | undefined;
  if (!mod) return false;
  return Boolean(mod[accion]);
}

export function getRoleMeta(rol: string): { label: string; badgeClass: string } {
  switch (rol) {
    case 'ADMIN':
      return {
        label: 'Administrador',
        badgeClass: 'bg-zinc-900 text-white',
      };
    case 'SUPERVISOR':
      return {
        label: 'Supervisor',
        badgeClass: 'bg-violet-600 text-white',
      };
    case 'VENDEDOR':
      return {
        label: 'Vendedor',
        badgeClass: 'bg-blue-600 text-white',
      };
    case 'EMPLEADO':
      return {
        label: 'Empleado',
        badgeClass: 'bg-emerald-600 text-white',
      };
    default:
      return {
        label: rol || 'Usuario',
        badgeClass: 'bg-zinc-500 text-white',
      };
  }
}
