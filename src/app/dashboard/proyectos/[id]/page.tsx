import { notFound, redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getProyectoById } from '@/actions/proyectos';
import { getClientes } from '@/actions/clientes';
import { getUsuarios } from '@/actions/usuarios';
import { getPresupuestos } from '@/actions/presupuestos';
import { ProyectoDetailClient } from '@/components/proyectos/ProyectoDetailClient';

export const dynamic = 'force-dynamic';

export default async function ProyectoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.proyectos.ver) {
    redirect('/dashboard');
  }

  const resolved = await params;
  const id = parseInt(resolved.id, 10);
  if (Number.isNaN(id)) {
    return notFound();
  }

  const [proyectoRes, clientesRes, usuariosRes, presupuestosRes] = await Promise.all([
    getProyectoById(id),
    getClientes(),
    getUsuarios(),
    getPresupuestos(),
  ]);

  if (!proyectoRes.success || !proyectoRes.data) {
    return notFound();
  }

  const isAdmin = auth.isAdmin || auth.permisos.proyectos.ver_costos;
  const canEdit = auth.isAdmin || auth.permisos.proyectos.editar;
  const canDelete = auth.isAdmin || auth.permisos.proyectos.eliminar;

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
    <ProyectoDetailClient
      proyecto={proyectoRes.data}
      isAdmin={isAdmin}
      canEdit={canEdit}
      canDelete={canDelete}
      clientes={clientes}
      usuarios={usuarios}
      presupuestos={presupuestos}
    />
  );
}
