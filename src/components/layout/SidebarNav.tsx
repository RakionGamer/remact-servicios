'use client';

import { useState, useEffect, useRef, useSyncExternalStore, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
  X,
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

const DEFAULT_FAVORITES_JSON = JSON.stringify(['/dashboard/tareas', '/dashboard/presupuestos']);
const EMPTY_COLLAPSED_JSON = '{}';
const PREFS_EVENT = 'remact-sidebar-prefs-changed';

function subscribeStorage(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(PREFS_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PREFS_EVENT, callback);
  };
}

function readStorageRaw(key: string, fallback: string): string {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageRaw(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // ignore quota / privacy mode errors
  }
}

export function SidebarNav({
  items,
  userId = null,
}: {
  items: SidebarNavItem[];
  userId?: number | null;
}) {
  const pathname = usePathname();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');

  const favStorageKey = `remact_sidebar_favorites_v1_${userId ?? 'guest'}`;
  const collapsedStorageKey = `remact_sidebar_collapsed_v1_${userId ?? 'guest'}`;

  const favoritesRaw = useSyncExternalStore(
    subscribeStorage,
    useCallback(() => readStorageRaw(favStorageKey, DEFAULT_FAVORITES_JSON), [favStorageKey]),
    () => DEFAULT_FAVORITES_JSON
  );

  const collapsedRaw = useSyncExternalStore(
    subscribeStorage,
    useCallback(
      () => readStorageRaw(collapsedStorageKey, EMPTY_COLLAPSED_JSON),
      [collapsedStorageKey]
    ),
    () => EMPTY_COLLAPSED_JSON
  );

  const favoriteUrls: string[] = (() => {
    try {
      const parsed = JSON.parse(favoritesRaw);
      if (Array.isArray(parsed)) {
        return parsed.filter((u): u is string => typeof u === 'string' && u !== '/dashboard');
      }
    } catch {
      // fallback below
    }
    return [];
  })();

  const collapsedGroups: Record<string, boolean> = (() => {
    try {
      const parsed = JSON.parse(collapsedRaw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, boolean>;
      }
    } catch {
      // fallback below
    }
    return {};
  })();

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
    const next = { ...collapsedGroups, [group]: !collapsedGroups[group] };
    writeStorageRaw(collapsedStorageKey, JSON.stringify(next));
  };

  const toggleFavorite = (e: React.MouseEvent, url: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (url === '/dashboard') return;
    const exists = favoriteUrls.includes(url);
    const next = exists
      ? favoriteUrls.filter((u) => u !== url)
      : [...favoriteUrls, url];
    writeStorageRaw(favStorageKey, JSON.stringify(next));
  };

  const homeItem = items.find((it) => it.url === '/dashboard') || null;
  const itemByUrl = new Map(items.map((it) => [it.url, it]));
  const favoriteItems = favoriteUrls
    .map((url) => itemByUrl.get(url))
    .filter((it): it is SidebarNavItem => Boolean(it && it.url !== '/dashboard'));
  const favoriteSet = new Set(favoriteItems.map((it) => it.url));

  const normalizedQuery = search.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? items.filter((item) => item.title.toLowerCase().includes(normalizedQuery))
    : items.filter((item) => item.url !== '/dashboard' && !favoriteSet.has(item.url));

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

  const renderNavItem = (item: SidebarNavItem, keyPrefix: string) => {
    const Icon = ICON_MAP[item.iconName] || Home;
    const isActive =
      item.url === '/dashboard'
        ? pathname === '/dashboard'
        : pathname === item.url || pathname.startsWith(`${item.url}/`);
    const isHome = item.url === '/dashboard';
    const isFav = favoriteSet.has(item.url);

    return (
      <SidebarMenuItem key={`${keyPrefix}-${item.url}`} className="group/nav-item">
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
                className={cn('shrink-0', isActive ? 'text-zinc-900' : 'text-zinc-600')}
              />
              <span className="truncate">{item.title}</span>
            </span>
            {!isHome && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={
                      isFav ? `Quitar ${item.title} de favoritos` : `Agregar ${item.title} a favoritos`
                    }
                    onClick={(e) => toggleFavorite(e, item.url)}
                    className={cn(
                      'shrink-0 p-0.5 rounded transition-opacity',
                      isFav
                        ? 'opacity-100 text-amber-500 hover:text-amber-600'
                        : 'opacity-0 group-hover/nav-item:opacity-100 text-zinc-400 hover:text-amber-500'
                    )}
                  >
                    <Star
                      strokeWidth={1.75}
                      className={cn('w-3.5 h-3.5', isFav && 'fill-amber-400 text-amber-500')}
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">
                  <p>{isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}</p>
                </TooltipContent>
              </Tooltip>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const isFavCollapsed = Boolean(collapsedGroups['__FAVORITES__']);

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
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 p-0.5 text-zinc-400 hover:text-zinc-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="absolute right-2.5 text-[11px] font-medium text-zinc-400 pointer-events-none select-none">
              ⌘ K
            </span>
          )}
        </div>
      </div>

      {/* Inicio siempre fijo arriba cuando no se está buscando */}
      {!normalizedQuery && homeItem && (
        <SidebarMenu className="gap-0.5">{renderNavItem(homeItem, 'home')}</SidebarMenu>
      )}

      {/* Sección dinámica de Favoritos (mueve los destacados aquí sin duplicarlos) */}
      {!normalizedQuery && favoriteItems.length > 0 && (
        <div className="space-y-1 pb-2 border-b border-zinc-100">
          <button
            type="button"
            onClick={() => toggleGroup('__FAVORITES__')}
            className="w-full flex items-center justify-between px-2.5 py-1 text-[11.5px] font-medium text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
              <span>Favoritos</span>
              <span className="text-[10.5px] text-zinc-400">({favoriteItems.length})</span>
            </span>
            {isFavCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
            )}
          </button>

          {!isFavCollapsed && (
            <SidebarMenu className="gap-0.5">
              {favoriteItems.map((item) => renderNavItem(item, 'fav'))}
            </SidebarMenu>
          )}
        </div>
      )}

      {/* Secciones restantes */}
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
                  {section.items.map((item) => renderNavItem(item, section.group ?? `top-${idx}`))}
                </SidebarMenu>
              )}
            </div>
          );
        })}

        {normalizedQuery && filteredItems.length === 0 && (
          <div className="px-3 py-4 text-xs text-zinc-400 text-center">
            Sin resultados para &ldquo;{search}&rdquo;
          </div>
        )}
      </div>
    </div>
  );
}
