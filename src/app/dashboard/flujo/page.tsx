import { redirect } from 'next/navigation';
import { getSession } from '@/actions/auth';
import { getFlujoMovimientos } from '@/actions/flujo';
import { FlujoClient } from '@/components/flujo/FlujoClient';

export const dynamic = 'force-dynamic';

export default async function FlujoPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }
  if (session.rol !== 'ADMIN') {
    redirect('/dashboard');
  }

  const res = await getFlujoMovimientos();
  const movimientos = res.success && res.data ? res.data : [];

  return <FlujoClient initialMovimientos={movimientos} />;
}
