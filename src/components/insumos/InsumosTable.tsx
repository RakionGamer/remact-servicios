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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { deleteInsumo, InsumoRecord } from '@/actions/insumos';
import { InsumoFormModal, ProveedorOption } from './InsumoFormModal';
import { formatCLP } from '@/types/proyectos';
import { CalendarClock, Loader2, StickyNote, Trash2, Truck, User } from 'lucide-react';
import { toast } from 'sonner';

interface InsumosTableProps {
  initialInsumos: InsumoRecord[];
  proveedores: ProveedorOption[];
  currentUserName?: string;
  canEdit: boolean;
  canDelete: boolean;
  searchElement?: React.ReactNode;
}

function formatFechaRegistro(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Santiago',
  }).format(date);
}

export function InsumosTable({
  initialInsumos,
  proveedores,
  currentUserName,
  canEdit,
  canDelete,
  searchElement,
}: InsumosTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [filterProveedor, setFilterProveedor] = useState<string>('ALL');
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const insumos = useMemo(
    () => initialInsumos.filter((item) => !deletedIds.includes(item.id)),
    [initialInsumos, deletedIds]
  );

  const sortedProveedores = useMemo(
    () => [...proveedores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [proveedores]
  );

  const filteredInsumos = useMemo(() => {
    if (filterProveedor === 'ALL') return insumos;
    const provId = Number(filterProveedor);
    return insumos.filter((item) => item.proveedor_id === provId);
  }, [insumos, filterProveedor]);

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const res = await deleteInsumo(deleteId);
    if (res.success) {
      toast.success('Insumo eliminado correctamente');
      setDeletedIds((prev) => [...prev, deleteId]);
      setDeleteId(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar el insumo');
    }
    setIsDeleting(false);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-4">
        {/* Barra de búsqueda y filtro por proveedor */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {searchElement && <div className="w-full sm:w-96">{searchElement}</div>}
          <Select value={filterProveedor} onValueChange={setFilterProveedor}>
            <SelectTrigger className="w-full sm:w-[240px] bg-white h-10">
              <SelectValue placeholder="Filtrar por proveedor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los proveedores</SelectItem>
              {sortedProveedores.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Vista Móvil */}
        <div className="md:hidden space-y-4">
          {filteredInsumos.length > 0 ? (
            filteredInsumos.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-3"
              >
                <div className="flex justify-between items-start gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-zinc-500 font-medium">#{item.id}</div>
                    <div className="font-bold text-base text-zinc-900 leading-tight">
                      {item.material_servicio}
                    </div>
                  </div>
                  <div className="font-bold text-emerald-700 text-base tabular-nums shrink-0">
                    {formatCLP(item.precio)}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-zinc-600">
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="font-medium text-zinc-800">{item.proveedor_nombre}</span>
                  </div>
                  {item.nota && (
                    <div className="flex items-start gap-1.5">
                      <StickyNote className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                      <span className="whitespace-pre-line">{item.nota}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <div className="flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-zinc-400" />
                    <span className="tabular-nums">
                      {formatFechaRegistro(item.fecha_registro)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{item.creado_por_nombre}</span>
                  </div>
                </div>

                {(canEdit || canDelete) && (
                  <div className="pt-3 border-t border-zinc-100 flex justify-end gap-1">
                    {canEdit && (
                      <InsumoFormModal
                        insumo={item}
                        proveedores={proveedores}
                        currentUserName={currentUserName}
                      />
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteId(item.id)}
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
              No hay insumos registrados.
            </div>
          )}
        </div>

        {/* Vista Desktop */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Material / Servicio</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Nota</TableHead>
                <TableHead>Fecha de registro</TableHead>
                <TableHead>Registrado por</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-right">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInsumos.length > 0 ? (
                filteredInsumos.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium text-zinc-900">
                      {item.material_servicio}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatCLP(item.precio)}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-800">
                        <Truck className="w-3 h-3 text-zinc-500" />
                        {item.proveedor_nombre}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[240px]">
                      <span
                        className="truncate block text-zinc-600"
                        title={item.nota || undefined}
                      >
                        {item.nota || '—'}
                      </span>
                    </TableCell>
                    <TableCell className="text-zinc-600 tabular-nums whitespace-nowrap text-xs">
                      {formatFechaRegistro(item.fecha_registro)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-700">
                        <User className="w-3.5 h-3.5 text-zinc-400" />
                        {item.creado_por_nombre}
                      </span>
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell className="text-right">
                        <div className="flex justify-end items-center gap-1">
                          {canEdit && (
                            <InsumoFormModal
                              insumo={item}
                              proveedores={proveedores}
                              currentUserName={currentUserName}
                            />
                          )}
                          {canDelete && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteId(item.id)}
                                  className="px-2 text-zinc-500 hover:text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Eliminar insumo</p>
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
                    colSpan={canEdit || canDelete ? 7 : 6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No hay insumos registrados.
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
              <DialogTitle>Eliminar insumo</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar este insumo? Esta acción lo quitará del
                listado activo.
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
