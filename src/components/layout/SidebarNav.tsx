'use client';

import { useState, useEffect, useRef } from 'react';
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
  Search,
  ChevronUp,
  ChevronDown,
  Star,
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
  group?: string;
}

export function SidebarNav({ items }: { items: SidebarNavItem[] }) {
  const pathname = usePathname();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [favorites, setFavorites] = useState<Record<string, boolean>>({
    '/dashboard/tareas': true,
    '/dashboard/presupuestos': true,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const toggleFavorite = (e: React.MouseEvent, url: string) => {
    e.preventDefault();
    e.stopPropagation();
    setFavorites((prev) => ({ ...prev, [url]: !prev[url] }));
  };

  const normalizedQuery = search.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? items.filter((item) => item.title.toLowerCase().includes(normalizedQuery))
    : items;

  // Agrupar manteniendo el orden de aparición
  const sections: { group: string | null; items: SidebarNavItem[] }[] = [];
  for (const item of filteredItems) {
    const groupKey = normalizedQuery ? null : item.group || null;
    const last = sections[sections.length - 1];
    if (last && last.group === groupKey) {
      last.items.push(item);
    } else {
      sections.push({ group: groupKey, items: [item] });
    }
  }

  return (
    <div className="space-y-2.5">
      {/* Buscador superior estilo ⌘K */}
      <div className="px-1">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full h-8 pl-8 pr-11 rounded-lg border border-zinc-200 bg-white text-[13px] text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-300"
          />
          <span className="absolute right-2.5 text-[11px] font-medium text-zinc-400 pointer-events-none select-none">
            ⌘ K
          </span>
        </div>
      </div>

      {/* Secciones */}
      <div className="space-y-3">
        {sections.map((section, idx) => {
          const isCollapsed = section.group ? Boolean(collapsedGroups[section.group]) : false;

          return (
            <div key={section.group ?? `top-${idx}`} className="space-y-1">
              {section.group && (
                <button
                  type="button"
                  onClick={() => toggleGroup(section.group!)}
                  className="w-full flex items-center justify-between px-2.5 py-1 text-[11.5px] font-medium text-zinc-400 hover:text-zinc-600 transition-colors"
                >
                  <span>{section.group}</span>
                  {isCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                </button>
              )}

              {!isCollapsed && (
                <SidebarMenu className="gap-0.5">
                  {section.items.map((item) => {
                    const Icon = ICON_MAP[item.iconName] || Home;
                    const isActive =
                      item.url === '/dashboard'
                        ? pathname === '/dashboard'
                        : pathname === item.url || pathname.startsWith(`${item.url}/`);
                    const isFav = Boolean(favorites[item.url]);

                    return (
                      <SidebarMenuItem key={item.title} className="group/nav-item">
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          className={cn(
                            'h-8 px-2.5 gap-2.5 rounded-lg text-[13.5px] transition-colors [&_svg]:size-4',
                            isActive
                              ? 'bg-zinc-100 text-zinc-950 font-semibold hover:bg-zinc-100 hover:text-zinc-950 data-[active=true]:bg-zinc-100 data-[active=true]:text-zinc-950 data-[active=true]:font-semibold'
                              : 'text-zinc-700 font-medium hover:bg-zinc-100/70 hover:text-zinc-950'
                          )}
                        >
                          <Link href={item.url} className="flex items-center justify-between w-full">
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                strokeWidth={1.75}
                                className={cn(
                                  'shrink-0',
                                  isActive ? 'text-zinc-900' : 'text-zinc-600'
                                )}
                              />
                              <span className="truncate">{item.title}</span>
                            </span>
                            <span
                              role="button"
                              tabIndex={-1}
                              onClick={(e) => toggleFavorite(e, item.url)}
                              title={isFav ? 'Quitar destacado' : 'Destacar'}
                              className={cn(
                                'shrink-0 p-0.5 rounded transition-opacity',
                                isFav
                                  ? 'opacity-100 text-amber-500'
                                  : 'opacity-0 group-hover/nav-item:opacity-100 text-zinc-400 hover:text-zinc-600'
                              )}
                            >
                              <Star
                                strokeWidth={1.75}
                                className={cn('w-3.5 h-3.5', isFav && 'fill-amber-400/20')}
                              />
                            </span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              )}
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="px-3 py-4 text-xs text-zinc-400 text-center">
            Sin resultados para &ldquo;{search}&rdquo;
          </div>
        )}
      </div>
    </div>
  );
}
