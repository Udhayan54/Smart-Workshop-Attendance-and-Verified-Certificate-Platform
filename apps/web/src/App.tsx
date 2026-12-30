import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { PageLoader } from '@/components/common/LoadingState';
import { PublicLayout } from '@/layouts/PublicLayout';
import {
  GuestRoute,
  ProtectedAdminRoute,
  ProtectedCoordinatorRoute,
  ProtectedStudentRoute,
  ProtectedTrainerRoute,
} from '@/routes/ProtectedRoute';

import { HomePage } from '@/pages/public/HomePage';
import { WorkshopsPage } from '@/pages/public/WorkshopsPage';
import { WorkshopDetailPage } from '@/pages/public/WorkshopDetailPage';
import { VerifyCertificatePage } from '@/pages/public/VerifyCertificatePage';
import { AboutPage } from '@/pages/public/AboutPage';
import { FaqPage } from '@/pages/public/FaqPage';
import { ContactPage } from '@/pages/public/ContactPage';
import { LegalPage, PRIVACY_SECTIONS, TERMS_SECTIONS } from '@/pages/public/LegalPage';
import { NotFoundPage } from '@/pages/public/NotFoundPage';

import { LoginPage } from '@/pages/auth/LoginPage';
import { SignupPage } from '@/pages/auth/SignupPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage';

// Lazy-loaded Portal Layouts
const StudentLayout = lazy(() =>
  import('@/layouts/StudentLayout').then((m) => ({ default: m.StudentLayout }))
);
const TrainerLayout = lazy(() =>
  import('@/layouts/TrainerLayout').then((m) => ({ default: m.TrainerLayout }))
);
const CoordinatorLayout = lazy(() =>
  import('@/layouts/CoordinatorLayout').then((m) => ({ default: m.CoordinatorLayout }))
);
const AdminLayout = lazy(() =>
  import('@/admin/components/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);

// Lazy-loaded Student Portal Pages
const DashboardPage = lazy(() =>
  import('@/pages/student/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const MyRegistrationsPage = lazy(() =>
  import('@/pages/student/MyRegistrationsPage').then((m) => ({ default: m.MyRegistrationsPage }))
);
const AttendancePage = lazy(() =>
  import('@/pages/student/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const MyCertificatesPage = lazy(() =>
  import('@/pages/student/MyCertificatesPage').then((m) => ({ default: m.MyCertificatesPage }))
);
const NotificationsPage = lazy(() =>
  import('@/pages/student/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const SupportPage = lazy(() =>
  import('@/pages/student/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const ProfilePage = lazy(() =>
  import('@/pages/student/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

// Lazy-loaded Trainer Portal Pages
const TrainerDashboardPage = lazy(() =>
  import('@/pages/trainer/TrainerDashboardPage').then((m) => ({ default: m.TrainerDashboardPage }))
);
const TrainerWorkshopsPage = lazy(() =>
  import('@/pages/trainer/TrainerWorkshopsPage').then((m) => ({ default: m.TrainerWorkshopsPage }))
);
const TrainerSessionsPage = lazy(() =>
  import('@/pages/trainer/TrainerSessionsPage').then((m) => ({ default: m.TrainerSessionsPage }))
);
const TrainerStudentsPage = lazy(() =>
  import('@/pages/trainer/TrainerStudentsPage').then((m) => ({ default: m.TrainerStudentsPage }))
);
const TrainerMarkAttendancePage = lazy(() =>
  import('@/pages/trainer/TrainerMarkAttendancePage').then((m) => ({
    default: m.TrainerMarkAttendancePage,
  }))
);
const TrainerAttendanceHistoryPage = lazy(() =>
  import('@/pages/trainer/TrainerAttendanceHistoryPage').then((m) => ({
    default: m.TrainerAttendanceHistoryPage,
  }))
);

// Lazy-loaded Coordinator Portal Pages
const CoordinatorDashboardPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorDashboardPage').then((m) => ({
    default: m.CoordinatorDashboardPage,
  }))
);
const CoordinatorWorkshopsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorWorkshopsPage').then((m) => ({
    default: m.CoordinatorWorkshopsPage,
  }))
);
const CoordinatorSessionsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorSessionsPage').then((m) => ({
    default: m.CoordinatorSessionsPage,
  }))
);
const CoordinatorTrainerAssignmentsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorTrainerAssignmentsPage').then((m) => ({
    default: m.CoordinatorTrainerAssignmentsPage,
  }))
);
const CoordinatorStudentsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorStudentsPage').then((m) => ({
    default: m.CoordinatorStudentsPage,
  }))
);
const CoordinatorAttendanceReviewPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorAttendanceReviewPage').then((m) => ({
    default: m.CoordinatorAttendanceReviewPage,
  }))
);
const CoordinatorAttendanceVerificationPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorAttendanceVerificationPage').then((m) => ({
    default: m.CoordinatorAttendanceVerificationPage,
  }))
);
const CoordinatorAttendanceCorrectionsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorAttendanceCorrectionsPage').then((m) => ({
    default: m.CoordinatorAttendanceCorrectionsPage,
  }))
);
const CoordinatorReportsPage = lazy(() =>
  import('@/pages/coordinator/CoordinatorReportsPage').then((m) => ({
    default: m.CoordinatorReportsPage,
  }))
);

