import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getFlujoMovimientos } from '@/actions/flujo';
import { FlujoClient } from '@/components/flujo/FlujoClient';

export const dynamic = 'force-dynamic';

export default async function FlujoPage() {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.flujo.ver) {
    redirect('/dashboard');
  }

  const res = await getFlujoMovimientos();
  const movimientos = res.success && res.data ? res.data : [];

  return (
    <FlujoClient
      initialMovimientos={movimientos}
      canCreate={auth.isAdmin || auth.permisos.flujo.crear}
      canEdit={auth.isAdmin || auth.permisos.flujo.editar}
      canDelete={auth.isAdmin || auth.permisos.flujo.eliminar}
    />
  );
}
