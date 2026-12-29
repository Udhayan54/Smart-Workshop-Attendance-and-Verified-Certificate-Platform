import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import { AdminLayout } from './components/AdminLayout';
import LoginPage from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkshopsPage } from './pages/WorkshopsPage';
import { SessionsPage } from './pages/SessionsPage';
import { RegistrationsPage } from './pages/RegistrationsPage';
import { AttendancePage } from './pages/AttendancePage';
import { CertificatesPage } from './pages/CertificatesPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersDirectoryPage } from './pages/UsersDirectoryPage';
import { ProfilePage } from './pages/ProfilePage';

const STAFF = ['Administrator', 'Coordinator'];
const guard = (roles, page) => <ProtectedRoute allowedRoles={roles}>{page}</ProtectedRoute>;
const users = (role, title) =>
  guard(['Administrator'],
    <UsersDirectoryPage key={role} roleFilter={role} title={title} subtitle={`${title} accounts`} />);

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
            <Route index element={<DashboardPage />} />
            <Route path="workshops" element={<WorkshopsPage />} />
            <Route path="sessions" element={<SessionsPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="registrations" element={guard(STAFF, <RegistrationsPage />)} />
            <Route path="certificates" element={guard(STAFF, <CertificatesPage />)} />
            <Route path="reports" element={guard(STAFF, <ReportsPage />)} />
            <Route path="trainers" element={users('Trainer', 'Trainers')} />
            <Route path="coordinators" element={users('Coordinator', 'Coordinators')} />
            <Route path="students" element={users('Student', 'Students')} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}