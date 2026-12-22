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
import { DatePickerField } from '@/components/proyectos/DatePickerField';
import { SimpleUsuario } from '@/components/proyectos/ProyectoFormModal';
import { createTarea, updateTarea } from '@/actions/tareas';
import {
  TAREA_STATUSES,
  Tarea,
  TareaPrioridad,
  TareaStatus,
} from '@/types/tareas';
import { Loader2, UserCheck, X } from 'lucide-react';
import { getAssignableUsers } from '@/lib/utils';
import { toast } from 'sonner';

interface TareasFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tarea?: Tarea | null;
  usuarios: SimpleUsuario[];
  onSaved: () => void;
}

const PRIORIDAD_BUTTONS: {
  value: TareaPrioridad;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'BAJA',
    label: 'Baja',
    activeClass: 'bg-zinc-900 text-white border-zinc-900 shadow-xs',
  },
  {
    value: 'MEDIA',
    label: 'Media',
    activeClass: 'bg-amber-500 text-white border-amber-500 shadow-xs',
  },
  {
    value: 'ALTA',
    label: 'Alta',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
  },
];

export function TareasFormModal({
  open,
  onOpenChange,
  tarea,
  usuarios,
  onSaved,
}: TareasFormModalProps) {
  const isEditing = Boolean(tarea?.id);
  const [saving, setSaving] = useState(false);

  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState('');
  const [fechaRealizacion, setFechaRealizacion] = useState('');
  const [status, setStatus] = useState<TareaStatus>('PENDIENTE');
  const [prioridad, setPrioridad] = useState<TareaPrioridad>('MEDIA');

  const [asignadoMode, setAsignadoMode] = useState<'USER' | 'MANUAL'>('USER');
  const [asignadoId, setAsignadoId] = useState<string>('NONE');
  const [asignadoManual, setAsignadoManual] = useState('');

  const activeUsers = useMemo(
    () => getAssignableUsers(usuarios),
    [usuarios]
  );

  useEffect(() => {
    if (!open) return;

    if (tarea) {
      setTitulo(tarea.titulo || '');
      setDescripcion(tarea.descripcion || '');
      setFecha(tarea.fecha || new Date().toISOString().substring(0, 10));
      setFechaRealizacion(tarea.fecha_realizacion || '');
      setStatus(tarea.status || 'PENDIENTE');
      setPrioridad(tarea.prioridad || 'MEDIA');

      if (tarea.asignado_id) {
        setAsignadoMode('USER');
        setAsignadoId(String(tarea.asignado_id));
        setAsignadoManual('');
      } else if (tarea.asignado_nombre) {
        setAsignadoMode('MANUAL');
        setAsignadoId('NONE');
        setAsignadoManual(tarea.asignado_nombre);
      } else {
        setAsignadoMode('USER');
        setAsignadoId('NONE');
        setAsignadoManual('');
      }
    } else {
      setTitulo('');
      setDescripcion('');
      setFecha(new Date().toISOString().substring(0, 10));
      setFechaRealizacion('');
      setStatus('PENDIENTE');
      setPrioridad('MEDIA');
      setAsignadoMode('USER');
      setAsignadoId('NONE');
      setAsignadoManual('');
    }
  }, [open, tarea]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) {
      toast.error('Ingresa el nombre de la tarea');
      return;
    }
    if (!fecha.trim()) {
      toast.error('Selecciona la fecha de creación');
      return;
    }

    const payload = {
      titulo: titulo.trim(),
      descripcion: descripcion.trim() || null,
      fecha,
      fecha_realizacion: fechaRealizacion.trim() || null,
      status,
      prioridad,
      asignado_id:
        asignadoMode === 'USER' && asignadoId !== 'NONE' ? Number(asignadoId) : null,
      asignado_nombre:
        asignadoMode === 'MANUAL' ? asignadoManual.trim() || null : null,
    };

    setSaving(true);
    const res =
      isEditing && tarea
        ? await updateTarea(tarea.id, payload)
        : await createTarea(payload);
    setSaving(false);

    if (!res.success) {
      toast.error(res.error || 'No se pudo guardar la tarea');
      return;
    }

    toast.success(isEditing ? 'Tarea actualizada' : 'Tarea creada');
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg bg-white max-h-[92vh] overflow-y-auto p-6">
        <DialogHeader className="space-y-1">
          <DialogTitle>{isEditing ? 'Editar tarea' : 'Nueva tarea'}</DialogTitle>
          <DialogDescription>
            Registra la tarea, fechas, prioridad, estado y el responsable asignado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700">
              Tarea <span className="text-rose-500">*</span>
            </label>
            <Input
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej: Llamar a cliente por cotización pendiente"
              className="bg-white h-9"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="h-5 flex items-center">
                <label className="text-xs font-semibold text-zinc-700">
                  Fecha <span className="text-rose-500">*</span>
                </label>
              </div>
              <DatePickerField value={fecha} onChange={setFecha} />
            </div>

            <div className="space-y-1.5">
              <div className="h-5 flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-700">
                  Fecha de realización
                </label>
                {fechaRealizacion && (
                  <button
                    type="button"
                    onClick={() => setFechaRealizacion('')}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900"
                  >
                    <X className="w-3 h-3" />
                    Limpiar
                  </button>
                )}
              </div>
              <DatePickerField
                value={fechaRealizacion}
                onChange={setFechaRealizacion}
                placeholder="Opcional"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700">
              Prioridad
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORIDAD_BUTTONS.map((btn) => {
                const isActive = prioridad === btn.value;
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() => setPrioridad(btn.value)}
                    className={`h-9 rounded-md text-xs font-semibold border transition-colors ${
                      isActive
                        ? btn.activeClass
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="h-5 flex items-center">
                <label className="text-xs font-semibold text-zinc-700">
                  Estatus
                </label>
              </div>
              <Select value={status} onValueChange={(v) => setStatus(v as TareaStatus)}>
                <SelectTrigger className="bg-white h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAREA_STATUSES.map((st) => (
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
              <div className="h-5 flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-zinc-500" />
                  Asignado a
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAsignadoMode((m) => (m === 'USER' ? 'MANUAL' : 'USER'));
                  }}
                  className="text-[11px] font-medium text-zinc-600 hover:text-zinc-900 underline"
                >
                  {asignadoMode === 'USER' ? 'Manual' : 'Usuario'}
                </button>
              </div>

              {asignadoMode === 'USER' ? (
                <Select value={asignadoId} onValueChange={setAsignadoId}>
                  <SelectTrigger className="bg-white h-9 w-full">
                    <SelectValue placeholder="Seleccionar responsable..." />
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
                  value={asignadoManual}
                  onChange={(e) => setAsignadoManual(e.target.value)}
                  placeholder="Nombre del responsable..."
                  className="bg-white h-9"
                />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-700">
              Notas / Detalles (opcional)
            </label>
            <Textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Detalles adicionales, contexto o recordatorios..."
              className="bg-white min-h-[78px] resize-none"
            />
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
              {isEditing ? 'Guardar cambios' : 'Crear tarea'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
