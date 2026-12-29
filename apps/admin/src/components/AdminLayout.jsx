import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarCheck,
  LayoutDashboard,
  Menu,
  Presentation,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/workshops', label: 'Workshops', icon: Presentation },
  { to: '/admin/trainers', label: 'Trainers', icon: UserCheck },
  { to: '/admin/coordinators', label: 'Coordinators', icon: ShieldCheck },
  { to: '/admin/attendance', label: 'Attendance Approval', icon: CalendarCheck },
  { to: '/admin/certificates', label: 'Certificate Approval', icon: Award },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
];

export const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-[999] bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Midnight Navy Sidebar (260px, 100vh) */}
      <aside
        className={`sidebar bg-[#0b1120] text-slate-200 flex flex-col border-r border-slate-800/80 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-violet-600/25">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">SmartWorkshop</p>
              <p className="text-[11px] font-medium text-cyan-400">Member 2 · Admin CRM</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-md shadow-violet-600/25'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800/80 shrink-0">
          <div className="flex items-center gap-3 rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2.5">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
              AD
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">Admin CRM</p>
              <p className="text-xs text-cyan-400 truncate">Administrator</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-content flex flex-col min-w-0">
        {/* Fixed Top Navbar */}
        <header className="fixed top-0 right-0 left-0 lg:left-[260px] z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400 hidden sm:inline">
              Smart Workshop Attendance & Verified Certificate Platform
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-full bg-violet-50 border border-violet-200 px-3 py-1 text-xs font-semibold text-violet-700">
              Admin CRM
            </span>
          </div>
        </header>

        <main className="flex-1 pt-22 pb-8 px-4 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto animate-fade-slide-up">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
