'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { createNomina } from '@/actions/nominas';
import { PersonalRecord } from '@/actions/personal';
import { NominaModoMensual, NominaTipo } from '@/types/nominas';
import { formatCLP } from '@/types/proyectos';
import { Check, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface NominaFormModalProps {
  personalList: PersonalRecord[];
}

function getCurrentWeekRange(): { start: string; end: string; title: string } {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun, 1 = Mon
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const short = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

  return {
    start: fmt(mon),
    end: fmt(sun),
    title: `Semana ${short(mon)} al ${short(sun)}`,
  };
}

function getCurrentMonthRange(): { start: string; end: string; title: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const monthName = first.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
  const cap = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return {
    start: fmt(first),
    end: fmt(last),
    title: `Nómina ${cap}`,
  };
}

export function NominaFormModal({ personalList }: NominaFormModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const initialWeek = getCurrentWeekRange();
  const [tipo, setTipo] = useState<NominaTipo>('SEMANAL');
  const [modoMensual, setModoMensual] = useState<NominaModoMensual>('POR_DIA');
  const [titulo, setTitulo] = useState(initialWeek.title);
  const [fechaInicio, setFechaInicio] = useState(initialWeek.start);
  const [fechaFin, setFechaFin] = useState(initialWeek.end);
  const [notas, setNotas] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    personalList.filter((p) => p.activo).map((p) => p.id)
  );

  const resetForm = () => {
    const week = getCurrentWeekRange();
    setTipo('SEMANAL');
    setModoMensual('POR_DIA');
    setTitulo(week.title);
    setFechaInicio(week.start);
    setFechaFin(week.end);
    setNotas('');
    setSelectedIds(personalList.filter((p) => p.activo).map((p) => p.id));
    setError('');
  };

  const handleTipoChange = (nextTipo: NominaTipo) => {
    setTipo(nextTipo);
    if (nextTipo === 'SEMANAL') {
      const week = getCurrentWeekRange();
      setTitulo(week.title);
      setFechaInicio(week.start);
      setFechaFin(week.end);
    } else if (nextTipo === 'MENSUAL') {
      const month = getCurrentMonthRange();
      setTitulo(month.title);
      setFechaInicio(month.start);
      setFechaFin(month.end);
    } else {
      const today = new Date();
      const fmt = today.toISOString().slice(0, 10);
      const short = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}`;
      setTitulo(`Contrato ${short}`);
      setFechaInicio(fmt);
      setFechaFin(fmt);
    }
  };

  const togglePersonal = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === personalList.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(personalList.map((p) => p.id));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const res = await createNomina({
      titulo,
      tipo,
      modo_mensual: modoMensual,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      personal_ids: selectedIds,
      notas,
    });

    if (res.success && res.insertId) {
      toast.success('Nómina creada correctamente');
      setOpen(false);
      router.push(`/dashboard/nominas/${res.insertId}`);
      router.refresh();
    } else {
      setError(res.error || 'No se pudo crear la nómina');
    }
    setLoading(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) resetForm();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9 px-3 text-sm font-medium bg-white">
          <Plus className="w-4 h-4 mr-1.5" />
          Personalizada
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[580px] p-6 bg-white max-h-[90vh] overflow-y-auto">
        <DialogHeader className="mb-2">
          <DialogTitle className="text-xl">Nueva Nómina</DialogTitle>
          <DialogDescription>
            Elige si el período es semanal (Lun–Dom) o mensual y selecciona el personal incluido.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Tipo de pago</label>
              <Select value={tipo} onValueChange={(v) => handleTipoChange(v as NominaTipo)}>
                <SelectTrigger className="h-10 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SEMANAL">Pago Semanal (Lun–Dom)</SelectItem>
                  <SelectItem value="MENSUAL">Pago Mensual</SelectItem>
                  <SelectItem value="CONTRATO">Por Contrato / Trato</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tipo === 'MENSUAL' && (
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-zinc-800">Cálculo mensual</label>
                <Select
                  value={modoMensual}
                  onValueChange={(v) => setModoMensual(v as NominaModoMensual)}
                >
                  <SelectTrigger className="h-10 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="POR_DIA">Por días trabajados (Días × Sueldo diario)</SelectItem>
                    <SelectItem value="FIJO">Sueldo mensual fijo + extras</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Título del período <span className="text-red-500">*</span>
            </label>
            <Input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              placeholder="Ej: Semana 14/12 al 20/12"
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Fecha inicio</label>
              <Input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                required
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Fecha término</label>
              <Input
                type="date"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                required
                className="h-10"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-zinc-800">
                Personal incluido ({selectedIds.length}/{personalList.length})
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={toggleAll}
                className="h-7 text-xs text-zinc-600"
              >
                {selectedIds.length === personalList.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </Button>
            </div>

            <div className="border rounded-lg divide-y max-h-48 overflow-y-auto bg-zinc-50/40">
              {personalList.length > 0 ? (
                personalList.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePersonal(p.id)}
                      className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-zinc-100/70 transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            checked
                              ? 'bg-zinc-900 border-zinc-900 text-white'
                              : 'bg-white border-zinc-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="text-sm font-medium text-zinc-900">{p.nombre}</span>
                      </div>
                      <span className="text-xs text-zinc-500 tabular-nums">
                        Diario: {formatCLP(p.sueldo_diario)}
                        {p.sueldo_mensual > 0 && ` · Mensual: ${formatCLP(p.sueldo_mensual)}`}
                      </span>
                    </button>
                  );
                })
              ) : (
                <div className="p-4 text-center text-sm text-zinc-500">
                  No hay personal registrado todavía.
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Notas (opcional)</label>
            <Textarea
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Observaciones del período..."
              rows={2}
              className="resize-none"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 text-red-600 rounded-md text-sm font-medium border border-red-100">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || selectedIds.length === 0}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear Nómina
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
