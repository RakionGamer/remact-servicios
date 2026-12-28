'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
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
import { createInsumo, InsumoRecord, updateInsumo } from '@/actions/insumos';
import { formatCLPInput, parseCLPInput } from '@/lib/utils';
import { CalendarClock, Loader2, Pencil, Plus, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

export interface ProveedorOption {
  id: number;
  nombre: string;
  rut?: string | null;
}

interface InsumoFormModalProps {
  insumo?: InsumoRecord;
  proveedores: ProveedorOption[];
  currentUserName?: string;
  trigger?: React.ReactNode;
}

function formatFechaRegistro(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Santiago',
  }).format(date);
}

export function InsumoFormModal({
  insumo,
  proveedores,
  currentUserName,
  trigger,
}: InsumoFormModalProps) {
  const isEditing = Boolean(insumo);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const sortedProveedores = useMemo(
    () => [...proveedores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [proveedores]
  );

  const initialProveedorValue = () => {
    if (!insumo) return '';
    if (insumo.proveedor_id && proveedores.some((p) => p.id === insumo.proveedor_id)) {
      return String(insumo.proveedor_id);
    }
    return insumo.proveedor_nombre ? 'LEGACY' : '';
  };

  const [materialServicio, setMaterialServicio] = useState(insumo?.material_servicio || '');
  const [precio, setPrecio] = useState(
    insumo?.precio ? formatCLPInput(Math.round(insumo.precio)) : ''
  );
  const [proveedorId, setProveedorId] = useState<string>(initialProveedorValue);
  const [nota, setNota] = useState(insumo?.nota || '');

  const resetForm = () => {
    setMaterialServicio(insumo?.material_servicio || '');
    setPrecio(insumo?.precio ? formatCLPInput(Math.round(insumo.precio)) : '');
    setProveedorId(initialProveedorValue());
    setNota(insumo?.nota || '');
    setError('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      resetForm();
    }
    setOpen(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const parsedPrecio = parseCLPInput(precio);
    if (!materialServicio.trim()) {
      setError('El material o servicio es obligatorio');
      return;
    }
    if (parsedPrecio <= 0) {
      setError('Debes ingresar un precio válido mayor a 0');
      return;
    }
    if (!proveedorId) {
      setError('Debes seleccionar un proveedor');
      return;
    }

    setLoading(true);

    const res =
      isEditing && insumo
        ? await updateInsumo(insumo.id, {
            material_servicio: materialServicio.trim(),
            precio: parsedPrecio,
            proveedor_id: proveedorId === 'LEGACY' ? null : Number(proveedorId),
            proveedor_nombre: proveedorId === 'LEGACY' ? insumo.proveedor_nombre : undefined,
            nota: nota.trim() || null,
          })
        : await createInsumo({
            material_servicio: materialServicio.trim(),
            precio: parsedPrecio,
            proveedor_id: Number(proveedorId),
            nota: nota.trim() || null,
          });

    if (res.success) {
      toast.success(
        isEditing ? 'Insumo actualizado correctamente' : 'Insumo registrado correctamente'
      );
      setOpen(false);
      router.refresh();
    } else {
      setError(res.error || 'No se pudo guardar el insumo');
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ||
          (isEditing ? (
            <Button variant="ghost" size="sm" className="px-2 text-zinc-500 hover:text-zinc-900">
              <Pencil className="w-4 h-4" />
            </Button>
          ) : (
            <Button className="bg-zinc-900 hover:bg-zinc-800 text-white">
              <Plus className="w-4 h-4 mr-1.5" />
              Nuevo Insumo
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="sm:max-w-[540px] p-6 bg-white">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-xl">
            {isEditing ? 'Editar Insumo' : 'Nuevo Insumo'}
          </DialogTitle>
          <DialogDescription>
            Registra un material o servicio con su precio y proveedor. Los campos con (
            <span className="text-red-500 font-semibold">*</span>) son obligatorios.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Material / Servicio <span className="text-red-500">*</span>
            </label>
            <Input
              value={materialServicio}
              onChange={(e) => setMaterialServicio(e.target.value)}
              required
              placeholder="Ej: Cable eléctrico 2.5mm, Arriendo de andamio..."
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">
                Precio (CLP) <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center">
                <span className="inline-flex items-center px-3 h-10 rounded-l-md border border-r-0 border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                  $
                </span>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={precio}
                  onChange={(e) => setPrecio(formatCLPInput(e.target.value))}
                  required
                  placeholder="0"
                  className="h-10 rounded-l-none tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">
                Nombre proveedor <span className="text-red-500">*</span>
              </label>
              <Select value={proveedorId} onValueChange={setProveedorId}>
                <SelectTrigger className="h-10 bg-white">
                  <SelectValue placeholder="Seleccionar proveedor..." />
                </SelectTrigger>
                <SelectContent>
                  {isEditing && insumo && proveedorId === 'LEGACY' && (
                    <SelectItem value="LEGACY">
                      {insumo.proveedor_nombre} (Eliminado)
                    </SelectItem>
                  )}
                  {sortedProveedores.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {sortedProveedores.length === 0 && (
                <p className="text-xs text-amber-700">
                  No hay proveedores registrados.{' '}
                  <Link
                    href="/dashboard/proveedores"
                    className="underline font-medium hover:text-amber-900"
                    onClick={() => setOpen(false)}
                  >
                    Crear proveedor
                  </Link>
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Nota</label>
            <Textarea
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Ej: Precio por unidad, incluye IVA, condiciones de despacho..."
              rows={3}
              className="resize-none"
            />
          </div>

          {/* Auditoría automática */}
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            {isEditing && insumo ? (
              <>
                <div className="flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>
                    Registrado:{' '}
                    <strong className="text-zinc-800 tabular-nums">
                      {formatFechaRegistro(insumo.fecha_registro)}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>
                    Por: <strong className="text-zinc-800">{insumo.creado_por_nombre}</strong>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>Fecha y hora se registrarán automáticamente</span>
                </div>
                {currentUserName && (
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>
                      Por: <strong className="text-zinc-800">{currentUserName}</strong>
                    </span>
                  </div>
                )}
              </>
            )}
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
            <Button
              type="submit"
              disabled={loading || (!isEditing && sortedProveedores.length === 0)}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Guardar Insumo'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
