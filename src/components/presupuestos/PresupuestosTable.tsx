"use client"

import { useState, useEffect } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PresupuestoDeleteButton } from '@/components/presupuestos/PresupuestoDeleteButton';
import { Pencil, ChevronLeft, ChevronRight, Eye, Copy, FolderArchive, ArchiveRestore, MapPin, Filter, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { io as ClientIO } from 'socket.io-client';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePickerWithRange } from '@/components/ui/date-range-picker';
import { DateRange } from "react-day-picker";
import { deletePresupuesto, duplicatePresupuesto, togglePapeleraPresupuesto } from '@/actions/presupuestos';
import { toast } from 'sonner';
import { Loader2, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function PresupuestosTable({
  initialPresupuestos,
  searchElement,
  headerAction,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: {
  initialPresupuestos: any[];
  searchElement?: React.ReactNode;
  headerAction?: React.ReactNode;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const canTogglePapelera = canDelete || canEdit;
  const [presupuestos, setPresupuestos] = useState<any[]>(initialPresupuestos);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(10);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState<number | null>(null);
  const [socket, setSocket] = useState<any>(null);
  const router = useRouter();

  // Por ahora no filtramos por fecha por defecto para mostrar todos los presupuestos
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'BORRADOR' | 'COTIZACION' | 'PROYECTO_EN_MARCHA' | 'ESPERANDO_APROBACION' | 'RECHAZADO'
  >('ALL');

  const getEffectiveStatus = (
    p: any
  ): 'BORRADOR' | 'COTIZACION' | 'PROYECTO_EN_MARCHA' | 'ESPERANDO_APROBACION' | 'RECHAZADO' => {
    if (p.proyecto_id) return 'PROYECTO_EN_MARCHA';
    if (p.estado === 'APROBADO') return 'COTIZACION';
    if (p.estado === 'ESPERANDO_APROBACION') return 'ESPERANDO_APROBACION';
    if (p.estado === 'RECHAZADO') return 'RECHAZADO';
    return 'BORRADOR';
  };

  const getStatusBadge = (estado: string, proyectoId?: number | null) => {
    if (proyectoId) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
          Proyecto en marcha
        </span>
      );
    }
    switch (estado) {
      case 'APROBADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            Cotización
          </span>
        );
      case 'RECHAZADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
            Rechazado
          </span>
        );
      case 'EN_REVISION':
      case 'SOLICITADO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
            Solicitud Histórica
          </span>
        );
      case 'ESPERANDO_APROBACION':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
            En Autorización
          </span>
        );
      case 'ACEPTADO_CLIENTE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
            Aceptado por Cliente
          </span>
        );
      default: // BORRADOR
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-700 border border-zinc-300 whitespace-nowrap">
            Pre-venta Borrador
          </span>
        );
    }
  };

  useEffect(() => {
    setPresupuestos(initialPresupuestos);
    setCurrentPage(1);
  }, [initialPresupuestos]);

  useEffect(() => {
    const socketInstance = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('join-room', 'presupuestos-list');
    });

    socketInstance.on('presupuesto-updated-broadcast', (data: any) => {
      if (data?.action === 'list_updated') {
        router.refresh();
      }
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [router]);

  const handlePageSizeChange = (val: string) => {
    if (val === 'all') {
      setPageSize('all');
    } else {
      setPageSize(Number(val));
    }
    setCurrentPage(1);
  };

  // Filter by date
  const dateFilteredPresupuestos = presupuestos.filter(p => {
    if (!dateRange?.from) return true;
    if (!p.fecha_emision) return true;
    const isoStr = new Date(p.fecha_emision).toISOString();
    const dateStr = isoStr.split('T')[0];
    const [year, month, day] = dateStr.split('-');
    const pDate = new Date(Number(year), Number(month) - 1, Number(day));
    pDate.setHours(0, 0, 0, 0);

    const fromDate = new Date(dateRange.from);
    fromDate.setHours(0, 0, 0, 0);

    if (dateRange.to) {
      const toDate = new Date(dateRange.to);
      toDate.setHours(23, 59, 59, 999);
      return pDate >= fromDate && pDate <= toDate;
    }
    return pDate >= fromDate;
  });

  const statusCounts = dateFilteredPresupuestos.reduce(
    (acc, p) => {
      const st = getEffectiveStatus(p);
      acc[st] += 1;
      return acc;
    },
    {
      BORRADOR: 0,
      COTIZACION: 0,
      PROYECTO_EN_MARCHA: 0,
      ESPERANDO_APROBACION: 0,
      RECHAZADO: 0,
    }
  );

  const filteredPresupuestos =
    statusFilter === 'ALL'
      ? dateFilteredPresupuestos
      : dateFilteredPresupuestos.filter((p) => getEffectiveStatus(p) === statusFilter);

  const handleStatusFilterChange = (
    next: 'ALL' | 'BORRADOR' | 'COTIZACION' | 'PROYECTO_EN_MARCHA' | 'ESPERANDO_APROBACION' | 'RECHAZADO'
  ) => {
    setStatusFilter(next);
    setCurrentPage(1);
  };

  const handleDateRangeChange: React.Dispatch<React.SetStateAction<DateRange | undefined>> = (
    next
  ) => {
    setDateRange(next);
    setCurrentPage(1);
  };

  const totalItems = filteredPresupuestos.length;
  const isAll = pageSize === 'all';
  const totalPages = isAll ? 1 : Math.ceil(totalItems / (pageSize as number));
  const startIndex = isAll ? 0 : (currentPage - 1) * (pageSize as number);
  const endIndex = isAll ? totalItems : startIndex + (pageSize as number);
  const currentPresupuestos = filteredPresupuestos.slice(startIndex, endIndex);

  const formatDate = (dateValue: any) => {
    if (!dateValue) return '';
    try {
      return new Date(dateValue).toISOString().substring(0,10).split('-').reverse().join('-');
    } catch(e) {
      return '';
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const result = await deletePresupuesto(deleteId);
    if (!result.success) {
      toast.error(result.error || 'Ocurrió un error al eliminar el presupuesto.');
    } else {
      toast.success('Presupuesto eliminado correctamente.');
      // Dejamos que el revalidatePath recargue los datos, pero cerramos el modal
      setDeleteId(null);
    }
    setIsDeleting(false);
  };

  const handleDuplicate = async (id: number) => {
    setIsDuplicating(id);
    const result = await duplicatePresupuesto(id);
    if (!result.success) {
      toast.error(result.error || 'Ocurrió un error al duplicar el presupuesto.');
    } else {
      toast.success('Presupuesto duplicado correctamente.');
      if (socket) {
        socket.emit('presupuesto-updated', { roomId: 'presupuestos-list', action: 'list_updated' });
      }
    }
    setIsDuplicating(null);
  };

  const handleTogglePapelera = async (id: number, toPapelera: boolean) => {
    setIsDeleting(true);
    const result = await togglePapeleraPresupuesto(id, toPapelera);
    if (!result.success) {
      toast.error(result.error || 'Ocurrió un error al actualizar el presupuesto.');
    } else {
      toast.success(toPapelera ? 'Presupuesto movido a papelera.' : 'Presupuesto restaurado.');
      if (socket) {
        socket.emit('presupuesto-updated', { roomId: 'presupuestos-list', action: 'list_updated' });
      }
    }
    setIsDeleting(false);
  };

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 w-full sm:w-auto">
            <div className="flex items-center gap-4 justify-between w-full sm:w-auto sm:justify-start">
              <h1 className="text-2xl font-bold tracking-tight">Presupuestos</h1>
              <div className="flex sm:hidden items-center space-x-2 text-sm text-muted-foreground">
                <span className="hidden sm:inline">Mostrar</span>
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
                <span className="hidden sm:inline">registros</span>
              </div>
            </div>
            <DatePickerWithRange date={dateRange} setDate={handleDateRangeChange} />
          </div>
          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-end">
            {headerAction}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
          <div className="w-full sm:w-auto">
            {searchElement}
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

        {/* Botones de filtro por estado */}
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Estado:
          </span>

          {(
            [
              { id: 'ALL', label: 'Todos', count: dateFilteredPresupuestos.length, dot: null },
              { id: 'BORRADOR', label: 'Pre-venta Borrador', count: statusCounts.BORRADOR, dot: 'bg-zinc-500' },
              { id: 'COTIZACION', label: 'Cotización', count: statusCounts.COTIZACION, dot: 'bg-emerald-500' },
              { id: 'PROYECTO_EN_MARCHA', label: 'Proyecto en marcha', count: statusCounts.PROYECTO_EN_MARCHA, dot: 'bg-indigo-500' },
              ...(statusCounts.ESPERANDO_APROBACION > 0 || statusFilter === 'ESPERANDO_APROBACION'
                ? [{ id: 'ESPERANDO_APROBACION' as const, label: 'En Autorización', count: statusCounts.ESPERANDO_APROBACION, dot: 'bg-amber-500' }]
                : []),
              ...(statusCounts.RECHAZADO > 0 || statusFilter === 'RECHAZADO'
                ? [{ id: 'RECHAZADO' as const, label: 'Rechazado', count: statusCounts.RECHAZADO, dot: 'bg-rose-500' }]
                : []),
            ] as {
              id: 'ALL' | 'BORRADOR' | 'COTIZACION' | 'PROYECTO_EN_MARCHA' | 'ESPERANDO_APROBACION' | 'RECHAZADO';
              label: string;
              count: number;
              dot: string | null;
            }[]
          ).map((opt) => {
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleStatusFilterChange(opt.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white border-zinc-900 shadow-2xs'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                {opt.dot && <span className={`w-2 h-2 rounded-full ${opt.dot}`} />}
                {opt.label}
                <span className={active ? 'text-zinc-300' : 'text-zinc-400'}>({opt.count})</span>
              </button>
            );
          })}

          {(statusFilter !== 'ALL' || Boolean(dateRange?.from)) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setDateRange(undefined);
                setCurrentPage(1);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Limpiar
            </button>
          )}
        </div>

        {/* Vista Móvil (Tarjetas) */}
        <div className="md:hidden space-y-4">
          {currentPresupuestos.length > 0 ? (
            currentPresupuestos.map((p: any) => (
              <div key={p.id} className="bg-white rounded-xl border border-zinc-200 shadow-sm p-5 space-y-4">
                <div className="flex justify-between items-start gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-zinc-500 font-medium">#{p.id}</div>
                    <div className="font-bold text-base text-zinc-900 leading-tight">{p.cliente_nombre}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="text-xs font-semibold text-zinc-600 bg-zinc-100 px-2 py-1 rounded-md">
                      {formatDate(p.fecha_emision)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-zinc-500 text-xs block mb-0.5">Motivo</span>
                    <span className="font-medium text-zinc-800 line-clamp-2">{p.motivo_servicio || '-'}</span>
                    {p.cliente_direccion && (
                      <span className="flex items-start gap-1 text-xs text-zinc-500 mt-1">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-zinc-400" />
                        <span className="line-clamp-2">{p.cliente_direccion}</span>
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-zinc-500 text-xs block mb-0.5">Revisado Por</span>
                    <span className="font-medium text-zinc-800 line-clamp-2">{p.vendedor_nombre || 'SISTEMA'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-zinc-500 text-xs mb-0.5">Estado</span>
                    {getStatusBadge(p.estado || 'BORRADOR', p.proyecto_id)}
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-zinc-500 text-xs mb-0.5">Total</span>
                    <span className="font-bold text-emerald-700">
                      {new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(p.total)}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-zinc-100 flex justify-end items-center">
                  <div className="flex items-center gap-1 bg-zinc-50 rounded-lg p-1 border border-zinc-100">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="sm" asChild className="h-8 w-8 p-0 text-zinc-500 hover:text-blue-600 hover:bg-blue-100">
                          <Link href={`/dashboard/presupuestos/${p.id}`}>
                            <Eye className="w-4 h-4" />
                          </Link>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Ver detalle</p>
                      </TooltipContent>
                    </Tooltip>
                    {canCreate && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-zinc-500 hover:text-amber-600 hover:bg-amber-100"
                            onClick={() => handleDuplicate(p.id)}
                            disabled={isDuplicating === p.id}
                          >
                            {isDuplicating === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p>Duplicar presupuesto</p>
                        </TooltipContent>
                      </Tooltip>
                    )}

                    {p.en_papelera === 1 ? (
                      canTogglePapelera && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-100"
                              onClick={() => handleTogglePapelera(p.id, false)}
                              disabled={isDeleting}
                            >
                              <ArchiveRestore className="w-4 h-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Restaurar de papelera</p>
                          </TooltipContent>
                        </Tooltip>
                      )
                    ) : (
                      <>
                        {(p.estado === 'APROBADO' || Boolean(p.proyecto_id)) && canTogglePapelera && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-100"
                                onClick={() => handleTogglePapelera(p.id, true)}
                                disabled={isDeleting}
                              >
                                <FolderArchive className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Mover a papelera</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                        {canDelete && !p.proyecto_id && (!p.estado || p.estado === 'BORRADOR' || p.estado === 'RECHAZADO' || p.estado === 'SOLICITADO' || p.estado === 'EN_REVISION') && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-100"
                                onClick={() => setDeleteId(p.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Eliminar presupuesto</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white rounded-xl border p-8 text-center text-muted-foreground shadow-sm">
              No se encontraron presupuestos.
            </div>
          )}
        </div>

        {/* Vista Desktop (Tabla) */}
        <div className="hidden md:block bg-white rounded-md border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>N°</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Revisado por</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {currentPresupuestos.length > 0 ? (
                currentPresupuestos.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium text-muted-foreground">#{p.id}</TableCell>
                    <TableCell>{formatDate(p.fecha_emision)}</TableCell>
                    <TableCell className="font-medium">{p.cliente_nombre}</TableCell>
                    <TableCell>
                      <div className="flex flex-col max-w-[300px]">
                        <span className="truncate" title={p.motivo_servicio || undefined}>
                          {p.motivo_servicio || <span className="text-zinc-400 italic">No especificado</span>}
                        </span>
                        {p.cliente_direccion && (
                          <span
                            className="inline-flex items-center gap-1 text-xs text-zinc-500 mt-0.5"
                            title={p.cliente_direccion}
                          >
                            <MapPin className="w-3 h-3 shrink-0 text-zinc-400" />
                            <span className="truncate">{p.cliente_direccion}</span>
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-zinc-900 font-medium">{p.vendedor_nombre || 'SISTEMA'}</TableCell>
                    <TableCell>
                      {getStatusBadge(p.estado || 'BORRADOR', p.proyecto_id)}
                    </TableCell>
                    <TableCell className="text-right font-medium text-emerald-700">
                      {new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(p.total)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="sm" asChild className="px-2 text-zinc-500 hover:text-blue-600 hover:bg-blue-50">
                              <Link href={`/dashboard/presupuestos/${p.id}`}>
                                <Eye className="w-4 h-4" />
                              </Link>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Ver detalle</p>
                          </TooltipContent>
                        </Tooltip>

                        {canCreate && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="px-2 text-zinc-500 hover:text-amber-600 hover:bg-amber-50"
                                onClick={() => handleDuplicate(p.id)}
                                disabled={isDuplicating === p.id}
                              >
                                {isDuplicating === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Duplicar presupuesto</p>
                            </TooltipContent>
                          </Tooltip>
                        )}

                        {p.en_papelera === 1 ? (
                          canTogglePapelera && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2"
                                  onClick={() => handleTogglePapelera(p.id, false)}
                                  disabled={isDeleting}
                                >
                                  <ArchiveRestore className="w-4 h-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p>Restaurar de papelera</p>
                              </TooltipContent>
                            </Tooltip>
                          )
                        ) : (
                          <>
                            {(p.estado === 'APROBADO' || Boolean(p.proyecto_id)) && canTogglePapelera && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-amber-600 hover:text-amber-700 hover:bg-amber-50 px-2"
                                    onClick={() => handleTogglePapelera(p.id, true)}
                                    disabled={isDeleting}
                                  >
                                    <FolderArchive className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Mover a papelera</p>
                                </TooltipContent>
                              </Tooltip>
                            )}
                            {canDelete && !p.proyecto_id && (!p.estado || p.estado === 'BORRADOR' || p.estado === 'RECHAZADO' || p.estado === 'SOLICITADO' || p.estado === 'EN_REVISION') && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 px-2"
                                    onClick={() => setDeleteId(p.id)}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Eliminar presupuesto</p>
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                    No hay presupuestos para estos filtros.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-end px-2">
          <div className="flex items-center space-x-4">
            <div className="flex items-center justify-center text-sm font-medium">
              Página {currentPage} de {totalPages || 1}
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                disabled={currentPage <= 1}
              >
                <span className="sr-only">Anterior</span>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                className="h-8 w-8 p-0"
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                disabled={currentPage >= totalPages || isAll}
              >
                <span className="sr-only">Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <Dialog open={deleteId !== null} onOpenChange={(open) => !open && !isDeleting && setDeleteId(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Eliminar Presupuesto</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de que deseas eliminar el presupuesto #{deleteId}? Esta acción no se puede deshacer.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-3 sm:gap-2 mt-4 sm:mt-0 w-full">
              <Button type="button" variant="outline" onClick={() => setDeleteId(null)} disabled={isDeleting} className="flex-1 sm:flex-none h-11 sm:h-10">
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting} className="flex-1 sm:flex-none h-11 sm:h-10">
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
