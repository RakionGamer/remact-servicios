import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getProyectosKanban } from '@/actions/proyectos';
import { getClientes } from '@/actions/clientes';
import { getUsuarios } from '@/actions/usuarios';
import { getPresupuestos } from '@/actions/presupuestos';
import { ProyectosKanbanBoard } from '@/components/proyectos/ProyectosKanbanBoard';

export const dynamic = 'force-dynamic';

export default async function ProyectosPage({
  searchParams,
}: {
  searchParams: Promise<any>;
}) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.proyectos.ver) {
    redirect('/dashboard');
  }

  const isAdmin = auth.isAdmin || auth.permisos.proyectos.ver_costos;
  const canCreate = auth.isAdmin || auth.permisos.proyectos.crear;
  const canEdit = auth.isAdmin || auth.permisos.proyectos.editar;
  const canDelete = auth.isAdmin || auth.permisos.proyectos.eliminar;
  const params = await searchParams;
  const showArchivados = (isAdmin || canEdit) && params?.archivados === 'true';
  const fromPresupuestoRaw = params?.fromPresupuesto ? parseInt(params.fromPresupuesto, 10) : null;
  const fromPresupuestoId =
    fromPresupuestoRaw && !Number.isNaN(fromPresupuestoRaw) ? fromPresupuestoRaw : null;

  const [proyectosRes, clientesRes, usuariosRes, presupuestosRes] = await Promise.all([
    getProyectosKanban({ incluirArchivados: showArchivados }),
    getClientes(),
    getUsuarios(),
    getPresupuestos(),
  ]);

  const proyectos = proyectosRes.success && proyectosRes.data ? proyectosRes.data : [];
  const clientes = (clientesRes.success && clientesRes.data ? clientesRes.data : []).map(
    (c: any) => ({
      id: Number(c.id),
      razon_social: String(c.razon_social || ''),
      identificador_fiscal: String(c.identificador_fiscal || ''),
      correo: String(c.correo || ''),
      tipo_cliente: c.tipo_cliente,
    })
  );

  const usuarios = (usuariosRes.success && usuariosRes.data ? usuariosRes.data : []).map(
    (u: any) => ({
      id: Number(u.id),
      nombre: String(u.nombre || ''),
      rol: String(u.rol || ''),
    })
  );

  const presupuestos = (
    presupuestosRes.success && presupuestosRes.data ? presupuestosRes.data : []
  )
    .filter((p: any) => p.en_papelera !== 1)
    .map((p: any) => ({
      id: Number(p.id),
      cliente_nombre: p.cliente_nombre || '',
      motivo_servicio: p.motivo_servicio || '',
      estado: p.estado || '',
      proyecto_id: p.proyecto_id ? Number(p.proyecto_id) : null,
      total: Number(p.total || 0),
      fecha_emision: p.fecha_emision ? new Date(p.fecha_emision).toISOString().substring(0, 10) : null,
    }));

  return (
    <ProyectosKanbanBoard
      initialProyectos={proyectos}
      isAdmin={isAdmin}
      showArchivados={showArchivados}
      clientes={clientes}
      usuarios={usuarios}
      presupuestos={presupuestos}
      fromPresupuestoId={fromPresupuestoId}
      currentUserId={auth.id}
      canCreate={canCreate}
      canEdit={canEdit}
      canDelete={canDelete}
      canChangeOthersStatus={auth.isAdmin || auth.permisos.proyectos.cambiar_estado_otros}
    />
  );
}
