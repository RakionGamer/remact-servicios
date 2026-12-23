'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  bulkSaveAsistencia,
  registrarPagoDetalle,
  revertirPagoDetalle,
  saveAsistenciaDiaria,
  updateNominaEstado,
  updateNominaModoMensual,
  updateNominaPeriodo,
} from '@/actions/nominas';
import {
  enumerateDateRange,
  NOMINA_ESTADOS,
  NominaAsistenciaRecord,
  NominaDetalleRecord,
  NominaEstado,
  NominaModoMensual,
  NominaRecord,
} from '@/types/nominas';
import { FLUJO_BANCOS_DEFAULT } from '@/types/flujo';
import { formatCLP } from '@/types/proyectos';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  Copy,
  CreditCard,
  DollarSign,
  Loader2,
  Pencil,
  RotateCcw,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';

interface NominaDetailClientProps {
  initialNomina: NominaRecord;
  initialDetalles: NominaDetalleRecord[];
  canEdit: boolean;
}

const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function parseIsoParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    dayName: WEEKDAY_SHORT[dt.getUTCDay()] || '',
    shortDate: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
    isSunday: dt.getUTCDay() === 0,
  };
}

function getAsistenciaForDate(
  detalle: NominaDetalleRecord,
  fecha: string
): NominaAsistenciaRecord {
  const found = detalle.asistencias.find((a) => a.fecha === fecha);
  if (found) return found;
  return {
    id: 0,
    nomina_detalle_id: detalle.id,
    fecha,
    asistio: false,
    horas_extras: 0,
    monto_horas_extras: 0,
    adicional: 0,
    nota: null,
  };
}

