import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getCheckoutVisitas } from '@/actions/checkout';
import { getClientes } from '@/actions/clientes';
import { getUsuarios } from '@/actions/usuarios';
import { CheckoutClient } from '@/components/checkout/CheckoutClient';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.checkout.ver) {
    redirect('/dashboard');
  }

  const isAdmin = auth.isAdmin;

  const [visitasRes, clientesRes, usuariosRes] = await Promise.all([
    getCheckoutVisitas(),
    getClientes(),
    getUsuarios(),
  ]);

  const visitas = visitasRes.success && visitasRes.data ? visitasRes.data : [];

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

  return (
    <CheckoutClient
      initialVisitas={visitas}
      isAdmin={isAdmin}
      canCreate={auth.isAdmin || auth.permisos.checkout.crear}
      canEdit={auth.isAdmin || auth.permisos.checkout.editar}
      canDelete={auth.isAdmin || auth.permisos.checkout.eliminar}
      currentUserId={auth.id}
      clientes={clientes}
      usuarios={usuarios}
    />
  );
}
