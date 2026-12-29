import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { PageLoader } from '@/components/common/LoadingState';
import { UserRole } from '@/types/api';

export function getHomePathForRole(role: UserRole): string {
  if (role === 'Student') return '/student/dashboard';
  if (role === 'Trainer') return '/trainer/dashboard';
  if (role === 'Coordinator') return '/coordinator/dashboard';
  if (role === 'Administrator') return '/admin/dashboard';
  return '/';
}

function RoleGuard({
  requiredRole,
  portalName,
}: {
  requiredRole: UserRole;
  portalName: string;
}) {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <PageLoader label="Restoring your session..." />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (user.role !== requiredRole) {
    const ownHome = getHomePathForRole(user.role);
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-4">
        <div className="card max-w-md p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-teal-deep">{portalName} Only</h1>
          <p className="mt-2 text-sm text-teal-dark">
            You are currently signed in with the <span className="font-semibold">{user.role}</span>{' '}
            role and cannot access {portalName} routes.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {ownHome !== '/' ? (
              <Link to={ownHome} className="btn-primary">
                Go to {user.role} Portal
              </Link>
            ) : (
              <Link to="/" className="btn-secondary">
                Back to Home
              </Link>
            )}
            <button type="button" onClick={() => void logout()} className="btn-secondary">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

export function ProtectedStudentRoute() {
  return <RoleGuard requiredRole="Student" portalName="Student Portal" />;
}

export function ProtectedTrainerRoute() {
  return <RoleGuard requiredRole="Trainer" portalName="Trainer Portal" />;
}

export function ProtectedCoordinatorRoute() {
  return <RoleGuard requiredRole="Coordinator" portalName="Coordinator Portal" />;
}

export function ProtectedAdminRoute() {
  return <RoleGuard requiredRole="Administrator" portalName="Admin CRM" />;
}

export function GuestRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <PageLoader label="Checking session..." />
      </div>
    );
  }

  if (isAuthenticated && user) {
    const dest = getHomePathForRole(user.role);
    if (dest !== '/') {
      return <Navigate to={dest} replace />;
    }
  }

  return <Outlet />;
}
