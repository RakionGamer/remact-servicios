import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getInsumos } from '@/actions/insumos';
import { getProveedores } from '@/actions/proveedores';
import { InsumoFormModal } from '@/components/insumos/InsumoFormModal';
import { InsumosTable } from '@/components/insumos/InsumosTable';
import { SearchInput } from '@/components/ui/search-input';

export const dynamic = 'force-dynamic';

function normalizeText(text?: string | null): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default async function InsumosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.insumos.ver) {
    redirect('/dashboard');
  }

  const params = await searchParams;
  const query = normalizeText((params?.q || '').trim());

  const [insumosRes, proveedoresRes] = await Promise.all([
    getInsumos(),
    getProveedores(),
  ]);

  let insumos = insumosRes.success && insumosRes.data ? insumosRes.data : [];
  const proveedores = (proveedoresRes.success && proveedoresRes.data ? proveedoresRes.data : []).map(
    (p) => ({
      id: p.id,
      nombre: p.nombre,
      rut: p.rut,
    })
  );

  if (query) {
    insumos = insumos.filter(
      (i) =>
        normalizeText(i.material_servicio).includes(query) ||
        normalizeText(i.proveedor_nombre).includes(query) ||
        normalizeText(i.nota).includes(query) ||
        normalizeText(i.creado_por_nombre).includes(query) ||
        i.id.toString().includes(query)
    );
  }

  const canCreate = auth.isAdmin || auth.permisos.insumos.crear;
  const canEdit = auth.isAdmin || auth.permisos.insumos.editar;
  const canDelete = auth.isAdmin || auth.permisos.insumos.eliminar;

  return (
    <div className="space-y-6">
      {!insumosRes.success && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No se pudo cargar el listado de insumos (
          {insumosRes.error || 'verifica que la tabla insumos exista en la base de datos'}).
        </div>
      )}

      <InsumosTable
        initialInsumos={insumos}
        proveedores={proveedores}
        currentUserName={auth.nombre}
        canEdit={canEdit}
        canDelete={canDelete}
        headerAction={
          canCreate ? (
            <InsumoFormModal
              proveedores={proveedores}
              currentUserName={auth.nombre}
            />
          ) : undefined
        }
        searchElement={
          <Suspense
            fallback={<div className="h-10 w-full sm:w-96 rounded-md bg-zinc-100 animate-pulse" />}
          >
            <SearchInput
              placeholder="Buscar por N°, material/servicio, proveedor, nota o usuario..."
              className="sm:w-96"
            />
          </Suspense>
        }
      />
    </div>
  );
}
