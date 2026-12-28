'use client';

import { useState, useEffect, useMemo, useRef, useTransition } from 'react';
import { createPortal } from 'react-dom';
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
  ChevronLeft,
  ChevronRight,
  Download,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

interface FlujoClientProps {
  initialMovimientos: FlujoMovimiento[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

function FlujoSearchInput({
  value,
  onDebouncedChange,
}: {
  value: string;
  onDebouncedChange: (next: string) => void;
}) {
  const [localValue, setLocalValue] = useState(value);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localValue !== value) {
        startTransition(() => {
          onDebouncedChange(localValue);
        });
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [localValue, value, onDebouncedChange]);

  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <Input
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        placeholder="Buscar por detalle, N° movimiento o banco..."
        className="pl-9 bg-white h-9"
      />
    </div>
  );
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

export function FlujoClient({
  initialMovimientos,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}: FlujoClientProps) {
  const router = useRouter();
  const [movimientos, setMovimientos] = useState<FlujoMovimiento[]>(initialMovimientos);

  // Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [bancoFilter, setBancoFilter] = useState<string>('ALL');
  const [tipoFilter, setTipoFilter] = useState<'ALL' | FlujoTipoMovimiento>('ALL');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modales y acciones
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FlujoMovimiento | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FlujoMovimiento | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const importFileRef = useRef<(file: File) => Promise<void>>(async () => {});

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

  // Saldo anterior y saldo nuevo por movimiento (calculado cronológicamente por cuenta)
  const balanceById = useMemo(() => {
    const sorted = [...movimientos].sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
      if (a.numero_movimiento && b.numero_movimiento) {
        return a.numero_movimiento.localeCompare(b.numero_movimiento);
      }
      return a.id - b.id;
    });

    const runningByBank: Record<string, number> = {};
    const map = new Map<number, { anterior: number; nuevo: number }>();

    for (const m of sorted) {
      const bank = (m.banco || 'SANTANDER').toUpperCase();
      const anterior = runningByBank[bank] ?? 0;
      const delta = m.movimiento === 'INGRESO' ? m.monto : -m.monto;
      const nuevo = anterior + delta;
      runningByBank[bank] = nuevo;
      map.set(m.id, { anterior, nuevo });
    }

    return map;
  }, [movimientos]);

  const cuentaCounts = useMemo(() => {
    let santander = 0;
    let efectivo = 0;
    for (const m of movimientos) {
      if (m.banco === 'SANTANDER') santander += 1;
      else if (m.banco === 'EFECTIVO') efectivo += 1;
    }
    return { total: movimientos.length, santander, efectivo };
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
        m.banco.toLowerCase().includes(q) ||
        (m.numero_movimiento || '').toLowerCase().includes(q) ||
        (m.sucursal || '').toLowerCase().includes(q)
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

  const totalItems = filteredMovimientos.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedMovimientos = useMemo(
    () => filteredMovimientos.slice(startIndex, endIndex),
    [filteredMovimientos, startIndex, endIndex]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, bancoFilter, tipoFilter, dateRange, pageSize]);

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

  const importCartolaFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
      toast.error('Formato no soportado. Sube la cartola en formato .xlsx o .xls');
      return;
    }

    try {
      setImporting(true);
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/flujo/import', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'No se pudo importar la cartola');
        return;
      }

      if (data.insertados > 0) {
        toast.success(
          `Cartola importada: ${data.insertados} nuevo(s)${
            data.duplicados > 0 ? `, ${data.duplicados} omitido(s) por N° Movimiento` : ''
          }`
        );
      } else {
        toast.info(
          `Sin movimientos nuevos (${data.duplicados} ya estaban registrados)`
        );
      }

      setImportModalOpen(false);
      emitUpdate();
      router.refresh();
    } catch {
      toast.error('Error de red al importar la cartola');
    } finally {
      setImporting(false);
    }
  };

  const handleImportCartola = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await importCartolaFile(file);
  };

  importFileRef.current = importCartolaFile;

  useEffect(() => {
    if (!canCreate) return;
    let dragDepth = 0;

    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void importFileRef.current(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [canCreate]);

  return (
    <div className="relative w-full max-w-full space-y-5">
      {isDraggingFile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100] w-screen h-screen bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-6 pointer-events-none">
            <div className="bg-white border-2 border-dashed border-zinc-900 rounded-2xl px-10 py-8 text-center shadow-2xl space-y-2.5 max-w-md">
              <Upload className="w-10 h-10 text-zinc-900 mx-auto" />
              <p className="text-base font-bold text-zinc-900">
                Suelta la cartola aquí para importar
              </p>
              <p className="text-xs text-zinc-500">
                Formato soportado: .xlsx / .xls (los movimientos repetidos por N° Movimiento se omitirán automáticamente)
              </p>
            </div>
          </div>,
          document.body
        )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Flujo de Caja</h1>
          <p className="text-sm text-zinc-500">
            Control de ingresos, egresos y saldos por cuenta (Santander y Efectivo).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleImportCartola}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setImportModalOpen(true)}
                disabled={importing}
                className="bg-white h-9 px-3 text-zinc-700"
              >
                {importing ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-1.5" />
                )}
                Importar Cartola
              </Button>
            </>
          )}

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

          {canCreate && (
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
          )}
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

      {/* Pestañas por Cuenta */}
      <div className="flex items-center gap-1 border-b border-zinc-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setBancoFilter('ALL')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            bancoFilter === 'ALL'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <span>Todos</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${
              bancoFilter === 'ALL'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {cuentaCounts.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setBancoFilter('SANTANDER')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            bancoFilter === 'SANTANDER'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <img src="/santander.svg" alt="Santander" className="w-4 h-4 shrink-0" />
          <span>Santander</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${
              bancoFilter === 'SANTANDER'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {cuentaCounts.santander}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setBancoFilter('EFECTIVO')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            bancoFilter === 'EFECTIVO'
              ? 'border-zinc-900 text-zinc-900'
              : 'border-transparent text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Efectivo</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full tabular-nums ${
              bancoFilter === 'EFECTIVO'
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-600'
            }`}
          >
            {cuentaCounts.efectivo}
          </span>
        </button>
      </div>

      {/* Panel de Filtros */}
      <div className="rounded-xl border border-zinc-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <FlujoSearchInput
            value={searchQuery}
            onDebouncedChange={setSearchQuery}
          />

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
              Abonos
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
              Cargos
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
            {paginatedMovimientos.map((m) => (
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

                {(canEdit || canDelete) && (
                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-zinc-100">
                    {canEdit && (
                      <>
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
                      </>
                    )}
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 bg-white text-zinc-500 hover:text-zinc-900"
                        onClick={() => setDeleteTarget(m)}
                        title="Eliminar movimiento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Vista Desktop */}
          <div className="hidden lg:block bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-2xs">
            <Table className="table-fixed w-full">
              <TableHeader className="bg-zinc-50/90 border-b border-zinc-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[10%]">
                    Fecha
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[33%]">
                    Detalle
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 w-[12%]">
                    Cuenta
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[11%]">
                    Cargo
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[11%]">
                    Abono
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[13%]">
                    Saldo
                  </TableHead>
                  <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 text-right w-[10%]">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-zinc-100">
                {paginatedMovimientos.map((m) => {
                  const isIngreso = m.movimiento === 'INGRESO';
                  const isSantander = m.banco === 'SANTANDER';
                  const bal = balanceById.get(m.id);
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
                        className="px-4 py-3.5 align-middle text-sm font-medium text-zinc-900"
                        title={m.detalle}
                      >
                        <div className="truncate">{m.detalle}</div>
                        {m.numero_movimiento && (
                          <div className="text-[11px] font-normal text-zinc-400 tabular-nums truncate">
                            N° Mov: {m.numero_movimiento}
                            {m.sucursal ? ` · ${m.sucursal}` : ''}
                          </div>
                        )}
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

                      <TableCell className="px-4 py-3.5 align-middle text-right text-sm font-bold tabular-nums whitespace-nowrap">
                        {!isIngreso ? (
                          <span className="text-rose-600">-{formatCLP(m.monto)}</span>
                        ) : (
                          <span className="text-zinc-300 font-normal">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle text-right text-sm font-bold tabular-nums whitespace-nowrap">
                        {isIngreso ? (
                          <span className="text-emerald-700">+{formatCLP(m.monto)}</span>
                        ) : (
                          <span className="text-zinc-300 font-normal">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle text-right tabular-nums whitespace-nowrap">
                        {bal ? (
                          <div>
                            <div className="text-sm font-semibold text-zinc-900">
                              {formatCLP(bal.nuevo)}
                            </div>
                            <div className="text-[11px] text-zinc-400">
                              Ant: {formatCLP(bal.anterior)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-400 text-sm">—</span>
                        )}
                      </TableCell>

                      <TableCell className="px-4 py-3.5 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canEdit && (
                            <>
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
                            </>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-zinc-400 hover:text-zinc-900"
                              onClick={() => setDeleteTarget(m)}
                              title="Eliminar movimiento"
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

            <div className="px-4 py-2.5 bg-zinc-50/80 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
              <span>
                Mostrando <strong>{startIndex + 1}–{endIndex}</strong> de{' '}
                <strong>{totalItems}</strong> movimiento(s)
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

          {/* Paginación y tamaño de página */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-zinc-500 font-medium">Mostrar:</span>
              <div className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50/60 p-0.5">
                {[20, 50, 100, 250].map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setPageSize(size)}
                    className={`px-2.5 h-7 rounded-sm text-xs font-semibold tabular-nums transition-colors ${
                      pageSize === size
                        ? 'bg-zinc-900 text-white'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <span className="text-zinc-500 hidden sm:inline">por página</span>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              <span className="text-zinc-600 tabular-nums">
                Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
              </span>
              <div className="inline-flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="h-8 px-2.5 bg-white text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="h-8 px-2.5 bg-white text-xs"
                >
                  Siguiente
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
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

      {/* Modal Importar Cartola (Drag & Drop) */}
      <Dialog
        open={importModalOpen}
        onOpenChange={(o) => !importing && setImportModalOpen(o)}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Importar cartola bancaria</DialogTitle>
            <DialogDescription>
              Sube el Excel de movimientos de Santander. Se omitirán automáticamente los movimientos ya registrados por su N° de Movimiento.
            </DialogDescription>
          </DialogHeader>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files?.[0];
              if (file) await importCartolaFile(file);
            }}
            onClick={() => !importing && fileInputRef.current?.click()}
            className={`mt-2 border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              importing
                ? 'border-zinc-200 bg-zinc-50 cursor-wait'
                : 'border-zinc-300 hover:border-zinc-900 hover:bg-zinc-50/70'
            }`}
          >
            {importing ? (
              <div className="space-y-2">
                <Loader2 className="w-8 h-8 mx-auto animate-spin text-zinc-700" />
                <p className="text-sm font-medium text-zinc-700">
                  Procesando cartola...
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <Upload className="w-8 h-8 mx-auto text-zinc-500" />
                <p className="text-sm font-semibold text-zinc-900">
                  Arrastra tu archivo .xlsx aquí
                </p>
                <p className="text-xs text-zinc-500">
                  o haz clic para seleccionarlo desde tu equipo
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-row justify-end mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportModalOpen(false)}
              disabled={importing}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
