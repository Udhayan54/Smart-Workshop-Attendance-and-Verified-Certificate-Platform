import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  CalendarCheck,
  Compass,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { supportService } from '@/services/endpoints';
import { cn } from '@/utils/format';

const SIDEBAR_ITEMS = [
  { to: '/student/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workshops', label: 'Explore Workshops', icon: Compass },
  { to: '/registrations', label: 'My Registrations', icon: Ticket },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/certificates', label: 'My Certificates', icon: Award },
  { to: '/notifications', label: 'Notifications', icon: Bell, badgeKey: 'notifications' as const },
  { to: '/support', label: 'Support', icon: LifeBuoy },
  { to: '/profile', label: 'Profile', icon: User },
];

export function StudentLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    supportService
      .listNotifications()
      .then((list) => {
        if (active) setUnreadCount(list.filter((n) => !n.isRead).length);
      })
      .catch(() => {
        // Non-blocking badge fetch
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [sidebarOpen]);

  const handleLogout = async () => {
    await logout();
    toast.success('You have been logged out.');
    navigate('/');
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Student portal navigation">
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const showBadge = item.badgeKey === 'notifications' && unreadCount > 0;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'relative flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-cream-light font-semibold text-teal-deep before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-r-full before:bg-accent'
                  : 'text-teal-dark hover:bg-cream-light hover:text-teal-deep'
              )
            }
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </span>
            {showBadge && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-cream text-teal-dark">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-deep focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar (sticky full-height so nav & Logout stay constantly visible) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-surface-gray bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 items-center gap-2.5 border-b border-surface-gray px-5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-deep text-white">
              <Award className="h-4 w-4 text-accent" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold text-teal-deep">Smart Workshop</span>
              <span className="block text-[11px] text-teal-muted">Student Portal</span>
            </div>
          </Link>
        </div>

        {renderNavLinks()}

        <div className="border-t border-surface-gray p-4">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-cream-light p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-deep text-sm font-semibold text-white">
              {user?.name?.charAt(0).toUpperCase() || 'S'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-teal-deep">{user?.name}</p>
              <p className="truncate text-xs text-teal-muted">{user?.email}</p>
            </div>
          </div>
          <button type="button" onClick={handleLogout} className="btn-secondary w-full py-2">
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Student menu"
        >
          <div
            className="fixed inset-0 bg-teal-deep/40 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-surface-gray px-5">
              <Link to="/" className="flex items-center gap-2" onClick={() => setSidebarOpen(false)}>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-deep text-white">
                  <Award className="h-4 w-4 text-accent" />
                </div>
                <span className="text-sm font-bold text-teal-deep">Student Portal</span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
                className="rounded-xl p-1.5 text-teal-muted hover:bg-cream-light hover:text-teal-deep"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setSidebarOpen(false))}
            <div className="border-t border-surface-gray p-4">
              <button type="button" onClick={handleLogout} className="btn-secondary w-full py-2">
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-surface-gray bg-white/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-teal-deep hover:bg-cream-light lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="text-sm font-medium text-accent hover:underline">
              ← Public Website
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/notifications"
              className="relative rounded-xl p-2 text-teal-deep hover:bg-cream-light"
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />
              )}
            </Link>
            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium text-teal-deep hover:bg-cream-light"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-deep text-xs font-semibold text-white">
                {user?.name?.charAt(0).toUpperCase() || 'S'}
              </span>
              <span className="hidden max-w-[140px] truncate sm:inline">{user?.name}</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-secondary px-3 py-1.5 text-xs"
              aria-label="Logout"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 animate-fade-in focus:outline-none"
        >
          <Outlet context={{ setUnreadCount }} />
        </main>
      </div>
    </div>
  );
}
