import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Award, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getHomePathForRole } from '@/routes/ProtectedRoute';
import { cn } from '@/utils/format';
import { MagneticWrapper } from '@/components/motion/InteractiveMotion';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/workshops', label: 'Workshops' },
  { to: '/verify-certificate', label: 'Verify Certificate' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [menuOpen]);

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    toast.success('You have been logged out.');
    navigate('/');
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-surface-gray bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMenuOpen(false)}>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-deep text-white shadow-sm">
            <Award className="h-5 w-5 text-accent" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-teal-deep">
              Smart Workshop
            </span>
            <span className="hidden text-[11px] font-medium text-teal-muted sm:block">
              Register. Attend. Get Certified.
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'font-semibold text-teal-deep'
                    : 'text-teal-dark hover:bg-cream-light hover:text-teal-deep'
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="public-nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 -z-10 rounded-xl bg-cream-light after:absolute after:bottom-1 after:left-3 after:right-3 after:h-0.5 after:rounded-full after:bg-accent"
                    />
                  )}
                  {link.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {isAuthenticated && user && getHomePathForRole(user.role) !== '/' ? (
            <>
              <Link to={getHomePathForRole(user.role)} className="btn-primary py-2">
                <LayoutDashboard className="h-4 w-4" />
                {user.role} Portal
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-ghost"
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : isAuthenticated && user ? (
            <>
              <span className="rounded-full bg-cream px-3 py-1 text-xs font-medium text-teal-deep">
                Signed in as {user.role}
              </span>
              <button type="button" onClick={handleLogout} className="btn-secondary py-2">
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Login
              </Link>
              <MagneticWrapper>
                <Link to="/signup" className="btn-primary py-2">
                  Register
                </Link>
              </MagneticWrapper>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="mobile-main-nav"
          aria-label="Toggle navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-teal-deep hover:bg-cream-light lg:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-main-nav" className="border-t border-surface-gray bg-white lg:hidden">
          <div className="space-y-1 px-4 py-3">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'block rounded-xl px-3 py-2.5 text-sm font-medium',
                    isActive
                      ? 'border-l-2 border-accent bg-cream-light font-semibold text-teal-deep'
                      : 'text-teal-dark hover:bg-cream-light'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-surface-gray pt-3">
              {isAuthenticated && user && getHomePathForRole(user.role) !== '/' ? (
                <>
                  <Link
                    to={getHomePathForRole(user.role)}
                    onClick={() => setMenuOpen(false)}
                    className="btn-primary w-full"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    {user.role} Portal
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary w-full"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </>
              ) : isAuthenticated && user ? (
                <button type="button" onClick={handleLogout} className="btn-secondary w-full">
                  <LogOut className="h-4 w-4" />
                  Logout ({user.role})
                </button>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMenuOpen(false)}
                    className="btn-secondary w-full"
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    onClick={() => setMenuOpen(false)}
                    className="btn-primary w-full"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
