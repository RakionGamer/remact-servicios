'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { DateRange } from 'react-day-picker';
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
import { DatePickerWithRange } from '@/components/ui/date-range-picker';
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
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  StickyNote,
  Trash2,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';

interface InsumosTableProps {
  initialInsumos: InsumoRecord[];
  proveedores: ProveedorOption[];
  currentUserName?: string;
  canEdit: boolean;
  canDelete: boolean;
  searchElement?: React.ReactNode;
  headerAction?: React.ReactNode;
}

function formatFechaParts(isoDate: string): { fecha: string; hora: string } {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return { fecha: '—', hora: '' };

  const fecha = new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Santiago',
  })
    .format(date)
    .replace(/\//g, '-');

  const hora = new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Santiago',
  }).format(date);

  return { fecha, hora };
}

export function InsumosTable({
  initialInsumos,
  proveedores,
  currentUserName,
  canEdit,
  canDelete,
  searchElement,
  headerAction,
}: InsumosTableProps) {
  const router = useRouter();
  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [filterProveedor, setFilterProveedor] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(10);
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
    return insumos.filter((item) => {
      if (filterProveedor !== 'ALL' && item.proveedor_id !== Number(filterProveedor)) {
        return false;
      }

      if (dateRange?.from && item.fecha_registro) {
        const d = new Date(item.fecha_registro);
        if (!Number.isNaN(d.getTime())) {
          const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
          const fromDay = new Date(
            dateRange.from.getFullYear(),
            dateRange.from.getMonth(),
            dateRange.from.getDate()
          );
          if (itemDay < fromDay) return false;
          if (dateRange.to) {
            const toDay = new Date(
              dateRange.to.getFullYear(),
              dateRange.to.getMonth(),
              dateRange.to.getDate(),
              23,
              59,
              59,
              999
            );
            if (itemDay > toDay) return false;
          }
        }
      }

      return true;
    });
  }, [insumos, filterProveedor, dateRange]);

  const totalItems = filteredInsumos.length;
  const isAll = pageSize === 'all';
  const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / (pageSize as number)));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = isAll ? 0 : (safePage - 1) * (pageSize as number);
  const endIndex = isAll ? totalItems : startIndex + (pageSize as number);
  const currentInsumos = filteredInsumos.slice(startIndex, endIndex);

  const handlePageSizeChange = (val: string) => {
    setPageSize(val === 'all' ? 'all' : Number(val));
    setCurrentPage(1);
  };

  const handleProveedorFilterChange = (val: string) => {
    setFilterProveedor(val);
    setCurrentPage(1);
  };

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
        {/* Encabezado estilo Presupuestos */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-4 justify-between w-full sm:w-auto sm:justify-start">
              <h1 className="text-2xl font-bold tracking-tight">Insumos</h1>
              <div className="flex sm:hidden items-center space-x-2 text-sm text-muted-foreground">
                <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                  <SelectTrigger className="h-8 w-[70px]">
                    <SelectValue placeholder={pageSize.toString()} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">5</SelectItem>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="all">Todos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DatePickerWithRange
              date={dateRange}
              setDate={(range) => {
                setDateRange(range);
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
            {headerAction}
          </div>
        </div>

        {/* Barra de búsqueda, filtro por proveedor y selector de cantidad */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
            {searchElement}
            <Select value={filterProveedor} onValueChange={handleProveedorFilterChange}>
              <SelectTrigger className="w-full sm:w-[220px] bg-white h-10 shrink-0">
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

          <div className="hidden sm:flex items-center gap-4 sm:gap-6 w-full sm:w-auto">
            <div className="flex items-center space-x-2 text-sm text-muted-foreground">
              <span className="hidden sm:inline">Mostrar</span>
              <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="h-8">
                  <SelectValue placeholder={pageSize.toString()} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="all">Todos</SelectItem>
                </SelectContent>
              </Select>
              <span className="hidden sm:inline">registros</span>
            </div>
          </div>
        </div>

        {/* Vista Móvil (Tarjetas estilo Presupuestos) */}
        <div className="md:hidden space-y-4">
          {currentInsumos.length > 0 ? (
            currentInsumos.map((item) => {
              const { fecha, hora } = formatFechaParts(item.fecha_registro);
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-4"
                >
                  <div className="flex justify-between items-start gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-zinc-500 font-medium">#{item.id}</div>
                      <div className="font-bold text-base text-zinc-900 leading-tight">
                        {item.material_servicio}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="text-xs font-semibold text-zinc-600 bg-zinc-100 px-2 py-1 rounded-md tabular-nums">
                        {fecha}
                      </span>
                      {hora && (
                        <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">{hora}</div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-zinc-500 text-xs block mb-0.5">Proveedor</span>
                      <span className="inline-flex items-center gap-1 font-medium text-zinc-800 text-xs">
                        <Truck className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                        <span className="line-clamp-2">{item.proveedor_nombre}</span>
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 text-xs block mb-0.5">Registrado Por</span>
                      <span className="font-medium text-zinc-800 text-xs line-clamp-2">
                        {item.creado_por_nombre}
                      </span>
                    </div>
                  </div>

                  {item.nota && (
                    <div className="rounded-lg bg-zinc-50 border border-zinc-200/70 px-3 py-2">
                      <span className="text-zinc-500 text-[11px] font-medium block mb-0.5">
                        Nota
                      </span>
                      <p className="text-xs text-zinc-700 whitespace-pre-line leading-relaxed">
                        {item.nota}
                      </p>
                    </div>
                  )}

                  <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-zinc-500 text-xs mb-0.5">Precio</span>
                      <span className="font-bold text-emerald-700 text-base tabular-nums">
                        {formatCLP(item.precio)}
                      </span>
                    </div>

                    {(canEdit || canDelete) && (
                      <div className="flex items-center gap-1 bg-zinc-50 rounded-lg p-1 border border-zinc-100">
                        {canEdit && (
                          <InsumoFormModal
                            insumo={item}
                            proveedores={proveedores}
                            currentUserName={currentUserName}
                            trigger={
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Editar insumo"
                                className="h-8 w-8 p-0 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/60"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            }
                          />
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteId(item.id)}
                            title="Eliminar insumo"
                            className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="bg-white rounded-xl border p-8 text-center text-muted-foreground shadow-sm">
              No se encontraron insumos.
            </div>
          )}
        </div>

        {/* Vista Desktop (Tabla estilo Presupuestos) */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[64px]">N°</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Material / Servicio</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Registrado por</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                {(canEdit || canDelete) && <TableHead className="text-right">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentInsumos.length > 0 ? (
                currentInsumos.map((item) => {
                  const { fecha, hora } = formatFechaParts(item.fecha_registro);
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium text-muted-foreground tabular-nums">
                        #{item.id}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="font-medium text-zinc-800 tabular-nums">{fecha}</span>
                          {hora && (
                            <span className="text-[11px] text-zinc-400 tabular-nums">{hora}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col max-w-[320px]">
                          <span
                            className="font-medium text-zinc-900 truncate"
                            title={item.material_servicio}
                          >
                            {item.material_servicio}
                          </span>
                          {item.nota ? (
                            <span
                              className="inline-flex items-center gap-1 text-xs text-zinc-500 mt-0.5"
                              title={item.nota}
                            >
                              <StickyNote className="w-3 h-3 shrink-0 text-zinc-400" />
                              <span className="truncate">{item.nota}</span>
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-700 border border-zinc-200">
                          <Truck className="w-3 h-3 text-zinc-500" />
                          {item.proveedor_nombre}
                        </span>
                      </TableCell>
                      <TableCell className="text-zinc-900 font-medium whitespace-nowrap">
                        {item.creado_por_nombre}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatCLP(item.precio)}
                      </TableCell>
                      {(canEdit || canDelete) && (
                        <TableCell className="text-right">
                          <div className="flex justify-end items-center gap-1">
                            {canEdit && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span>
                                    <InsumoFormModal
                                      insumo={item}
                                      proveedores={proveedores}
                                      currentUserName={currentUserName}
                                    />
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Editar insumo</p>
                                </TooltipContent>
                              </Tooltip>
                            )}
                            {canDelete && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDeleteId(item.id)}
                                    className="px-2 text-red-500 hover:text-red-700 hover:bg-red-50"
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
                  );
                })
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={canEdit || canDelete ? 7 : 6}
                    className="h-24 text-center text-muted-foreground"
                  >
                    No hay insumos para estos filtros.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Paginación estilo Presupuestos */}
        <div className="flex items-center justify-between px-2">
          <div className="text-xs text-muted-foreground">
            {totalItems} {totalItems === 1 ? 'insumo' : 'insumos'}
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center justify-center text-sm font-medium">
              Página {safePage} de {totalPages}
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={safePage <= 1}
              >
                <span className="sr-only">Anterior</span>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={safePage >= totalPages || isAll}
              >
                <span className="sr-only">Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <Dialog
          open={deleteId !== null}
          onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Eliminar insumo</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar el insumo #{deleteId}? Esta acción lo quitará
                del listado activo.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteId(null)}
                disabled={isDeleting}
                className="flex-1 sm:flex-none h-11 sm:h-10"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="flex-1 sm:flex-none h-11 sm:h-10"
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
