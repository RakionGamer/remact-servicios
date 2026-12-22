'use client';

import { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import { useRouter } from 'next/navigation';
import { io as ClientIO, Socket } from 'socket.io-client';
import { DateRange } from 'react-day-picker';
import {
  TAREA_PRIORIDADES,
  TAREA_STATUSES,
  Tarea,
  TareaStatus,
} from '@/types/tareas';
import { formatDateCL } from '@/types/proyectos';
import { deleteTarea, updateTareaStatus } from '@/actions/tareas';
import { TareasFormModal } from '@/components/tareas/TareasFormModal';
import { SimpleUsuario } from '@/components/proyectos/ProyectoFormModal';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePickerWithRange } from '@/components/ui/date-range-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  LayoutGrid,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Table as TableIcon,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface TareasClientProps {
  initialTareas: Tarea[];
  isAdmin: boolean;
  currentUserId: number;
  usuarios: SimpleUsuario[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canChangeOthersStatus?: boolean;
}

const KANBAN_COLUMN_STYLES: Record<
  TareaStatus,
  { headerBg: string; borderAccent: string }
> = {
  PENDIENTE: {
    headerBg: 'bg-zinc-100/80',
    borderAccent: 'border-t-zinc-400',
  },
  EN_CURSO: {
    headerBg: 'bg-blue-50/80',
    borderAccent: 'border-t-blue-500',
  },
  COMPLETADA: {
    headerBg: 'bg-emerald-50/80',
    borderAccent: 'border-t-emerald-500',
  },
  CANCELADA: {
    headerBg: 'bg-rose-50/80',
    borderAccent: 'border-t-rose-500',
  },
};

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

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function TareasClient({
  initialTareas,
  isAdmin,
  currentUserId,
  usuarios,
  canCreate = true,
  canEdit = true,
  canDelete = isAdmin,
  canChangeOthersStatus = true,
}: TareasClientProps) {
  const router = useRouter();
  const [tareas, setTareas] = useState<Tarea[]>(initialTareas);
  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [draggedTareaId, setDraggedTareaId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TareaStatus | null>(null);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<'ALL' | TareaStatus>('ALL');
  const [asignadoFilter, setAsignadoFilter] = useState<string>('ALL');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  // Modales
  const [formOpen, setFormOpen] = useState(false);
  const [editingTarea, setEditingTarea] = useState<Tarea | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Tarea | null>(null);
  const [deleting, setDeleting] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    setTareas(initialTareas);
  }, [initialTareas]);

  useEffect(() => {
    const socketInstance = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('join-room', 'tareas-list');
    });

    socketInstance.on('tarea-updated-broadcast', () => {
      router.refresh();
    });

    socketRef.current = socketInstance;

    return () => {
      socketInstance.disconnect();
      socketRef.current = null;
    };
  }, [router]);

  const emitUpdate = () => {
    if (socketRef.current) {
      socketRef.current.emit('tarea-updated', {
        roomId: 'tareas-list',
        action: 'list_updated',
      });
    }
  };

  const todayIso = useMemo(() => getTodayIso(), []);

  const kpis = useMemo(() => {
    const total = tareas.length;
    const pendientes = tareas.filter(
      (t) => t.status === 'PENDIENTE' || t.status === 'EN_CURSO'
    ).length;
    const completadas = tareas.filter((t) => t.status === 'COMPLETADA').length;
    const vencidas = tareas.filter(
      (t) =>
        (t.status === 'PENDIENTE' || t.status === 'EN_CURSO') &&
        t.fecha_realizacion &&
        t.fecha_realizacion < todayIso
    ).length;
    return { total, pendientes, completadas, vencidas };
  }, [tareas, todayIso]);

  const misTareasActivasCount = useMemo(
    () =>
      tareas.filter(
        (t) =>
          t.asignado_id === currentUserId &&
          (t.status === 'PENDIENTE' || t.status === 'EN_CURSO')
      ).length,
    [tareas, currentUserId]
  );

  const asignadoOptions = useMemo(() => {
    const userOptions = usuarios
      .filter((u) => u.rol === 'ADMIN' || u.rol === 'VENDEDOR')
      .map((u) => ({
        value: `USER:${u.id}`,
        label: u.nombre,
      }));

    const seenNames = new Set(userOptions.map((o) => o.label.trim().toLowerCase()));
    const manualOptions: { value: string; label: string }[] = [];

    for (const t of tareas) {
      if (!t.asignado_id && t.asignado_nombre) {
        const cleanName = t.asignado_nombre.trim();
        const key = cleanName.toLowerCase();
        if (cleanName && !seenNames.has(key)) {
          seenNames.add(key);
          manualOptions.push({
            value: `NAME:${cleanName}`,
            label: cleanName,
          });
        }
      }
    }

    manualOptions.sort((a, b) => a.label.localeCompare(b.label, 'es'));
    return [...userOptions, ...manualOptions];
  }, [usuarios, tareas]);

  const filteredTareas = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return tareas.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;

      if (asignadoFilter === 'MINE') {
        if (t.asignado_id !== currentUserId) return false;
      } else if (asignadoFilter === 'UNASSIGNED') {
        if (t.asignado_id || (t.asignado_nombre || '').trim()) return false;
      } else if (asignadoFilter.startsWith('USER:')) {
        const targetId = Number(asignadoFilter.slice(5));
        if (t.asignado_id !== targetId) return false;
      } else if (asignadoFilter.startsWith('NAME:')) {
        const targetName = asignadoFilter.slice(5).trim().toLowerCase();
        if (
          t.asignado_id ||
          (t.asignado_nombre || '').trim().toLowerCase() !== targetName
        ) {
          return false;
        }
      }

      if (dateRange?.from) {
        const dateToCheck = t.fecha_realizacion || t.fecha;
        if (!isIsoInRange(dateToCheck, dateRange)) return false;
      }

      if (!q) return true;
      return (
        t.titulo.toLowerCase().includes(q) ||
        (t.descripcion || '').toLowerCase().includes(q) ||
        (t.asignado_nombre || '').toLowerCase().includes(q)
      );
    });
  }, [tareas, deferredSearch, statusFilter, asignadoFilter, dateRange, currentUserId]);

  const groupedByStatus = useMemo(() => {
    const groups: Record<TareaStatus, Tarea[]> = {
      PENDIENTE: [],
      EN_CURSO: [],
      COMPLETADA: [],
      CANCELADA: [],
    };
    for (const t of filteredTareas) {
      groups[t.status]?.push(t);
    }
    return groups;
  }, [filteredTareas]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'ALL' ||
    asignadoFilter !== 'ALL' ||
    Boolean(dateRange?.from);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setAsignadoFilter('ALL');
    setDateRange(undefined);
  };

  const canChangeStatusFor = (t: Tarea) =>
    canChangeOthersStatus || Number(t.asignado_id) === currentUserId;

  const handleStatusChange = async (id: number, nextStatus: TareaStatus) => {
    const current = tareas.find((t) => t.id === id);
    if (!current || current.status === nextStatus) return;
    if (!canChangeStatusFor(current)) {
      toast.error('Solo puedes cambiar el estatus de tus tareas asignadas');
      return;
    }

    const prev = tareas;
    setTareas((curr) => curr.map((t) => (t.id === id ? { ...t, status: nextStatus } : t)));

    const res = await updateTareaStatus(id, nextStatus);
    if (!res.success) {
      setTareas(prev);
      toast.error(res.error || 'No se pudo actualizar el estado');
      return;
    }

    toast.success('Estado actualizado');
    emitUpdate();
    router.refresh();
  };

  const handleDropOnColumn = async (targetStatus: TareaStatus) => {
    setDragOverCol(null);
    if (draggedTareaId === null) return;
    const id = draggedTareaId;
    setDraggedTareaId(null);
    await handleStatusChange(id, targetStatus);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteTarea(deleteTarget.id);
    setDeleting(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar la tarea');
      return;
    }

    setTareas((curr) => curr.filter((t) => t.id !== deleteTarget.id));
    setDeleteTarget(null);
    toast.success('Tarea eliminada');
    emitUpdate();
    router.refresh();
  };

  const getPrioridadConfig = (prioridad: Tarea['prioridad']) =>
    TAREA_PRIORIDADES.find((p) => p.value === prioridad) || TAREA_PRIORIDADES[1];

  const isOverdue = (t: Tarea) =>
    (t.status === 'PENDIENTE' || t.status === 'EN_CURSO') &&
    Boolean(t.fecha_realizacion) &&
    (t.fecha_realizacion as string) < todayIso;

  return (
    <div className="w-full max-w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Tareas</h1>
          <p className="text-sm text-zinc-500">
            Organiza pendientes, fechas de realización, responsables y seguimiento para que nada se olvide.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'kanban'
                  ? 'bg-zinc-900 text-white'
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
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Tabla
            </button>
          </div>

          {canCreate && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingTarea(null);
                setFormOpen(true);
              }}
              className="bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm font-medium h-9 px-3.5 shrink-0"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Nueva Tarea
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Tareas</CardTitle>
            <ListTodo className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.total}</div>
            <p className="text-xs text-muted-foreground">Registradas en el sistema</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pendientes / En curso</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.pendientes}</div>
            <p className="text-xs text-muted-foreground">Por realizar</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Completadas</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.completadas}</div>
            <p className="text-xs text-muted-foreground">Tareas finalizadas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Atrasadas</CardTitle>
            <AlertCircle className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${kpis.vencidas > 0 ? 'text-rose-600' : ''}`}>
              {kpis.vencidas}
            </div>
            <p className="text-xs text-muted-foreground">Con fecha de realización vencida</p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por tarea, detalle o responsable..."
              className="pl-9 bg-white h-9"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'ALL' | TareaStatus)}
          >
            <SelectTrigger className="w-full lg:w-[170px] bg-white h-9">
              <SelectValue placeholder="Estatus" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los estatus</SelectItem>
              {TAREA_STATUSES.map((st) => (
                <SelectItem key={st.value} value={st.value}>
                  <span className="inline-flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${st.dotColor}`} />
                    {st.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant={asignadoFilter === 'MINE' ? 'default' : 'outline'}
            onClick={() =>
              setAsignadoFilter((curr) => (curr === 'MINE' ? 'ALL' : 'MINE'))
            }
            className={`h-9 px-3.5 text-sm font-medium shrink-0 gap-2 ${
              asignadoFilter === 'MINE'
                ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
            title="Filtrar mis tareas pendientes o en curso"
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>Mis tareas</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${
                asignadoFilter === 'MINE'
                  ? 'bg-white/20 text-white'
                  : misTareasActivasCount > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-zinc-100 text-zinc-600'
              }`}
            >
              {misTareasActivasCount}
            </span>
          </Button>

          <Select value={asignadoFilter} onValueChange={setAsignadoFilter}>
            <SelectTrigger className="w-full lg:w-[190px] bg-white h-9">
              <SelectValue placeholder="Asignado a" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los asignados</SelectItem>
              <SelectItem value="MINE">Mis tareas</SelectItem>
              <SelectItem value="UNASSIGNED">Sin asignar</SelectItem>
              {asignadoOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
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
                className="h-9 w-9 shrink-0 text-zinc-500 hover:text-zinc-900"
                onClick={() => setDateRange(undefined)}
                title="Limpiar rango de fechas"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-xs">
            <span className="text-zinc-500">
              Mostrando <strong>{filteredTareas.length}</strong> de {tareas.length} tareas
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:text-zinc-900 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* Vista Kanban */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {TAREA_STATUSES.map((col) => {
            const colTasks = groupedByStatus[col.value] || [];
            const colStyle = KANBAN_COLUMN_STYLES[col.value];
            const isDragTarget = dragOverCol === col.value;

            return (
              <div
                key={col.value}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.value) setDragOverCol(col.value);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.value) setDragOverCol(null);
                }}
                onDrop={() => handleDropOnColumn(col.value)}
                className={`rounded-xl border border-zinc-200 border-t-4 ${colStyle.borderAccent} bg-zinc-50/70 transition-colors min-h-[320px] flex flex-col ${
                  isDragTarget ? 'ring-2 ring-zinc-900/20 bg-zinc-100/80' : ''
                }`}
              >
                <div
                  className={`px-3.5 py-2.5 border-b border-zinc-200/80 flex items-center justify-between rounded-t-lg ${colStyle.headerBg}`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.dotColor}`} />
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-800">
                      {col.label}
                    </span>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white text-zinc-700 border border-zinc-200 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="border border-dashed border-zinc-200 rounded-lg p-6 text-center text-xs text-zinc-400">
                      Arrastra una tarea aquí
                    </div>
                  ) : (
                    colTasks.map((t) => {
                      const prio = getPrioridadConfig(t.prioridad);
                      const overdue = isOverdue(t);

                      return (
                        <div
                          key={t.id}
                          draggable
                          onDragStart={() => setDraggedTareaId(t.id)}
                          onDragEnd={() => {
                            setDraggedTareaId(null);
                            setDragOverCol(null);
                          }}
                          className={`bg-white rounded-lg border border-zinc-200 p-3 shadow-xs hover:shadow-sm transition-all cursor-grab active:cursor-grabbing space-y-2.5 ${
                            draggedTareaId === t.id ? 'opacity-50' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                              #{t.id}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${prio.badgeClass}`}
                            >
                              {prio.label}
                            </span>
                          </div>

                          <div>
                            <p
                              className={`text-sm font-semibold leading-snug ${
                                t.status === 'COMPLETADA'
                                  ? 'line-through text-zinc-400'
                                  : 'text-zinc-900'
                              }`}
                            >
                              {t.titulo}
                            </p>
                            {t.descripcion && (
                              <p className="text-xs text-zinc-500 mt-1 line-clamp-2">
                                {t.descripcion}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1 text-[11px] text-zinc-600 pt-1 border-t border-zinc-100">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 truncate">
                                <UserCheck className="w-3 h-3 text-zinc-400 shrink-0" />
                                <span className="truncate">
                                  {t.asignado_nombre || 'Sin asignar'}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums text-zinc-500 shrink-0">
                                <Calendar className="w-3 h-3 text-zinc-400" />
                                {formatDateCL(t.fecha)}
                              </span>
                            </div>

                            {t.fecha_realizacion && (
                              <div
                                className={`flex items-center gap-1 tabular-nums ${
                                  overdue ? 'text-rose-600 font-semibold' : 'text-zinc-500'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" />
                                Realización: {formatDateCL(t.fecha_realizacion)}
                                {overdue && ' (Atrasada)'}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-1">
                            <Select
                              value={t.status}
                              disabled={!canChangeStatusFor(t)}
                              onValueChange={(val) =>
                                handleStatusChange(t.id, val as TareaStatus)
                              }
                            >
                              <SelectTrigger className="h-7 text-[11px] bg-zinc-50 border-zinc-200 flex-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {TAREA_STATUSES.map((st) => (
                                  <SelectItem
                                    key={st.value}
                                    value={st.value}
                                    className="text-xs"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className={`w-2 h-2 rounded-full ${st.dotColor}`}
                                      />
                                      {st.label}
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {canEdit && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-zinc-500 hover:text-zinc-900 shrink-0"
                                onClick={() => {
                                  setEditingTarea(t);
                                  setFormOpen(true);
                                }}
                                title="Editar tarea"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                            )}

                            {canDelete && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-zinc-400 hover:text-zinc-900 shrink-0"
                                onClick={() => setDeleteTarget(t)}
                                title="Eliminar tarea"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : filteredTareas.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-sm text-zinc-500">
          No hay tareas registradas para los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Vista Móvil (Tabla) */}
          <div className="lg:hidden bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200 overflow-hidden">
            {filteredTareas.map((t) => {
              const prio = getPrioridadConfig(t.prioridad);
              const overdue = isOverdue(t);
              return (
                <div key={t.id} className="p-4 space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                        #{t.id}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${prio.badgeClass}`}
                      >
                        Prioridad {prio.label}
                      </span>
                    </div>
                    <p
                      className={`font-semibold text-sm leading-snug ${
                        t.status === 'COMPLETADA'
                          ? 'line-through text-zinc-400'
                          : 'text-zinc-900'
                      }`}
                    >
                      {t.titulo}
                    </p>
                    {t.descripcion && (
                      <p className="text-xs text-zinc-500">{t.descripcion}</p>
                    )}
                    <div className="text-xs text-zinc-600 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="w-3 h-3 text-zinc-400" />
                        Creada: {formatDateCL(t.fecha)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 tabular-nums ${
                          overdue ? 'text-rose-600 font-semibold' : ''
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        Realización:{' '}
                        {t.fecha_realizacion ? formatDateCL(t.fecha_realizacion) : 'Sin fecha'}
                      </span>
                      {t.asignado_nombre && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-zinc-400" />
                          {t.asignado_nombre}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                    <Select
                      value={t.status}
                      disabled={!canChangeStatusFor(t)}
                      onValueChange={(val) => handleStatusChange(t.id, val as TareaStatus)}
                    >
                      <SelectTrigger className="h-8 text-xs bg-white w-[150px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TAREA_STATUSES.map((st) => (
                          <SelectItem key={st.value} value={st.value} className="text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full ${st.dotColor}`} />
                              {st.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <div className="flex items-center gap-1.5 ml-auto">
                      {canEdit && (
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 bg-white text-zinc-600 hover:text-zinc-900"
                          onClick={() => {
                            setEditingTarea(t);
                            setFormOpen(true);
                          }}
                          title="Editar tarea"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900"
                          onClick={() => setDeleteTarget(t)}
                          title="Eliminar tarea"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Vista Desktop (Tabla con anchos balanceados) */}
          <div className="hidden lg:block bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <Table className="table-fixed w-full">
              <TableHeader className="bg-zinc-50/80">
                <TableRow>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[30%]">
                    Tarea
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[16%]">
                    Asignado a
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[10%]">
                    Fecha
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[12%]">
                    F. Realización
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[9%]">
                    Prioridad
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[14%]">
                    Estatus
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[9%]">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTareas.map((t) => {
                  const prio = getPrioridadConfig(t.prioridad);
                  const overdue = isOverdue(t);
                  return (
                    <TableRow key={t.id} className="hover:bg-zinc-50/60">
                      <TableCell className="align-middle py-3.5 pr-4">
                        <div
                          className={`font-medium text-sm truncate ${
                            t.status === 'COMPLETADA'
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-900'
                          }`}
                          title={t.titulo}
                        >
                          {t.titulo}
                        </div>
                        {t.descripcion && (
                          <div className="text-xs text-zinc-500 mt-0.5 truncate">
                            {t.descripcion}
                          </div>
                        )}
                      </TableCell>

                      <TableCell className="align-middle py-3.5 text-sm font-medium text-zinc-800 truncate">
                        {t.asignado_nombre || (
                          <span className="text-zinc-400 font-normal">Sin asignar</span>
                        )}
                      </TableCell>

                      <TableCell className="align-middle py-3.5 text-sm text-zinc-700 tabular-nums whitespace-nowrap">
                        {formatDateCL(t.fecha)}
                      </TableCell>

                      <TableCell className="align-middle py-3.5 text-sm tabular-nums whitespace-nowrap">
                        {t.fecha_realizacion ? (
                          <span
                            className={
                              overdue
                                ? 'text-rose-600 font-semibold'
                                : 'text-zinc-700'
                            }
                          >
                            {formatDateCL(t.fecha_realizacion)}
                            {overdue && ' (Atrasada)'}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Sin fecha</span>
                        )}
                      </TableCell>

                      <TableCell className="align-middle py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${prio.badgeClass}`}
                        >
                          {prio.label}
                        </span>
                      </TableCell>

                      <TableCell className="align-middle py-3.5">
                        <Select
                          value={t.status}
                          disabled={!canChangeStatusFor(t)}
                          onValueChange={(val) =>
                            handleStatusChange(t.id, val as TareaStatus)
                          }
                        >
                          <SelectTrigger className="h-8 text-xs font-medium bg-white border-zinc-200 w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TAREA_STATUSES.map((st) => (
                              <SelectItem key={st.value} value={st.value} className="text-xs">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={`w-2 h-2 rounded-full ${st.dotColor}`} />
                                  {st.label}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>

                      <TableCell className="align-middle py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                              onClick={() => {
                                setEditingTarea(t);
                                setFormOpen(true);
                              }}
                              title="Editar tarea"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                              onClick={() => setDeleteTarget(t)}
                              title="Eliminar tarea"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {/* Modal Crear / Editar */}
      <TareasFormModal
        open={formOpen}
        onOpenChange={(isOpen) => {
          setFormOpen(isOpen);
          if (!isOpen) setEditingTarea(null);
        }}
        tarea={editingTarea}
        usuarios={usuarios}
        onSaved={() => {
          emitUpdate();
          router.refresh();
        }}
      />

      {/* Modal Confirmar Eliminación */}
      {isAdmin && (
        <Dialog
          open={Boolean(deleteTarget)}
          onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
        >
          <DialogContent className="sm:max-w-md bg-white">
            <DialogHeader>
              <DialogTitle>Eliminar tarea</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de eliminar la tarea <strong>{deleteTarget?.titulo}</strong>? Esta acción no se puede deshacer.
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
