'use client';

import { useState, useEffect } from 'react';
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
import { createProyectoFactura, updateProyectoFactura } from '@/actions/proyectos';
import {
  ESTADOS_PAGO,
  FacturaEstadoPago,
  ProyectoFactura,
  calcularMontosProyecto,
  formatCLP,
  toInputDate,
} from '@/types/proyectos';
import { Check, CheckCircle2, Loader2 } from 'lucide-react';
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { BancoSelector } from '@/components/nominas/BancoSelector';
import { toast } from 'sonner';

interface ProyectoFacturaModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proyectoId: number;
  proyectoNetoClp: number;
  saldoNetoPorFacturar: number;
  factura?: ProyectoFactura | null;
  onSaved: () => void;
}

export function ProyectoFacturaModal({
  open,
  onOpenChange,
  proyectoId,
  proyectoNetoClp,
  saldoNetoPorFacturar,
  factura,
  onSaved,
}: ProyectoFacturaModalProps) {
  const isEditing = Boolean(factura?.id);
  const [saving, setSaving] = useState(false);

  const [numeroFactura, setNumeroFactura] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaEmision, setFechaEmision] = useState('');
  const [montoNeto, setMontoNeto] = useState('');
  const [aplicaIva, setAplicaIva] = useState(true);
  const [montoPagado, setMontoPagado] = useState('0');
  const [estadoPago, setEstadoPago] = useState<FacturaEstadoPago>('PENDIENTE');
  const [bancoPago, setBancoPago] = useState<string>('SANTANDER');
  const [fechaPago, setFechaPago] = useState('');
  const [registrarEnFlujo, setRegistrarEnFlujo] = useState<boolean>(true);
  const [notas, setNotas] = useState('');

  useEffect(() => {
    if (!open) return;
    if (factura) {
      setNumeroFactura(factura.numero_factura || '');
      setDescripcion(factura.descripcion || '');
      setFechaEmision(toInputDate(factura.fecha_emision));
      setMontoNeto(String(factura.monto_neto || 0));
      setAplicaIva(factura.aplica_iva);
      setMontoPagado(String(factura.monto_pagado || 0));
      setEstadoPago(factura.estado_pago || 'PENDIENTE');
      setBancoPago(factura.banco_pago === 'EFECTIVO' ? 'EFECTIVO' : 'SANTANDER');
      setFechaPago(
        toInputDate(factura.fecha_emision) || new Date().toISOString().substring(0, 10)
      );
      setRegistrarEnFlujo(
        factura.flujo_movimiento_id ? true : factura.monto_pagado > 0 ? false : true
      );
      setNotas(factura.notas || '');
    } else {
      const today = new Date().toISOString().substring(0, 10);
      setNumeroFactura('');
      setDescripcion('');
      setFechaEmision(today);
      setMontoNeto(
        saldoNetoPorFacturar > 0
          ? String(Math.round(saldoNetoPorFacturar))
          : proyectoNetoClp > 0
          ? String(Math.round(proyectoNetoClp))
          : ''
      );
      setAplicaIva(true);
      setMontoPagado('0');
      setEstadoPago('PENDIENTE');
      setBancoPago('SANTANDER');
      setFechaPago(today);
      setRegistrarEnFlujo(true);
      setNotas('');
    }
  }, [open, factura, proyectoNetoClp, saldoNetoPorFacturar]);

  const parsedNeto = parseFloat(montoNeto) || 0;
  const parsedPagado = parseFloat(montoPagado) || 0;
  const calculados = calcularMontosProyecto(parsedNeto, aplicaIva, 'CLP', 19);
  const saldoPendiente = Math.max(calculados.total - parsedPagado, 0);
  const showBancoSelector =
    parsedPagado > 0 || estadoPago === 'PARCIAL' || estadoPago === 'PAGADO';

  const applyPreset = (ratio: number, label: string) => {
    const val = Math.round(proyectoNetoClp * ratio);
    setMontoNeto(String(val));
    if (!descripcion.trim()) setDescripcion(label);
  };

  const handleEstadoPagoChange = (nextEstado: FacturaEstadoPago) => {
    setEstadoPago(nextEstado);
    if (nextEstado === 'PENDIENTE' || nextEstado === 'EN_ESPERA') {
      setMontoPagado('0');
    } else if (nextEstado === 'PARCIAL' && parsedPagado <= 0 && calculados.total > 0) {
      setMontoPagado(String(Math.round(calculados.total * 0.5)));
    } else if (nextEstado === 'PAGADO' && calculados.total > 0 && parsedPagado < calculados.total) {
      setMontoPagado(String(calculados.total));
    }
  };

  const handleMontoPagadoChange = (val: string) => {
    setMontoPagado(val);
    const num = parseFloat(val) || 0;
    if (num <= 0) {
      if (estadoPago === 'PAGADO' || estadoPago === 'PARCIAL') {
        setEstadoPago('PENDIENTE');
      }
    } else if (calculados.total > 0 && num < calculados.total) {
      setEstadoPago('PARCIAL');
    } else if (calculados.total > 0 && num >= calculados.total) {
      setEstadoPago('PAGADO');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (estadoPago === 'PARCIAL' && parsedPagado <= 0) {
      toast.error('Para marcar como Abono parcial, ingresa el monto abonado mayor a $0');
      return;
    }
    setSaving(true);

    const hasPayment = parsedPagado > 0 && (estadoPago === 'PARCIAL' || estadoPago === 'PAGADO');

    const payload = {
      numero_factura: numeroFactura.trim() || null,
      descripcion: descripcion.trim() || null,
      fecha_emision: fechaEmision || null,
      monto_neto: parsedNeto,
      aplica_iva: aplicaIva,
      monto_pagado: parsedPagado,
      estado_pago: estadoPago,
      banco_pago: hasPayment ? bancoPago : null,
      fecha_pago: hasPayment ? fechaPago : null,
      registrar_en_flujo: hasPayment ? registrarEnFlujo : false,
      notas: notas.trim() || null,
    };

    const res =
      isEditing && factura
        ? await updateProyectoFactura(factura.id, proyectoId, payload)
        : await createProyectoFactura(proyectoId, payload);

    setSaving(false);

    if (!res.success) {
      toast.error(res.error || 'Error guardando factura');
      return;
    }

    toast.success(isEditing ? 'Factura actualizada' : 'Factura registrada correctamente');
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <div className="px-6 py-4 border-b bg-zinc-50/70 shrink-0">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Editar Factura / Cobro' : 'Registrar Factura / Cobro'}</DialogTitle>
            <DialogDescription>
              Puedes registrar múltiples facturas (ej. 50% anticipo, 654/656) o cobros pendientes de número.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-4 space-y-4">
            {!isEditing && proyectoNetoClp > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-zinc-500 font-medium">Atajos de monto:</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => applyPreset(1, 'Facturación 100%')}
                >
                  100% ({formatCLP(proyectoNetoClp)})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => applyPreset(0.5, 'Anticipo 50%')}
                >
                  50% ({formatCLP(Math.round(proyectoNetoClp * 0.5))})
                </Button>
                {saldoNetoPorFacturar > 0 && saldoNetoPorFacturar < proyectoNetoClp && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setMontoNeto(String(Math.round(saldoNetoPorFacturar)));
                      if (!descripcion.trim()) setDescripcion('Saldo restante');
                    }}
                  >
                    Saldo ({formatCLP(Math.round(saldoNetoPorFacturar))})
                  </Button>
                )}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1 min-w-0">
                <label className="text-xs font-semibold text-zinc-700">
                  N° Factura (opcional)
                </label>
                <Input
                  value={numeroFactura}
                  onChange={(e) => setNumeroFactura(e.target.value)}
                  placeholder="Ej. 647 o 654/656"
                />
              </div>

              <div className="space-y-1 min-w-0">
                <label className="text-xs font-semibold text-zinc-700">Fecha emisión</label>
                <DatePickerField
                  value={fechaEmision}
                  onChange={setFechaEmision}
                  placeholder="Elegir fecha"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Descripción / Concepto</label>
              <Input
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. Anticipo 50%, Factura final, Visita técnica..."
              />
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-800 uppercase tracking-wide">
                  Montos (CLP)
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aplicaIva}
                    onChange={(e) => setAplicaIva(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-zinc-900"
                  />
                  Aplica IVA 19%
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-zinc-600">Monto Neto</label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={montoNeto}
                    onChange={(e) => setMontoNeto(e.target.value)}
                    className="bg-white h-9"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-zinc-600">IVA 19%</label>
                  <div className="h-9 px-2.5 rounded-md border bg-zinc-100 flex items-center text-xs font-semibold text-zinc-700 tabular-nums">
                    {formatCLP(calculados.iva_monto)}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-zinc-600">Total</label>
                  <div className="h-9 px-2.5 rounded-md border border-zinc-200 bg-zinc-100 flex items-center text-xs font-bold text-zinc-900 tabular-nums">
                    {formatCLP(calculados.total)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-zinc-700">Monto Pagado / Abono</label>
                  {calculados.total > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          handleMontoPagadoChange(String(Math.round(calculados.total * 0.5)))
                        }
                        className="font-semibold text-zinc-600 hover:text-zinc-900 hover:underline"
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMontoPagadoChange(String(calculados.total))}
                        className="font-semibold text-zinc-700 hover:text-zinc-900 hover:underline inline-flex items-center gap-0.5"
                      >
                        <CheckCircle2 className="w-3 h-3" /> 100%
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={montoPagado}
                  onChange={(e) => handleMontoPagadoChange(e.target.value)}
                  className="tabular-nums"
                />
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  Saldo pendiente: <strong className="text-zinc-900">{formatCLP(saldoPendiente)}</strong>
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-zinc-700">Estado de cobranza</label>
                <Select
                  value={estadoPago}
                  onValueChange={(v) => handleEstadoPagoChange(v as FacturaEstadoPago)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ESTADOS_PAGO.map((st) => (
                      <SelectItem key={st.value} value={st.value}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showBancoSelector && (
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 block">
                    ¿Dónde ingresó el pago? <span className="text-rose-500">*</span>
                  </label>
                  <BancoSelector value={bancoPago} onChange={setBancoPago} />
                </div>

                {parsedPagado > 0 && (
                  <div className="space-y-2.5 pt-1 border-t border-zinc-200/80">
                    <button
                      type="button"
                      onClick={() => setRegistrarEnFlujo((prev) => !prev)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-md border border-zinc-200 bg-white text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          registrarEnFlujo
                            ? 'bg-zinc-900 border-zinc-900 text-white'
                            : 'bg-white border-zinc-300'
                        }`}
                      >
                        {registrarEnFlujo && <Check className="w-3 h-3" />}
                      </span>
                      <span className="text-xs font-medium text-zinc-800">
                        Sumar ingreso en Flujo de Caja
                      </span>
                    </button>

                    {registrarEnFlujo && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-zinc-600">
                          Fecha del ingreso en Flujo de Caja
                        </label>
                        <DatePickerField
                          value={fechaPago}
                          onChange={setFechaPago}
                          placeholder="Fecha de pago"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-zinc-700">Notas de cobranza</label>
              <Textarea
                rows={2}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder='Ej. "Facturó Carlos", "En espera de Samir", "Llegó un pago, confirmar factura..."'
              />
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 px-6 py-4 border-t bg-zinc-50/70 shrink-0 flex flex-row justify-end gap-2">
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
              {isEditing ? 'Guardar Factura' : 'Registrar Factura'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
