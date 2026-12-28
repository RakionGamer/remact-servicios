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
import { createProveedor, ProveedorRecord, updateProveedor } from '@/actions/proveedores';
import { formatRUT } from '@/lib/utils';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface ProveedorFormModalProps {
  proveedor?: ProveedorRecord;
  trigger?: React.ReactNode;
  onCreated?: (proveedor: { id: number; nombre: string }) => void;
}

export function ProveedorFormModal({ proveedor, trigger, onCreated }: ProveedorFormModalProps) {
  const isEditing = Boolean(proveedor);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [nombre, setNombre] = useState(proveedor?.nombre || '');
  const [rut, setRut] = useState(proveedor?.rut || '');
  const [direccion, setDireccion] = useState(proveedor?.direccion || '');
  const [telefono, setTelefono] = useState(proveedor?.telefono || '');
  const [correo, setCorreo] = useState(proveedor?.correo || '');
  const [cuentaPagar, setCuentaPagar] = useState(proveedor?.cuenta_pagar || '');

  const resetForm = () => {
    setNombre(proveedor?.nombre || '');
    setRut(proveedor?.rut || '');
    setDireccion(proveedor?.direccion || '');
    setTelefono(proveedor?.telefono || '');
    setCorreo(proveedor?.correo || '');
    setCuentaPagar(proveedor?.cuenta_pagar || '');
    setError('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      resetForm();
    }
    setOpen(nextOpen);
  };

  const handleRutChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRut(formatRUT(e.target.value));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const payload = {
      nombre: nombre.trim(),
      rut: rut.trim() || null,
      direccion: direccion.trim(),
      telefono: telefono.trim() || null,
      correo: correo.trim() || null,
      cuenta_pagar: cuentaPagar.trim() || null,
    };

    const res =
      isEditing && proveedor
        ? await updateProveedor(proveedor.id, payload)
        : await createProveedor(payload);

    if (res.success) {
      toast.success(
        isEditing ? 'Proveedor actualizado correctamente' : 'Proveedor registrado correctamente'
      );
      if (!isEditing && 'insertId' in res && typeof res.insertId === 'number' && onCreated) {
        onCreated({ id: res.insertId, nombre: payload.nombre });
      }
      setOpen(false);
      router.refresh();
    } else {
      setError(res.error || 'No se pudo guardar el proveedor');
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
              Nuevo Proveedor
            </Button>
          ))}
      </DialogTrigger>

      <DialogContent className="sm:max-w-[540px] p-6 bg-white">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-xl">
            {isEditing ? 'Editar Proveedor' : 'Nuevo Proveedor'}
          </DialogTitle>
          <DialogDescription>
            Ingresa los datos del proveedor. Los campos marcados con (
            <span className="text-red-500 font-semibold">*</span>) son obligatorios.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-sm font-semibold text-zinc-800">
                Nombre <span className="text-red-500">*</span>
              </label>
              <Input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                required
                placeholder="Ej: Ferretería Central SpA"
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">RUT</label>
              <Input
                value={rut}
                onChange={handleRutChange}
                maxLength={12}
                placeholder="Ej: 76.123.456-7"
                className="h-10 tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">TLF</label>
              <Input
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej: +56 9 1234 5678"
                className="h-10 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Dirección <span className="text-red-500">*</span>
            </label>
            <Input
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              required
              placeholder="Ej: Av. Principal 123, Comuna"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Correo</label>
            <Input
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="contacto@proveedor.cl"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Cuenta a pagar</label>
            <Textarea
              value={cuentaPagar}
              onChange={(e) => setCuentaPagar(e.target.value)}
              placeholder="Ej: Banco Santander - Cta Cte 12345678 / RUT 76.123.456-7 / pagos@proveedor.cl"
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
            <Button type="submit" disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Guardar Proveedor'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
