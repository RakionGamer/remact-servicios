import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
} from '@/components/ui/sidebar';
import Link from 'next/link';
import { Home, Users, Briefcase, FileText, Shield, Settings, Calculator, FolderKanban, ClipboardCheck, ListTodo, Wallet, IdCard, Banknote, Truck, Package } from 'lucide-react';
import { getCurrentUserAuth } from '@/actions/auth';
import { ModuloKey } from '@/lib/permisos';
import { LogoutButton } from './LogoutButton';

const items: { title: string; url: string; icon: any; modulo?: ModuloKey; adminOnly?: boolean }[] = [
  { title: 'Inicio', url: '/dashboard', icon: Home, modulo: 'inicio' },
  { title: 'Usuarios', url: '/dashboard/usuarios', icon: Shield, adminOnly: true },
  { title: 'Personal', url: '/dashboard/personal', icon: IdCard, modulo: 'personal' },
  { title: 'Nóminas', url: '/dashboard/nominas', icon: Banknote, modulo: 'nominas' },
  { title: 'Clientes', url: '/dashboard/clientes', icon: Users, modulo: 'clientes' },
  { title: 'Proveedores', url: '/dashboard/proveedores', icon: Truck, modulo: 'proveedores' },
  { title: 'Servicios', url: '/dashboard/servicios', icon: Briefcase, modulo: 'servicios' },
  { title: 'Insumos', url: '/dashboard/insumos', icon: Package, modulo: 'insumos' },
  { title: 'Presupuestos', url: '/dashboard/presupuestos', icon: Calculator, modulo: 'presupuestos' },
  { title: 'Proyectos', url: '/dashboard/proyectos', icon: FolderKanban, modulo: 'proyectos' },
  { title: 'Checkout', url: '/dashboard/checkout', icon: ClipboardCheck, modulo: 'checkout' },
  { title: 'Tareas', url: '/dashboard/tareas', icon: ListTodo, modulo: 'tareas' },
  { title: 'Flujo de Caja', url: '/dashboard/flujo', icon: Wallet, modulo: 'flujo' },
  { title: 'Informes', url: '/dashboard/informes', icon: FileText, modulo: 'informes' },
  { title: 'Configuración', url: '/dashboard/configuracion', icon: Settings, modulo: 'configuracion' },
];

export async function AppSidebar() {
  const auth = await getCurrentUserAuth();
  const isAdmin = auth?.isAdmin ?? false;

  const filteredItems = items.filter(item => {
    if (isAdmin) return true;
    if (item.adminOnly) return false;
    if (!auth) return false;
    if (item.modulo) {
      return Boolean(auth.permisos[item.modulo]?.ver);
    }
    return false;
  });

  return (
    <Sidebar>
      <SidebarHeader className="h-28 flex items-center justify-center border-b p-2">
        <img src="/remact-logo.webp" alt="Remact Logo" className="h-full object-contain" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menú Principal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-4 border-t flex flex-col gap-2">
        <LogoutButton variant="ghost" className="w-full text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 justify-start h-10 px-3 font-medium">
          Cerrar sesión
        </LogoutButton>
      </SidebarFooter>
    </Sidebar>
  );
}
