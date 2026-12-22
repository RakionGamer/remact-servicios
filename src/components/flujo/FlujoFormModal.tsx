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
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { createFlujoMovimiento, updateFlujoMovimiento } from '@/actions/flujo';
import {
  FlujoMovimiento,
  FlujoTipoMovimiento,
} from '@/types/flujo';
import { ArrowDownLeft, ArrowUpRight, Banknote, Landmark, Loader2, Star } from 'lucide-react';
import { formatCLPInput, parseCLPInput } from '@/lib/utils';
import { toast } from 'sonner';

interface FlujoFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  movimientoItem?: FlujoMovimiento | null;
  availableBancos?: string[];
  onSaved: () => void;
}

export function FlujoFormModal({
  open,
  onOpenChange,
  movimientoItem,
  onSaved,
}: FlujoFormModalProps) {
  const isEditing = Boolean(movimientoItem?.id);
  const [saving, setSaving] = useState(false);

  const [banco, setBanco] = useState<string>('SANTANDER');
  const [monto, setMonto] = useState('');
  const [movimiento, setMovimiento] = useState<FlujoTipoMovimiento>('EGRESO');
  const [detalle, setDetalle] = useState('');
  const [fecha, setFecha] = useState('');
  const [destacado, setDestacado] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (movimientoItem) {
      const upperBanco = (movimientoItem.banco || 'SANTANDER').toUpperCase();
      setBanco(upperBanco === 'EFECTIVO' ? 'EFECTIVO' : 'SANTANDER');
      setMonto(movimientoItem.monto ? formatCLPInput(Math.round(movimientoItem.monto)) : '');
      setMovimiento(movimientoItem.movimiento || 'EGRESO');
      setDetalle(movimientoItem.detalle || '');
      setFecha(movimientoItem.fecha || new Date().toISOString().substring(0, 10));
      setDestacado(Boolean(movimientoItem.destacado));
    } else {
      setBanco('SANTANDER');
      setMonto('');
      setMovimiento('EGRESO');
      setDetalle('');
      setFecha(new Date().toISOString().substring(0, 10));
      setDestacado(false);
    }
  }, [open, movimientoItem]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedBanco = banco.trim().toUpperCase();
    const parsedMonto = parseCLPInput(monto);

    if (!resolvedBanco) {
      toast.error('Ingresa el banco o cuenta');
      return;
    }
    if (!Number.isFinite(parsedMonto) || parsedMonto <= 0) {
      toast.error('Ingresa un monto válido mayor a 0');
      return;
    }
    if (!detalle.trim()) {
      toast.error('Ingresa el detalle del movimiento');
      return;
    }
    if (!fecha.trim()) {
      toast.error('Selecciona la fecha');
      return;
    }

    const payload = {
      banco: resolvedBanco,
      monto: parsedMonto,
      movimiento,
      detalle: detalle.trim(),
      fecha,
      destacado,
    };

    setSaving(true);
    const res =
      isEditing && movimientoItem
        ? await updateFlujoMovimiento(movimientoItem.id, payload)
        : await createFlujoMovimiento(payload);
    setSaving(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo guardar el movimiento');
      return;
    }

    toast.success(isEditing ? 'Movimiento actualizado' : 'Movimiento registrado');
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg bg-white max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Editar movimiento' : 'Nuevo movimiento de caja'}
          </DialogTitle>
          <DialogDescription>
            Registra ingresos o egresos por cuenta (Santander o Efectivo) para mantener el saldo al día.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Banco / Cuenta <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBanco('SANTANDER')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md text-xs font-semibold border transition-colors ${
                    banco === 'SANTANDER'
                      ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  <img src="/santander.svg" alt="Santander" className="w-4 h-4 shrink-0" />
                  Santander
                </button>
                <button
                  type="button"
                  onClick={() => setBanco('EFECTIVO')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md text-xs font-semibold border transition-colors ${
                    banco === 'EFECTIVO'
                      ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  <Banknote className="w-4 h-4 text-emerald-500 shrink-0" />
                  Efectivo
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Movimiento <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMovimiento('INGRESO')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md text-xs font-semibold border transition-colors ${
                    movimiento === 'INGRESO'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Ingreso
                </button>
                <button
                  type="button"
                  onClick={() => setMovimiento('EGRESO')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-md text-xs font-semibold border transition-colors ${
                    movimiento === 'EGRESO'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Egreso
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Monto (CLP) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500">
                  $
                </span>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={monto}
                  onChange={(e) => setMonto(formatCLPInput(e.target.value))}
                  placeholder="250.000"
                  className="bg-white h-9 pl-7 tabular-nums"
                  autoFocus={!isEditing}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Fecha <span className="text-rose-500">*</span>
              </label>
              <DatePickerField value={fecha} onChange={setFecha} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Detalle <span className="text-rose-500">*</span>
            </label>
            <Input
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              placeholder="Ej: Pago sueldo, Compra materiales, EMAT pago de factura..."
              className="bg-white h-9"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2.5 bg-zinc-50/70">
            <div>
              <p className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-emerald-600" />
                Resaltar movimiento
              </p>
              <p className="text-[11px] text-zinc-500">
                Marca esta fila en verde para seguimiento o revisión rápida.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDestacado((d) => !d)}
              className={`px-3 h-8 rounded-md text-xs font-semibold border transition-colors ${
                destacado
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
              }`}
            >
              {destacado ? 'Sí' : 'No'}
            </button>
          </div>

          <DialogFooter className="flex flex-row justify-end gap-2 pt-2">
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
              {isEditing ? 'Guardar cambios' : 'Registrar movimiento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
