import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarCheck,
  LayoutDashboard,
  Mail,
  Menu,
  Presentation,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/workshops', label: 'Workshops', icon: Presentation },
  { to: '/admin/trainers', label: 'Trainers', icon: UserCheck },
  { to: '/admin/coordinators', label: 'Coordinators', icon: ShieldCheck },
  { to: '/admin/attendance', label: 'Attendance Approval', icon: CalendarCheck },
  { to: '/admin/certificates', label: 'Certificate Approval', icon: Award },
  { to: '/admin/contact-messages', label: 'Contact Messages', icon: Mail },
  { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
];

export const AdminLayout = () => {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const initials = (user?.name || 'AD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F3EBDD] text-[#092F2D]">
      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-[999] bg-[#092F2D]/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Sidebar (#013230, 260px, 100vh) */}
      <aside
        className={`sidebar bg-[#013230] text-white flex flex-col border-r border-white/10 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FF6A1F] flex items-center justify-center shadow-sm">
              <Users className="w-5 h-5 text-[#092F2D]" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">SmartWorkshop</p>
              <p className="text-[11px] font-medium text-white/75">Admin CRM</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-white/75 hover:text-white"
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
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-[#FF6A1F] hover:bg-[#E55A14] text-[#092F2D] font-semibold shadow-sm'
                    : 'text-white/85 font-medium hover:text-white hover:bg-white/10'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-3 rounded-xl bg-white/10 border border-white/10 px-3 py-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#FF6A1F] flex items-center justify-center text-xs font-bold text-[#092F2D] shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">
                {user?.name || 'Administrator'}
              </p>
              <p className="text-xs text-white/75 truncate">Admin</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-content flex flex-col min-w-0">
        {/* Fixed Top Navbar */}
        <header className="fixed top-0 right-0 left-0 lg:left-[260px] z-30 h-16 bg-[#FFFFFF] border-b border-[#E8EAE7] px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#092F2D] hover:bg-[#EDF4F3]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs font-medium uppercase tracking-wider text-[#4A6866] hidden sm:inline">
              Smart Workshop Attendance & Verified Certificate Platform
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-semibold text-[#092F2D]">{user?.name}</p>
              <p className="text-xs text-[#4A6866]">{user?.email}</p>
            </div>
            <span className="inline-flex items-center rounded-full bg-[#EDF4F3] border border-[#E8EAE7] px-3 py-1 text-xs font-semibold text-[#013230]">
              Admin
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
