import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getProveedores } from '@/actions/proveedores';
import { ProveedorFormModal } from '@/components/proveedores/ProveedorFormModal';
import { ProveedoresTable } from '@/components/proveedores/ProveedoresTable';
import { SearchInput } from '@/components/ui/search-input';

export const dynamic = 'force-dynamic';

function normalizeText(text?: string | null): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default async function ProveedoresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.proveedores.ver) {
    redirect('/dashboard');
  }

  const params = await searchParams;
  const query = normalizeText((params?.q || '').trim());

  const proveedoresRes = await getProveedores();
  let proveedores = proveedoresRes.success && proveedoresRes.data ? proveedoresRes.data : [];

  if (query) {
    proveedores = proveedores.filter(
      (p) =>
        normalizeText(p.nombre).includes(query) ||
        normalizeText(p.rut).includes(query) ||
        normalizeText(p.direccion).includes(query) ||
        normalizeText(p.telefono).includes(query) ||
        normalizeText(p.correo).includes(query) ||
        normalizeText(p.cuenta_pagar).includes(query)
    );
  }

  const canCreate = auth.isAdmin || auth.permisos.proveedores.crear;
  const canEdit = auth.isAdmin || auth.permisos.proveedores.editar;
  const canDelete = auth.isAdmin || auth.permisos.proveedores.eliminar;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Proveedores</h1>
          <p className="text-sm text-zinc-500">
            Directorio de proveedores, datos de contacto y cuentas de pago.
          </p>
        </div>
        {canCreate && <ProveedorFormModal />}
      </div>

      <div className="flex items-center">
        <Suspense
          fallback={<div className="h-10 w-full sm:w-96 rounded-md bg-zinc-100 animate-pulse" />}
        >
          <SearchInput
            placeholder="Buscar por nombre, RUT, dirección, teléfono, correo o cuenta..."
            className="sm:w-96"
          />
        </Suspense>
      </div>

      {!proveedoresRes.success && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No se pudo cargar el listado de proveedores (
          {proveedoresRes.error || 'verifica que la tabla proveedores exista en la base de datos'}).
        </div>
      )}

      <ProveedoresTable
        initialProveedores={proveedores}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}
