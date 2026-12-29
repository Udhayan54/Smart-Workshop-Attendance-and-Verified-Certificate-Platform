import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { LoginPage } from '@/pages/auth/LoginPage';
import { authService } from '@/services/endpoints';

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
      login: vi.fn(),
      logout: vi.fn(),
    },
  };
});

function renderLoginPage(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<div>Public Home</div>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/student/dashboard" element={<div>Student Portal Dashboard</div>} />
            <Route path="/trainer/dashboard" element={<div>Trainer Portal Dashboard</div>} />
            <Route path="/coordinator/dashboard" element={<div>Coordinator Portal Dashboard</div>} />
            <Route path="/admin/dashboard" element={<div>Admin CRM Dashboard</div>} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Five-Role Selection on LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(authService.me).mockRejectedValue(new Error('Unauthorized'));
  });

  it('renders only the 5 compact role buttons without Demo Accounts panel, copy buttons, or Use Demo Credentials button', () => {
    renderLoginPage();

    const roles = ['Student', 'Trainer', 'Coordinator', 'Administrator', 'Visitor'] as const;
    for (const role of roles) {
      expect(screen.getByRole('button', { name: new RegExp(`^${role}$`, 'i') })).toBeInTheDocument();
    }

    expect(screen.queryByText(/demo accounts/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/dev mode/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /use demo credentials/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
  });

  it('populates Email / Login ID and Password when clicking Student, Trainer, Coordinator, or Administrator', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    const emailInput = screen.getByLabelText(/email \/ login id/i) as HTMLInputElement;
    const passwordInput = screen.getByPlaceholderText(/enter your password/i) as HTMLInputElement;

    const cases = [
      { role: 'Student', email: 'alice@smartworkshop.local' },
      { role: 'Trainer', email: 'trainer@smartworkshop.local' },
      { role: 'Coordinator', email: 'coordinator@smartworkshop.local' },
      { role: 'Administrator', email: 'admin@smartworkshop.local' },
    ] as const;

    for (const c of cases) {
      const btn = screen.getByRole('button', { name: new RegExp(`^${c.role}$`, 'i') });
      await user.click(btn);
      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(emailInput.value).toBe(c.email);
      expect(passwordInput.value).toBe('DemoPass123!');
    }
  });

  it('submits Student login to /dashboard after clicking Student role', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockResolvedValueOnce({
      user: {
        id: 'stu-1',
        name: 'Alice Student',
        email: 'alice@smartworkshop.local',
        role: 'Student',
        phone: '',
        institution: '',
        department: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      csrfToken: 'csrf-token',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    renderLoginPage();

    await user.click(screen.getByRole('button', { name: /^Student$/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith('alice@smartworkshop.local', 'DemoPass123!');
    });
    expect(await screen.findByText('Student Portal Dashboard')).toBeInTheDocument();
  });

  it('routes Coordinator to /coordinator/dashboard and Administrator away from Student Portal', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockResolvedValueOnce({
      user: {
        id: 'coord-1',
        name: 'Ravi Coordinator',
        email: 'coordinator@smartworkshop.local',
        role: 'Coordinator',
        phone: '',
        institution: '',
        department: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      csrfToken: 'csrf-token',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    renderLoginPage();

    await user.click(screen.getByRole('button', { name: /^Coordinator$/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith(
        'coordinator@smartworkshop.local',
        'DemoPass123!'
      );
    });
    expect(await screen.findByText('Coordinator Portal Dashboard')).toBeInTheDocument();
    expect(screen.queryByText('Student Portal Dashboard')).not.toBeInTheDocument();
  });

  it('routes Trainer to /trainer/dashboard and Administrator to /admin/dashboard', async () => {
    const user = userEvent.setup();
    vi.mocked(authService.login).mockResolvedValueOnce({
      user: {
        id: 'tr-1',
        name: 'Maya Trainer',
        email: 'trainer@smartworkshop.local',
        role: 'Trainer',
        phone: '',
        institution: '',
        department: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      csrfToken: 'csrf-token',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    const { unmount } = renderLoginPage();
    await user.click(screen.getByRole('button', { name: /^Trainer$/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith(
        'trainer@smartworkshop.local',
        'DemoPass123!'
      );
    });
    expect(await screen.findByText('Trainer Portal Dashboard')).toBeInTheDocument();
    unmount();

    vi.mocked(authService.login).mockResolvedValueOnce({
      user: {
        id: 'adm-1',
        name: 'Platform Administrator',
        email: 'admin@smartworkshop.local',
        role: 'Administrator',
        phone: '',
        institution: '',
        department: '',
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      csrfToken: 'csrf-token',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });

    renderLoginPage();
    await user.click(screen.getByRole('button', { name: /^Administrator$/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith(
        'admin@smartworkshop.local',
        'DemoPass123!'
      );
    });
    expect(await screen.findByText('Admin CRM Dashboard')).toBeInTheDocument();
  });

  it('navigates Visitor directly to public Home page without populating credentials', async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole('button', { name: /^Visitor$/i }));
    expect(await screen.findByText('Public Home')).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();
  });
});
