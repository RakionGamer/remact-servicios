import { getPresupuestoById } from '@/actions/presupuestos';
import { redirect } from 'next/navigation';
import EditPresupuestoClient from './EditPresupuestoClient';
import { getCurrentUserAuth } from '@/actions/auth';

export default async function EditarPresupuestoPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getCurrentUserAuth();
  if (!auth) redirect('/');

  const resolvedParams = await params;
  const id = parseInt(resolvedParams.id, 10);
  if (isNaN(id)) {
    redirect('/dashboard/presupuestos');
  }

  if (!auth.isAdmin && !auth.permisos.presupuestos.editar) {
    redirect(`/dashboard/presupuestos/${id}`);
  }

  const result = await getPresupuestoById(id);
  if (!result.success) {
    return (
      <div className="p-8 text-center text-red-500 bg-red-50 rounded-md border border-red-200">
        Error: {result.error || 'Presupuesto no encontrado'}
      </div>
    );
  }

  const presupuesto = result.data;
  if (presupuesto.proyecto_id) {
    return (
      <div className="p-8 text-center text-amber-600 bg-amber-50 rounded-md border border-amber-200">
        No puedes editar una cotización que ya tiene un proyecto en marcha (#{presupuesto.proyecto_id}).
      </div>
    );
  }
  if (presupuesto.estado && !['BORRADOR', 'SOLICITADO', 'RECHAZADO', 'EN_REVISION'].includes(presupuesto.estado)) {
    return (
      <div className="p-8 text-center text-amber-600 bg-amber-50 rounded-md border border-amber-200">
        No puedes editar un presupuesto que ya ha sido {presupuesto.estado.toLowerCase()}.
      </div>
    );
  }

  return <EditPresupuestoClient initialData={presupuesto} userRole={auth.rol} />;
}
