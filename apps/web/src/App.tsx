import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { PublicLayout } from '@/layouts/PublicLayout';
import { StudentLayout } from '@/layouts/StudentLayout';
import { TrainerLayout } from '@/layouts/TrainerLayout';
import { CoordinatorLayout } from '@/layouts/CoordinatorLayout';
import {
  GuestRoute,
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

import { DashboardPage } from '@/pages/student/DashboardPage';
import { MyRegistrationsPage } from '@/pages/student/MyRegistrationsPage';
import { AttendancePage } from '@/pages/student/AttendancePage';
import { MyCertificatesPage } from '@/pages/student/MyCertificatesPage';
import { NotificationsPage } from '@/pages/student/NotificationsPage';
import { SupportPage } from '@/pages/student/SupportPage';
import { ProfilePage } from '@/pages/student/ProfilePage';

import { TrainerDashboardPage } from '@/pages/trainer/TrainerDashboardPage';
import { TrainerWorkshopsPage } from '@/pages/trainer/TrainerWorkshopsPage';
import { TrainerSessionsPage } from '@/pages/trainer/TrainerSessionsPage';
import { TrainerStudentsPage } from '@/pages/trainer/TrainerStudentsPage';
import { TrainerMarkAttendancePage } from '@/pages/trainer/TrainerMarkAttendancePage';
import { TrainerAttendanceHistoryPage } from '@/pages/trainer/TrainerAttendanceHistoryPage';

import { CoordinatorDashboardPage } from '@/pages/coordinator/CoordinatorDashboardPage';
import { CoordinatorWorkshopsPage } from '@/pages/coordinator/CoordinatorWorkshopsPage';
import { CoordinatorSessionsPage } from '@/pages/coordinator/CoordinatorSessionsPage';
import { CoordinatorTrainerAssignmentsPage } from '@/pages/coordinator/CoordinatorTrainerAssignmentsPage';
import { CoordinatorStudentsPage } from '@/pages/coordinator/CoordinatorStudentsPage';
import { CoordinatorAttendanceReviewPage } from '@/pages/coordinator/CoordinatorAttendanceReviewPage';
import { CoordinatorAttendanceVerificationPage } from '@/pages/coordinator/CoordinatorAttendanceVerificationPage';
import { CoordinatorAttendanceCorrectionsPage } from '@/pages/coordinator/CoordinatorAttendanceCorrectionsPage';
import { CoordinatorReportsPage } from '@/pages/coordinator/CoordinatorReportsPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function AppRoutes() {
  return (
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

        {/* Guest-only Auth Routes */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        {/* Password reset stays accessible even if an old cookie exists */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Protected Student Portal */}
      <Route element={<ProtectedStudentRoute />}>
        <Route element={<StudentLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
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

      {/* Fallback 404 */}
      <Route element={<PublicLayout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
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
