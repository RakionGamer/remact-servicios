'use client';

import { useState, useMemo } from 'react';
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
import { deleteProveedor, ProveedorRecord } from '@/actions/proveedores';
import { ProveedorFormModal } from './ProveedorFormModal';
import { CreditCard, Hash, Loader2, Mail, MapPin, Package, Phone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface ProveedoresTableProps {
  initialProveedores: ProveedorRecord[];
  canEdit: boolean;
  canDelete: boolean;
}

export function ProveedoresTable({
  initialProveedores,
  canEdit,
  canDelete,
}: ProveedoresTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const proveedores = useMemo(
    () => initialProveedores.filter((item) => !deletedIds.includes(item.id)),
    [initialProveedores, deletedIds]
  );

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const res = await deleteProveedor(deleteId);
    if (res.success) {
      toast.success('Proveedor eliminado correctamente');
      setDeletedIds((prev) => [...prev, deleteId]);
      setDeleteId(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar el proveedor');
    }
    setIsDeleting(false);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-4">
        {/* Vista Móvil */}
        <div className="md:hidden space-y-4">
          {proveedores.length > 0 ? (
            proveedores.map((p) => (
              <div
                key={p.id}
                className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-3"
              >
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <div className="text-xs text-zinc-500 font-medium">#{p.id}</div>
                    <div className="font-bold text-base text-zinc-900">{p.nombre}</div>
                    {p.rut && (
                      <div className="inline-flex items-center gap-1 text-xs text-zinc-500 mt-0.5 tabular-nums">
                        <Hash className="w-3 h-3" />
                        <span>{p.rut}</span>
                      </div>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-700 shrink-0">
                    <Package className="w-3 h-3" />
                    {p.insumos_count} {p.insumos_count === 1 ? 'insumo' : 'insumos'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-zinc-600">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                    <span>{p.direccion}</span>
                  </div>
                  {p.telefono && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="tabular-nums">{p.telefono}</span>
                    </div>
                  )}
                  {p.correo && (
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span>{p.correo}</span>
                    </div>
                  )}
                  {p.cuenta_pagar && (
                    <div className="flex items-start gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                      <span className="whitespace-pre-line">{p.cuenta_pagar}</span>
                    </div>
                  )}
                </div>

                {(canEdit || canDelete) && (
                  <div className="pt-3 border-t border-zinc-100 flex justify-end gap-1">
                    {canEdit && <ProveedorFormModal proveedor={p} />}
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
              No hay proveedores registrados.
            </div>
          )}
        </div>

        {/* Vista Desktop */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>RUT</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>TLF</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead>Cuenta a pagar</TableHead>
                <TableHead className="text-center">Insumos</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-right">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {proveedores.length > 0 ? (
                proveedores.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium text-zinc-900">{p.nombre}</TableCell>
                    <TableCell className="text-zinc-600 tabular-nums whitespace-nowrap">
                      {p.rut || '—'}
                    </TableCell>
                    <TableCell className="max-w-[220px]">
                      <span className="truncate block text-zinc-600" title={p.direccion}>
                        {p.direccion}
                      </span>
                    </TableCell>
                    <TableCell className="text-zinc-600 tabular-nums whitespace-nowrap">
                      {p.telefono || '—'}
                    </TableCell>
                    <TableCell className="text-zinc-600">{p.correo || '—'}</TableCell>
                    <TableCell className="max-w-[240px]">
                      <span
                        className="truncate block text-zinc-600"
                        title={p.cuenta_pagar || undefined}
                      >
                        {p.cuenta_pagar || '—'}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="inline-flex items-center justify-center rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-700 tabular-nums">
                        {p.insumos_count}
                      </span>
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell className="text-right">
                        <div className="flex justify-end items-center gap-1">
                          {canEdit && <ProveedorFormModal proveedor={p} />}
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
                                <p>Eliminar proveedor</p>
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={canEdit || canDelete ? 8 : 7}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No hay proveedores registrados.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <Dialog
          open={deleteId !== null}
          onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Eliminar proveedor</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar este proveedor? Los insumos ya registrados
                conservarán el nombre histórico del proveedor.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteId(null)}
                disabled={isDeleting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                Eliminar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
