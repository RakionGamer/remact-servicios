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
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { SimpleCliente, SimpleUsuario } from '@/components/proyectos/ProyectoFormModal';
import { getClienteById } from '@/actions/clientes';
import { createCheckoutVisita, updateCheckoutVisita } from '@/actions/checkout';
import { CHECKOUT_STATUSES, CheckoutStatus, CheckoutVisita } from '@/types/checkout';
import { Banknote, Building2, DollarSign, Loader2, Lock, MapPin, Phone, Search, UserCheck, X } from 'lucide-react';
import { formatCLPInput, getAssignableUsers, parseCLPInput } from '@/lib/utils';
import { toast } from 'sonner';

interface CheckoutFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visita?: CheckoutVisita | null;
  clientes: SimpleCliente[];
  usuarios: SimpleUsuario[];
  onSaved: () => void;
}

export function CheckoutFormModal({
  open,
  onOpenChange,
  visita,
  clientes,
  usuarios,
  onSaved,
}: CheckoutFormModalProps) {
  const isEditing = Boolean(visita?.id);
  const [saving, setSaving] = useState(false);

  const [clienteId, setClienteId] = useState<number | null>(null);
  const [clienteNombre, setClienteNombre] = useState('');
  const [direccionesCliente, setDireccionesCliente] = useState<string[]>([]);
  const [direccion, setDireccion] = useState('');
  const [telefonoContacto, setTelefonoContacto] = useState('');

  const [asignadoMode, setAsignadoMode] = useState<'USER' | 'MANUAL'>('USER');
  const [personaId, setPersonaId] = useState<string>('NONE');
  const [personaManual, setPersonaManual] = useState('');

  const [fecha, setFecha] = useState('');
  const [status, setStatus] = useState<CheckoutStatus>('PENDIENTE');
  const [candado, setCandado] = useState(false);
  const [precio, setPrecio] = useState('');
  const [pagado, setPagado] = useState(false);
  const [bancoPago, setBancoPago] = useState<'SANTANDER' | 'EFECTIVO'>('SANTANDER');
  const [notas, setNotas] = useState('');

  const activeUsers = useMemo(
    () => getAssignableUsers(usuarios),
    [usuarios]
  );

  const loadClienteDetails = async (cId: number, autoFill = false) => {
    try {
      const res = await getClienteById(cId);
      if (res.success && res.data) {
        const dirs = Array.isArray(res.data.direcciones) ? res.data.direcciones : [];
        setDireccionesCliente(dirs);
        if (autoFill) {
          if (dirs.length > 0) setDireccion(dirs[0]);
          if (res.data.telefono && !telefonoContacto.trim()) {
            setTelefonoContacto(res.data.telefono);
          }
        }
      } else {
        setDireccionesCliente([]);
      }
    } catch {
      setDireccionesCliente([]);
    }
  };

  useEffect(() => {
    if (!open) return;

    if (visita) {
      setClienteId(visita.cliente_id || null);
      setClienteNombre(visita.cliente_nombre || '');
      setDireccion(visita.direccion || '');
      setTelefonoContacto(visita.telefono_contacto || '');
      if (visita.cliente_id) {
        loadClienteDetails(visita.cliente_id, false);
      } else {
        setDireccionesCliente([]);
      }

      if (visita.persona_asignada_id) {
        setAsignadoMode('USER');
        setPersonaId(String(visita.persona_asignada_id));
        setPersonaManual('');
      } else if (visita.persona_asignada_nombre) {
        setAsignadoMode('MANUAL');
        setPersonaId('NONE');
        setPersonaManual(visita.persona_asignada_nombre);
      } else {
        setAsignadoMode('USER');
        setPersonaId('NONE');
        setPersonaManual('');
      }

      setFecha(visita.fecha || new Date().toISOString().substring(0, 10));
      setStatus(visita.status || 'PENDIENTE');
      setCandado(Boolean(visita.candado));
      setPrecio(visita.precio ? formatCLPInput(visita.precio) : '');
      setPagado(Boolean(visita.pagado));
      setBancoPago(visita.banco_pago === 'EFECTIVO' ? 'EFECTIVO' : 'SANTANDER');
      setNotas(visita.notas || '');
    } else {
      setClienteId(null);
      setClienteNombre('');
      setDireccionesCliente([]);
      setDireccion('');
      setTelefonoContacto('');
      setAsignadoMode('USER');
      setPersonaId('NONE');
      setPersonaManual('');
      setFecha(new Date().toISOString().substring(0, 10));
      setStatus('PENDIENTE');
      setCandado(false);
      setPrecio('');
      setPagado(false);
      setBancoPago('SANTANDER');
      setNotas('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, visita]);

  const handleSelectCliente = async (c: SimpleCliente) => {
    setClienteId(c.id);
    setClienteNombre(c.razon_social);
    await loadClienteDetails(c.id, true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteNombre.trim()) {
      toast.error('Ingresa o selecciona el cliente');
      return;
    }
    if (!direccion.trim()) {
      toast.error('Ingresa la dirección de la visita');
      return;
    }
    if (!fecha) {
      toast.error('Selecciona la fecha de la visita');
      return;
    }

    const parsedPrecio = parseCLPInput(precio);
    if (!Number.isFinite(parsedPrecio) || parsedPrecio < 0) {
      toast.error('Ingresa un precio válido');
      return;
    }
    if (pagado && parsedPrecio <= 0) {
      toast.error('Para marcar como pagado, ingresa un precio mayor a 0');
      return;
    }

    setSaving(true);
    const payload = {
      cliente_id: clienteId,
      cliente_nombre: clienteNombre.trim(),
      direccion: direccion.trim(),
      telefono_contacto: telefonoContacto.trim() || null,
      persona_asignada_id:
        asignadoMode === 'USER' && personaId !== 'NONE' ? Number(personaId) : null,
      persona_asignada_nombre:
        asignadoMode === 'MANUAL' ? personaManual.trim() || null : null,
      fecha,
      status,
      candado,
      precio: parsedPrecio,
      pagado,
      banco_pago: pagado ? bancoPago : null,
      notas: notas.trim() || null,
    };

    const res =
      isEditing && visita
        ? await updateCheckoutVisita(visita.id, payload)
        : await createCheckoutVisita(payload);

    setSaving(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo guardar la visita');
      return;
    }

    toast.success(isEditing ? 'Visita actualizada' : 'Visita registrada correctamente');
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white">
        <div className="px-6 py-4 border-b border-zinc-200 shrink-0">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-zinc-900">
              {isEditing ? `Editar visita #${visita?.id}` : 'Nueva visita (Checkout)'}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-500">
              Registra la dirección, contacto, persona de Remact asignada, estado y candado.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {/* Cliente */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-zinc-400" />
                Cliente <span className="text-zinc-900">*</span>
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
                            {clienteNombre || 'Buscar cliente registrado...'}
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
                  placeholder="O escribe el nombre del cliente (ej. María Estevez, Daniela)..."
                  className="h-8 text-xs bg-zinc-50"
                />
              )}
            </div>

            {/* Dirección */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                  Dirección <span className="text-zinc-900">*</span>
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
                required
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Ej. Yungay 3144 DP 510A / Lord Cochrane 220 DP 1501A"
                className="h-9"
              />
            </div>

            {/* Teléfono de contacto + Persona a asignar */}
            <div className="grid sm:grid-cols-2 gap-3.5 items-start">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5 h-4">
                  <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Tlf. Contacto</span>
                </label>
                <Input
                  value={telefonoContacto}
                  onChange={(e) => setTelefonoContacto(e.target.value)}
                  placeholder="Ej. +569 34082380"
                  className="h-9"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 h-4">
                  <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5 whitespace-nowrap">
                    <UserCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>Persona a asignar</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAsignadoMode((prev) => (prev === 'USER' ? 'MANUAL' : 'USER'))
                    }
                    className="text-[11px] text-zinc-600 hover:text-zinc-900 underline underline-offset-2 font-medium whitespace-nowrap shrink-0"
                  >
                    {asignadoMode === 'USER' ? 'Escribir nombre' : 'Elegir usuario'}
                  </button>
                </div>

                {asignadoMode === 'USER' ? (
                  <Select value={personaId} onValueChange={setPersonaId}>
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
                    value={personaManual}
                    onChange={(e) => setPersonaManual(e.target.value)}
                    placeholder="Nombre(s) asignado(s)"
                    className="h-9"
                  />
                )}
              </div>
            </div>

            {/* Fecha + Status + Candado */}
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700">
                  Fecha <span className="text-zinc-900">*</span>
                </label>
                <DatePickerField
                  value={fecha}
                  onChange={setFecha}
                  placeholder="Elegir fecha"
                  allowClear={false}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700">Status</label>
                <Select value={status} onValueChange={(v) => setStatus(v as CheckoutStatus)}>
                  <SelectTrigger className="w-full h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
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
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-zinc-400" />
                  Candado
                </label>
                <Select
                  value={candado ? 'SI' : 'NO'}
                  onValueChange={(v) => setCandado(v === 'SI')}
                >
                  <SelectTrigger className="w-full h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SI">Sí</SelectItem>
                    <SelectItem value="NO">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Precio y Pagado */}
            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-3">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-zinc-400" />
                    Precio (CLP)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500">
                      $
                    </span>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={precio}
                      onChange={(e) => setPrecio(formatCLPInput(e.target.value))}
                      placeholder="25.000"
                      className="h-9 pl-7 bg-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-700 block">
                    Pagado
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPagado(false)}
                      className={`h-9 rounded-md text-xs font-semibold border transition-colors ${
                        !pagado
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => setPagado(true)}
                      className={`h-9 rounded-md text-xs font-semibold border transition-colors ${
                        pagado
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      Sí, pagado
                    </button>
                  </div>
                </div>
              </div>

              {pagado && (
                <div className="space-y-1.5 pt-1 border-t border-zinc-200/80">
                  <label className="text-xs font-medium text-zinc-700 block">
                    Cuenta donde ingresa el pago (se suma al Flujo de Caja)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setBancoPago('SANTANDER')}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md text-xs font-semibold border transition-colors ${
                        bancoPago === 'SANTANDER'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      <img src="/santander.svg" alt="Santander" className="w-4 h-4 shrink-0" />
                      Santander
                    </button>
                    <button
                      type="button"
                      onClick={() => setBancoPago('EFECTIVO')}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md text-xs font-semibold border transition-colors ${
                        bancoPago === 'EFECTIVO'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      <Banknote className="w-4 h-4 text-emerald-500 shrink-0" />
                      Efectivo
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Notas */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-700">Notas (opcional)</label>
              <Textarea
                rows={2}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Detalle de la visita, clave de candado, observaciones..."
              />
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-zinc-200 bg-zinc-50/70 shrink-0 flex flex-row items-center justify-end gap-2">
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
              {isEditing ? 'Guardar cambios' : 'Registrar visita'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
