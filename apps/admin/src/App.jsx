import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AttendancePage } from './pages/AttendancePage';
import { CertificatesPage } from './pages/CertificatesPage';
import { ContactMessagesPage } from './pages/ContactMessagesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ReportsPage } from './pages/ReportsPage';
import { SessionsPage } from './pages/SessionsPage';
import { UsersDirectoryPage } from './pages/UsersDirectoryPage';
import { WorkshopsPage } from './pages/WorkshopsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/admin/dashboard" replace />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="workshops" element={<WorkshopsPage />} />
            <Route path="sessions" element={<SessionsPage />} />
            <Route
              path="trainers"
              element={
                <UsersDirectoryPage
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
                <UsersDirectoryPage
                  key="Coordinator"
                  roleFilter="Coordinator"
                  title="Coordinator Management"
                  subtitle="View, add, activate/deactivate coordinators and assign them to workshops"
                />
              }
            />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="certificates" element={<CertificatesPage />} />
            <Route path="contact-messages" element={<ContactMessagesPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}