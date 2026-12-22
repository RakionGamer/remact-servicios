'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ClienteSelectionModal } from '@/components/presupuestos/ClienteSelectionModal';
import {
  PresupuestoSelectionModal,
  SimplePresupuesto,
} from '@/components/proyectos/PresupuestoSelectionModal';
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { getClienteById } from '@/actions/clientes';
import {
  createProyecto,
  updateProyecto,
  getPresupuestoPrefillData,
} from '@/actions/proyectos';
import {
  KANBAN_COLUMNS,
  ProyectoCard,
  ProyectoEstado,
  ProyectoMoneda,
  calcularMontosProyecto,
  formatCLP,
  formatMonedaProyecto,
  toInputDate,
} from '@/types/proyectos';
import {
  Building2,
  FileText,
  Loader2,
  MapPin,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { getAssignableUsers } from '@/lib/utils';
import { toast } from 'sonner';

export type { SimplePresupuesto };

export interface SimpleCliente {
  id: number;
  razon_social: string;
  identificador_fiscal: string;
  correo: string;
  tipo_cliente?: string;
}

export interface SimpleUsuario {
  id: number;
  nombre: string;
  rol: string;
}

interface ProyectoFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proyecto?: ProyectoCard | null;
  defaultEstado?: ProyectoEstado;
  prefillPresupuestoId?: number | null;
  clientes: SimpleCliente[];
  usuarios: SimpleUsuario[];
  presupuestos: SimplePresupuesto[];
  onSaved?: (proyectoId?: number) => void;
}

