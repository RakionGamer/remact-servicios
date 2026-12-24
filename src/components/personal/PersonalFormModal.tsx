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
import { createPersonal, PersonalRecord, updatePersonal } from '@/actions/personal';
import { getRoleMeta } from '@/lib/permisos';
import { formatCLPInput, parseCLPInput } from '@/lib/utils';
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

function extractPhoneDigits(raw?: string | null): string {
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('56') && digits.length > 9) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 9);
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
  const [telefonoDigits, setTelefonoDigits] = useState(extractPhoneDigits(personal?.telefono));
  const [correo, setCorreo] = useState(personal?.correo || '');
  const [direccion, setDireccion] = useState(personal?.direccion || '');
  const [cuentaPagar, setCuentaPagar] = useState(personal?.cuenta_pagar || '');
  const [sueldoDiario, setSueldoDiario] = useState(
    personal?.sueldo_diario ? formatCLPInput(Math.round(personal.sueldo_diario)) : ''
  );
  const [sueldoMensual, setSueldoMensual] = useState(
    personal?.sueldo_mensual ? formatCLPInput(Math.round(personal.sueldo_mensual)) : ''
  );

  const availableUsers = usuarios.filter(
    (u) => !u.linked_personal_id || u.linked_personal_id === personal?.id
  );

  const resetForm = () => {
    setUsuarioId(personal?.usuario_id ? String(personal.usuario_id) : 'NONE');
    setNombre(personal?.nombre || '');
    setTelefonoDigits(extractPhoneDigits(personal?.telefono));
    setCorreo(personal?.correo || '');
    setDireccion(personal?.direccion || '');
    setCuentaPagar(personal?.cuenta_pagar || '');
    setSueldoDiario(
      personal?.sueldo_diario ? formatCLPInput(Math.round(personal.sueldo_diario)) : ''
    );
    setSueldoMensual(
      personal?.sueldo_mensual ? formatCLPInput(Math.round(personal.sueldo_mensual)) : ''
    );
    setError('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      resetForm();
    }
    setOpen(nextOpen);
  };

  const handleNombreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNombre(e.target.value.replace(/[0-9]/g, ''));
  };

  const handleTelefonoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '');
    if (val.startsWith('56') && val.length > 9) {
      val = val.slice(2);
    }
    if (val.length > 0 && !val.startsWith('9')) {
      return;
    }
    setTelefonoDigits(val.slice(0, 9));
  };

  const handleUsuarioChange = (val: string) => {
    setUsuarioId(val);
    if (val !== 'NONE' && !isEditing) {
      const selected = usuarios.find((u) => String(u.id) === val);
      if (selected) {
        if (!nombre.trim()) setNombre(selected.nombre.replace(/[0-9]/g, ''));
        if (!correo.trim()) setCorreo(selected.email);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const formattedTelefono = telefonoDigits ? `+56${telefonoDigits}` : null;

    const payload = {
      usuario_id: usuarioId !== 'NONE' ? Number(usuarioId) : null,
      nombre: nombre.trim(),
      telefono: formattedTelefono,
      correo: correo.trim() || null,
      direccion: direccion.trim() || null,
      cuenta_pagar: cuentaPagar.trim() || null,
      sueldo_diario: parseCLPInput(sueldoDiario),
      sueldo_mensual: parseCLPInput(sueldoMensual),
    };

    const res = isEditing && personal
      ? await updatePersonal(personal.id, payload)
      : await createPersonal(payload);

    if (res.success) {
      toast.success(isEditing ? 'Personal actualizado correctamente' : 'Personal registrado correctamente');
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
            {isEditing ? 'Editar Personal' : 'Nuevo Personal'}
          </DialogTitle>
          <DialogDescription>
            Registra los datos de contacto, sueldos independientes y vincula una cuenta de usuario si corresponde.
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
                      {u.nombre} ({meta.label})
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">
              Nombre completo <span className="text-red-500">*</span>
            </label>
            <Input
              value={nombre}
              onChange={handleNombreChange}
              required
              placeholder="Ej: Carlos Soto"
              className="h-10"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Teléfono</label>
              <div className="flex items-center">
                <span className="inline-flex items-center px-3 h-10 rounded-l-md border border-r-0 border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600">
                  +56
                </span>
                <Input
                  type="tel"
                  inputMode="numeric"
                  value={telefonoDigits}
                  onChange={handleTelefonoChange}
                  placeholder="912345678"
                  maxLength={9}
                  className="h-10 rounded-l-none tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Correo electrónico</label>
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
              placeholder="Ej: Av. Principal 123, Comuna"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-zinc-800">Cuenta a pagar</label>
            <Textarea
              value={cuentaPagar}
              onChange={(e) => setCuentaPagar(e.target.value)}
              placeholder="Ej: Banco Estado - CuentaRUT 12.345.678-9 / correo@transferencia.cl"
              rows={2}
              className="resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Sueldo diario (CLP)</label>
              <Input
                type="text"
                inputMode="numeric"
                value={sueldoDiario}
                onChange={(e) => setSueldoDiario(formatCLPInput(e.target.value))}
                placeholder="0"
                className="h-10 tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-zinc-800">Sueldo mensual (CLP)</label>
              <Input
                type="text"
                inputMode="numeric"
                value={sueldoMensual}
                onChange={(e) => setSueldoMensual(formatCLPInput(e.target.value))}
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
              {isEditing ? 'Guardar Cambios' : 'Guardar Personal'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
