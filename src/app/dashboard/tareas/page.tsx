import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getTareas } from '@/actions/tareas';
import { getUsuarios } from '@/actions/usuarios';
import { TareasClient } from '@/components/tareas/TareasClient';

export const dynamic = 'force-dynamic';

export default async function TareasPage() {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.tareas.ver) {
    redirect('/dashboard');
  }

  const isAdmin = auth.isAdmin;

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
      currentUserId={auth.id}
      usuarios={usuarios}
      canCreate={auth.isAdmin || auth.permisos.tareas.crear}
      canEdit={auth.isAdmin || auth.permisos.tareas.editar}
      canDelete={auth.isAdmin || auth.permisos.tareas.eliminar}
      canChangeOthersStatus={auth.isAdmin || auth.permisos.tareas.cambiar_estado_otros}
    />
  );
}
