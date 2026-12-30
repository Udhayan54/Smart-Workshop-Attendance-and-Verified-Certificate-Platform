import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedStudentRoute } from '@/routes/ProtectedRoute';
import { Modal } from '@/components/common/Modal';
import { FormField } from '@/components/forms/FormField';
import { Navbar } from '@/components/layout/Navbar';
import { SignupPage } from '@/pages/auth/SignupPage';
import { VerifyCertificatePage } from '@/pages/public/VerifyCertificatePage';
import { authService, certificatesService } from '@/services/endpoints';

vi.mock('@/services/endpoints', async () => {
  const actual = await vi.importActual<typeof import('@/services/endpoints')>(
    '@/services/endpoints'
  );
  return {
    ...actual,
    authService: {
      ...actual.authService,
      me: vi.fn(),
      refreshCsrf: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
    },
    certificatesService: {
      ...actual.certificatesService,
      verifyPublic: vi.fn(),
    },
  };
});

describe('Member 2 frontend security & core UI flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockRejectedValue(new Error('Unauthorized'));
  });

  it('SignupPage never exposes a role selector and validates mismatched passwords', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/signup']}>
        <ToastProvider>
          <AuthProvider>
            <SignupPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.queryByLabelText(/role/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /administrator/i })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/full name/i), 'Alice Student');
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Password123');
    await user.type(screen.getByLabelText(/confirm password/i), 'Mismatch123');
    await user.click(screen.getByRole('button', { name: /create student account/i }));

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('ProtectedStudentRoute redirects visitors to login', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<div>Login Screen</div>} />
              <Route element={<ProtectedStudentRoute />}>
                <Route path="/dashboard" element={<div>Student Dashboard</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Student Dashboard')).not.toBeInTheDocument();
  });

  it('ProtectedStudentRoute blocks staff roles from Student Portal', async () => {
    vi.mocked(authService.me).mockResolvedValue({
      id: 'admin-1',
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'Administrator',
      phone: '',
      institution: '',
      department: '',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    vi.mocked(authService.refreshCsrf).mockResolvedValue('csrf-123');

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route element={<ProtectedStudentRoute />}>
                <Route path="/dashboard" element={<div>Student Dashboard</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Student Portal Only')).toBeInTheDocument();
    expect(screen.queryByText('Student Dashboard')).not.toBeInTheDocument();
  });

  it('VerifyCertificatePage displays Valid, Revoked, and Not found states properly', async () => {
    vi.mocked(certificatesService.verifyPublic).mockResolvedValueOnce({
      status: 'Valid',
      certificate: {
        certificateId: 'CERT-2026-AABBCCDD',
        participantName: 'A**** O**',
        workshopTitle: 'Cloud Workshop',
        issuedAt: '2026-10-01T00:00:00.000Z',
      },
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/verify-certificate/CERT-2026-AABBCCDD']}>
        <Routes>
          <Route path="/verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Certificate Verified')).toBeInTheDocument();
    });
    expect(screen.getAllByText('A**** O**').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Cloud Workshop').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
    unmount();

    vi.mocked(certificatesService.verifyPublic).mockResolvedValueOnce({
      status: 'Revoked',
      certificate: {
        certificateId: 'CERT-2026-REVOKED1',
        participantName: 'Bob Two',
        workshopTitle: 'Security Workshop',
        issuedAt: '2026-10-01T00:00:00.000Z',
        revokedAt: '2026-10-05T00:00:00.000Z',
        revokeReason: 'Issued in error',
      },
    });

    const r2 = render(
      <MemoryRouter initialEntries={['/verify-certificate/CERT-2026-REVOKED1']}>
        <Routes>
          <Route path="/verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Certificate Revoked')).toBeInTheDocument();
    expect(screen.getByText('Issued in error')).toBeInTheDocument();
    r2.unmount();

    vi.mocked(certificatesService.verifyPublic).mockResolvedValueOnce({
      status: 'Not found',
      certificate: null,
    });

    render(
      <MemoryRouter initialEntries={['/verify-certificate/CERT-MISSING']}>
        <Routes>
          <Route path="/verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Certificate Not Found')).toBeInTheDocument();
  });

  it('FormField links error message via aria-invalid and aria-describedby', () => {
    render(
      <FormField id="email" label="Email" error="Invalid email">
        <input id="email" type="email" />
      </FormField>
    );

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'email-error');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'email-error');
  });

  it('Modal links title via aria-labelledby and closes on Escape key', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <Modal open={true} onClose={onClose} title="Confirm Action" description="Details here">
        <button type="button">Primary</button>
      </Modal>
    );

    const dialog = screen.getByRole('dialog');
    const heading = screen.getByRole('heading', { name: 'Confirm Action' });
    expect(dialog).toHaveAttribute('aria-labelledby', heading.id);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Navbar shows Login (/login) and Register (/signup) on desktop and mobile menu', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <Navbar />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const loginLinks = screen.getAllByRole('link', { name: /^Login$/i });
    const registerLinks = screen.getAllByRole('link', { name: /^Register$/i });
    expect(loginLinks[0]).toHaveAttribute('href', '/login');
    expect(registerLinks[0]).toHaveAttribute('href', '/signup');
    expect(screen.queryByRole('link', { name: /student login/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /get started/i })).not.toBeInTheDocument();

    // Open mobile menu and verify Login + Register links appear there too
    await user.click(screen.getByRole('button', { name: /toggle navigation menu/i }));
    expect(screen.getAllByRole('link', { name: /^Login$/i })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Register$/i })).toHaveLength(2);
  });
});
