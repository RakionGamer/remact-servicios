import { redirect, notFound } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getNominaById } from '@/actions/nominas';
import { NominaDetailClient } from '@/components/nominas/NominaDetailClient';

export const dynamic = 'force-dynamic';

export default async function NominaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.nominas?.ver) {
    redirect('/dashboard');
  }

  const { id } = await params;
  const nominaId = Number(id);
  if (!Number.isFinite(nominaId) || nominaId <= 0) {
    notFound();
  }

  const res = await getNominaById(nominaId);
  if (!res.success || !res.nomina) {
    notFound();
  }

  const canEdit = auth.isAdmin || Boolean(auth.permisos.nominas?.editar);

  return (
    <NominaDetailClient
      initialNomina={res.nomina}
      initialDetalles={res.detalles}
      canEdit={canEdit}
    />
  );
}
