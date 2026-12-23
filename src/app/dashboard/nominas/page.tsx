import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getNominas } from '@/actions/nominas';
import { getPersonal } from '@/actions/personal';
import { NominaFormModal } from '@/components/nominas/NominaFormModal';
import { NominasTable } from '@/components/nominas/NominasTable';

export const dynamic = 'force-dynamic';

export default async function NominasPage() {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.nominas?.ver) {
    redirect('/dashboard');
  }

  const [nominasRes, personalRes] = await Promise.all([getNominas(), getPersonal()]);
  const nominas = nominasRes.success && nominasRes.data ? nominasRes.data : [];
  const personalList = personalRes.success && personalRes.data ? personalRes.data : [];

  const canCreate = auth.isAdmin || Boolean(auth.permisos.nominas?.crear);
  const canDelete = auth.isAdmin || Boolean(auth.permisos.nominas?.eliminar);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nóminas</h1>
          <p className="text-sm text-zinc-500">
            Control de asistencia diaria, horas extras, adicionales y pagos semanales o mensuales.
          </p>
        </div>
        {canCreate && <NominaFormModal personalList={personalList} />}
      </div>

      {!nominasRes.success && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No se pudo cargar el listado de nóminas ({nominasRes.error || 'verifica que las tablas de nóminas existan en la base de datos'}).
        </div>
      )}

      <NominasTable initialNominas={nominas} canDelete={canDelete} />
    </div>
  );
}
