import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getPersonal, getUsuariosParaVincular } from '@/actions/personal';
import { PersonalFormModal } from '@/components/personal/PersonalFormModal';
import { PersonalTable } from '@/components/personal/PersonalTable';
import { SearchInput } from '@/components/ui/search-input';

export const dynamic = 'force-dynamic';

function normalizeText(text?: string | null): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default async function PersonalPage({ searchParams }: { searchParams: Promise<any> }) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.personal.ver) {
    redirect('/dashboard');
  }

  const params = await searchParams;
  const query = normalizeText((params?.q || '').trim());

  const [personalRes, usuariosRes] = await Promise.all([
    getPersonal(),
    getUsuariosParaVincular(),
  ]);

  let personal = personalRes.success && personalRes.data ? personalRes.data : [];
  const usuarios = usuariosRes.success && usuariosRes.data ? usuariosRes.data : [];

  if (query) {
    personal = personal.filter(
      (p) =>
        normalizeText(p.nombre).includes(query) ||
        normalizeText(p.telefono).includes(query) ||
        normalizeText(p.correo).includes(query) ||
        normalizeText(p.direccion).includes(query) ||
        normalizeText(p.cuenta_pagar).includes(query) ||
        normalizeText(p.usuario_nombre).includes(query)
    );
  }

  const canCreate = auth.isAdmin || auth.permisos.personal.crear;
  const canEdit = auth.isAdmin || auth.permisos.personal.editar;
  const canDelete = auth.isAdmin || auth.permisos.personal.eliminar;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Personal</h1>
          <p className="text-sm text-zinc-500">
            Directorio de personal, sueldos base y vinculación con cuentas de usuario para nómina.
          </p>
        </div>
        {canCreate && <PersonalFormModal usuarios={usuarios} />}
      </div>

      <div className="flex items-center">
        <Suspense fallback={<div className="h-10 w-full sm:w-96 rounded-md bg-zinc-100 animate-pulse" />}>
          <SearchInput
            placeholder="Buscar por nombre, teléfono, correo, dirección o usuario..."
            className="sm:w-96"
          />
        </Suspense>
      </div>

      {!personalRes.success && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No se pudo cargar el listado de personal ({personalRes.error || 'verifica que la tabla personal exista en la base de datos'}).
        </div>
      )}

      <PersonalTable
        initialPersonal={personal}
        usuarios={usuarios}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}
