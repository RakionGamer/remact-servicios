import { getPresupuestos } from '@/actions/presupuestos';
import { getCurrentUserAuth } from '@/actions/auth';
import { redirect } from 'next/navigation';
import { SearchInput } from '@/components/ui/search-input';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { PresupuestosTable } from '@/components/presupuestos/PresupuestosTable';
import { FolderArchive } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function PresupuestosPage({ searchParams }: { searchParams: Promise<any> }) {
  const auth = await getCurrentUserAuth();
  if (!auth) redirect('/');
  if (!auth.isAdmin && !auth.permisos.presupuestos.ver) {
    redirect('/dashboard');
  }

  const canCreate = auth.isAdmin || auth.permisos.presupuestos.crear;
  const canEdit = auth.isAdmin || auth.permisos.presupuestos.editar;
  const canDelete = auth.isAdmin || auth.permisos.presupuestos.eliminar;

  const params = await searchParams;
  const rawQuery = params?.q?.trim() || '';
  const normalizeText = (text?: string | null) =>
    (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const query = normalizeText(rawQuery);
  const showPapelera = params?.papelera === 'true';

  const result = await getPresupuestos();
  let presupuestos = result.success && result.data ? result.data : [];

  const totalEnPapelera = presupuestos.filter((p: any) => p.en_papelera === 1).length;

  // Filter based on trash view
  if (showPapelera) {
    presupuestos = presupuestos.filter((p: any) => p.en_papelera === 1);
  } else {
    presupuestos = presupuestos.filter((p: any) => p.en_papelera !== 1);
  }

  if (query) {
    presupuestos = presupuestos.filter((p: any) =>
      normalizeText(p.cliente_nombre).includes(query) ||
      normalizeText(p.cliente_rut).includes(query) ||
      normalizeText(p.motivo_servicio).includes(query) ||
      normalizeText(p.cliente_direccion).includes(query) ||
      normalizeText(p.direccion_historica).includes(query) ||
      p.id?.toString().includes(query)
    );
  }

  const trashLinkUrl = `/dashboard/presupuestos?papelera=${showPapelera ? 'false' : 'true'}${rawQuery ? `&q=${encodeURIComponent(rawQuery)}` : ''}`;

  return (
    <div className="space-y-6">
      <PresupuestosTable
        initialPresupuestos={presupuestos}
        canCreate={canCreate}
        canEdit={canEdit}
        canDelete={canDelete}
        searchElement={
          <div className="flex gap-2 w-full items-center">
            <div className="flex-1">
              <SearchInput
                placeholder="Buscar por N°, cliente, RUT, motivo o dirección..."
                className="sm:w-96"
              />
            </div>
            <Button
              variant={showPapelera ? "default" : "outline"}
              className={showPapelera ? "bg-amber-600 hover:bg-amber-700 text-white" : "text-zinc-500"}
              asChild
            >
              <Link href={trashLinkUrl}>
                <FolderArchive className="w-4 h-4 mr-2" />
                Papelera ({totalEnPapelera})
              </Link>
            </Button>
          </div>
        }
        headerAction={
          canCreate ? (
            <Button asChild className="bg-zinc-900 hover:bg-zinc-800 text-white shadow-sm font-medium w-full sm:w-auto h-auto py-3 sm:py-2">
              <Link href="/dashboard/presupuestos/nuevo">
                Nueva Pre-venta
              </Link>
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
