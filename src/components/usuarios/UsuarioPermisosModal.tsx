'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  getDefaultPermissionsForRole,
  getRoleMeta,
  ModuloKey,
  PERMISOS_MATRIZ_CONFIG,
  resolvePermissions,
  UserPermissions,
} from '@/lib/permisos';
import { updateUsuarioPermisos } from '@/actions/usuarios';
import { Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

interface UsuarioPermisosModalProps {
  usuario: {
    id: number;
    nombre: string;
    rol: string;
    permisos?: UserPermissions;
  };
  onSaved?: (id: number, permisos: UserPermissions) => void;
}

export function UsuarioPermisosModal({ usuario, onSaved }: UsuarioPermisosModalProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [permisos, setPermisos] = useState<UserPermissions>(() =>
    resolvePermissions(usuario.rol, usuario.permisos)
  );

  const isAdmin = usuario.rol === 'ADMIN';
  const roleMeta = getRoleMeta(usuario.rol);

  const handleOpen = () => {
    setPermisos(resolvePermissions(usuario.rol, usuario.permisos));
    setOpen(true);
  };

  const togglePermiso = (modulo: ModuloKey, accion: string, value: boolean) => {
    setPermisos((prev) => {
      const nextMod = { ...(prev[modulo] as Record<string, boolean>) };
      nextMod[accion] = value;

      // Si desactiva "ver", desactivar también las acciones dependientes del módulo
      if (accion === 'ver' && !value) {
        for (const k of Object.keys(nextMod)) {
          nextMod[k] = false;
        }
      }
      // Si activa cualquier acción dentro del módulo, asegurar que "ver" quede activo
      if (accion !== 'ver' && value && 'ver' in nextMod) {
        nextMod.ver = true;
      }

      return {
        ...prev,
        [modulo]: nextMod,
      };
    });
  };

  const toggleAllRow = (modulo: ModuloKey, enable: boolean) => {
    setPermisos((prev) => {
      const nextMod = { ...(prev[modulo] as Record<string, boolean>) };
      for (const k of Object.keys(nextMod)) {
        nextMod[k] = enable;
      }
      return {
        ...prev,
        [modulo]: nextMod,
      };
    });
  };

  const isRowAllEnabled = (modulo: ModuloKey) => {
    const mod = permisos[modulo] as Record<string, boolean>;
    return Object.values(mod).every(Boolean);
  };

  const handleResetDefaults = () => {
    setPermisos(getDefaultPermissionsForRole(usuario.rol));
    toast.info(`Permisos restablecidos a la plantilla de ${roleMeta.label}`);
  };

  const handleSave = async () => {
    setSaving(true);
    const res = await updateUsuarioPermisos(usuario.id, permisos);
    if (res.success && res.permisos) {
      toast.success('Matriz de permisos actualizada');
      onSaved?.(usuario.id, res.permisos);
      setOpen(false);
    } else {
      toast.error(res.error || 'No se pudieron guardar los permisos');
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleOpen}
              disabled={isAdmin}
              className="px-2 text-zinc-500 hover:text-violet-700 hover:bg-violet-50 disabled:opacity-40"
            >
              <ShieldCheck className="w-4 h-4" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>
          <p>{isAdmin ? 'Admin tiene acceso total' : 'Matriz de permisos'}</p>
        </TooltipContent>
      </Tooltip>

      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white">
        <DialogHeader className="px-6 py-4 border-b border-zinc-200 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-lg font-semibold flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-violet-600" />
                Matriz de Permisos — {usuario.nombre}
              </DialogTitle>
              <DialogDescription className="text-xs text-zinc-500 mt-1">
                Define exactamente qué módulos y acciones puede ejecutar este usuario. Nunca podrá agregar ni editar usuarios.
              </DialogDescription>
            </div>
            <span className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </span>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto px-6 py-4">
          <div className="border border-zinc-200 rounded-lg overflow-hidden">
            <Table>
              <TableHeader className="bg-zinc-50">
                <TableRow>
                  <TableHead className="w-[160px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Módulo
                  </TableHead>
                  <TableHead className="text-center w-[70px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Ver
                  </TableHead>
                  <TableHead className="text-center w-[70px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Crear
                  </TableHead>
                  <TableHead className="text-center w-[70px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Editar
                  </TableHead>
                  <TableHead className="text-center w-[75px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Eliminar
                  </TableHead>
                  <TableHead className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Permisos Especiales
                  </TableHead>
                  <TableHead className="text-center w-[80px] text-xs font-semibold uppercase tracking-wider text-zinc-600">
                    Todo
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PERMISOS_MATRIZ_CONFIG.map((row) => {
                  const modState = permisos[row.modulo] as Record<string, boolean>;
                  const allRow = isRowAllEnabled(row.modulo);

                  return (
                    <TableRow key={row.modulo} className="hover:bg-zinc-50/60">
                      <TableCell className="font-medium text-sm text-zinc-900">
                        {row.label}
                      </TableCell>

                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(modState.ver)}
                          onChange={(e) => togglePermiso(row.modulo, 'ver', e.target.checked)}
                          className="h-4 w-4 accent-zinc-900 rounded cursor-pointer"
                          aria-label={`${row.label} - Ver`}
                        />
                      </TableCell>

                      <TableCell className="text-center">
                        {row.hasCrear ? (
                          <input
                            type="checkbox"
                            checked={Boolean(modState.crear)}
                            onChange={(e) => togglePermiso(row.modulo, 'crear', e.target.checked)}
                            className="h-4 w-4 accent-zinc-900 rounded cursor-pointer"
                            aria-label={`${row.label} - Crear`}
                          />
                        ) : (
                          <span className="text-zinc-300">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-center">
                        {row.hasEditar ? (
                          <input
                            type="checkbox"
                            checked={Boolean(modState.editar)}
                            onChange={(e) => togglePermiso(row.modulo, 'editar', e.target.checked)}
                            className="h-4 w-4 accent-zinc-900 rounded cursor-pointer"
                            aria-label={`${row.label} - Editar`}
                          />
                        ) : (
                          <span className="text-zinc-300">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-center">
                        {row.hasEliminar ? (
                          <input
                            type="checkbox"
                            checked={Boolean(modState.eliminar)}
                            onChange={(e) => togglePermiso(row.modulo, 'eliminar', e.target.checked)}
                            className="h-4 w-4 accent-zinc-900 rounded cursor-pointer"
                            aria-label={`${row.label} - Eliminar`}
                          />
                        ) : (
                          <span className="text-zinc-300">—</span>
                        )}
                      </TableCell>

                      <TableCell>
                        {row.especiales && row.especiales.length > 0 ? (
                          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                            {row.especiales.map((esp) => (
                              <label
                                key={esp.key}
                                className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer select-none"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(modState[esp.key])}
                                  onChange={(e) =>
                                    togglePermiso(row.modulo, esp.key, e.target.checked)
                                  }
                                  className="h-3.5 w-3.5 accent-violet-600 rounded cursor-pointer"
                                />
                                <span>{esp.label}</span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-300">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-center">
                        <input
                          type="checkbox"
                          checked={allRow}
                          onChange={(e) => toggleAllRow(row.modulo, e.target.checked)}
                          className="h-4 w-4 accent-violet-600 rounded cursor-pointer"
                          aria-label={`${row.label} - Todo`}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-zinc-200 bg-zinc-50/60 shrink-0 flex flex-col-reverse sm:flex-row sm:justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleResetDefaults}
            disabled={saving}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer por rol
          </Button>
          <div className="flex items-center gap-2 justify-end">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar Permisos
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
