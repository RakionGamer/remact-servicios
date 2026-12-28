import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarFooter,
} from '@/components/ui/sidebar';
import { getCurrentUserAuth } from '@/actions/auth';
import { ModuloKey } from '@/lib/permisos';
import { LogoutButton } from './LogoutButton';
import { SidebarIconName, SidebarNav } from './SidebarNav';

const items: {
  title: string;
  url: string;
  iconName: SidebarIconName;
  modulo?: ModuloKey;
  adminOnly?: boolean;
}[] = [
  { title: 'Inicio', url: '/dashboard', iconName: 'home', modulo: 'inicio' },
  { title: 'Usuarios', url: '/dashboard/usuarios', iconName: 'shield', adminOnly: true },
  { title: 'Personal', url: '/dashboard/personal', iconName: 'id-card', modulo: 'personal' },
  { title: 'Nóminas', url: '/dashboard/nominas', iconName: 'banknote', modulo: 'nominas' },
  { title: 'Clientes', url: '/dashboard/clientes', iconName: 'users', modulo: 'clientes' },
  { title: 'Proveedores', url: '/dashboard/proveedores', iconName: 'truck', modulo: 'proveedores' },
  { title: 'Servicios', url: '/dashboard/servicios', iconName: 'briefcase', modulo: 'servicios' },
  { title: 'Insumos', url: '/dashboard/insumos', iconName: 'package', modulo: 'insumos' },
  { title: 'Presupuestos', url: '/dashboard/presupuestos', iconName: 'calculator', modulo: 'presupuestos' },
  { title: 'Proyectos', url: '/dashboard/proyectos', iconName: 'folder-kanban', modulo: 'proyectos' },
  { title: 'Checkout', url: '/dashboard/checkout', iconName: 'clipboard-check', modulo: 'checkout' },
  { title: 'Tareas', url: '/dashboard/tareas', iconName: 'list-todo', modulo: 'tareas' },
  { title: 'Flujo de Caja', url: '/dashboard/flujo', iconName: 'wallet', modulo: 'flujo' },
  { title: 'Informes', url: '/dashboard/informes', iconName: 'file-text', modulo: 'informes' },
  { title: 'Configuración', url: '/dashboard/configuracion', iconName: 'settings', modulo: 'configuracion' },
];

export async function AppSidebar() {
  const auth = await getCurrentUserAuth();
  const isAdmin = auth?.isAdmin ?? false;

  const filteredItems = items
    .filter((item) => {
      if (isAdmin) return true;
      if (item.adminOnly) return false;
      if (!auth) return false;
      if (item.modulo) {
        return Boolean(auth.permisos[item.modulo]?.ver);
      }
      return false;
    })
    .map(({ title, url, iconName }) => ({ title, url, iconName }));

  return (
    <Sidebar>
      <SidebarHeader className="h-28 flex items-center justify-center border-b p-2">
        <img src="/remact-logo.webp" alt="Remact Logo" className="h-full object-contain" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="font-semibold text-xs uppercase tracking-wider text-zinc-500">
            Menú Principal
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarNav items={filteredItems} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4 border-t flex flex-col gap-2">
        <LogoutButton
          variant="ghost"
          className="w-full text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 justify-start h-10 px-3 font-semibold"
        >
          Cerrar sesión
        </LogoutButton>
      </SidebarFooter>
    </Sidebar>
  );
}
