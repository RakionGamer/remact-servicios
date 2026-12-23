'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { deletePersonal, PersonalRecord } from '@/actions/personal';
import { PersonalFormModal } from './PersonalFormModal';
import { getRoleMeta } from '@/lib/permisos';
import { formatCLP } from '@/types/proyectos';
import { CreditCard, Link2, Loader2, Mail, MapPin, Phone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface UsuarioOption {
  id: number;
  nombre: string;
  email: string;
  rol: string;
  linked_personal_id: number | null;
}

interface PersonalTableProps {
  initialPersonal: PersonalRecord[];
  usuarios: UsuarioOption[];
  canEdit: boolean;
  canDelete: boolean;
}

function formatTelefonoDisplay(telefono?: string | null): string {
  if (!telefono) return '—';
  const digits = telefono.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('569')) {
    return `+56 9 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  return telefono;
}

export function PersonalTable({
  initialPersonal,
  usuarios,
  canEdit,
  canDelete,
}: PersonalTableProps) {
  const router = useRouter();
  const [personalList, setPersonalList] = useState<PersonalRecord[]>(initialPersonal);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setPersonalList(initialPersonal);
  }, [initialPersonal]);

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const res = await deletePersonal(deleteId);
    if (res.success) {
      toast.success('Registro de personal eliminado');
      setPersonalList((prev) => prev.filter((item) => item.id !== deleteId));
      setDeleteId(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar el registro');
    }
    setIsDeleting(false);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-4">
        {/* Vista Móvil */}
        <div className="md:hidden space-y-4">
          {personalList.length > 0 ? (
            personalList.map((p) => (
              <div key={p.id} className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-3">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <div className="text-xs text-zinc-500 font-medium">#{p.id}</div>
                    <div className="font-bold text-base text-zinc-900">{p.nombre}</div>
                  </div>
                  {p.usuario_nombre ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      <Link2 className="w-3 h-3" />
                      {p.usuario_nombre}
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-400">Sin vincular</span>
                  )}
                </div>

                <div className="space-y-1 text-xs text-zinc-600">
                  {p.telefono && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{formatTelefonoDisplay(p.telefono)}</span>
                    </div>
                  )}
                  {p.correo && (
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{p.correo}</span>
                    </div>
                  )}
                  {p.direccion && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{p.direccion}</span>
                    </div>
                  )}
                  {p.cuenta_pagar && (
                    <div className="flex items-start gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                      <span className="whitespace-pre-line">{p.cuenta_pagar}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-100 text-sm">
                  <div>
                    <span className="text-xs text-zinc-500 block">Sueldo diario</span>
                    <span className="font-semibold text-zinc-900 tabular-nums">
                      {formatCLP(p.sueldo_diario)}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-zinc-500 block">Sueldo mensual</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatCLP(p.sueldo_mensual)}
                    </span>
                  </div>
                </div>

                {(canEdit || canDelete) && (
                  <div className="pt-3 border-t border-zinc-100 flex justify-end gap-1">
                    {canEdit && <PersonalFormModal personal={p} usuarios={usuarios} />}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteId(p.id)}
                        className="h-8 w-8 p-0 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="bg-white rounded-xl border p-8 text-center text-muted-foreground shadow-sm">
              No hay personal registrado.
            </div>
          )}
        </div>

        {/* Vista Desktop */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>Cuenta a pagar</TableHead>
                <TableHead className="text-right">Sueldo Diario</TableHead>
                <TableHead className="text-right">Sueldo Mensual</TableHead>
                <TableHead>Usuario Vinculado</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-right">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {personalList.length > 0 ? (
                personalList.map((p) => {
                  const roleMeta = p.usuario_rol ? getRoleMeta(p.usuario_rol) : null;
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium text-zinc-900">{p.nombre}</TableCell>
                      <TableCell className="text-zinc-600 tabular-nums">
                        {formatTelefonoDisplay(p.telefono)}
                      </TableCell>
                      <TableCell className="text-zinc-600">{p.correo || '—'}</TableCell>
                      <TableCell className="max-w-[200px]">
                        <span className="truncate block text-zinc-600" title={p.direccion || undefined}>
                          {p.direccion || '—'}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[220px]">
                        <span className="truncate block text-zinc-600" title={p.cuenta_pagar || undefined}>
                          {p.cuenta_pagar || '—'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatCLP(p.sueldo_diario)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-emerald-700 tabular-nums">
                        {formatCLP(p.sueldo_mensual)}
                      </TableCell>
                      <TableCell>
                        {p.usuario_nombre ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              <Link2 className="w-3 h-3" />
                              {p.usuario_nombre}
                            </span>
                            {roleMeta && (
                              <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}>
                                {roleMeta.label}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-400">Sin vincular</span>
                        )}
                      </TableCell>
                      {(canEdit || canDelete) && (
                        <TableCell className="text-right">
                          <div className="flex justify-end items-center gap-1">
                            {canEdit && <PersonalFormModal personal={p} usuarios={usuarios} />}
                            {canDelete && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDeleteId(p.id)}
                                    className="px-2 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Eliminar personal</p>
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={canEdit || canDelete ? 9 : 8} className="h-24 text-center text-muted-foreground">
                    No hay personal registrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <Dialog open={deleteId !== null} onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Eliminar ficha de personal</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar este registro de personal? Si estaba vinculado a un usuario, se desvinculará automáticamente.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
              <Button type="button" variant="outline" onClick={() => setDeleteId(null)} disabled={isDeleting}>
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting}>
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Eliminar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