export function ProyectoFormModal({
  open,
  onOpenChange,
  proyecto,
  defaultEstado = 'COTIZADO',
  prefillPresupuestoId = null,
  clientes,
  usuarios,
  presupuestos,
  onSaved,
}: ProyectoFormModalProps) {
  const isEditing = Boolean(proyecto?.id);

  const [saving, setSaving] = useState(false);
  const [loadingPrefill, setLoadingPrefill] = useState(false);

  const [nombre, setNombre] = useState('');
  const [estado, setEstado] = useState<ProyectoEstado>(defaultEstado);
  const [presupuestoId, setPresupuestoId] = useState<number | null>(null);

  const [clienteId, setClienteId] = useState<number | null>(null);
  const [clienteNombre, setClienteNombre] = useState('');
  const [direccionesCliente, setDireccionesCliente] = useState<string[]>([]);
  const [direccion, setDireccion] = useState('');

  const [encargadoMode, setEncargadoMode] = useState<'USER' | 'MANUAL'>('USER');
  const [encargadoId, setEncargadoId] = useState<string>('NONE');
  const [encargadoManual, setEncargadoManual] = useState('');

  const [fechaSolicitud, setFechaSolicitud] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');

  const [moneda, setMoneda] = useState<ProyectoMoneda>('CLP');
  const [valorUf, setValorUf] = useState('');
  const [montoNeto, setMontoNeto] = useState('');
  const [aplicaIva, setAplicaIva] = useState(true);
  const [notas, setNotas] = useState('');

  const activeUsers = useMemo(
    () => getAssignableUsers(usuarios),
    [usuarios]
  );

  const selectedPresupuestoObj = useMemo(
    () => (presupuestoId ? presupuestos.find((p) => p.id === presupuestoId) || null : null),
    [presupuestos, presupuestoId]
  );

  const loadClienteDirecciones = async (cId: number, autoSetFirst = false) => {
    try {
      const res = await getClienteById(cId);
      if (res.success && res.data && Array.isArray(res.data.direcciones)) {
        setDireccionesCliente(res.data.direcciones);
        if (autoSetFirst && res.data.direcciones.length > 0) {
          setDireccion(res.data.direcciones[0]);
        }
      } else {
        setDireccionesCliente([]);
      }
    } catch {
      setDireccionesCliente([]);
    }
  };

  const applyPresupuestoPrefill = async (pId: number) => {
    setLoadingPrefill(true);
    const res = await getPresupuestoPrefillData(pId);
    if (res.success && res.data) {
      const d = res.data;
      setPresupuestoId(d.presupuesto_id);
      if (!nombre.trim() || !isEditing) {
        setNombre(d.nombre || `Proyecto Cotización #${d.presupuesto_id}`);
      }
      setClienteId(d.cliente_id);
      setClienteNombre(d.cliente_nombre || '');
      if (d.cliente_id) {
        await loadClienteDirecciones(d.cliente_id, false);
      }
      if (d.direccion) setDireccion(d.direccion);
      if (d.fecha_solicitud) setFechaSolicitud(d.fecha_solicitud);
      setMoneda(d.moneda);
      setAplicaIva(d.aplica_iva);
      setMontoNeto(String(d.monto_neto));
      toast.success(`Datos autocompletados desde Cotización #${d.presupuesto_id}`);
    } else {
      toast.error(res.error || 'No se pudo cargar la cotización');
    }
    setLoadingPrefill(false);
  };

  useEffect(() => {
    if (!open) return;

    if (proyecto) {
      setNombre(proyecto.nombre || '');
      setEstado(proyecto.estado || 'COTIZADO');
      setPresupuestoId(proyecto.presupuesto_id || null);
      setClienteId(proyecto.cliente_id || null);
      setClienteNombre(proyecto.cliente_nombre || '');
      setDireccion(proyecto.direccion || '');
      if (proyecto.cliente_id) {
        loadClienteDirecciones(proyecto.cliente_id, false);
      } else {
        setDireccionesCliente([]);
      }

      if (proyecto.encargado_id) {
        setEncargadoMode('USER');
        setEncargadoId(String(proyecto.encargado_id));
        setEncargadoManual('');
      } else if (proyecto.encargado_nombre) {
        setEncargadoMode('MANUAL');
        setEncargadoId('NONE');
        setEncargadoManual(proyecto.encargado_nombre);
      } else {
        setEncargadoMode('USER');
        setEncargadoId('NONE');
        setEncargadoManual('');
      }

      setFechaSolicitud(toInputDate(proyecto.fecha_solicitud));
      setFechaInicio(toInputDate(proyecto.fecha_inicio));
      setFechaFin(toInputDate(proyecto.fecha_fin));
      setMoneda(proyecto.moneda || 'CLP');
      setValorUf(proyecto.valor_uf ? String(proyecto.valor_uf) : '');
      setMontoNeto(proyecto.monto_neto ? String(proyecto.monto_neto) : '');
      setAplicaIva(proyecto.aplica_iva !== undefined ? proyecto.aplica_iva : true);
      setNotas(proyecto.notas || '');
    } else {
      setNombre('');
      setEstado(defaultEstado);
      setPresupuestoId(null);
      setClienteId(null);
      setClienteNombre('');
      setDireccionesCliente([]);
      setDireccion('');
      setEncargadoMode('USER');
      setEncargadoId('NONE');
      setEncargadoManual('');
      setFechaSolicitud(new Date().toISOString().substring(0, 10));
      setFechaInicio('');
      setFechaFin('');
      setMoneda('CLP');
      setValorUf('');
      setMontoNeto('');
      setAplicaIva(true);
      setNotas('');

      if (prefillPresupuestoId) {
        applyPresupuestoPrefill(prefillPresupuestoId);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, proyecto, defaultEstado, prefillPresupuestoId]);

  const parsedNeto = parseFloat(montoNeto) || 0;
  const parsedValorUf = parseFloat(valorUf) || 0;
  const calculados = calcularMontosProyecto(parsedNeto, aplicaIva, moneda, 19);

  const handleSelectCliente = async (c: SimpleCliente) => {
    setClienteId(c.id);
    setClienteNombre(c.razon_social);
    await loadClienteDirecciones(c.id, true);
  };

  const handleSelectPresupuesto = (p: SimplePresupuesto | null) => {
    if (!p) {
      setPresupuestoId(null);
      return;
    }
    applyPresupuestoPrefill(p.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      toast.error('Ingresa el nombre del proyecto');
      return;
    }

    setSaving(true);
    const payload = {
      nombre: nombre.trim(),
      estado,
      presupuesto_id: presupuestoId,
      cliente_id: clienteId,
      cliente_nombre: clienteNombre.trim() || null,
      direccion: direccion.trim() || null,
      encargado_id:
        encargadoMode === 'USER' && encargadoId !== 'NONE' ? Number(encargadoId) : null,
      encargado_nombre:
        encargadoMode === 'MANUAL' ? encargadoManual.trim() || null : null,
      fecha_solicitud: fechaSolicitud || null,
      fecha_inicio: fechaInicio || null,
      fecha_fin: fechaFin || null,
      moneda,
      valor_uf: moneda === 'UF' && parsedValorUf > 0 ? parsedValorUf : null,
      monto_neto: parsedNeto,
      aplica_iva: aplicaIva,
      notas: notas.trim() || null,
    };

    const res =
      isEditing && proyecto
        ? await updateProyecto(proyecto.id, payload)
        : await createProyecto(payload);

    setSaving(false);

    if (!res.success) {
      toast.error(res.error || 'Ocurrió un error al guardar el proyecto');
      return;
    }

    toast.success(isEditing ? 'Proyecto actualizado' : 'Proyecto creado correctamente');
    onOpenChange(false);
    onSaved?.(isEditing ? proyecto?.id : (res as any).insertId);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !saving && onOpenChange(isOpen)}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white">
        <div className="px-6 py-4 border-b border-zinc-200 shrink-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-zinc-900">
              {isEditing ? `Editar proyecto #${proyecto?.id}` : 'Nuevo proyecto'}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              Asocia una cotización para autocompletar los datos o ingrésalos manualmente.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-5 space-y-6">
            {/* 1. IDENTIFICACIÓN Y COTIZACIÓN */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Identificación
                </h3>
                {loadingPrefill && (
                  <span className="text-xs text-zinc-600 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando cotización...
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700">
                  Cotización asociada (opcional)
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 min-w-0">
                    <PresupuestoSelectionModal
                      presupuestos={presupuestos}
                      selectedId={presupuestoId}
                      onSelectPresupuesto={handleSelectPresupuesto}
                      triggerButton={
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-between text-left font-normal bg-white border-zinc-200 hover:bg-zinc-50 h-9"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                            {presupuestoId ? (
                              <span className="truncate font-medium text-zinc-900">
                                Cotización #{presupuestoId}
                                {selectedPresupuestoObj?.cliente_nombre
                                  ? ` — ${selectedPresupuestoObj.cliente_nombre}`
                                  : ''}
                              </span>
                            ) : (
                              <span className="text-zinc-500">
                                N/A — Buscar cotización por N°, cliente o motivo...
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-medium text-zinc-600 shrink-0 ml-2">
                            {presupuestoId ? 'Cambiar' : 'Buscar'}
                          </span>
                        </Button>
                      }
                    />
                  </div>
                  {presupuestoId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-zinc-400 hover:text-zinc-900 shrink-0"
                      onClick={() => setPresupuestoId(null)}
                      title="Quitar cotización (N/A)"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700">
                    Nombre del proyecto <span className="text-zinc-900">*</span>
                  </label>
                  <Input
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. Pintura 5 bancas Costavita"
                    className="h-9"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700">Estado inicial</label>
                  <Select value={estado} onValueChange={(v) => setEstado(v as ProyectoEstado)}>
                    <SelectTrigger className="w-full h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {KANBAN_COLUMNS.map((col) => (
                        <SelectItem key={col.id} value={col.id}>
                          <span className="inline-flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                            {col.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* 2. CLIENTE, ENCARGADO Y DIRECCIÓN */}
            <div className="pt-5 border-t border-zinc-200 space-y-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Cliente y responsable
              </h3>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-zinc-400" />
                    Cliente
                  </label>
                  <div className="flex gap-1.5">
                    <div className="flex-1 min-w-0">
                      <ClienteSelectionModal
                        clientes={clientes}
                        onSelectCliente={handleSelectCliente}
                        triggerButton={
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-between text-left font-normal bg-white overflow-hidden h-9"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              <span className="truncate">
                                {clienteNombre || 'Seleccionar cliente...'}
                              </span>
                            </span>
                            <span className="text-xs text-zinc-600 font-medium shrink-0 ml-2">
                              Elegir
                            </span>
                          </Button>
                        }
                      />
                    </div>
                    {(clienteId || clienteNombre) && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-zinc-400 hover:text-zinc-900"
                        onClick={() => {
                          setClienteId(null);
                          setClienteNombre('');
                          setDireccionesCliente([]);
                        }}
                        title="Limpiar cliente"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  {!clienteId && (
                    <Input
                      value={clienteNombre}
                      onChange={(e) => setClienteNombre(e.target.value)}
                      placeholder="O escribe el nombre manualmente..."
                      className="h-8 text-xs bg-zinc-50"
                    />
                  )}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-zinc-400" />
                      Encargado
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEncargadoMode((prev) => (prev === 'USER' ? 'MANUAL' : 'USER'))
                      }
                      className="text-[11px] text-zinc-600 hover:text-zinc-900 underline underline-offset-2 font-medium"
                    >
                      {encargadoMode === 'USER' ? 'Escribir nombre' : 'Elegir usuario'}
                    </button>
                  </div>

                  {encargadoMode === 'USER' ? (
                    <Select value={encargadoId} onValueChange={setEncargadoId}>
                      <SelectTrigger className="w-full h-9">
                        <SelectValue placeholder="Sin asignar" />
                      </SelectTrigger>
                      <SelectContent className="min-w-[260px] max-h-72">
                        <SelectItem value="NONE" className="py-2 text-sm">
                          Sin asignar
                        </SelectItem>
                        {activeUsers.map((u) => (
                          <SelectItem key={u.id} value={String(u.id)} className="py-2 text-sm">
                            {u.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={encargadoManual}
                      onChange={(e) => setEncargadoManual(e.target.value)}
                      placeholder="Nombre del encargado"
                      className="h-9"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                    Dirección
                  </label>
                  {direccionesCliente.length > 0 && (
                    <Select
                      value={direccionesCliente.includes(direccion) ? direccion : '__custom__'}
                      onValueChange={(val) => {
                        if (val !== '__custom__') setDireccion(val);
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs w-auto max-w-[260px] bg-zinc-50 border-zinc-200">
                        <SelectValue placeholder="Usar dirección guardada..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__custom__">Dirección personalizada</SelectItem>
                        {direccionesCliente.map((dir, i) => (
                          <SelectItem key={i} value={dir}>
                            {dir}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <Input
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Ej. Av. Luis Zegers 177, dpto 902, Las Condes"
                  className="h-9"
                />
              </div>
            </div>

            {/* 3. FECHAS */}
            <div className="pt-5 border-t border-zinc-200 space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Fechas
              </h3>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700">Solicitud</label>
                  <DatePickerField
                    value={fechaSolicitud}
                    onChange={setFechaSolicitud}
                    placeholder="Elegir fecha"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700">Inicio de trabajo</label>
                  <DatePickerField
                    value={fechaInicio}
                    onChange={setFechaInicio}
                    placeholder="Elegir fecha"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <label className="text-xs font-medium text-zinc-700">Fin de trabajo</label>
                  <DatePickerField
                    value={fechaFin}
                    onChange={setFechaFin}
                    placeholder="Elegir fecha"
                  />
                </div>
              </div>
            </div>

            {/* 4. MONTOS */}
            <div className="pt-5 border-t border-zinc-200 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Montos ({moneda})
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={aplicaIva}
                    onChange={(e) => setAplicaIva(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
                  />
                  Aplica IVA 19%
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700">Moneda</label>
                  <Select value={moneda} onValueChange={(v) => setMoneda(v as ProyectoMoneda)}>
                    <SelectTrigger className="bg-white w-full h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CLP">CLP</SelectItem>
                      <SelectItem value="UF">UF</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700">
                    Monto Neto ({moneda})
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step={moneda === 'UF' ? '0.01' : '1'}
                    value={montoNeto}
                    onChange={(e) => setMontoNeto(e.target.value)}
                    placeholder={moneda === 'UF' ? '0.00' : '0'}
                    className="bg-white h-9 tabular-nums"
                  />
                </div>

                {moneda === 'UF' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700">
                      Valor UF ref. (CLP)
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={valorUf}
                      onChange={(e) => setValorUf(e.target.value)}
                      placeholder="Ej. 38500"
                      className="bg-white h-9 tabular-nums"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-zinc-700">IVA 19%</label>
                    <div className="h-9 px-3 rounded-md border border-zinc-200 bg-zinc-50 flex items-center text-sm font-medium text-zinc-700 tabular-nums">
                      {formatCLP(calculados.iva_monto)}
                    </div>
                  </div>
                )}
              </div>

              <div className="border border-zinc-200 rounded-lg grid grid-cols-3 divide-x divide-zinc-200 bg-zinc-50/60 overflow-hidden">
                <div className="px-3.5 py-2.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 block">
                    Neto
                  </span>
                  <span className="text-sm font-semibold text-zinc-900 tabular-nums">
                    {formatMonedaProyecto(calculados.monto_neto, moneda)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 block">
                    {aplicaIva ? 'IVA 19%' : 'IVA (Exento)'}
                  </span>
                  <span className="text-sm font-semibold text-zinc-900 tabular-nums">
                    {formatMonedaProyecto(calculados.iva_monto, moneda)}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 text-right">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 block">
                    Total
                  </span>
                  <span className="text-sm font-bold text-zinc-900 tabular-nums">
                    {formatMonedaProyecto(calculados.total, moneda)}
                  </span>
                  {moneda === 'UF' && parsedValorUf > 0 && (
                    <span className="block text-[11px] text-zinc-500 tabular-nums">
                      ≈ {formatCLP(Math.round(calculados.total * parsedValorUf))}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 5. NOTAS */}
            <div className="pt-5 border-t border-zinc-200 space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">Notas (opcional)</label>
              <Textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                rows={2}
                placeholder="Observaciones, horarios de acceso o condiciones acordadas..."
              />
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 px-6 py-3.5 border-t border-zinc-200 bg-zinc-50/70 shrink-0 flex flex-row items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-zinc-900 hover:bg-zinc-800 text-white"
            >
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {isEditing ? 'Guardar cambios' : 'Crear proyecto'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
