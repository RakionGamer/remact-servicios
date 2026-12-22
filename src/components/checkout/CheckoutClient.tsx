'use client';

import { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import { useRouter } from 'next/navigation';
import { io as ClientIO, Socket } from 'socket.io-client';
import { DateRange } from 'react-day-picker';
import { CHECKOUT_STATUSES, CheckoutStatus, CheckoutVisita } from '@/types/checkout';
import { formatDateCL } from '@/types/proyectos';
import {
  deleteCheckoutVisita,
  toggleCheckoutCandado,
  updateCheckoutStatus,
} from '@/actions/checkout';
import { CheckoutFormModal } from '@/components/checkout/CheckoutFormModal';
import { SimpleCliente, SimpleUsuario } from '@/components/proyectos/ProyectoFormModal';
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
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface CheckoutClientProps {
  initialVisitas: CheckoutVisita[];
  isAdmin: boolean;
  currentUserId: number;
  clientes: SimpleCliente[];
  usuarios: SimpleUsuario[];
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

export function CheckoutClient({
  initialVisitas,
  isAdmin,
  currentUserId,
  clientes,
  usuarios,
}: CheckoutClientProps) {
  const router = useRouter();
  const [visitas, setVisitas] = useState<CheckoutVisita[]>(initialVisitas);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [statusFilter, setStatusFilter] = useState<'ALL' | CheckoutStatus>('ALL');
  const [personaFilter, setPersonaFilter] = useState<string>('ALL');
  const [candadoFilter, setCandadoFilter] = useState<'ALL' | 'SI' | 'NO'>('ALL');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  // Modales
  const [formOpen, setFormOpen] = useState(false);
  const [editingVisita, setEditingVisita] = useState<CheckoutVisita | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CheckoutVisita | null>(null);
  const [deleting, setDeleting] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    setVisitas(initialVisitas);
  }, [initialVisitas]);

  useEffect(() => {
    const socketInstance = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('join-room', 'checkout-list');
    });

    socketInstance.on('checkout-updated-broadcast', () => {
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
      socketRef.current.emit('checkout-updated', {
        roomId: 'checkout-list',
        action: 'list_updated',
      });
    }
  };

  const kpis = useMemo(() => {
    const total = visitas.length;
    const pendientes = visitas.filter(
      (v) => v.status === 'PENDIENTE' || v.status === 'EN_CURSO'
    ).length;
    const completadas = visitas.filter((v) => v.status === 'COMPLETADO').length;
    const conCandado = visitas.filter((v) => v.candado).length;
    return { total, pendientes, completadas, conCandado };
  }, [visitas]);

  const personaOptions = useMemo(() => {
    const userOptions = usuarios
      .filter((u) => u.rol === 'ADMIN' || u.rol === 'VENDEDOR')
      .map((u) => ({
        value: `USER:${u.id}`,
        label: u.nombre,
      }));

    const seenNames = new Set(userOptions.map((o) => o.label.trim().toLowerCase()));
    const manualOptions: { value: string; label: string }[] = [];

    for (const v of visitas) {
      if (!v.persona_asignada_id && v.persona_asignada_nombre) {
        const cleanName = v.persona_asignada_nombre.trim();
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
  }, [usuarios, visitas]);

  const filteredVisitas = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return visitas.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      if (personaFilter === 'MINE') {
        if (v.persona_asignada_id !== currentUserId) return false;
      } else if (personaFilter === 'UNASSIGNED') {
        if (v.persona_asignada_id || (v.persona_asignada_nombre || '').trim()) return false;
      } else if (personaFilter.startsWith('USER:')) {
        const targetId = Number(personaFilter.slice(5));
        if (v.persona_asignada_id !== targetId) return false;
      } else if (personaFilter.startsWith('NAME:')) {
        const targetName = personaFilter.slice(5).trim().toLowerCase();
        if (
          v.persona_asignada_id ||
          (v.persona_asignada_nombre || '').trim().toLowerCase() !== targetName
        ) {
          return false;
        }
      }
      if (candadoFilter === 'SI' && !v.candado) return false;
      if (candadoFilter === 'NO' && v.candado) return false;
      if (dateRange?.from && !isIsoInRange(v.fecha, dateRange)) return false;

      if (!q) return true;
      return (
        v.direccion.toLowerCase().includes(q) ||
        v.cliente_nombre.toLowerCase().includes(q) ||
        (v.telefono_contacto || '').toLowerCase().includes(q) ||
        (v.persona_asignada_nombre || '').toLowerCase().includes(q) ||
        (v.notas || '').toLowerCase().includes(q)
      );
    });
  }, [visitas, deferredSearch, statusFilter, personaFilter, candadoFilter, dateRange, currentUserId]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'ALL' ||
    personaFilter !== 'ALL' ||
    candadoFilter !== 'ALL' ||
    Boolean(dateRange?.from);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPersonaFilter('ALL');
    setCandadoFilter('ALL');
    setDateRange(undefined);
  };

  const handleStatusChange = async (id: number, nextStatus: CheckoutStatus) => {
    const prev = visitas;
    setVisitas((curr) => curr.map((v) => (v.id === id ? { ...v, status: nextStatus } : v)));

    const res = await updateCheckoutStatus(id, nextStatus);
    if (!res.success) {
      setVisitas(prev);
      toast.error(res.error || 'No se pudo actualizar el estado');
      return;
    }

    toast.success('Estado actualizado');
    emitUpdate();
    router.refresh();
  };

  const handleCandadoChange = async (id: number, nextCandado: boolean) => {
    const prev = visitas;
    setVisitas((curr) => curr.map((v) => (v.id === id ? { ...v, candado: nextCandado } : v)));

    const res = await toggleCheckoutCandado(id, nextCandado);
    if (!res.success) {
      setVisitas(prev);
      toast.error(res.error || 'No se pudo actualizar candado');
      return;
    }

    toast.success(`Candado: ${nextCandado ? 'Sí' : 'No'}`);
    emitUpdate();
    router.refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteCheckoutVisita(deleteTarget.id);
    setDeleting(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar la visita');
      return;
    }

    setVisitas((curr) => curr.filter((v) => v.id !== deleteTarget.id));
    setDeleteTarget(null);
    toast.success('Visita eliminada');
    emitUpdate();
    router.refresh();
  };

  return (
    <div className="w-full max-w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Checkout</h1>
          <p className="text-sm text-zinc-500">
            Control de visitas en terreno, contacto, personal de Remact asignado y estado de candado.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setEditingVisita(null);
            setFormOpen(true);
          }}
          className="bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm font-medium h-9 px-3.5 shrink-0 w-fit"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Nueva Visita
        </Button>
      </div>

      {/* Cards KPI idénticas al estilo de Inicio */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Visitas Totales</CardTitle>
            <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.total}</div>
            <p className="text-xs text-muted-foreground">Registradas en checkout</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pendientes / En curso</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.pendientes}</div>
            <p className="text-xs text-muted-foreground">Por completar</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Completadas</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.completadas}</div>
            <p className="text-xs text-muted-foreground">Visitas finalizadas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Con Candado (Sí)</CardTitle>
            <Lock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{kpis.conCandado}</div>
            <p className="text-xs text-muted-foreground">Candado marcado como Sí</p>
          </CardContent>
        </Card>
      </div>

      {/* Panel de Filtros */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por dirección, cliente, teléfono o persona asignada..."
              className="pl-9 bg-white h-9"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'ALL' | CheckoutStatus)}
          >
            <SelectTrigger className="w-full lg:w-[170px] bg-white h-9">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los status</SelectItem>
              {CHECKOUT_STATUSES.map((st) => (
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
            variant={personaFilter === 'MINE' ? 'default' : 'outline'}
            size="sm"
            onClick={() =>
              setPersonaFilter((curr) => (curr === 'MINE' ? 'ALL' : 'MINE'))
            }
            className={`h-9 px-3 text-xs font-semibold shrink-0 ${
              personaFilter === 'MINE'
                ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                : 'bg-white text-zinc-700 hover:bg-zinc-50'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 mr-1.5" />
            Mis visitas
          </Button>

          <Select
            value={personaFilter}
            onValueChange={setPersonaFilter}
          >
            <SelectTrigger className="w-full lg:w-[190px] bg-white h-9">
              <SelectValue placeholder="Persona asignada" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todas las personas</SelectItem>
              <SelectItem value="MINE">Mis visitas</SelectItem>
              <SelectItem value="UNASSIGNED">Sin asignar</SelectItem>
              {personaOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={candadoFilter}
            onValueChange={(v) => setCandadoFilter(v as 'ALL' | 'SI' | 'NO')}
          >
            <SelectTrigger className="w-full lg:w-[165px] shrink-0 bg-white h-9">
              <SelectValue placeholder="Candado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Candado: Todos</SelectItem>
              <SelectItem value="SI">Candado: Sí</SelectItem>
              <SelectItem value="NO">Candado: No</SelectItem>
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
              Mostrando <strong>{filteredVisitas.length}</strong> de {visitas.length} visitas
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

      {/* Lista / Tabla Responsive */}
      {filteredVisitas.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-sm text-zinc-500">
          No hay visitas registradas para los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Vista Móvil y Tablet (< lg): lista limpia sin scroll horizontal */}
          <div className="lg:hidden bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200 overflow-hidden">
            {filteredVisitas.map((v) => (
              <div key={v.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 tabular-nums">
                      <span className="font-semibold text-zinc-700">#{v.id}</span>
                      <span>·</span>
                      <span>{formatDateCL(v.fecha)}</span>
                    </div>
                    <p className="font-semibold text-sm text-zinc-900 leading-snug flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                      <span>{v.direccion}</span>
                    </p>
                    <div className="text-xs text-zinc-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium text-zinc-800">{v.cliente_nombre}</span>
                      {v.telefono_contacto && (
                        <span className="inline-flex items-center gap-1 text-zinc-600 tabular-nums">
                          <Phone className="w-3 h-3 text-zinc-400" />
                          {v.telefono_contacto}
                        </span>
                      )}
                      {v.persona_asignada_nombre && (
                        <span className="inline-flex items-center gap-1 text-zinc-600">
                          <UserCheck className="w-3 h-3 text-zinc-400" />
                          {v.persona_asignada_nombre}
                        </span>
                      )}
                    </div>
                    {v.notas && <p className="text-xs text-zinc-500">{v.notas}</p>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-100">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Select
                      value={v.status}
                      onValueChange={(val) => handleStatusChange(v.id, val as CheckoutStatus)}
                    >
                      <SelectTrigger className="h-8 text-xs bg-white w-[145px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CHECKOUT_STATUSES.map((st) => (
                          <SelectItem key={st.value} value={st.value} className="text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full ${st.dotColor}`} />
                              {st.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <button
                      type="button"
                      onClick={() => handleCandadoChange(v.id, !v.candado)}
                      className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md text-xs font-medium border transition-colors ${
                        v.candado
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      Candado: {v.candado ? 'Sí' : 'No'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 bg-white text-zinc-600 hover:text-zinc-900"
                      onClick={() => {
                        setEditingVisita(v);
                        setFormOpen(true);
                      }}
                      title="Editar visita"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900"
                        onClick={() => setDeleteTarget(v)}
                        title="Eliminar visita"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Vista Desktop (>= lg): Tabla ordenada */}
          <div className="hidden lg:block bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <Table>
              <TableHeader className="bg-zinc-50/80">
                <TableRow>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Info (Dirección / Tlf. Contacto)
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Cliente
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Asignado Remact
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[115px]">
                    Fecha
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[150px]">
                    Status
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-center w-[110px]">
                    Candado
                  </TableHead>
                  <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[95px]">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVisitas.map((v) => (
                  <TableRow key={v.id} className="hover:bg-zinc-50/60">
                    <TableCell className="align-middle py-3">
                      <div className="font-medium text-sm text-zinc-900">{v.direccion}</div>
                      <div className="text-xs text-zinc-500 flex items-center gap-3 mt-0.5">
                        {v.telefono_contacto ? (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3 h-3 text-zinc-400" />
                            Contacto: {v.telefono_contacto}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Sin teléfono</span>
                        )}
                        {v.notas && <span className="truncate max-w-[240px]">· {v.notas}</span>}
                      </div>
                    </TableCell>

                    <TableCell className="align-middle py-3 text-sm font-medium text-zinc-800">
                      {v.cliente_nombre}
                    </TableCell>

                    <TableCell className="align-middle py-3 text-xs text-zinc-700">
                      {v.persona_asignada_nombre || (
                        <span className="text-zinc-400">Sin asignar</span>
                      )}
                    </TableCell>

                    <TableCell className="align-middle py-3 text-xs text-zinc-700 tabular-nums whitespace-nowrap">
                      {formatDateCL(v.fecha)}
                    </TableCell>

                    <TableCell className="align-middle py-3">
                      <Select
                        value={v.status}
                        onValueChange={(val) => handleStatusChange(v.id, val as CheckoutStatus)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-white border-zinc-200 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CHECKOUT_STATUSES.map((st) => (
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

                    <TableCell className="align-middle py-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleCandadoChange(v.id, !v.candado)}
                        className={`inline-flex items-center justify-center px-3 h-7 rounded-md text-xs font-medium border transition-colors ${
                          v.candado
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                        }`}
                        title="Clic para cambiar Sí / No"
                      >
                        {v.candado ? 'Sí' : 'No'}
                      </button>
                    </TableCell>

                    <TableCell className="align-middle py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                          onClick={() => {
                            setEditingVisita(v);
                            setFormOpen(true);
                          }}
                          title="Editar visita"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                            onClick={() => setDeleteTarget(v)}
                            title="Eliminar visita"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {/* Modal Crear / Editar Visita */}
      <CheckoutFormModal
        open={formOpen}
        onOpenChange={(isOpen) => {
          setFormOpen(isOpen);
          if (!isOpen) setEditingVisita(null);
        }}
        visita={editingVisita}
        clientes={clientes}
        usuarios={usuarios}
        onSaved={() => {
          emitUpdate();
          router.refresh();
        }}
      />

      {/* Modal Confirmar Eliminación (Solo ADMIN) */}
      {isAdmin && (
        <Dialog
          open={Boolean(deleteTarget)}
          onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
        >
          <DialogContent className="sm:max-w-md bg-white">
            <DialogHeader>
              <DialogTitle>Eliminar visita</DialogTitle>
              <DialogDescription>
                ¿Estás seguro de eliminar la visita a <strong>{deleteTarget?.direccion}</strong> (
                {deleteTarget?.cliente_nombre})? Esta acción no se puede deshacer.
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
