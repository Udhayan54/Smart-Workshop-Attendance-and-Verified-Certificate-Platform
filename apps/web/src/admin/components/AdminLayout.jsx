import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  Calendar,
  CalendarCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Presentation,
  ShieldCheck,
  Ticket,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/workshops', label: 'Workshops', icon: Presentation },
  { to: '/admin/sessions', label: 'Sessions', icon: Calendar },
  { to: '/admin/trainers', label: 'Trainers', icon: UserCheck },
  { to: '/admin/coordinators', label: 'Coordinators', icon: ShieldCheck },
  { to: '/admin/registrations', label: 'Registrations', icon: Ticket },
  { to: '/admin/attendance', label: 'Attendance Approval', icon: CalendarCheck },
  { to: '/admin/certificates', label: 'Certificate Approval', icon: Award },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/admin/profile', label: 'My Profile', icon: UserCog },
];

export const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials = (user?.name || 'PA')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sidebarContent = (
    <div className="flex h-full flex-col bg-teal-deep text-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <Link
          to="/"
          className="flex items-center gap-3"
          onClick={() => setSidebarOpen(false)}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-sm">
            <Users className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-white">
              SmartWorkshop
            </span>
            <span className="block text-[11px] font-medium text-white/75">
              Admin CRM
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Admin navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'font-semibold text-white'
                  : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="admin-nav-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-accent shadow-sm"
                  />
                )}
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-4">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-crm flex min-h-screen bg-cream text-teal-dark">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden w-[260px] shrink-0 border-r border-white/10 bg-teal-deep lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Sidebar */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-teal-deep/50 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] border-r border-white/10 bg-teal-deep transition-transform duration-200 lg:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-surface-gray bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl p-2 text-teal-dark hover:bg-cream-light lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden truncate text-xs font-semibold uppercase tracking-wider text-teal-muted md:inline">
              Smart Workshop Attendance &amp; Verified Certificate Platform
            </span>
            <Link
              to="/"
              className="whitespace-nowrap text-xs font-semibold text-accent hover:text-accent-hover md:hidden"
            >
              ← Public Website
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              to="/"
              className="hidden whitespace-nowrap text-xs font-semibold text-accent hover:underline md:inline"
            >
              ← Public Website
            </Link>
            <div className="flex items-center gap-2.5 rounded-full border border-surface-gray bg-cream-light/70 py-1 pl-1.5 pr-3.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-deep text-xs font-bold text-white">
                {initials}
              </div>
              <div className="hidden leading-tight sm:block">
                <p className="text-xs font-semibold text-teal-deep">
                  {user?.name || 'Platform Administrator'}
                </p>
                <p className="text-[11px] text-teal-muted">
                  {user?.email || 'admin@example.com'}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
