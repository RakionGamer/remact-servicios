import { redirect } from 'next/navigation';
import { getCurrentUserAuth } from '@/actions/auth';
import { getPersonal, getUsuariosParaVincular } from '@/actions/personal';
import { PersonalFormModal } from '@/components/personal/PersonalFormModal';
import { PersonalTable } from '@/components/personal/PersonalTable';
import { SearchInput } from '@/components/ui/search-input';

export const dynamic = 'force-dynamic';

export default async function PersonalPage({ searchParams }: { searchParams: Promise<any> }) {
  const auth = await getCurrentUserAuth();
  if (!auth) {
    redirect('/');
  }
  if (!auth.isAdmin && !auth.permisos.personal.ver) {
    redirect('/dashboard');
  }

  const params = await searchParams;
  const query = (params?.q || '').trim().toLowerCase();

  const [personalRes, usuariosRes] = await Promise.all([
    getPersonal(),
    getUsuariosParaVincular(),
  ]);

  let personal = personalRes.success && personalRes.data ? personalRes.data : [];
  const usuarios = usuariosRes.success && usuariosRes.data ? usuariosRes.data : [];

  if (query) {
    personal = personal.filter(
      (p) =>
        p.nombre.toLowerCase().includes(query) ||
        (p.telefono || '').toLowerCase().includes(query) ||
        (p.correo || '').toLowerCase().includes(query) ||
        (p.direccion || '').toLowerCase().includes(query) ||
        (p.usuario_nombre || '').toLowerCase().includes(query)
    );
  }

  const canCreate = auth.isAdmin || auth.permisos.personal.crear;
  const canEdit = auth.isAdmin || auth.permisos.personal.editar;
  const canDelete = auth.isAdmin || auth.permisos.personal.eliminar;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Personal</h1>
          <p className="text-sm text-zinc-500">
            Directorio de personal, sueldos base y vinculación con cuentas de usuario para nómina.
          </p>
        </div>
        {canCreate && <PersonalFormModal usuarios={usuarios} />}
      </div>

      <div className="flex items-center">
        <SearchInput placeholder="Buscar por nombre, TLF, correo, dirección o usuario..." className="sm:w-96" />
      </div>

      <PersonalTable
        initialPersonal={personal}
        usuarios={usuarios}
        canEdit={canEdit}
        canDelete={canDelete}
      />
    </div>
  );
}
