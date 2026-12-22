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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createPersonal, PersonalRecord, updatePersonal } from '@/actions/personal';
import { getRoleMeta } from '@/lib/permisos';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';

interface UsuarioOption {
  id: number;
  nombre: string;
  email: string;
  rol: string;
  linked_personal_id: number | null;
}

interface PersonalFormModalProps {
  personal?: PersonalRecord;
  usuarios: UsuarioOption[];
  trigger?: React.ReactNode;
}

export function PersonalFormModal({ personal, usuarios, trigger }: PersonalFormModalProps) {
  const isEditing = Boolean(personal);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [usuarioId, setUsuarioId] = useState<string>(
    personal?.usuario_id ? String(personal.usuario_id) : 'NONE'
  );
  const [nombre, setNombre] = useState(personal?.nombre || '');
  const [telefono, setTelefono] = useState(personal?.telefono || '');
  const [correo, setCorreo] = useState(personal?.correo || '');
  const [direccion, setDireccion] = useState(personal?.direccion || '');
  const [sueldoDiario, setSueldoDiario] = useState(
    personal ? String(personal.sueldo_diario ?? 0) : ''
  );
  const [sueldoMensual, setSueldoMensual] = useState(
    personal ? String(personal.sueldo_mensual ?? 0) : ''
  );

  const availableUsers = usuarios.filter(
    (u) => !u.linked_personal_id || u.linked_personal_id === personal?.id
  );

  const resetForm = () => {
    setUsuarioId(personal?.usuario_id ? String(personal.usuario_id) : 'NONE');
    setNombre(personal?.nombre || '');
    setTelefono(personal?.telefono || '');
    setCorreo(personal?.correo || '');
    setDireccion(personal?.direccion || '');
    setSueldoDiario(personal ? String(personal.sueldo_diario ?? 0) : '');
    setSueldoMensual(personal ? String(personal.sueldo_mensual ?? 0) : '');
    setError('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      resetForm();
    }
    setOpen(nextOpen);
  };

  const handleUsuarioChange = (val: string) => {
    setUsuarioId(val);
    if (val !== 'NONE' && !isEditing) {
      const selected = usuarios.find((u) => String(u.id) === val);
      if (selected) {
        if (!nombre.trim()) setNombre(selected.nombre);
        if (!correo.trim()) setCorreo(selected.email);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const payload = {
      usuario_id: usuarioId !== 'NONE' ? Number(usuarioId) : null,
      nombre,
      telefono,
      correo,
      direccion,
      sueldo_diario: Number(sueldoDiario || 0),
      sueldo_mensual: Number(sueldoMensual || 0),
    };

    const res = isEditing && personal
      ? await updatePersonal(personal.id, payload)
      : await createPersonal(payload);

    if (res.success) {
      toast.success(isEditing ? 'Ficha de personal actualizada' : 'Personal registrado correctamente');
      setOpen(false);
      router.refresh();
    } else {
      setError(res.error || 'No se pudo guardar el registro');
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          isEditing ? (
            <Button variant="ghost" size="sm" className="px-2 text-zinc-500 hover:text-zinc-900">
              <Pencil className="w-4 h-4" />
            </Button>
          ) : (
            <Button className="bg-zinc-900 hover:bg-zinc-800 text-white">
              <Plus className="w-4 h-4 mr-1.5" />
              Nuevo Personal
            </Button>
          )
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-[540px] p-6 bg-white">
        <DialogHeader className="mb-3">
          <DialogTitle className="text-xl">
            {isEditing ? 'Editar Personal' : 'Registrar Personal'}
          </DialogTitle>
          <DialogDescription>
            Completa los datos de contacto, sueldos independientes y vincula un usuario del sistema si corresponde.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Vincular con Usuario
            </label>
            <Select value={usuarioId} onValueChange={handleUsuarioChange}>
              <SelectTrigger className="h-10 bg-white">
                <SelectValue placeholder="Seleccionar usuario..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Sin usuario vinculado</SelectItem>
                {availableUsers.map((u) => {
                  const meta = getRoleMeta(u.rol);
                  return (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.nombre} ({meta.label}) — {u.email}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Nombre <span className="text-red-500">*</span>
            </label>
            <Input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
              placeholder="Ej: Carlos Soto"
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">TLF (Teléfono)</label>
              <Input
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="+56 9 1234 5678"
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Correo</label>
              <Input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="correo@empresa.cl"
                className="h-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Dirección</label>
            <Input
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              placeholder="Av. Principal 123, Comuna"
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Sueldo Diario (CLP)</label>
              <Input
                type="number"
                min="0"
                step="1"
                value={sueldoDiario}
                onChange={(e) => setSueldoDiario(e.target.value)}
                placeholder="0"
                className="h-10 tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Sueldo Mensual (CLP)</label>
              <Input
                type="number"
                min="0"
                step="1"
                value={sueldoMensual}
                onChange={(e) => setSueldoMensual(e.target.value)}
                placeholder="0"
                className="h-10 tabular-nums"
              />
            </div>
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
              {isEditing ? 'Guardar Cambios' : 'Registrar Personal'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
