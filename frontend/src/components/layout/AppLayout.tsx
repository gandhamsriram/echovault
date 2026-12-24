import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { initialNotifications } from '../../data/mockData';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { fetchSystemHealth } from '../../lib/api';
import type { AppNotification } from '../../types';
import { cn } from '../../utils/helpers';
import { Logo } from '../common/Logo';
import { CommandSearchModal } from './CommandSearchModal';

const navGroups = [
  {
    label: 'Library',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/vault', label: 'Memory Vault', icon: FolderOpen },
      { to: '/ask', label: 'Ask EchoVault', icon: MessageSquareText },
    ],
  },
  {
    label: 'Analysis',
    items: [
      { to: '/graph', label: 'Knowledge Graph', icon: GitBranch },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
];

const allNavItems = navGroups.flatMap((g) => g.items);

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>(initialNotifications);
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const { data: systemHealth } = useQuery({
    queryKey: ['system-health'],
    queryFn: fetchSystemHealth,
    retry: 1,
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    toast({ title: 'All notifications marked read', variant: 'success' });
  };

  const handleLogout = async () => {
    const result = await signOut();
    if (result.error) {
      toast({ title: 'Sign out failed', description: result.error, variant: 'error' });
      return;
    }
    toast({ title: 'Signed out', variant: 'info' });
    navigate('/login', { replace: true });
  };

  const currentPageLabel =
    allNavItems.find((item) => location.pathname.startsWith(item.to))?.label ?? 'Workspace';

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#F6F5F1]">
      <div
        className={cn(
          'flex h-14 items-center border-b border-[#EAE9E3] px-4',
          collapsed && !isMobile ? 'justify-center px-2' : 'justify-between',
        )}
      >
        <Link to="/" className="flex items-center focus:outline-none">
          <Logo compact={collapsed && !isMobile} />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-[#666B63] hover:bg-white hover:text-[#252923]"
            aria-label="Close navigation menu"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        ) : (
          !collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-md p-1 text-[#8C9088] transition hover:bg-white hover:text-[#252923] cursor-pointer"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5" aria-label="Primary navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8C9088]">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                        collapsed && !isMobile && 'justify-center px-2',
                        isActive
                          ? 'bg-white text-[#252923] shadow-[0_1px_2px_rgba(37,41,35,0.05)] ring-1 ring-[#EAE9E3]'
                          : 'text-[#666B63] hover:bg-white/60 hover:text-[#252923]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (!collapsed || isMobile) && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#879B83]" />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-[#879B83]' : 'text-[#8C9088]',
                          )}
                        />
                        {(!collapsed || isMobile) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-[#EAE9E3] p-2.5">
        {collapsed && !isMobile ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="flex w-full items-center justify-center rounded-md p-2 text-[#666B63] transition hover:bg-white hover:text-[#252923] cursor-pointer"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5 transition hover:bg-white">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#252923] text-[11px] font-semibold text-white">
              {user.avatarInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[#252923]">{user.name}</p>
              <p className="truncate text-[11px] text-[#8C9088]">{user.workspace}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded p-1 text-[#8C9088] transition hover:bg-[#F3F2EE] hover:text-[#9B3D3D] cursor-pointer"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] text-[#252923]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-[#EAE9E3] transition-all duration-200 lg:block',
          collapsed ? 'w-[64px]' : 'w-[236px]',
        )}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#252923]/20 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -250 }}
              animate={{ x: 0 }}
              exit={{ x: -250 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="relative z-10 w-[248px] border-r border-[#EAE9E3] shadow-xl"
            >
              {sidebarContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#EAE9E3] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-[13px]">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-[#666B63] hover:bg-[#F3F2EE] hover:text-[#252923] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <span className="hidden text-[#8C9088] sm:inline">EchoVault</span>
            <span className="hidden text-[#D7D5CC] sm:inline">/</span>
            <span className="font-semibold text-[#252923]">{currentPageLabel}</span>
            <span
              className="ml-2 hidden items-center gap-1.5 font-mono-tech text-[11px] text-[#8C9088] md:inline-flex"
              title="Live backend status"
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  systemHealth?.status === 'ok'
                    ? 'bg-[#6F8B69]'
                    : systemHealth?.status === 'degraded'
                      ? 'bg-[#C49B54]'
                      : 'bg-[#CFCBC1]',
                )}
              />
              {systemHealth?.status === 'ok'
                ? 'api:ok'
                : systemHealth?.status === 'degraded'
                  ? 'api:degraded'
                  : 'mock-mode'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2 rounded-md border border-[#EAE9E3] bg-[#F3F2EE] px-2.5 text-xs text-[#666B63] transition hover:border-[#DDDCD4] hover:bg-white hover:text-[#252923] cursor-pointer"
              aria-label="Open quick search"
            >
              <Search className="h-3.5 w-3.5 text-[#8C9088]" />
              <span className="hidden sm:inline">Search files…</span>
              <kbd className="hidden font-mono-tech rounded border border-[#EAE9E3] bg-white px-1 py-0.5 text-[10px] text-[#8C9088] md:inline">
                ⌘K
              </kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative flex h-8 w-8 items-center justify-center rounded-md border border-[#EAE9E3] bg-white text-[#666B63] transition hover:bg-[#F3F2EE] hover:text-[#252923] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-3.5 w-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#879B83]" />
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.12 }}
                    className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-lg border border-[#EAE9E3] bg-white shadow-lg shadow-[#252923]/5"
                  >
                    <div className="flex items-center justify-between border-b border-[#EAE9E3] px-3.5 py-2">
                      <span className="text-xs font-semibold text-[#252923]">Activity</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-[11px] font-medium text-[#647660] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-[#EAE9E3]">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifications((prev) =>
                              prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)),
                            );
                            setNotifOpen(false);
                            navigate(n.to);
                          }}
                          className={cn(
                            'block w-full px-3.5 py-2.5 text-left transition hover:bg-[#FAF9F6] cursor-pointer',
                            !n.read && 'bg-[#EEF1EC]/60',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-[#252923]">{n.title}</p>
                            <span className="font-mono-tech text-[10px] text-[#8C9088] shrink-0">
                              {n.time}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#666B63]">{n.description}</p>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>

      <CommandSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