export function NominaDetailClient({
  initialNomina,
  initialDetalles,
  canEdit,
}: NominaDetailClientProps) {
  const router = useRouter();
  const [nomina, setNomina] = useState<NominaRecord>(initialNomina);
  const [detalles, setDetalles] = useState<NominaDetalleRecord[]>(initialDetalles);
  const [prevInitialNomina, setPrevInitialNomina] = useState(initialNomina);
  const [prevInitialDetalles, setPrevInitialDetalles] = useState(initialDetalles);
  const [activeTab, setActiveTab] = useState<'DIARIO' | 'RESUMEN'>('DIARIO');

  if (initialNomina !== prevInitialNomina) {
    setPrevInitialNomina(initialNomina);
    setNomina(initialNomina);
  }
  if (initialDetalles !== prevInitialDetalles) {
    setPrevInitialDetalles(initialDetalles);
    setDetalles(initialDetalles);
  }

  const dates = useMemo(
    () => enumerateDateRange(nomina.fecha_inicio, nomina.fecha_fin),
    [nomina.fecha_inicio, nomina.fecha_fin]
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (dates.includes(today)) return today;
    return dates[0] || '';
  });

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [isBulkSaving, setIsBulkSaving] = useState(false);

  // Modal editar período
  const [editPeriodoOpen, setEditPeriodoOpen] = useState(false);
  const [editTitulo, setEditTitulo] = useState(nomina.titulo);
  const [editFechaInicio, setEditFechaInicio] = useState(nomina.fecha_inicio);
  const [editFechaFin, setEditFechaFin] = useState(nomina.fecha_fin);
  const [editNotas, setEditNotas] = useState(nomina.notas || '');
  const [isSavingPeriodo, setIsSavingPeriodo] = useState(false);

  // Modal de pago
  const [payModalDetalle, setPayModalDetalle] = useState<NominaDetalleRecord | null>(null);
  const [payBanco, setPayBanco] = useState<string>('SANTANDER');
  const [payFecha, setPayFecha] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [registrarFlujo, setRegistrarFlujo] = useState<boolean>(true);
  const [isPaying, setIsPaying] = useState<boolean>(false);

  // Modal cuenta a pagar
  const [cuentaModalDetalle, setCuentaModalDetalle] = useState<NominaDetalleRecord | null>(null);

  const kpis = useMemo(() => {
    const totalTrabajadores = detalles.length;
    const totalPagados = detalles.filter((d) => d.pagado).length;
    const totalPagar = detalles.reduce((acc, d) => acc + d.total_pagar, 0);
    const totalExtras = detalles.reduce(
      (acc, d) => acc + d.total_horas_extras_monto + d.total_adicional,
      0
    );
    return { totalTrabajadores, totalPagados, totalPagar, totalExtras };
  }, [detalles]);

  const updateLocalAsistencia = (
    detalleId: number,
    fecha: string,
    next: Partial<NominaAsistenciaRecord>,
    totals?: {
      dias_trabajados: number;
      subtotal_sueldo: number;
      total_horas_extras_qty: number;
      total_horas_extras_monto: number;
      total_adicional: number;
      total_pagar: number;
    } | null
  ) => {
    setDetalles((prev) =>
      prev.map((d) => {
        if (d.id !== detalleId) return d;
        const exists = d.asistencias.some((a) => a.fecha === fecha);
        const nextAsistencias = exists
          ? d.asistencias.map((a) => (a.fecha === fecha ? { ...a, ...next } : a))
          : [
              ...d.asistencias,
              {
                id: 0,
                nomina_detalle_id: d.id,
                fecha,
                asistio: false,
                horas_extras: 0,
                monto_horas_extras: 0,
                adicional: 0,
                nota: null,
                ...next,
              },
            ];

        return {
          ...d,
          asistencias: nextAsistencias,
          ...(totals || {}),
        };
      })
    );
  };

  const handleSaveDay = async (
    detalle: NominaDetalleRecord,
    fecha: string,
    override: Partial<{
      asistio: boolean;
      horas_extras: number;
      monto_horas_extras: number;
      adicional: number;
    }>
  ) => {
    if (!canEdit || detalle.pagado) return;
    const current = getAsistenciaForDate(detalle, fecha);
    const payload = {
      asistio: override.asistio ?? current.asistio,
      horas_extras: override.horas_extras ?? current.horas_extras,
      monto_horas_extras: override.monto_horas_extras ?? current.monto_horas_extras,
      adicional: override.adicional ?? current.adicional,
    };

    const key = `${detalle.id}-${fecha}`;
    setSavingKey(key);
    updateLocalAsistencia(detalle.id, fecha, payload);

    const res = await saveAsistenciaDiaria(nomina.id, detalle.id, fecha, payload);
    if (res.success) {
      if (res.totals) {
        updateLocalAsistencia(detalle.id, fecha, payload, res.totals);
      }
    } else {
      toast.error(res.error || 'No se pudo guardar el registro diario');
      router.refresh();
    }
    setSavingKey(null);
  };

  const handleModoMensualChange = async (modo: NominaModoMensual) => {
    if (!canEdit) return;
    setNomina((prev) => ({ ...prev, modo_mensual: modo }));
    const res = await updateNominaModoMensual(nomina.id, modo);
    if (res.success) {
      toast.success('Modo de cálculo actualizado');
      router.refresh();
    } else {
      toast.error(res.error || 'Error al actualizar el modo');
    }
  };

  const handleEstadoChange = async (estado: NominaEstado) => {
    if (!canEdit) return;
    setNomina((prev) => ({ ...prev, estado }));
    const res = await updateNominaEstado(nomina.id, estado);
    if (res.success) {
      toast.success('Estado de nómina actualizado');
      router.refresh();
    } else {
      toast.error(res.error || 'Error al actualizar estado');
    }
  };

  const handleBulkToggleDay = async (fecha: string) => {
    if (!canEdit || isBulkSaving) return;
    const editableDetalles = detalles.filter((d) => !d.pagado);
    if (editableDetalles.length === 0) return;

    const allChecked = editableDetalles.every(
      (d) => getAsistenciaForDate(d, fecha).asistio
    );
    const nextAsistio = !allChecked;

    setIsBulkSaving(true);
    const updates = editableDetalles.map((d) => ({
      detalleId: d.id,
      fecha,
      asistio: nextAsistio,
    }));

    const res = await bulkSaveAsistencia(nomina.id, updates);
    if (res.success) {
      toast.success(
        nextAsistio
          ? 'Asistencia marcada para todo el personal en ese día'
          : 'Asistencia desmarcada para ese día'
      );
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo actualizar la asistencia');
    }
    setIsBulkSaving(false);
  };

  const handleBulkToggleWorkerAllDays = async (detalle: NominaDetalleRecord) => {
    if (!canEdit || detalle.pagado || isBulkSaving || dates.length === 0) return;
    const allChecked = dates.every((f) => getAsistenciaForDate(detalle, f).asistio);
    const nextAsistio = !allChecked;

    setIsBulkSaving(true);
    const updates = dates.map((fecha) => ({
      detalleId: detalle.id,
      fecha,
      asistio: nextAsistio,
    }));

    const res = await bulkSaveAsistencia(nomina.id, updates);
    if (res.success) {
      toast.success(
        nextAsistio
          ? `Todos los días marcados para ${detalle.personal_nombre}`
          : `Días desmarcados para ${detalle.personal_nombre}`
      );
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudieron actualizar los días');
    }
    setIsBulkSaving(false);
  };

  const handleSavePeriodo = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPeriodo(true);
    const res = await updateNominaPeriodo(nomina.id, {
      titulo: editTitulo,
      fecha_inicio: editFechaInicio,
      fecha_fin: editFechaFin,
      notas: editNotas,
    });
    if (res.success) {
      toast.success('Período actualizado correctamente');
      setEditPeriodoOpen(false);
      if (editFechaInicio && (selectedDate < editFechaInicio || selectedDate > editFechaFin)) {
        setSelectedDate(editFechaInicio);
      }
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo actualizar el período');
    }
    setIsSavingPeriodo(false);
  };

  const handleConfirmPago = async () => {
    if (!payModalDetalle) return;
    setIsPaying(true);
    const res = await registrarPagoDetalle({
      nominaId: nomina.id,
      detalleId: payModalDetalle.id,
      banco: payBanco,
      fecha_pago: payFecha,
      registrar_en_flujo: registrarFlujo,
    });

    if (res.success) {
      toast.success(
        registrarFlujo
          ? 'Pago registrado y enviado como egreso a Flujo de Caja'
          : 'Pago registrado correctamente'
      );
      setPayModalDetalle(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo registrar el pago');
    }
    setIsPaying(false);
  };

  const handleRevertPago = async (detalle: NominaDetalleRecord) => {
    const res = await revertirPagoDetalle(nomina.id, detalle.id);
    if (res.success) {
      toast.success('Pago revertido');
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo revertir el pago');
    }
  };

  const copyCuenta = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Cuenta copiada al portapapeles');
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  const estadoMeta = NOMINA_ESTADOS[nomina.estado];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <Link
              href="/dashboard/nominas"
              className="inline-flex items-center gap-1 hover:text-zinc-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Volver a Nóminas
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{nomina.titulo}</h1>
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold border ${
                nomina.tipo === 'SEMANAL'
                  ? 'bg-sky-50 text-sky-700 border-sky-200'
                  : 'bg-violet-50 text-violet-700 border-violet-200'
              }`}
            >
              {nomina.tipo === 'SEMANAL' ? 'Semanal' : 'Mensual'}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${estadoMeta.badgeClass}`}
            >
              {estadoMeta.label}
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Período: {nomina.fecha_inicio} al {nomina.fecha_fin} ({dates.length} días)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setEditTitulo(nomina.titulo);
                setEditFechaInicio(nomina.fecha_inicio);
                setEditFechaFin(nomina.fecha_fin);
                setEditNotas(nomina.notas || '');
                setEditPeriodoOpen(true);
              }}
              className="h-9 bg-white text-xs"
            >
              <Pencil className="w-3.5 h-3.5 mr-1.5" />
              Editar Período
            </Button>
          )}

          {nomina.tipo === 'MENSUAL' && canEdit && (
            <Select
              value={nomina.modo_mensual}
              onValueChange={(v) => handleModoMensualChange(v as NominaModoMensual)}
            >
              <SelectTrigger className="h-9 w-[250px] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POR_DIA">Cálculo: Días × Sueldo diario</SelectItem>
                <SelectItem value="FIJO">Cálculo: Sueldo mensual fijo</SelectItem>
              </SelectContent>
            </Select>
          )}

          {canEdit && (
            <Select
              value={nomina.estado}
              onValueChange={(v) => handleEstadoChange(v as NominaEstado)}
            >
              <SelectTrigger className="h-9 w-[150px] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="BORRADOR">Abierta</SelectItem>
                <SelectItem value="CERRADA">Cerrada</SelectItem>
                <SelectItem value="PAGADA">Pagada</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-zinc-500 font-medium">
            <span>Trabajadores</span>
            <Users className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="text-2xl font-bold text-zinc-900 mt-1 tabular-nums">
            {kpis.totalTrabajadores}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">
            {kpis.totalPagados} pagados
          </div>
        </div>

        <div className="bg-white rounded-xl border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-zinc-500 font-medium">
            <span>Extras y Adicionales</span>
            <DollarSign className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">
            {formatCLP(kpis.totalExtras)}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">Hrs. extras + adicionales</div>
        </div>

        <div className="bg-white rounded-xl border p-4 shadow-sm col-span-2">
          <div className="flex items-center justify-between text-xs text-zinc-500 font-medium">
            <span>Total Nómina del Período</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatCLP(kpis.totalPagar)}
          </div>
          <div className="text-xs text-zinc-500 mt-0.5">
            Suma de sueldo base + horas extras + adicionales
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('DIARIO')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'DIARIO'
              ? 'bg-zinc-900 text-white'
              : 'bg-white text-zinc-600 border hover:bg-zinc-50'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          Asistencia Diaria
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('RESUMEN')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'RESUMEN'
              ? 'bg-zinc-900 text-white'
              : 'bg-white text-zinc-600 border hover:bg-zinc-50'
          }`}
        >
          <Wallet className="w-4 h-4" />
          Resumen y Pagos
        </button>
      </div>

      {activeTab === 'DIARIO' ? (
        <div className="space-y-4">
          {/* Selector de día + acción masiva */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {dates.map((fecha) => {
                const { dayName, shortDate, isSunday } = parseIsoParts(fecha);
                const isSelected = selectedDate === fecha;
                const checkedCount = detalles.filter(
                  (d) => getAsistenciaForDate(d, fecha).asistio
                ).length;

                return (
                  <button
                    key={fecha}
                    type="button"
                    onClick={() => setSelectedDate(fecha)}
                    className={`shrink-0 flex flex-col items-center px-3.5 py-2 rounded-xl border text-xs transition-all ${
                      isSelected
                        ? 'bg-zinc-900 text-white border-zinc-900 shadow-sm'
                        : isSunday
                        ? 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100/70'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <span className="font-bold uppercase tracking-wide text-[11px]">{dayName}</span>
                    <span className="tabular-nums mt-0.5">{shortDate}</span>
                    <span
                      className={`mt-1 px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : checkedCount > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {checkedCount}/{detalles.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {canEdit && selectedDate && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBulkSaving}
                onClick={() => handleBulkToggleDay(selectedDate)}
                className="shrink-0 h-9 bg-white text-xs"
              >
                {isBulkSaving ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
                )}
                Marcar / desmarcar todos
              </Button>
            )}
          </div>

          {/* Lista de trabajadores para el día seleccionado */}
          <div className="bg-white rounded-xl border shadow-sm divide-y">
            {detalles.map((d) => {
              const dayData = getAsistenciaForDate(d, selectedDate);
              const isSaving = savingKey === `${d.id}-${selectedDate}`;
              const disabled = !canEdit || d.pagado;

              return (
                <div
                  key={d.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-[220px]">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        handleSaveDay(d, selectedDate, { asistio: !dayData.asistio })
                      }
                      className={`w-6 h-6 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        dayData.asistio
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-zinc-300 hover:border-zinc-400'
                      } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                      title="Marcar asistencia"
                    >
                      {dayData.asistio && <Check className="w-4 h-4" />}
                    </button>

                    <div>
                      <div className="font-semibold text-zinc-900 flex items-center gap-2">
                        <span>{d.personal_nombre}</span>
                        {d.pagado && (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Pagado
                          </span>
                        )}
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
                      </div>
                      <div className="text-xs text-zinc-500 tabular-nums">
                        Sueldo diario: {formatCLP(d.sueldo_diario_snapshot)} · Acumulado:{' '}
                        <span className="font-semibold text-zinc-700">
                          {d.dias_trabajados} días ({formatCLP(d.total_pagar)})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-2xl">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-zinc-600 block">
                        Horas extras (cant.)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="0.5"
                        disabled={disabled}
                        value={dayData.horas_extras}
                        onChange={(e) =>
                          updateLocalAsistencia(d.id, selectedDate, {
                            horas_extras: Number(e.target.value) || 0,
                          })
                        }
                        onBlur={(e) =>
                          handleSaveDay(d, selectedDate, {
                            horas_extras: Number(e.target.value) || 0,
                          })
                        }
                        className="h-9 tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-zinc-600 block">
                        Total Hrs. Extras (CLP)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        disabled={disabled}
                        value={dayData.monto_horas_extras}
                        onChange={(e) =>
                          updateLocalAsistencia(d.id, selectedDate, {
                            monto_horas_extras: Number(e.target.value) || 0,
                          })
                        }
                        onBlur={(e) =>
                          handleSaveDay(d, selectedDate, {
                            monto_horas_extras: Number(e.target.value) || 0,
                          })
                        }
                        className="h-9 tabular-nums"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-zinc-600 block">
                        Adicional (CLP)
                      </label>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        disabled={disabled}
                        value={dayData.adicional}
                        onChange={(e) =>
                          updateLocalAsistencia(d.id, selectedDate, {
                            adicional: Number(e.target.value) || 0,
                          })
                        }
                        onBlur={(e) =>
                          handleSaveDay(d, selectedDate, {
                            adicional: Number(e.target.value) || 0,
                          })
                        }
                        className="h-9 tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Tab Resumen y Pagos */
        <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Trabajador</TableHead>
                {nomina.tipo === 'SEMANAL' &&
                  dates.map((fecha) => {
                    const { dayName, shortDate } = parseIsoParts(fecha);
                    return (
                      <TableHead key={fecha} className="text-center px-2">
                        <button
                          type="button"
                          disabled={!canEdit || isBulkSaving}
                          onClick={() => handleBulkToggleDay(fecha)}
                          title="Clic para marcar/desmarcar a todos este día"
                          className="inline-flex flex-col items-center hover:text-zinc-900 transition-colors"
                        >
                          <div className="text-[11px] font-bold">{dayName}</div>
                          <div className="text-[10px] font-normal text-zinc-400">{shortDate}</div>
                        </button>
                      </TableHead>
                    );
                  })}
                <TableHead className="text-center">Días</TableHead>
                <TableHead className="text-right">Sueldo Base</TableHead>
                <TableHead className="text-right">Hrs. Extras</TableHead>
                <TableHead className="text-right">Adicional</TableHead>
                <TableHead className="text-right">Total a Pagar</TableHead>
                <TableHead>Cuenta a Pagar</TableHead>
                <TableHead className="text-right">Pago</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detalles.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-semibold text-zinc-900">
                    <div className="flex items-center gap-2">
                      <span>{d.personal_nombre}</span>
                      {canEdit && !d.pagado && (
                        <button
                          type="button"
                          disabled={isBulkSaving}
                          onClick={() => handleBulkToggleWorkerAllDays(d)}
                          title="Marcar o desmarcar todos los días del período"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition-colors"
                        >
                          <CheckCheck className="w-3 h-3" />
                          Todos
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] font-normal text-zinc-500 tabular-nums">
                      Diario: {formatCLP(d.sueldo_diario_snapshot)}
                    </div>
                  </TableCell>

                  {nomina.tipo === 'SEMANAL' &&
                    dates.map((fecha) => {
                      const dayData = getAsistenciaForDate(d, fecha);
                      const disabled = !canEdit || d.pagado;
                      return (
                        <TableCell key={fecha} className="text-center px-2">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              handleSaveDay(d, fecha, { asistio: !dayData.asistio })
                            }
                            className={`w-5 h-5 rounded border inline-flex items-center justify-center transition-colors ${
                              dayData.asistio
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-zinc-300 hover:border-zinc-400'
                            } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                          >
                            {dayData.asistio && <Check className="w-3.5 h-3.5" />}
                          </button>
                        </TableCell>
                      );
                    })}

                  <TableCell className="text-center font-semibold tabular-nums">
                    {d.dias_trabajados}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCLP(d.subtotal_sueldo)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{formatCLP(d.total_horas_extras_monto)}</div>
                    {d.total_horas_extras_qty > 0 && (
                      <div className="text-[10px] text-zinc-500">
                        {d.total_horas_extras_qty} hrs
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCLP(d.total_adicional)}
                  </TableCell>
                  <TableCell className="text-right font-bold text-emerald-700 tabular-nums">
                    {formatCLP(d.total_pagar)}
                  </TableCell>
                  <TableCell>
                    {d.cuenta_pagar_snapshot ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCuentaModalDetalle(d)}
                        className="h-7 px-2 text-xs text-zinc-700 hover:text-zinc-900"
                      >
                        <CreditCard className="w-3.5 h-3.5 mr-1" />
                        Ver cuenta
                      </Button>
                    ) : (
                      <span className="text-xs text-zinc-400">Sin cuenta</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {d.pagado ? (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Pagado ({d.banco_pago || 'OK'})
                        </span>
                        {canEdit && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRevertPago(d)}
                            title="Revertir pago"
                            className="h-7 w-7 p-0 text-zinc-400 hover:text-rose-600"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    ) : (
                      canEdit && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setPayModalDetalle(d);
                            setPayBanco('SANTANDER');
                            setPayFecha(new Date().toISOString().slice(0, 10));
                            setRegistrarFlujo(true);
                          }}
                          className="h-8 bg-zinc-900 hover:bg-zinc-800 text-white"
                        >
                          Pagar
                        </Button>
                      )
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Modal Editar Período */}
      <Dialog
        open={editPeriodoOpen}
        onOpenChange={(open) => !open && !isSavingPeriodo && setEditPeriodoOpen(false)}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Editar Período de Nómina</DialogTitle>
            <DialogDescription>
              Actualiza el título o el rango de fechas de esta nómina. Los totales se recalcularán
              automáticamente según los días del nuevo rango.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePeriodo} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Título</label>
              <Input
                value={editTitulo}
                onChange={(e) => setEditTitulo(e.target.value)}
                required
                className="h-9"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Fecha inicio</label>
                <Input
                  type="date"
                  value={editFechaInicio}
                  onChange={(e) => setEditFechaInicio(e.target.value)}
                  required
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Fecha término</label>
                <Input
                  type="date"
                  value={editFechaFin}
                  onChange={(e) => setEditFechaFin(e.target.value)}
                  required
                  className="h-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700">Notas (opcional)</label>
              <Textarea
                value={editNotas}
                onChange={(e) => setEditNotas(e.target.value)}
                rows={2}
                className="resize-none"
              />
            </div>

            <DialogFooter className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditPeriodoOpen(false)}
                disabled={isSavingPeriodo}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSavingPeriodo}>
                {isSavingPeriodo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar Cambios
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Ver Cuenta a Pagar */}
      <Dialog
        open={cuentaModalDetalle !== null}
        onOpenChange={(open) => !open && setCuentaModalDetalle(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Cuenta a pagar — {cuentaModalDetalle?.personal_nombre}</DialogTitle>
            <DialogDescription>
              Datos registrados en la ficha de personal para realizar la transferencia.
            </DialogDescription>
          </DialogHeader>
          <div className="p-3 rounded-lg bg-zinc-50 border text-sm text-zinc-800 whitespace-pre-line">
            {cuentaModalDetalle?.cuenta_pagar_snapshot}
          </div>
          <DialogFooter className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                cuentaModalDetalle?.cuenta_pagar_snapshot &&
                copyCuenta(cuentaModalDetalle.cuenta_pagar_snapshot)
              }
            >
              <Copy className="w-4 h-4 mr-1.5" />
              Copiar datos
            </Button>
            <Button type="button" onClick={() => setCuentaModalDetalle(null)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Registrar Pago */}
      <Dialog
        open={payModalDetalle !== null}
        onOpenChange={(open) => !open && !isPaying && setPayModalDetalle(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Registrar Pago de Nómina</DialogTitle>
            <DialogDescription>
              Confirma el pago a <strong>{payModalDetalle?.personal_nombre}</strong> por{' '}
              <strong>{formatCLP(payModalDetalle?.total_pagar ?? 0)}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {payModalDetalle?.cuenta_pagar_snapshot && (
              <div className="p-3 rounded-lg bg-zinc-50 border space-y-1">
                <div className="text-xs font-semibold text-zinc-500">Cuenta a pagar</div>
                <div className="text-sm text-zinc-800 whitespace-pre-line">
                  {payModalDetalle.cuenta_pagar_snapshot}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Cuenta de origen</label>
                <Select value={payBanco} onValueChange={setPayBanco}>
                  <SelectTrigger className="h-9 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FLUJO_BANCOS_DEFAULT.map((b) => (
                      <SelectItem key={b} value={b}>
                        {b}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zinc-700">Fecha de pago</label>
                <Input
                  type="date"
                  value={payFecha}
                  onChange={(e) => setPayFecha(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRegistrarFlujo((prev) => !prev)}
              className="w-full flex items-center gap-2.5 p-3 rounded-lg border bg-zinc-50/70 text-left"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  registrarFlujo
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white border-zinc-300'
                }`}
              >
                {registrarFlujo && <Check className="w-3 h-3" />}
              </span>
              <span className="text-xs font-medium text-zinc-800">
                Registrar automáticamente como <strong>Egreso</strong> en Flujo de Caja
              </span>
            </button>
          </div>

          <DialogFooter className="flex justify-end gap-2 mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPayModalDetalle(null)}
              disabled={isPaying}
            >
              Cancelar
            </Button>
            <Button type="button" onClick={handleConfirmPago} disabled={isPaying}>
              {isPaying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar Pago
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
