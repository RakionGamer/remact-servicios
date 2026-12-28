'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
  Home,
  Users,
  Briefcase,
  FileText,
  Shield,
  Settings,
  Calculator,
  FolderKanban,
  ClipboardCheck,
  ListTodo,
  Wallet,
  IdCard,
  Banknote,
  Truck,
  Package,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type SidebarIconName =
  | 'home'
  | 'users'
  | 'briefcase'
  | 'file-text'
  | 'shield'
  | 'settings'
  | 'calculator'
  | 'folder-kanban'
  | 'clipboard-check'
  | 'list-todo'
  | 'wallet'
  | 'id-card'
  | 'banknote'
  | 'truck'
  | 'package';

const ICON_MAP: Record<SidebarIconName, LucideIcon> = {
  home: Home,
  users: Users,
  briefcase: Briefcase,
  'file-text': FileText,
  shield: Shield,
  settings: Settings,
  calculator: Calculator,
  'folder-kanban': FolderKanban,
  'clipboard-check': ClipboardCheck,
  'list-todo': ListTodo,
  wallet: Wallet,
  'id-card': IdCard,
  banknote: Banknote,
  truck: Truck,
  package: Package,
};

export interface SidebarNavItem {
  title: string;
  url: string;
  iconName: SidebarIconName;
}

export function SidebarNav({ items }: { items: SidebarNavItem[] }) {
  const pathname = usePathname();

  return (
    <SidebarMenu className="gap-1">
      {items.map((item) => {
        const Icon = ICON_MAP[item.iconName] || Home;
        const isActive =
          item.url === '/dashboard'
            ? pathname === '/dashboard'
            : pathname === item.url || pathname.startsWith(`${item.url}/`);

        return (
          <SidebarMenuItem key={item.title}>
            <SidebarMenuButton
              asChild
              isActive={isActive}
              className={cn(
                'h-9 px-3 rounded-lg transition-colors font-semibold',
                isActive
                  ? 'bg-zinc-900 text-white font-bold shadow-sm hover:bg-zinc-900 hover:text-white data-[active=true]:bg-zinc-900 data-[active=true]:text-white data-[active=true]:font-bold'
                  : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
              )}
            >
              <Link href={item.url}>
                <Icon className={cn('w-4 h-4 shrink-0', isActive ? 'text-white' : 'text-zinc-500')} />
                <span>{item.title}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}
