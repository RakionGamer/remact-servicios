import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getNominas } from '@/actions/nominas';
import { getPersonal } from '@/actions/personal';
import { NominaFormModal } from '@/components/nominas/NominaFormModal';
import { NominasTable } from '@/components/nominas/NominasTable';
import { QuickWeekButton } from '@/components/nominas/QuickWeekButton';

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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950">Nóminas</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Períodos semanales y mensuales de asistencia, horas extras y pagos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <QuickWeekButton />
          {canCreate && <NominaFormModal personalList={personalList} />}
        </div>
      </div>

      {!nominasRes.success && (
        <div className="rounded-md border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-700">
          No se pudo cargar el listado de nóminas ({nominasRes.error || 'verifica la base de datos'}).
        </div>
      )}

      <NominasTable initialNominas={nominas} canDelete={canDelete} />
    </div>
  );
}
