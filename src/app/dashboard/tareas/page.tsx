import { redirect } from 'next/navigation';
import { getSession } from '@/actions/auth';
import { getTareas } from '@/actions/tareas';
import { getUsuarios } from '@/actions/usuarios';
import { TareasClient } from '@/components/tareas/TareasClient';

export const dynamic = 'force-dynamic';

export default async function TareasPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }

  const isAdmin = session.rol === 'ADMIN';

  const [tareasRes, usuariosRes] = await Promise.all([
    getTareas(),
    getUsuarios(),
  ]);

  const tareas = tareasRes.success && tareasRes.data ? tareasRes.data : [];
  const usuarios = (usuariosRes.success && usuariosRes.data ? usuariosRes.data : []).map(
    (u: any) => ({
      id: Number(u.id),
      nombre: String(u.nombre || ''),
      rol: String(u.rol || ''),
    })
  );

  return (
    <TareasClient
      initialTareas={tareas}
      isAdmin={isAdmin}
      currentUserId={Number(session.id) || 0}
      usuarios={usuarios}
    />
  );
}
