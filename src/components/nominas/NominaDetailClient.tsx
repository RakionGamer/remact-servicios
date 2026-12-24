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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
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
  eliminarPagoNomina,
  pagarTodosPendientes,
  registrarPagoDetalle,
  revertirPagoDetalle,
  saveAsistenciaDiaria,
  updateMontoContrato,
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
import { formatCLPInput, parseCLPInput } from '@/lib/utils';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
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
  const dayOfWeek = dt.getUTCDay();
  return {
    dayName: WEEKDAY_SHORT[dayOfWeek] || '',
    shortDate: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
    isSunday: dayOfWeek === 0,
    isMonToSat: dayOfWeek >= 1 && dayOfWeek <= 6,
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

interface DayExtrasPopoverProps {
  detalle: NominaDetalleRecord;
  fecha: string;
  dayData: NominaAsistenciaRecord;
  disabled: boolean;
  onSave: (
    detalle: NominaDetalleRecord,
    fecha: string,
    override: Partial<{
      asistio: boolean;
      horas_extras: number;
      monto_horas_extras: number;
      adicional: number;
    }>
  ) => Promise<void>;
}

function DayExtrasPopover({
  detalle,
  fecha,
  dayData,
  disabled,
  onSave,
}: DayExtrasPopoverProps) {
  const [open, setOpen] = useState(false);
  const [horas, setHoras] = useState(String(dayData.horas_extras || 0));
  const [montoHoras, setMontoHoras] = useState(
    dayData.monto_horas_extras ? formatCLPInput(Math.round(dayData.monto_horas_extras)) : '0'
  );
  const [adicional, setAdicional] = useState(
    dayData.adicional ? formatCLPInput(Math.round(dayData.adicional)) : '0'
  );
  const [saving, setSaving] = useState(false);

  const totalExtraDia = (dayData.monto_horas_extras || 0) + (dayData.adicional || 0);
  const { dayName, shortDate } = parseIsoParts(fecha);

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setHoras(String(dayData.horas_extras || 0));
      setMontoHoras(
        dayData.monto_horas_extras ? formatCLPInput(Math.round(dayData.monto_horas_extras)) : '0'
      );
      setAdicional(
        dayData.adicional ? formatCLPInput(Math.round(dayData.adicional)) : '0'
      );
    }
    setOpen(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave(detalle, fecha, {
      horas_extras: Number(horas) || 0,
      monto_horas_extras: parseCLPInput(montoHoras),
      adicional: parseCLPInput(adicional),
    });
    setSaving(false);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          title="Agregar horas extras o adicional"
          className={`mt-1 inline-flex items-center justify-center rounded px-1 py-0.5 text-[10px] leading-none tabular-nums transition-colors ${
            totalExtraDia > 0
              ? 'bg-zinc-900 text-white font-medium'
              : 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {totalExtraDia > 0 ? `+${formatCLP(totalExtraDia)}` : <Plus className="w-3 h-3" />}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 bg-white border-zinc-200 shadow-md" align="center">
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <div className="text-xs font-semibold text-zinc-900 border-b border-zinc-100 pb-1.5">
            {detalle.personal_nombre} · {dayName} {shortDate}
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-600 block">
              Horas extras (cant.)
            </label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={horas}
              onChange={(e) => setHoras(e.target.value)}
              className="h-8 text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-600 block">
              Total Hrs. Extras (CLP)
            </label>
            <Input
              type="text"
              inputMode="numeric"
              value={montoHoras}
              onChange={(e) => setMontoHoras(formatCLPInput(e.target.value) || '0')}
              className="h-8 text-xs tabular-nums"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-600 block">
              Adicional (CLP)
            </label>
            <Input
              type="text"
              inputMode="numeric"
              value={adicional}
              onChange={(e) => setAdicional(formatCLPInput(e.target.value) || '0')}
              className="h-8 text-xs tabular-nums"
            />
          </div>

          <div className="flex justify-end gap-1.5 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              className="h-7 px-2 text-xs"
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={saving} className="h-7 px-2.5 text-xs">
              {saving && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
              Guardar
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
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

  // Modal de pago individual / abono
  const [payModalDetalle, setPayModalDetalle] = useState<NominaDetalleRecord | null>(null);
  const [payBanco, setPayBanco] = useState<string>('SANTANDER');
  const [payFecha, setPayFecha] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [payMonto, setPayMonto] = useState<string>('');
  const [payNota, setPayNota] = useState<string>('');
  const [registrarFlujo, setRegistrarFlujo] = useState<boolean>(true);
  const [isPaying, setIsPaying] = useState<boolean>(false);

  // Modal de pago masivo
  const [bulkPayOpen, setBulkPayOpen] = useState(false);
  const [bulkPayBanco, setBulkPayBanco] = useState<string>('SANTANDER');
  const [bulkPayFecha, setBulkPayFecha] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [bulkRegistrarFlujo, setBulkRegistrarFlujo] = useState<boolean>(true);
  const [isBulkPaying, setIsBulkPaying] = useState<boolean>(false);

  // Modal cuenta a pagar
  const [cuentaModalDetalle, setCuentaModalDetalle] = useState<NominaDetalleRecord | null>(null);

  const summary = useMemo(() => {
    const totalTrabajadores = detalles.length;
    const totalPagados = detalles.filter((d) => d.pagado).length;
    const pendientes = detalles.filter((d) => !d.pagado);
    const montoPendiente = pendientes.reduce(
      (acc, d) => acc + Math.max(0, d.total_pagar - d.monto_pagado),
      0
    );
    const totalPagar = detalles.reduce((acc, d) => acc + d.total_pagar, 0);
    const totalExtras = detalles.reduce(
      (acc, d) => acc + d.total_horas_extras_monto + d.total_adicional,
      0
    );
    return {
      totalTrabajadores,
      totalPagados,
      pendientes,
      montoPendiente,
      totalPagar,
      totalExtras,
    };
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
      toast.error(res.error || 'No se pudo guardar el registro');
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
      toast.success('Estado actualizado');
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
        nextAsistio ? 'Día marcado para todo el equipo' : 'Día desmarcado para todo el equipo'
      );
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo actualizar la asistencia');
    }
    setIsBulkSaving(false);
  };

  const handleBulkMonToSatAll = async () => {
    if (!canEdit || isBulkSaving) return;
    const editableDetalles = detalles.filter((d) => !d.pagado);
    const monToSatDates = dates.filter((f) => parseIsoParts(f).isMonToSat);
    if (editableDetalles.length === 0 || monToSatDates.length === 0) return;

    const allChecked = editableDetalles.every((d) =>
      monToSatDates.every((f) => getAsistenciaForDate(d, f).asistio)
    );
    const nextAsistio = !allChecked;

    setIsBulkSaving(true);
    const updates: { detalleId: number; fecha: string; asistio: boolean }[] = [];
    for (const d of editableDetalles) {
      for (const fecha of monToSatDates) {
        updates.push({ detalleId: d.id, fecha, asistio: nextAsistio });
      }
    }

    const res = await bulkSaveAsistencia(nomina.id, updates);
    if (res.success) {
      toast.success(
        nextAsistio
          ? 'Semana Lun–Sáb marcada para todo el equipo'
          : 'Semana Lun–Sáb desmarcada'
      );
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo actualizar la semana');
    }
    setIsBulkSaving(false);
  };

  const handleBulkWorkerMonToSat = async (detalle: NominaDetalleRecord) => {
    if (!canEdit || detalle.pagado || isBulkSaving) return;
    const monToSatDates = dates.filter((f) => parseIsoParts(f).isMonToSat);
    if (monToSatDates.length === 0) return;

    const allChecked = monToSatDates.every((f) => getAsistenciaForDate(detalle, f).asistio);
    const nextAsistio = !allChecked;

    setIsBulkSaving(true);
    const updates = monToSatDates.map((fecha) => ({
      detalleId: detalle.id,
      fecha,
      asistio: nextAsistio,
    }));

    const res = await bulkSaveAsistencia(nomina.id, updates);
    if (res.success) {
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
      toast.success('Período actualizado');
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

  const handleSaveMontoContrato = async (detalle: NominaDetalleRecord, rawVal: string) => {
    if (!canEdit || detalle.pagado) return;
    const monto = Math.max(0, parseCLPInput(rawVal));
    const res = await updateMontoContrato(nomina.id, detalle.id, monto);
    if (res.success) {
      if (res.totals) {
        setDetalles((prev) =>
          prev.map((item) =>
            item.id === detalle.id
              ? { ...item, monto_contrato: monto, ...res.totals }
              : item
          )
        );
      }
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo actualizar el monto del contrato');
    }
  };

  const handleConfirmPago = async () => {
    if (!payModalDetalle) return;
    setIsPaying(true);
    const parsedMonto = parseCLPInput(payMonto);
    const res = await registrarPagoDetalle({
      nominaId: nomina.id,
      detalleId: payModalDetalle.id,
      banco: payBanco,
      fecha_pago: payFecha,
      registrar_en_flujo: registrarFlujo,
      monto: parsedMonto,
      nota: payNota,
    });

    if (res.success) {
      toast.success(
        registrarFlujo ? 'Pago registrado y enviado a Flujo de Caja' : 'Pago registrado'
      );
      setPayModalDetalle(null);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo registrar el pago');
    }
    setIsPaying(false);
  };

  const handleEliminarPago = async (pagoId: number) => {
    const res = await eliminarPagoNomina(nomina.id, pagoId);
    if (res.success) {
      toast.success('Abono eliminado');
      setPayModalDetalle((prev) =>
        prev
          ? {
              ...prev,
              pagos: prev.pagos.filter((p) => p.id !== pagoId),
            }
          : null
      );
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudo eliminar el abono');
    }
  };

  const handleConfirmBulkPay = async () => {
    setIsBulkPaying(true);
    const res = await pagarTodosPendientes({
      nominaId: nomina.id,
      banco: bulkPayBanco,
      fecha_pago: bulkPayFecha,
      registrar_en_flujo: bulkRegistrarFlujo,
    });

    if (res.success) {
      toast.success(`${res.pagadosCount ?? 0} pagos registrados`);
      setBulkPayOpen(false);
      router.refresh();
    } else {
      toast.error(res.error || 'No se pudieron procesar los pagos');
    }
    setIsBulkPaying(false);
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
      toast.success('Cuenta copiada');
    } catch {
      toast.error('No se pudo copiar');
    }
  };

  const estadoMeta = NOMINA_ESTADOS[nomina.estado];

  return (
    <div className="space-y-4">
      {/* Cabecera compacta */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200 pb-4">
        <div className="space-y-1">
          <Link
            href="/dashboard/nominas"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-950 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Nóminas
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
              {nomina.titulo}
            </h1>
            <span
              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${estadoMeta.badgeClass}`}
            >
              {estadoMeta.label}
            </span>
          </div>
          <p className="text-xs text-zinc-500 tabular-nums">
            {nomina.tipo === 'SEMANAL'
              ? 'Pago Semanal'
              : nomina.tipo === 'MENSUAL'
              ? 'Pago Mensual'
              : 'Por Contrato / Trato'}{' '}
            · {nomina.fecha_inicio} al {nomina.fecha_fin} ({dates.length} días)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              className="h-8 bg-white text-xs"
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
              <SelectTrigger className="h-8 w-[220px] bg-white text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POR_DIA">Días × Sueldo diario</SelectItem>
                <SelectItem value="FIJO">Sueldo mensual fijo</SelectItem>
              </SelectContent>
            </Select>
          )}

          {canEdit && (
            <Select
              value={nomina.estado}
              onValueChange={(v) => handleEstadoChange(v as NominaEstado)}
            >
              <SelectTrigger className="h-8 w-[125px] bg-white text-xs">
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

      {/* Tira contable compacta + acciones rápidas */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div>
            <span className="text-zinc-500">Personal: </span>
            <span className="font-semibold text-zinc-950 tabular-nums">
              {summary.totalPagados}/{summary.totalTrabajadores} pagados
            </span>
          </div>
          <div className="h-3.5 w-px bg-zinc-200 hidden sm:block" />
          <div>
            <span className="text-zinc-500">Extras y Adicionales: </span>
            <span className="font-semibold text-zinc-950 tabular-nums">
              {formatCLP(summary.totalExtras)}
            </span>
          </div>
          <div className="h-3.5 w-px bg-zinc-200 hidden sm:block" />
          <div>
            <span className="text-zinc-500">Total Nómina: </span>
            <span className="text-sm font-semibold text-emerald-700 tabular-nums">
              {formatCLP(summary.totalPagar)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && nomina.tipo !== 'CONTRATO' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBulkSaving}
              onClick={handleBulkMonToSatAll}
              className="h-8 text-xs bg-white"
            >
              {isBulkSaving ? (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
              )}
              Marcar Lun–Sáb
            </Button>
          )}

          {canEdit && summary.pendientes.length > 0 && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setBulkPayBanco('SANTANDER');
                setBulkPayFecha(new Date().toISOString().slice(0, 10));
                setBulkRegistrarFlujo(true);
                setBulkPayOpen(true);
              }}
              className="h-8 text-xs bg-zinc-900 hover:bg-zinc-800 text-white"
            >
              Pagar Pendientes ({summary.pendientes.length})
            </Button>
          )}
        </div>
      </div>

      {/* Si es MENSUAL, barra rápida para pasar lista del día seleccionado */}
      {nomina.tipo === 'MENSUAL' && (
        <div className="rounded-md border border-zinc-200 bg-white p-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-zinc-800">Pase de lista diario:</span>
              <Select value={selectedDate} onValueChange={setSelectedDate}>
                <SelectTrigger className="h-8 w-[190px] text-xs bg-white tabular-nums">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dates.map((fecha) => {
                    const { dayName, shortDate } = parseIsoParts(fecha);
                    return (
                      <SelectItem key={fecha} value={fecha}>
                        {dayName} {shortDate} ({fecha})
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {canEdit && selectedDate && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBulkSaving}
                onClick={() => handleBulkToggleDay(selectedDate)}
                className="h-8 text-xs"
              >
                <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
                Marcar / desmarcar día
              </Button>
            )}
          </div>

          <div className="divide-y divide-zinc-100 border rounded-md">
            {detalles.map((d) => {
              const dayData = getAsistenciaForDate(d, selectedDate);
              const disabled = !canEdit || d.pagado;
              return (
                <div
                  key={d.id}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        handleSaveDay(d, selectedDate, { asistio: !dayData.asistio })
                      }
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                        dayData.asistio
                          ? 'bg-zinc-900 border-zinc-900 text-white'
                          : 'bg-white border-zinc-300'
                      }`}
                    >
                      {dayData.asistio && <Check className="w-3 h-3" />}
                    </button>
                    <span className="font-medium text-zinc-900">{d.personal_nombre}</span>
                  </div>

                  <DayExtrasPopover
                    detalle={d}
                    fecha={selectedDate}
                    dayData={dayData}
                    disabled={disabled}
                    onSave={handleSaveDay}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Planilla Principal (Unificada) */}
      <div className="bg-white rounded-md border border-zinc-200 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-zinc-50/80 hover:bg-zinc-50/80">
              <TableHead className="min-w-[170px] text-xs font-semibold text-zinc-700">
                Trabajador
              </TableHead>
              {nomina.tipo === 'SEMANAL' &&
                dates.map((fecha) => {
                  const { dayName, shortDate, isSunday } = parseIsoParts(fecha);
                  return (
                    <TableHead
                      key={fecha}
                      className={`text-center px-1.5 min-w-[66px] ${
                        isSunday ? 'bg-zinc-100/70' : ''
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!canEdit || isBulkSaving}
                        onClick={() => handleBulkToggleDay(fecha)}
                        title="Clic para marcar/desmarcar a todos en este día"
                        className="inline-flex flex-col items-center hover:text-zinc-950 transition-colors"
                      >
                        <span className="text-[11px] font-semibold text-zinc-700">{dayName}</span>
                        <span className="text-[10px] font-normal text-zinc-400 tabular-nums">
                          {shortDate}
                        </span>
                      </button>
                    </TableHead>
                  );
                })}
              {nomina.tipo !== 'CONTRATO' && (
                <TableHead className="text-center text-xs font-semibold text-zinc-700">
                  Días
                </TableHead>
              )}
              <TableHead className="text-right text-xs font-semibold text-zinc-700">
                {nomina.tipo === 'CONTRATO' ? 'Monto Contrato' : 'Base'}
              </TableHead>
              <TableHead className="text-right text-xs font-semibold text-zinc-700">
                Hrs. Extras
              </TableHead>
              <TableHead className="text-right text-xs font-semibold text-zinc-700">
                Adicional
              </TableHead>
              <TableHead className="text-right text-xs font-semibold text-zinc-700">
                Total
              </TableHead>
              <TableHead className="text-xs font-semibold text-zinc-700">Cuenta</TableHead>
              <TableHead className="text-right text-xs font-semibold text-zinc-700">
                Pago
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {detalles.map((d) => (
              <TableRow key={d.id} className="hover:bg-zinc-50/50">
                <TableCell className="py-2.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div>
                      <div className="text-sm font-medium text-zinc-950">{d.personal_nombre}</div>
                      <div className="text-[11px] text-zinc-500 tabular-nums">
                        {formatCLP(d.sueldo_diario_snapshot)} / día
                      </div>
                    </div>
                    {canEdit && !d.pagado && nomina.tipo !== 'CONTRATO' && (
                      <button
                        type="button"
                        disabled={isBulkSaving}
                        onClick={() => handleBulkWorkerMonToSat(d)}
                        title="Marcar/desmarcar Lun–Sáb"
                        className="text-[10px] font-medium text-zinc-500 hover:text-zinc-950 border border-zinc-200 rounded px-1.5 py-0.5 bg-white"
                      >
                        L–S
                      </button>
                    )}
                  </div>
                </TableCell>

                {nomina.tipo === 'SEMANAL' &&
                  dates.map((fecha) => {
                    const dayData = getAsistenciaForDate(d, fecha);
                    const { isSunday } = parseIsoParts(fecha);
                    const disabled = !canEdit || d.pagado;
                    const isSaving = savingKey === `${d.id}-${fecha}`;
                    return (
                      <TableCell
                        key={fecha}
                        className={`text-center px-1.5 py-2 align-top ${
                          isSunday ? 'bg-zinc-50/70' : ''
                        }`}
                      >
                        <div className="flex flex-col items-center">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              handleSaveDay(d, fecha, { asistio: !dayData.asistio })
                            }
                            className={`w-[18px] h-[18px] rounded border inline-flex items-center justify-center transition-colors ${
                              dayData.asistio
                                ? 'bg-zinc-900 border-zinc-900 text-white'
                                : 'bg-white border-zinc-300 hover:border-zinc-500'
                            } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            {isSaving ? (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              dayData.asistio && <Check className="w-3 h-3" />
                            )}
                          </button>

                          <DayExtrasPopover
                            detalle={d}
                            fecha={fecha}
                            dayData={dayData}
                            disabled={disabled}
                            onSave={handleSaveDay}
                          />
                        </div>
                      </TableCell>
                    );
                  })}

                {nomina.tipo !== 'CONTRATO' && (
                  <TableCell className="text-center text-sm font-medium tabular-nums text-zinc-900">
                    {d.dias_trabajados}
                  </TableCell>
                )}
                <TableCell className="text-right text-sm tabular-nums text-zinc-700">
                  {nomina.tipo === 'CONTRATO' ? (
                    <Input
                      type="text"
                      inputMode="numeric"
                      disabled={!canEdit || d.pagado}
                      value={d.monto_contrato ? formatCLPInput(Math.round(d.monto_contrato)) : '0'}
                      onChange={(e) => {
                        const parsed = parseCLPInput(e.target.value);
                        setDetalles((prev) =>
                          prev.map((item) =>
                            item.id === d.id ? { ...item, monto_contrato: parsed } : item
                          )
                        );
                      }}
                      onBlur={(e) => handleSaveMontoContrato(d, e.target.value)}
                      className="h-8 w-28 ml-auto text-right text-sm tabular-nums"
                    />
                  ) : (
                    formatCLP(d.subtotal_sueldo)
                  )}
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums text-zinc-700">
                  <div>{formatCLP(d.total_horas_extras_monto)}</div>
                  {d.total_horas_extras_qty > 0 && (
                    <div className="text-[10px] text-zinc-400">{d.total_horas_extras_qty} h</div>
                  )}
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums text-zinc-700">
                  {formatCLP(d.total_adicional)}
                </TableCell>
                <TableCell className="text-right text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatCLP(d.total_pagar)}
                </TableCell>
                <TableCell>
                  {d.cuenta_pagar_snapshot ? (
                    <button
                      type="button"
                      onClick={() => setCuentaModalDetalle(d)}
                      className="inline-flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-950 underline underline-offset-2"
                    >
                      <CreditCard className="w-3 h-3" />
                      Ver
                    </button>
                  ) : (
                    <span className="text-xs text-zinc-400">—</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {d.pagado ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPayModalDetalle(d);
                          setPayBanco('SANTANDER');
                          setPayFecha(new Date().toISOString().slice(0, 10));
                          setPayMonto('0');
                          setPayNota('');
                          setRegistrarFlujo(true);
                        }}
                        className="inline-flex items-center rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        Pagado
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleRevertPago(d)}
                          title="Revertir todos los pagos"
                          className="p-1 text-zinc-400 hover:text-zinc-900"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="inline-flex flex-col items-end gap-1">
                      {d.monto_pagado > 0 && (
                        <span className="text-[10px] text-zinc-500 tabular-nums">
                          Abonado {formatCLP(d.monto_pagado)} · Pend.{' '}
                          <strong className="text-zinc-800">
                            {formatCLP(Math.max(0, d.total_pagar - d.monto_pagado))}
                          </strong>
                        </span>
                      )}
                      {canEdit && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const pendiente = Math.max(0, d.total_pagar - d.monto_pagado);
                            setPayModalDetalle(d);
                            setPayBanco('SANTANDER');
                            setPayFecha(new Date().toISOString().slice(0, 10));
                            setPayMonto(pendiente ? formatCLPInput(Math.round(pendiente)) : '0');
                            setPayNota('');
                            setRegistrarFlujo(true);
                          }}
                          className="h-7 px-2.5 text-xs bg-white"
                        >
                          {d.monto_pagado > 0 ? 'Abonar / Pagar' : 'Pagar'}
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Modal Editar Período */}
      <Dialog
        open={editPeriodoOpen}
        onOpenChange={(open) => !open && !isSavingPeriodo && setEditPeriodoOpen(false)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Editar Período</DialogTitle>
            <DialogDescription>
              Modifica el título o el rango de fechas de esta nómina.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePeriodo} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Título</label>
              <Input
                value={editTitulo}
                onChange={(e) => setEditTitulo(e.target.value)}
                required
                className="h-9"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Inicio</label>
                <Input
                  type="date"
                  value={editFechaInicio}
                  onChange={(e) => setEditFechaInicio(e.target.value)}
                  required
                  className="h-9"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Término</label>
                <Input
                  type="date"
                  value={editFechaFin}
                  onChange={(e) => setEditFechaFin(e.target.value)}
                  required
                  className="h-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-700">Notas</label>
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
                Guardar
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
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Cuenta a pagar · {cuentaModalDetalle?.personal_nombre}</DialogTitle>
          </DialogHeader>
          <div className="p-3 rounded-md bg-zinc-50 border border-zinc-200 text-sm text-zinc-800 whitespace-pre-line">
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
              <Copy className="w-3.5 h-3.5 mr-1.5" />
              Copiar
            </Button>
            <Button type="button" onClick={() => setCuentaModalDetalle(null)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Registrar Pago / Abono */}
      <Dialog
        open={payModalDetalle !== null}
        onOpenChange={(open) => !open && !isPaying && setPayModalDetalle(null)}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>
              {payModalDetalle?.pagado ? 'Historial de Pagos' : 'Registrar Pago / Abono'}
            </DialogTitle>
            <DialogDescription>
              {payModalDetalle?.personal_nombre} · Total:{' '}
              <strong className="tabular-nums">{formatCLP(payModalDetalle?.total_pagar ?? 0)}</strong>
              {(payModalDetalle?.monto_pagado ?? 0) > 0 && (
                <>
                  {' '}
                  · Pendiente:{' '}
                  <strong className="text-emerald-700 tabular-nums">
                    {formatCLP(
                      Math.max(
                        0,
                        (payModalDetalle?.total_pagar ?? 0) - (payModalDetalle?.monto_pagado ?? 0)
                      )
                    )}
                  </strong>
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5">
            {payModalDetalle?.cuenta_pagar_snapshot && (
              <div className="p-2.5 rounded-md bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 whitespace-pre-line">
                {payModalDetalle.cuenta_pagar_snapshot}
              </div>
            )}

            {(payModalDetalle?.pagos?.length ?? 0) > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-700">Abonos registrados</div>
                <div className="max-h-32 overflow-y-auto rounded-md border border-zinc-200 divide-y divide-zinc-100 text-xs">
                  {payModalDetalle?.pagos.map((pg) => (
                    <div key={pg.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-900 tabular-nums">
                          {formatCLP(pg.monto)} · {pg.banco} · {pg.fecha_pago}
                        </div>
                        {pg.nota && (
                          <div className="text-[11px] text-zinc-500 truncate">{pg.nota}</div>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleEliminarPago(pg.id)}
                          title="Eliminar abono"
                          className="p-1 text-zinc-400 hover:text-red-600 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!payModalDetalle?.pagado && (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">Monto (CLP)</label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={payMonto}
                      onChange={(e) => setPayMonto(formatCLPInput(e.target.value))}
                      placeholder="0"
                      className="h-9 tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">Cuenta</label>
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

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-zinc-700">Fecha</label>
                    <Input
                      type="date"
                      value={payFecha}
                      onChange={(e) => setPayFecha(e.target.value)}
                      className="h-9"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700">
                    Detalle para Flujo de Caja (opcional)
                  </label>
                  <Input
                    value={payNota}
                    onChange={(e) => setPayNota(e.target.value)}
                    placeholder={`Ej: Pago de nómina ${payModalDetalle?.personal_nombre || ''}...`}
                    className="h-9 text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setRegistrarFlujo((prev) => !prev)}
                  className="w-full flex items-center gap-2.5 p-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 text-left"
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
                  <span className="text-xs text-zinc-800">
                    Registrar egreso en Flujo de Caja
                  </span>
                </button>
              </>
            )}
          </div>

          <DialogFooter className="flex justify-end gap-2 mt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPayModalDetalle(null)}
              disabled={isPaying}
            >
              Cerrar
            </Button>
            {!payModalDetalle?.pagado && (
              <Button type="button" onClick={handleConfirmPago} disabled={isPaying}>
                {isPaying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar Pago
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Pago Masivo */}
      <Dialog
        open={bulkPayOpen}
        onOpenChange={(open) => !open && !isBulkPaying && setBulkPayOpen(false)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Pagar Pendientes ({summary.pendientes.length})</DialogTitle>
            <DialogDescription>
              Total consolidado a pagar:{' '}
              <strong className="text-emerald-700 tabular-nums">
                {formatCLP(summary.montoPendiente)}
              </strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5">
            <div className="max-h-36 overflow-y-auto rounded-md border border-zinc-200 divide-y divide-zinc-100 text-xs">
              {summary.pendientes.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-3 py-1.5">
                  <span className="text-zinc-800 font-medium">{p.personal_nombre}</span>
                  <span className="tabular-nums font-semibold text-zinc-950">
                    {formatCLP(p.total_pagar)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Cuenta de origen</label>
                <Select value={bulkPayBanco} onValueChange={setBulkPayBanco}>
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

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700">Fecha</label>
                <Input
                  type="date"
                  value={bulkPayFecha}
                  onChange={(e) => setBulkPayFecha(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setBulkRegistrarFlujo((prev) => !prev)}
              className="w-full flex items-center gap-2.5 p-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 text-left"
            >
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  bulkRegistrarFlujo
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white border-zinc-300'
                }`}
              >
                {bulkRegistrarFlujo && <Check className="w-3 h-3" />}
              </span>
              <span className="text-xs text-zinc-800">
                Registrar egresos en Flujo de Caja
              </span>
            </button>
          </div>

          <DialogFooter className="flex justify-end gap-2 mt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkPayOpen(false)}
              disabled={isBulkPaying}
            >
              Cancelar
            </Button>
            <Button type="button" onClick={handleConfirmBulkPay} disabled={isBulkPaying}>
              {isBulkPaying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar Pagos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
