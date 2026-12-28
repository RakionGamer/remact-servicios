import { getClientes } from '@/actions/clientes';
import { ClienteFormModal } from '@/components/clientes/ClienteFormModal';
import { ClientesTable } from '@/components/clientes/ClientesTable';
import { getCurrentUserAuth } from '@/actions/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function ClientesPage({ searchParams }: { searchParams: Promise<any> }) {
  const auth = await getCurrentUserAuth();
  if (!auth) redirect('/');
  if (!auth.isAdmin && !auth.permisos.clientes.ver) {
    redirect('/dashboard');
  }

  const canCreate = auth.isAdmin || auth.permisos.clientes.crear;
  const canEdit = auth.isAdmin || auth.permisos.clientes.editar;
  const canDelete = auth.isAdmin || auth.permisos.clientes.eliminar;

  const params = await searchParams;
  const query = params?.q?.toLowerCase() || '';
  const res = await getClientes();
  let clientes = res.success && res.data ? res.data : [];

  if (query) {
    clientes = clientes.filter((c: any) => 
      c.razon_social?.toLowerCase().includes(query) ||
      c.identificador_fiscal?.toLowerCase().includes(query)
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Gestión de Clientes</h1>
        {canCreate && <ClienteFormModal />}
      </div>

      <ClientesTable
        initialClientes={clientes}
        isAdmin={canDelete}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}