// Lazy-loaded Admin CRM Pages
const AdminDashboardPage = lazy(() =>
  import('@/admin/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AdminWorkshopsPage = lazy(() =>
  import('@/admin/pages/WorkshopsPage').then((m) => ({ default: m.WorkshopsPage }))
);
const AdminSessionsPage = lazy(() =>
  import('@/admin/pages/SessionsPage').then((m) => ({ default: m.SessionsPage }))
);
const AdminUsersDirectoryPage = lazy(() =>
  import('@/admin/pages/UsersDirectoryPage').then((m) => ({ default: m.UsersDirectoryPage }))
);
const AdminRegistrationsPage = lazy(() =>
  import('@/admin/pages/RegistrationsPage').then((m) => ({ default: m.RegistrationsPage }))
);
const AdminAttendancePage = lazy(() =>
  import('@/admin/pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const AdminCertificatesPage = lazy(() =>
  import('@/admin/pages/CertificatesPage').then((m) => ({ default: m.CertificatesPage }))
);
const AdminReportsPage = lazy(() =>
  import('@/admin/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-cream">
          <PageLoader label="Loading page..." />
        </div>
      }
    >
      <Routes>
        {/* Public Website & Shared Navigation */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/workshops" element={<WorkshopsPage />} />
          <Route path="/workshops/:idOrSlug" element={<WorkshopDetailPage />} />
          <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
          <Route path="/verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route
            path="/privacy"
            element={
              <LegalPage
                cmsKey="privacy"
                defaultTitle="Privacy Policy"
                sections={PRIVACY_SECTIONS}
              />
            }
          />
          <Route
            path="/terms"
            element={
              <LegalPage
                cmsKey="terms"
                defaultTitle="Terms & Conditions"
                sections={TERMS_SECTIONS}
              />
            }
          />

          {/* Guest-only Auth Routes inside Public Layout */}
          <Route element={<GuestRoute />}>
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Password reset stays accessible even if an old cookie exists */}
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        {/* Standalone Login Page (no public navbar or footer) */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>

        {/* Protected Student Portal */}
        <Route element={<ProtectedStudentRoute />}>
          <Route element={<StudentLayout />}>
            <Route path="/student/dashboard" element={<DashboardPage />} />
            <Route path="/dashboard" element={<Navigate to="/student/dashboard" replace />} />
            <Route path="/registrations" element={<MyRegistrationsPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/certificates" element={<MyCertificatesPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Protected Trainer Portal */}
        <Route element={<ProtectedTrainerRoute />}>
          <Route element={<TrainerLayout />}>
            <Route path="/trainer/dashboard" element={<TrainerDashboardPage />} />
            <Route path="/trainer/workshops" element={<TrainerWorkshopsPage />} />
            <Route path="/trainer/sessions" element={<TrainerSessionsPage />} />
            <Route path="/trainer/students" element={<TrainerStudentsPage />} />
            <Route path="/trainer/mark-attendance" element={<TrainerMarkAttendancePage />} />
            <Route path="/trainer/attendance-history" element={<TrainerAttendanceHistoryPage />} />
            <Route path="/trainer/notifications" element={<NotificationsPage />} />
            <Route path="/trainer/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Protected Coordinator Portal */}
        <Route element={<ProtectedCoordinatorRoute />}>
          <Route element={<CoordinatorLayout />}>
            <Route path="/coordinator/dashboard" element={<CoordinatorDashboardPage />} />
            <Route path="/coordinator/workshops" element={<CoordinatorWorkshopsPage />} />
            <Route path="/coordinator/sessions" element={<CoordinatorSessionsPage />} />
            <Route
              path="/coordinator/trainer-assignments"
              element={<CoordinatorTrainerAssignmentsPage />}
            />
            <Route path="/coordinator/students" element={<CoordinatorStudentsPage />} />
            <Route path="/coordinator/attendance-review" element={<CoordinatorAttendanceReviewPage />} />
            <Route
              path="/coordinator/attendance-verification"
              element={<CoordinatorAttendanceVerificationPage />}
            />
            <Route
              path="/coordinator/attendance-corrections"
              element={<CoordinatorAttendanceCorrectionsPage />}
            />
            <Route path="/coordinator/reports" element={<CoordinatorReportsPage />} />
            <Route path="/coordinator/notifications" element={<NotificationsPage />} />
            <Route path="/coordinator/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Protected Admin CRM */}
        <Route element={<ProtectedAdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="workshops" element={<AdminWorkshopsPage />} />
            <Route path="sessions" element={<AdminSessionsPage />} />
            <Route
              path="trainers"
              element={
                <AdminUsersDirectoryPage
                  key="Trainer"
                  roleFilter="Trainer"
                  title="Trainer Management"
                  subtitle="View, add, activate/deactivate trainers and assign them to workshops"
                />
              }
            />
            <Route
              path="coordinators"
              element={
                <AdminUsersDirectoryPage
                  key="Coordinator"
                  roleFilter="Coordinator"
                  title="Coordinator Management"
                  subtitle="View, add, activate/deactivate coordinators and assign them to workshops"
                />
              }
            />
            <Route path="registrations" element={<AdminRegistrationsPage />} />
            <Route path="attendance" element={<AdminAttendancePage />} />
            <Route path="certificates" element={<AdminCertificatesPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Fallback 404 */}
        <Route element={<PublicLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <ScrollToTop />
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
