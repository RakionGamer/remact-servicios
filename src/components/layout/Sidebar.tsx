import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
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
  group?: string;
}[] = [
  { title: 'Inicio', url: '/dashboard', iconName: 'home', modulo: 'inicio' },
  { title: 'Tareas', url: '/dashboard/tareas', iconName: 'list-todo', modulo: 'tareas' },
  { title: 'Presupuestos', url: '/dashboard/presupuestos', iconName: 'calculator', modulo: 'presupuestos' },
  { title: 'Proyectos', url: '/dashboard/proyectos', iconName: 'folder-kanban', modulo: 'proyectos' },

  { title: 'Checkout', url: '/dashboard/checkout', iconName: 'clipboard-check', modulo: 'checkout', group: 'Operación' },
  { title: 'Flujo de Caja', url: '/dashboard/flujo', iconName: 'wallet', modulo: 'flujo', group: 'Operación' },
  { title: 'Informes', url: '/dashboard/informes', iconName: 'file-text', modulo: 'informes', group: 'Operación' },

  { title: 'Clientes', url: '/dashboard/clientes', iconName: 'users', modulo: 'clientes', group: 'Directorio y Catálogo' },
  { title: 'Proveedores', url: '/dashboard/proveedores', iconName: 'truck', modulo: 'proveedores', group: 'Directorio y Catálogo' },
  { title: 'Servicios', url: '/dashboard/servicios', iconName: 'briefcase', modulo: 'servicios', group: 'Directorio y Catálogo' },
  { title: 'Insumos', url: '/dashboard/insumos', iconName: 'package', modulo: 'insumos', group: 'Directorio y Catálogo' },

  { title: 'Personal', url: '/dashboard/personal', iconName: 'id-card', modulo: 'personal', group: 'Administración' },
  { title: 'Nóminas', url: '/dashboard/nominas', iconName: 'banknote', modulo: 'nominas', group: 'Administración' },
  { title: 'Usuarios', url: '/dashboard/usuarios', iconName: 'shield', adminOnly: true, group: 'Administración' },
  { title: 'Configuración', url: '/dashboard/configuracion', iconName: 'settings', modulo: 'configuracion', group: 'Administración' },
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
    .map(({ title, url, iconName, group }) => ({ title, url, iconName, group }));

  return (
    <Sidebar className="bg-white">
      <SidebarHeader className="h-24 flex items-center justify-center border-b border-zinc-200/70 p-2 bg-white">
        <img src="/remact-logo.webp" alt="Remact Logo" className="h-full object-contain" />
      </SidebarHeader>
      <SidebarContent className="bg-white px-1.5 py-2.5">
        <SidebarGroup className="p-1">
          <SidebarGroupContent>
            <SidebarNav items={filteredItems} userId={auth?.id ?? null} />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3 border-t border-zinc-200/70 flex flex-col gap-1 bg-white">
        <LogoutButton
          variant="ghost"
          className="w-full text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/70 justify-start h-9 px-3 rounded-lg font-medium text-[13.5px]"
        >
          Cerrar sesión
        </LogoutButton>
      </SidebarFooter>
    </Sidebar>
  );
}
