'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { io as ClientIO, Socket } from 'socket.io-client';
import { DateRange } from 'react-day-picker';
import {
  KANBAN_COLUMNS,
  ProyectoCard,
  ProyectoEstado,
  calcularRentabilidadProyecto,
  formatCLP,
} from '@/types/proyectos';
import { deleteProyecto, reorderProyectosKanban } from '@/actions/proyectos';
import { ProyectoKanbanCard } from '@/components/proyectos/ProyectoKanbanCard';
import { ProyectosTableView } from '@/components/proyectos/ProyectosTableView';
import {
  ProyectoFormModal,
  SimpleCliente,
  SimplePresupuesto,
  SimpleUsuario,
} from '@/components/proyectos/ProyectoFormModal';
import { ProyectoFacturaModal } from '@/components/proyectos/ProyectoFacturaModal';
import { ProyectoFacturasQuickModal } from '@/components/proyectos/ProyectoFacturasQuickModal';
import { CobranzaPendienteModal } from '@/components/proyectos/CobranzaPendienteModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePickerWithRange } from '@/components/ui/date-range-picker';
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
import {
  Archive,
  Briefcase,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Filter,
  LayoutGrid,
  Loader2,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Table as TableIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface ProyectosKanbanBoardProps {
  initialProyectos: ProyectoCard[];
  isAdmin: boolean;
  showArchivados: boolean;
  clientes: SimpleCliente[];
  usuarios: SimpleUsuario[];
  presupuestos: SimplePresupuesto[];
  fromPresupuestoId?: number | null;
  currentUserId?: number;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canChangeOthersStatus?: boolean;
}

type DateFieldFilter = 'ANY' | 'SOLICITUD' | 'INICIO' | 'FIN';

function sortColumnCards(cards: ProyectoCard[]): ProyectoCard[] {
  return [...cards].sort((a, b) => {
    if (a.orden_kanban !== b.orden_kanban) {
      return a.orden_kanban - b.orden_kanban;
    }
    return b.id - a.id;
  });
}

function toLocalDateMidnight(isoDate: string): Date | null {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return null;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
}

function isIsoInRange(isoDate: string | null, range: DateRange | undefined): boolean {
  if (!range?.from) return true;
  if (!isoDate) return false;
  const target = toLocalDateMidnight(isoDate);
  if (!target) return false;

  const fromDate = new Date(range.from);
  fromDate.setHours(0, 0, 0, 0);

  if (range.to) {
    const toDate = new Date(range.to);
    toDate.setHours(23, 59, 59, 999);
    return target >= fromDate && target <= toDate;
  }
  return target >= fromDate;
}

function getDefaultTwoMonthRange(): DateRange {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  from.setHours(0, 0, 0, 0);
  const to = new Date(now.getFullYear(), now.getMonth() + 2, 1);
  to.setHours(0, 0, 0, 0);
  return { from, to };
}

export function ProyectosKanbanBoard({
  initialProyectos,
  isAdmin,
  showArchivados,
  clientes,
  usuarios,
  presupuestos,
  fromPresupuestoId = null,
  currentUserId = 0,
  canCreate = true,
  canEdit = true,
  canDelete = isAdmin,
  canChangeOthersStatus = true,
}: ProyectosKanbanBoardProps) {
  const router = useRouter();
  const [proyectos, setProyectos] = useState<ProyectoCard[]>(initialProyectos);

  // Vista activa: Kanban o Tabla
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [encargadoFilter, setEncargadoFilter] = useState<string>('ALL');
  const [selectedEstados, setSelectedEstados] = useState<ProyectoEstado[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() =>
    getDefaultTwoMonthRange()
  );
  const [dateField, setDateField] = useState<DateFieldFilter>('ANY');
  const [todayIso, setTodayIso] = useState('');

  // Drag & Drop
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ProyectoEstado | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    cardId: number;
    position: 'before' | 'after';
  } | null>(null);

  // Modales
  const [formOpen, setFormOpen] = useState(false);
  const [editingProyecto, setEditingProyecto] = useState<ProyectoCard | null>(null);
  const [defaultEstado, setDefaultEstado] = useState<ProyectoEstado>('COTIZADO');
  const [prefillPresupuesto, setPrefillPresupuesto] = useState<number | null>(null);
  const [facturarProyecto, setFacturarProyecto] = useState<ProyectoCard | null>(null);
  const [quickFacturasProyecto, setQuickFacturasProyecto] = useState<ProyectoCard | null>(null);
  const [cobranzaOpen, setCobranzaOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProyectoCard | null>(null);
  const [deleting, setDeleting] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const handledPrefillRef = useRef<number | null>(null);

  useEffect(() => {
    setProyectos(initialProyectos);
  }, [initialProyectos]);

  useEffect(() => {
    setTodayIso(new Date().toISOString().substring(0, 10));
  }, []);

  // Abrir modal automáticamente si viene desde /dashboard/presupuestos/[id]
  useEffect(() => {
    if (fromPresupuestoId && handledPrefillRef.current !== fromPresupuestoId) {
      handledPrefillRef.current = fromPresupuestoId;
      setDefaultEstado('COTIZADO');
      setPrefillPresupuesto(fromPresupuestoId);
      setFormOpen(true);
      router.replace('/dashboard/proyectos', { scroll: false });
    }
  }, [fromPresupuestoId, router]);

  // Socket.IO en vivo para sincronizar movimientos del Kanban
  useEffect(() => {
    const socketInstance = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('join-room', 'proyectos-board');
    });

    socketInstance.on('proyecto-updated-broadcast', () => {
      router.refresh();
    });

    socketRef.current = socketInstance;

    return () => {
      socketInstance.disconnect();
      socketRef.current = null;
    };
  }, [router]);

  const emitBoardUpdate = () => {
    if (socketRef.current) {
      socketRef.current.emit('proyecto-updated', {
        roomId: 'proyectos-board',
        action: 'board_updated',
      });
    }
  };

  // Lista única de encargados presentes
  const encargadosUnicos = useMemo(() => {
    const set = new Set<string>();
    for (const p of proyectos) {
      if (p.encargado_nombre) set.add(p.encargado_nombre);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [proyectos]);

  // Proyectos filtrados por texto, encargado y fecha (antes de filtrar por estado, para mostrar contadores exactos en las pills)
  const proyectosSinFiltroEstado = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return proyectos.filter((p) => {
      if (encargadoFilter !== 'ALL') {
        if (encargadoFilter === 'UNASSIGNED') {
          if (p.encargado_nombre) return false;
        } else if (p.encargado_nombre !== encargadoFilter) {
          return false;
        }
      }

      if (dateRange?.from) {
        let matchesDate = false;
        if (dateField === 'SOLICITUD') {
          matchesDate = isIsoInRange(p.fecha_solicitud, dateRange);
        } else if (dateField === 'INICIO') {
          matchesDate = isIsoInRange(p.fecha_inicio, dateRange);
        } else if (dateField === 'FIN') {
          matchesDate = isIsoInRange(p.fecha_fin, dateRange);
        } else {
          matchesDate =
            isIsoInRange(p.fecha_solicitud, dateRange) ||
            isIsoInRange(p.fecha_inicio, dateRange) ||
            isIsoInRange(p.fecha_fin, dateRange);
        }
        if (!matchesDate) return false;
      }

      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        String(p.id).includes(q) ||
        (p.cliente_nombre || '').toLowerCase().includes(q) ||
        (p.direccion || '').toLowerCase().includes(q) ||
        (p.encargado_nombre || '').toLowerCase().includes(q) ||
        (p.presupuesto_id ? String(p.presupuesto_id).includes(q) : false) ||
        (isAdmin && (p.numeros_factura || '').toLowerCase().includes(q))
      );
    });
  }, [proyectos, searchQuery, encargadoFilter, dateRange, dateField, isAdmin]);

  const filteredProyectos = useMemo(() => {
    if (selectedEstados.length === 0) return proyectosSinFiltroEstado;
    return proyectosSinFiltroEstado.filter((p) => selectedEstados.includes(p.estado));
  }, [proyectosSinFiltroEstado, selectedEstados]);

  const visibleColumns = useMemo(() => {
    if (selectedEstados.length === 0) return KANBAN_COLUMNS;
    return KANBAN_COLUMNS.filter((c) => selectedEstados.includes(c.id));
  }, [selectedEstados]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    encargadoFilter !== 'ALL' ||
    selectedEstados.length > 0 ||
    Boolean(dateRange?.from);

  const toggleEstadoFilter = (estado: ProyectoEstado) => {
    setSelectedEstados((prev) =>
      prev.includes(estado) ? prev.filter((e) => e !== estado) : [...prev, estado]
    );
  };

  const clearAllFilters = () => {
    setSearchQuery('');
    setEncargadoFilter('ALL');
    setSelectedEstados([]);
    setDateRange(undefined);
    setDateField('ANY');
  };

  // KPIs exclusivos ADMIN
  const kpis = useMemo(() => {
    if (!isAdmin) return null;
    const activos = proyectos.filter(
      (p) => !p.archivado && (p.estado === 'EN_PROCESO' || p.estado === 'STAND_BY')
    ).length;

    let pendientePago = 0;
    let totalCobrado = 0;
    let totalFacturado = 0;
    let gananciaEstimada = 0;

    for (const p of proyectos) {
      if (p.archivado) continue;
      pendientePago += Number(p.pendiente_pago || 0);
      totalCobrado += Number(p.total_pagado || 0);
      totalFacturado += Number(p.total_facturado || 0);
      if (p.costo_total !== null) {
        const rent = calcularRentabilidadProyecto({
          moneda: p.moneda,
          valor_uf: p.valor_uf,
          monto_neto: p.monto_neto,
          costo_total: p.costo_total,
        });
        if (rent.gananciaClp !== null) {
          gananciaEstimada += rent.gananciaClp;
        }
      }
    }

    return { activos, pendientePago, totalCobrado, totalFacturado, gananciaEstimada };
  }, [proyectos, isAdmin]);

  // Lógica unificada de movimiento y reordenamiento
  const moveCard = async (
    draggedId: number,
    targetEstado: ProyectoEstado,
    targetCardId?: number,
    position?: 'before' | 'after'
  ) => {
    const prev = proyectos;
    const draggedCard = prev.find((p) => p.id === draggedId);
    if (!draggedCard) return;
    if (targetCardId === draggedId) return;

    const sourceEstado = draggedCard.estado;
    const sameColumn = sourceEstado === targetEstado;

    const sourceWithoutDragged = sortColumnCards(
      prev.filter((p) => p.estado === sourceEstado && p.id !== draggedId)
    );

    const destBase = sameColumn
      ? [...sourceWithoutDragged]
      : sortColumnCards(prev.filter((p) => p.estado === targetEstado && p.id !== draggedId));

    let insertIndex = destBase.length;
    if (targetCardId !== undefined) {
      const idx = destBase.findIndex((c) => c.id === targetCardId);
      if (idx !== -1) {
        insertIndex = position === 'after' ? idx + 1 : idx;
      }
    }

    const updatedDragged: ProyectoCard = { ...draggedCard, estado: targetEstado };
    destBase.splice(insertIndex, 0, updatedDragged);

    const updatesMap = new Map<number, { estado: ProyectoEstado; orden_kanban: number }>();

    destBase.forEach((card, index) => {
      updatesMap.set(card.id, { estado: targetEstado, orden_kanban: index });
    });

    if (!sameColumn) {
      sourceWithoutDragged.forEach((card, index) => {
        updatesMap.set(card.id, { estado: sourceEstado, orden_kanban: index });
      });
    }

    const hasChanges = Array.from(updatesMap.entries()).some(([id, next]) => {
      const oldCard = prev.find((p) => p.id === id);
      return !oldCard || oldCard.estado !== next.estado || oldCard.orden_kanban !== next.orden_kanban;
    });

    if (!hasChanges) return;

    const nextProyectos = prev.map((p) => {
      const upd = updatesMap.get(p.id);
      return upd ? { ...p, estado: upd.estado, orden_kanban: upd.orden_kanban } : p;
    });
    setProyectos(nextProyectos);

    const batchUpdates = Array.from(updatesMap.entries()).map(([id, upd]) => ({
      id,
      estado: upd.estado,
      orden_kanban: upd.orden_kanban,
    }));

    const res = await reorderProyectosKanban(batchUpdates);
    if (!res.success) {
      setProyectos(prev);
      toast.error(res.error || 'No se pudo guardar el nuevo orden');
      return;
    }

    if (!sameColumn) {
      const colLabel = KANBAN_COLUMNS.find((c) => c.id === targetEstado)?.label || targetEstado;
      toast.success(`"${draggedCard.nombre}" movido a ${colLabel}`);
    }

    emitBoardUpdate();
    router.refresh();
  };

  const handleStatusChange = (proyectoId: number, nuevoEstado: ProyectoEstado) => {
    const target = proyectos.find((p) => p.id === proyectoId);
    if (
      target &&
      target.estado !== nuevoEstado &&
      !canChangeOthersStatus &&
      Number(target.encargado_id) !== currentUserId
    ) {
      toast.error('Solo puedes cambiar el estatus de tus proyectos asignados');
      return;
    }
    moveCard(proyectoId, nuevoEstado);
  };

  const handleNudgeCard = (
    proyectoId: number,
    colCards: ProyectoCard[],
    direction: 'up' | 'down'
  ) => {
    const idx = colCards.findIndex((c) => c.id === proyectoId);
    if (idx === -1) return;
    if (direction === 'up' && idx > 0) {
      const target = colCards[idx - 1];
      moveCard(proyectoId, target.estado, target.id, 'before');
    } else if (direction === 'down' && idx < colCards.length - 1) {
      const target = colCards[idx + 1];
      moveCard(proyectoId, target.estado, target.id, 'after');
    }
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, proyectoId: number) => {
    setDraggingId(proyectoId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(proyectoId));
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverColumn(null);
    setDropTarget(null);
  };

  const handleDragOverColumn = (e: React.DragEvent<HTMLDivElement>, colId: ProyectoEstado) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colId) {
      setDragOverColumn(colId);
    }
    if (dropTarget !== null) {
      setDropTarget(null);
    }
  };

  const handleCardDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    targetCardId: number,
    position: 'before' | 'after'
  ) => {
    e.dataTransfer.dropEffect = 'move';
    if (targetCardId === draggingId) return;
    const card = proyectos.find((p) => p.id === targetCardId);
    if (card && dragOverColumn !== card.estado) {
      setDragOverColumn(card.estado);
    }
    if (!dropTarget || dropTarget.cardId !== targetCardId || dropTarget.position !== position) {
      setDropTarget({ cardId: targetCardId, position });
    }
  };

  const handleCardDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetEstado: ProyectoEstado,
    targetCardId: number,
    position: 'before' | 'after'
  ) => {
    const rawId = e.dataTransfer.getData('text/plain');
    const proyectoId = Number(rawId) || draggingId;
    setDraggingId(null);
    setDragOverColumn(null);
    setDropTarget(null);
    if (proyectoId) {
      moveCard(proyectoId, targetEstado, targetCardId, position);
    }
  };

  const handleDropOnColumn = (e: React.DragEvent<HTMLDivElement>, colId: ProyectoEstado) => {
    e.preventDefault();
    const rawId = e.dataTransfer.getData('text/plain');
    const proyectoId = Number(rawId) || draggingId;
    setDraggingId(null);
    setDragOverColumn(null);
    setDropTarget(null);
    if (proyectoId) {
      moveCard(proyectoId, colId);
    }
  };

  const openNewModal = (estadoInicial: ProyectoEstado = 'COTIZADO') => {
    setEditingProyecto(null);
    setDefaultEstado(estadoInicial);
    setPrefillPresupuesto(null);
    setFormOpen(true);
  };

  const openEditModal = (proyecto: ProyectoCard) => {
    setEditingProyecto(proyecto);
    setPrefillPresupuesto(null);
    setFormOpen(true);
  };

  const openFacturarModal = (proyecto: ProyectoCard) => {
    if (proyecto.facturas_count > 0) {
      setQuickFacturasProyecto(proyecto);
    } else {
      setFacturarProyecto(proyecto);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteProyecto(deleteTarget.id);
    setDeleting(false);
    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar el proyecto');
      return;
    }
    setProyectos((prev) => prev.filter((p) => p.id !== deleteTarget.id));
    toast.success(`Proyecto #${deleteTarget.id} eliminado`);
    setDeleteTarget(null);
    emitBoardUpdate();
    router.refresh();
  };

  const toggleArchivados = () => {
    const nextUrl = showArchivados
      ? '/dashboard/proyectos'
      : '/dashboard/proyectos?archivados=true';
    router.push(nextUrl);
  };

  const gridColsClass =
    visibleColumns.length === 1
      ? 'grid-cols-1'
      : visibleColumns.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3';

  return (
    <div className="w-full max-w-full space-y-5">
      {/* Header 100% responsive */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Proyectos</h1>
          <p className="text-sm text-zinc-500">
            Arrastra las tarjetas para cambiar de estado u ordenarlas a tu gusto.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Selector de Vista: Kanban / Tabla */}
          <div className="inline-flex items-center p-0.5 bg-zinc-100 border border-zinc-200 rounded-lg h-9">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Tabla
            </button>
          </div>

          {(isAdmin || canEdit) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleArchivados}
              className={
                showArchivados
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 h-9'
                  : 'text-zinc-600 h-9'
              }
            >
              <Archive className="w-4 h-4 mr-1.5" />
              {showArchivados ? 'Ocultar Archivados' : 'Archivados'}
            </Button>
          )}

          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCobranzaOpen(true)}
              className="border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 font-semibold h-9"
            >
              <FileSpreadsheet className="w-4 h-4 mr-1.5" />
              Cobranza Pendiente
            </Button>
          )}

          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => openNewModal('COTIZADO')}
              className="bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm font-medium h-9 px-3.5"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Nuevo Proyecto
            </Button>
          )}
        </div>
      </div>

      {/* Tarjetas de Estadísticas Top (mismo estilo que Inicio / Dashboard) */}
      {isAdmin && kpis && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Proyectos Activos</CardTitle>
              <Briefcase className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpis.activos}</div>
              <p className="text-xs text-muted-foreground">En proceso o Stand by</p>
            </CardContent>
          </Card>

          <Card
            className="cursor-pointer hover:bg-zinc-50/60 transition-colors"
            onClick={() => setCobranzaOpen(true)}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pendiente por Pago</CardTitle>
              <Receipt className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCLP(kpis.pendientePago)}</div>
              <p className="text-xs text-muted-foreground">Clic para ver detalle / Excel</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Cobrado</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCLP(kpis.totalCobrado)}</div>
              <p className="text-xs text-muted-foreground">
                Facturado total: {formatCLP(kpis.totalFacturado)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ganancia Neta Estimada</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCLP(kpis.gananciaEstimada)}</div>
              <p className="text-xs text-muted-foreground">Neto proyectos − costos</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Panel de Filtros 100% responsive (Búsqueda + Encargado + Fechas + Estados) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          {/* Buscador */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAdmin
                  ? 'Buscar proyecto, cliente, encargado, cotización o factura...'
                  : 'Buscar proyecto, cliente, encargado o cotización...'
              }
              className="pl-9 bg-white h-9"
            />
          </div>

          {/* Encargado */}
          <Select value={encargadoFilter} onValueChange={setEncargadoFilter}>
            <SelectTrigger className="w-full lg:w-[190px] bg-white h-9">
              <SelectValue placeholder="Encargado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los encargados</SelectItem>
              <SelectItem value="UNASSIGNED">Sin encargado</SelectItem>
              {encargadosUnicos.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filtro por fechas */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <Select
              value={dateField}
              onValueChange={(v) => setDateField(v as DateFieldFilter)}
            >
              <SelectTrigger className="w-full sm:w-[145px] bg-white h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ANY">Cualquier fecha</SelectItem>
                <SelectItem value="SOLICITUD">F. Solicitud</SelectItem>
                <SelectItem value="INICIO">F. Inicio</SelectItem>
                <SelectItem value="FIN">F. Fin</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <DatePickerWithRange
                date={dateRange}
                setDate={setDateRange}
                className="flex-1 sm:flex-none [&>button]:h-9 [&>button]:sm:min-w-[230px] [&>button]:text-xs"
              />
              {dateRange?.from && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 text-zinc-500 hover:text-rose-600"
                  onClick={() => setDateRange(undefined)}
                  title="Limpiar rango de fechas"
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Filtro de Estados (pills interactivas) */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-zinc-100">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Estados:
          </span>

          <button
            type="button"
            onClick={() => setSelectedEstados([])}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
              selectedEstados.length === 0
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
            }`}
          >
            Todos
            <span className="opacity-80">({proyectosSinFiltroEstado.length})</span>
          </button>

          {KANBAN_COLUMNS.map((col) => {
            const count = proyectosSinFiltroEstado.filter((p) => p.estado === col.id).length;
            const active = selectedEstados.includes(col.id);
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => toggleEstadoFilter(col.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white border-zinc-900 shadow-2xs'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                {col.label}
                <span className={active ? 'text-zinc-300' : 'text-zinc-400'}>({count})</span>
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline px-2 py-1"
            >
              <RotateCcw className="w-3 h-3" />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Vista Tabla o Vista Kanban */}
      {viewMode === 'table' ? (
        <ProyectosTableView
          proyectos={sortColumnCards(filteredProyectos)}
          isAdmin={isAdmin}
          canEdit={canEdit}
          canDelete={canDelete}
          onStatusChange={handleStatusChange}
          onEdit={openEditModal}
          onFacturar={openFacturarModal}
          onDelete={(p) => setDeleteTarget(p)}
        />
      ) : (
        <div className={`grid ${gridColsClass} gap-4 items-start w-full`}>
        {visibleColumns.map((col) => {
          const colCards = sortColumnCards(
            filteredProyectos.filter((p) => p.estado === col.id)
          );
          const colTotalClp = colCards.reduce((acc, p) => {
            if (p.moneda === 'CLP') return acc + p.total;
            if (p.moneda === 'UF' && p.valor_uf) return acc + Math.round(p.total * p.valor_uf);
            return acc;
          }, 0);
          const isOver = dragOverColumn === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => handleDragOverColumn(e, col.id)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  if (dragOverColumn === col.id) setDragOverColumn(null);
                }
              }}
              onDrop={(e) => handleDropOnColumn(e, col.id)}
              className={`w-full min-w-0 rounded-xl border border-zinc-200/90 border-t-4 ${col.borderAccent} bg-zinc-50/80 flex flex-col transition-all ${
                isOver ? 'ring-2 ring-blue-400 bg-blue-50/40' : ''
              }`}
            >
              {/* Header de columna */}
              <div className={`px-3.5 py-3 rounded-t-lg border-b border-zinc-200/70 ${col.headerBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${col.dotColor}`} />
                    <h2 className="font-bold text-sm text-zinc-900 truncate">{col.label}</h2>
                    <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-white text-zinc-700 border border-zinc-200 text-xs font-bold">
                      {colCards.length}
                    </span>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => openNewModal(col.id)}
                      className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-white/80 transition-colors shrink-0"
                      title={`Nuevo proyecto en ${col.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {isAdmin && colTotalClp > 0 && (
                  <div className="mt-1 text-[11px] font-semibold text-zinc-600">
                    Total col: {formatCLP(colTotalClp)}
                  </div>
                )}
              </div>

              {/* Lista de tarjetas */}
              <div className="p-2.5 space-y-2.5 min-h-[160px] max-h-[65vh] overflow-y-auto">
                {colCards.length === 0 ? (
                  <div className="h-24 rounded-lg border border-dashed border-zinc-300/80 flex flex-col items-center justify-center text-center px-4 text-xs text-zinc-400">
                    <span>Sin proyectos en {col.label}</span>
                    <span className="text-[11px] mt-0.5">Arrastra una tarjeta aquí</span>
                  </div>
                ) : (
                  colCards.map((proyecto, index) => (
                    <ProyectoKanbanCard
                      key={proyecto.id}
                      proyecto={proyecto}
                      isAdmin={isAdmin}
                      canEdit={canEdit}
                      canDelete={canDelete}
                      todayIso={todayIso}
                      onStatusChange={handleStatusChange}
                      onEdit={openEditModal}
                      onFacturar={openFacturarModal}
                      onDelete={(p) => setDeleteTarget(p)}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onCardDragOver={handleCardDragOver}
                      onCardDrop={handleCardDrop}
                      onMoveUp={() => handleNudgeCard(proyecto.id, colCards, 'up')}
                      onMoveDown={() => handleNudgeCard(proyecto.id, colCards, 'down')}
                      canMoveUp={index > 0}
                      canMoveDown={index < colCards.length - 1}
                      dropPosition={
                        dropTarget?.cardId === proyecto.id ? dropTarget.position : null
                      }
                      isDragging={draggingId === proyecto.id}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* Modal Crear / Editar Proyecto */}
      <ProyectoFormModal
        open={formOpen}
        onOpenChange={(isOpen) => {
          setFormOpen(isOpen);
          if (!isOpen) setEditingProyecto(null);
        }}
        proyecto={editingProyecto}
        defaultEstado={defaultEstado}
        prefillPresupuestoId={prefillPresupuesto}
        clientes={clientes}
        usuarios={usuarios}
        presupuestos={presupuestos}
        onSaved={() => {
          emitBoardUpdate();
          router.refresh();
        }}
      />

      {/* Modal Crear primera factura directo desde tarjeta (Solo ADMIN) */}
      {isAdmin && facturarProyecto && (
        <ProyectoFacturaModal
          open={Boolean(facturarProyecto)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setFacturarProyecto(null);
          }}
          proyectoId={facturarProyecto.id}
          proyectoNetoClp={
            facturarProyecto.moneda === 'CLP'
              ? facturarProyecto.monto_neto
              : facturarProyecto.valor_uf
              ? Math.round(facturarProyecto.monto_neto * facturarProyecto.valor_uf)
              : 0
          }
          saldoNetoPorFacturar={
            facturarProyecto.moneda === 'CLP'
              ? facturarProyecto.monto_neto
              : facturarProyecto.valor_uf
              ? Math.round(facturarProyecto.monto_neto * facturarProyecto.valor_uf)
              : 0
          }
          onSaved={() => {
            setFacturarProyecto(null);
            emitBoardUpdate();
            router.refresh();
          }}
        />
      )}

      {/* Modal Gestionar/Editar facturas existentes desde tarjeta (Solo ADMIN) */}
      {isAdmin && quickFacturasProyecto && (
        <ProyectoFacturasQuickModal
          open={Boolean(quickFacturasProyecto)}
          onOpenChange={(isOpen) => {
            if (!isOpen) setQuickFacturasProyecto(null);
          }}
          proyectoId={quickFacturasProyecto.id}
          proyectoNombre={quickFacturasProyecto.nombre}
          proyectoNetoClp={
            quickFacturasProyecto.moneda === 'CLP'
              ? quickFacturasProyecto.monto_neto
              : quickFacturasProyecto.valor_uf
              ? Math.round(quickFacturasProyecto.monto_neto * quickFacturasProyecto.valor_uf)
              : 0
          }
          aplicaIva={quickFacturasProyecto.aplica_iva}
          onUpdated={() => {
            emitBoardUpdate();
            router.refresh();
          }}
        />
      )}

      {/* Modal Cobranza Pendiente (Solo ADMIN) */}
      {isAdmin && (
        <CobranzaPendienteModal open={cobranzaOpen} onOpenChange={setCobranzaOpen} />
      )}

      {/* Modal Confirmar Eliminación */}
      {canDelete && (
        <Dialog
          open={Boolean(deleteTarget)}
          onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
        >
          <DialogContent className="sm:max-w-md bg-white">
            <DialogHeader>
              <DialogTitle>Eliminar proyecto</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de eliminar <strong>{deleteTarget?.nombre}</strong>? También se eliminarán sus requerimientos y facturas asociadas. Esta acción no se puede deshacer.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-row justify-end gap-2 mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Eliminar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
