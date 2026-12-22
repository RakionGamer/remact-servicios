'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { io as ClientIO, Socket } from 'socket.io-client';
import { DateRange } from 'react-day-picker';
import {
  FLUJO_BANCOS_DEFAULT,
  FLUJO_MOVIMIENTOS,
  FlujoMovimiento,
  FlujoTipoMovimiento,
} from '@/types/flujo';
import { formatCLP, formatDateCL } from '@/types/proyectos';
import {
  deleteFlujoMovimiento,
  toggleFlujoDestacado,
} from '@/actions/flujo';
import { FlujoFormModal } from '@/components/flujo/FlujoFormModal';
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
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Download,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface FlujoClientProps {
  initialMovimientos: FlujoMovimiento[];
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

export function FlujoClient({ initialMovimientos }: FlujoClientProps) {
  const router = useRouter();
  const [movimientos, setMovimientos] = useState<FlujoMovimiento[]>(initialMovimientos);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [bancoFilter, setBancoFilter] = useState<string>('ALL');
  const [tipoFilter, setTipoFilter] = useState<'ALL' | FlujoTipoMovimiento>('ALL');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  // Modales y acciones
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FlujoMovimiento | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FlujoMovimiento | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    setMovimientos(initialMovimientos);
  }, [initialMovimientos]);

  useEffect(() => {
    const socketInstance = ClientIO(process.env.NEXT_PUBLIC_SITE_URL || undefined, {
      path: '/api/socket/io',
      addTrailingSlash: false,
      transports: ['websocket'],
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('join-room', 'flujo-list');
    });

    socketInstance.on('flujo-updated-broadcast', () => {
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
      socketRef.current.emit('flujo-updated', {
        roomId: 'flujo-list',
        action: 'list_updated',
      });
    }
  };

  const availableBancos = useMemo(() => {
    const set = new Set<string>([...FLUJO_BANCOS_DEFAULT]);
    for (const m of movimientos) {
      if (m.banco) set.add(m.banco.toUpperCase());
    }
    return Array.from(set);
  }, [movimientos]);

  // Saldos globales (histórico acumulado por cuenta)
  const saldos = useMemo(() => {
    let total = 0;
    let santander = 0;
    let efectivo = 0;

    for (const m of movimientos) {
      const signed = m.movimiento === 'INGRESO' ? m.monto : -m.monto;
      total += signed;
      if (m.banco === 'SANTANDER') santander += signed;
      else if (m.banco === 'EFECTIVO') efectivo += signed;
    }

    return { total, santander, efectivo };
  }, [movimientos]);

  const filteredMovimientos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movimientos.filter((m) => {
      if (bancoFilter !== 'ALL' && m.banco !== bancoFilter) return false;
      if (tipoFilter !== 'ALL' && m.movimiento !== tipoFilter) return false;
      if (dateRange?.from && !isIsoInRange(m.fecha, dateRange)) return false;

      if (!q) return true;
      return (
        m.detalle.toLowerCase().includes(q) ||
        m.banco.toLowerCase().includes(q)
      );
    });
  }, [movimientos, searchQuery, bancoFilter, tipoFilter, dateRange]);

  // Totales del período filtrado
  const resumenFiltrado = useMemo(() => {
    let ingresos = 0;
    let egresos = 0;
    for (const m of filteredMovimientos) {
      if (m.movimiento === 'INGRESO') ingresos += m.monto;
      else egresos += m.monto;
    }
    return {
      ingresos,
      egresos,
      neto: ingresos - egresos,
    };
  }, [filteredMovimientos]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    bancoFilter !== 'ALL' ||
    tipoFilter !== 'ALL' ||
    Boolean(dateRange?.from);

  const clearFilters = () => {
    setSearchQuery('');
    setBancoFilter('ALL');
    setTipoFilter('ALL');
    setDateRange(undefined);
  };

  const handleToggleDestacado = async (item: FlujoMovimiento) => {
    const next = !item.destacado;
    const prev = movimientos;
    setMovimientos((curr) =>
      curr.map((m) => (m.id === item.id ? { ...m, destacado: next } : m))
    );

    const res = await toggleFlujoDestacado(item.id, next);
    if (!res.success) {
      setMovimientos(prev);
      toast.error(res.error || 'No se pudo actualizar');
      return;
    }

    emitUpdate();
    router.refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteFlujoMovimiento(deleteTarget.id);
    setDeleting(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo eliminar el movimiento');
      return;
    }

    setMovimientos((curr) => curr.filter((m) => m.id !== deleteTarget.id));
    setDeleteTarget(null);
    toast.success('Movimiento eliminado');
    emitUpdate();
    router.refresh();
  };

  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams();
      if (bancoFilter !== 'ALL') params.set('banco', bancoFilter);
      if (tipoFilter !== 'ALL') params.set('movimiento', tipoFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (dateRange?.from) {
        const y = dateRange.from.getFullYear();
        const m = String(dateRange.from.getMonth() + 1).padStart(2, '0');
        const d = String(dateRange.from.getDate()).padStart(2, '0');
        params.set('from', `${y}-${m}-${d}`);
      }
      if (dateRange?.to) {
        const y = dateRange.to.getFullYear();
        const m = String(dateRange.to.getMonth() + 1).padStart(2, '0');
        const d = String(dateRange.to.getDate()).padStart(2, '0');
        params.set('to', `${y}-${m}-${d}`);
      }

      const res = await fetch(`/api/flujo/export?${params.toString()}`);
      if (!res.ok) throw new Error('Error al exportar');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flujo-caja-${new Date().toISOString().substring(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Excel descargado');
    } catch {
      toast.error('No se pudo exportar el Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="w-full max-w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Flujo de Caja</h1>
          <p className="text-sm text-zinc-500">
            Control de ingresos, egresos y saldos por cuenta (Santander y Efectivo).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting}
            className="bg-white h-9 px-3 text-zinc-700"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
            ) : (
              <Download className="w-4 h-4 mr-1.5" />
            )}
            Exportar Excel
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm font-medium h-9 px-3.5 shrink-0"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Nuevo Movimiento
          </Button>
        </div>
      </div>

      {/* KPIs de Saldos */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-zinc-900/15 bg-zinc-900 text-white">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-zinc-200">Saldo Total</CardTitle>
            <Wallet className="h-4 w-4 text-zinc-300" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{formatCLP(saldos.total)}</div>
            <p className="text-xs text-zinc-400">Santander + Efectivo + otras cuentas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Santander</CardTitle>
            <img src="/santander.svg" alt="Santander" className="h-5 w-5" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold tabular-nums ${
                saldos.santander < 0 ? 'text-rose-600' : 'text-zinc-900'
              }`}
            >
              {formatCLP(saldos.santander)}
            </div>
            <p className="text-xs text-muted-foreground">Balance en cuenta bancaria</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saldo Efectivo</CardTitle>
            <Banknote className="h-5 w-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold tabular-nums ${
                saldos.efectivo < 0 ? 'text-rose-600' : 'text-zinc-900'
              }`}
            >
              {formatCLP(saldos.efectivo)}
            </div>
            <p className="text-xs text-muted-foreground">Caja física / efectivo</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {hasActiveFilters ? 'Flujo Filtrado' : 'Movimiento Neto'}
            </CardTitle>
            {resumenFiltrado.neto >= 0 ? (
              <ArrowUpRight className="h-4 w-4 text-emerald-600" />
            ) : (
              <ArrowDownLeft className="h-4 w-4 text-rose-600" />
            )}
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold tabular-nums ${
                resumenFiltrado.neto >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {formatCLP(resumenFiltrado.neto)}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              +{formatCLP(resumenFiltrado.ingresos)} / -{formatCLP(resumenFiltrado.egresos)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Panel de Filtros */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por detalle o banco..."
              className="pl-9 bg-white h-9"
            />
          </div>

          <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white p-0.5 h-9 shrink-0">
            <button
              type="button"
              onClick={() =>
                setBancoFilter((curr) => (curr === 'SANTANDER' ? 'ALL' : 'SANTANDER'))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 h-full rounded-sm text-xs font-semibold transition-colors ${
                bancoFilter === 'SANTANDER'
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <img src="/santander.svg" alt="Santander" className="w-4 h-4 shrink-0" />
              Santander
            </button>
            <button
              type="button"
              onClick={() =>
                setBancoFilter((curr) => (curr === 'EFECTIVO' ? 'ALL' : 'EFECTIVO'))
              }
              className={`inline-flex items-center gap-1.5 px-2.5 h-full rounded-sm text-xs font-semibold transition-colors ${
                bancoFilter === 'EFECTIVO'
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              <Banknote className="w-4 h-4 text-emerald-500 shrink-0" />
              Efectivo
            </button>
          </div>

          <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white p-0.5 h-9 shrink-0">
            <button
              type="button"
              onClick={() =>
                setTipoFilter((curr) => (curr === 'INGRESO' ? 'ALL' : 'INGRESO'))
              }
              className={`inline-flex items-center gap-1 px-2.5 h-full rounded-sm text-xs font-semibold transition-colors ${
                tipoFilter === 'INGRESO'
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              Ingresos
            </button>
            <button
              type="button"
              onClick={() =>
                setTipoFilter((curr) => (curr === 'EGRESO' ? 'ALL' : 'EGRESO'))
              }
              className={`inline-flex items-center gap-1 px-2.5 h-full rounded-sm text-xs font-semibold transition-colors ${
                tipoFilter === 'EGRESO'
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              Egresos
            </button>
          </div>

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
              Mostrando <strong>{filteredMovimientos.length}</strong> de{' '}
              {movimientos.length} movimientos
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

      {/* Tabla / Cards */}
      {filteredMovimientos.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-sm text-zinc-500">
          No hay movimientos registrados para los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Vista Móvil */}
          <div className="lg:hidden bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200 overflow-hidden">
            {filteredMovimientos.map((m) => (
              <div
                key={m.id}
                className={`p-4 space-y-2.5 ${
                  m.destacado ? 'bg-emerald-50/70' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span className="font-semibold text-zinc-800">{m.banco}</span>
                      <span>·</span>
                      <span className="tabular-nums">{formatDateCL(m.fecha)}</span>
                    </div>
                    <p className="font-medium text-sm text-zinc-900 mt-1">{m.detalle}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        m.movimiento === 'INGRESO'
                          ? 'text-emerald-700'
                          : 'text-rose-600'
                      }`}
                    >
                      {m.movimiento === 'INGRESO' ? '+' : '-'}
                      {formatCLP(m.monto)}
                    </div>
                    <span
                      className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        m.movimiento === 'INGRESO'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {m.movimiento}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-zinc-100">
                  <Button
                    variant="outline"
                    size="icon"
                    className={`h-8 w-8 bg-white ${
                      m.destacado ? 'text-emerald-600 border-emerald-300' : 'text-zinc-400'
                    }`}
                    onClick={() => handleToggleDestacado(m)}
                    title={m.destacado ? 'Quitar resaltado' : 'Resaltar fila'}
                  >
                    <Star className={`w-3.5 h-3.5 ${m.destacado ? 'fill-emerald-500' : ''}`} />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 bg-white text-zinc-600 hover:text-zinc-900"
                    onClick={() => {
                      setEditingItem(m);
                      setFormOpen(true);
                    }}
                    title="Editar movimiento"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900"
                    onClick={() => setDeleteTarget(m)}
                    title="Eliminar movimiento"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Vista Desktop */}
          <div className="hidden lg:block bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-2xs">
            <Table className="table-fixed w-full">
              <TableHeader className="bg-zinc-50/90 border-b border-zinc-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[12%]">
                    Fecha
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[35%]">
                    Detalle
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[14%]">
                    Cuenta
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[13%]">
                    Movimiento
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[15%]">
                    Monto
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[11%]">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100">
                {filteredMovimientos.map((m) => {
                  const isIngreso = m.movimiento === 'INGRESO';
                  const isSantander = m.banco === 'SANTANDER';
                  return (
                    <TableRow
                      key={m.id}
                      className={
                        m.destacado
                          ? 'bg-emerald-50/70 hover:bg-emerald-50 border-l-4 border-l-emerald-500'
                          : 'hover:bg-zinc-50/70'
                      }
                    >
                      <TableCell className="px-4 py-3.5 align-middle text-sm text-zinc-500 tabular-nums whitespace-nowrap">
                        {formatDateCL(m.fecha)}
                      </TableCell>

                      <TableCell
                        className="px-4 py-3.5 align-middle text-sm font-medium text-zinc-900 truncate"
                        title={m.detalle}
                      >
                        {m.detalle}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle text-sm font-medium text-zinc-900 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isSantander ? (
                            <img
                              src="/santander.svg"
                              alt="Santander"
                              className="w-6 h-6 shrink-0"
                            />
                          ) : (
                            <Banknote className="w-6 h-6 text-emerald-600 shrink-0" />
                          )}
                          <span>
                            {isSantander
                              ? 'Santander'
                              : m.banco === 'EFECTIVO'
                                ? 'Efectivo'
                                : m.banco}
                          </span>
                        </div>
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            isIngreso
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isIngreso ? 'Ingreso' : 'Egreso'}
                        </span>
                      </TableCell>

                      <TableCell
                        className={`px-4 py-3.5 align-middle text-right text-sm font-bold tabular-nums whitespace-nowrap ${
                          isIngreso ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {isIngreso ? '+' : '-'}
                        {formatCLP(m.monto)}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className={`h-8 w-8 ${
                              m.destacado
                                ? 'text-emerald-600 hover:text-emerald-700'
                                : 'text-zinc-400 hover:text-zinc-900'
                            }`}
                            onClick={() => handleToggleDestacado(m)}
                            title={m.destacado ? 'Quitar resaltado' : 'Resaltar fila'}
                          >
                            <Star
                              className={`w-4 h-4 ${m.destacado ? 'fill-emerald-500' : ''}`}
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-zinc-500 hover:text-zinc-900"
                            onClick={() => {
                              setEditingItem(m);
                              setFormOpen(true);
                            }}
                            title="Editar movimiento"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                            onClick={() => setDeleteTarget(m)}
                            title="Eliminar movimiento"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            <div className="px-4 py-2.5 bg-zinc-50/80 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
              <span>
                <strong>{filteredMovimientos.length}</strong> movimiento(s) en vista
              </span>
              <div className="flex items-center gap-4 tabular-nums">
                <span className="text-emerald-700 font-semibold">
                  Ingresos: +{formatCLP(resumenFiltrado.ingresos)}
                </span>
                <span className="text-rose-600 font-semibold">
                  Egresos: -{formatCLP(resumenFiltrado.egresos)}
                </span>
                <span className="font-bold text-zinc-900">
                  Neto: {formatCLP(resumenFiltrado.neto)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal Crear / Editar */}
      <FlujoFormModal
        open={formOpen}
        onOpenChange={(isOpen) => {
          setFormOpen(isOpen);
          if (!isOpen) setEditingItem(null);
        }}
        movimientoItem={editingItem}
        availableBancos={availableBancos}
        onSaved={() => {
          emitUpdate();
          router.refresh();
        }}
      />

      {/* Modal Confirmar Eliminación */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Eliminar movimiento</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar el movimiento{' '}
              <strong>{deleteTarget?.detalle}</strong> ({formatCLP(deleteTarget?.monto)})? Esta
              acción afectará el saldo calculado y no se puede deshacer.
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
    </div>
  );
}
