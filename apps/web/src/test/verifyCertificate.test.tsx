import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { VerifyCertificatePage } from '@/pages/public/VerifyCertificatePage';

vi.mock('@/services/endpoints', () => ({
  certificatesService: {
    verifyPublic: vi.fn(),
  },
}));

import { certificatesService } from '@/services/endpoints';

function renderVerify(initialPath = '/verify-certificate') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider>
        <Routes>
          <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
          <Route path="/verify-certificate/:certificateId" element={<VerifyCertificatePage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Public VerifyCertificatePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays verified certificate details, preview, QR code, and download button for a valid ID', async () => {
    vi.mocked(certificatesService.verifyPublic).mockResolvedValue({
      status: 'Valid',
      certificate: {
        certificateId: 'CERT-DEMO-2026-0001',
        participantName: 'Alice Student',
        workshopTitle: 'Fullstack TypeScript Bootcamp',
        issuedAt: '2026-12-20T10:00:00.000Z',
      },
    });

    renderVerify('/verify-certificate/CERT-DEMO-2026-0001');

    expect(await screen.findByText('Certificate Verified')).toBeInTheDocument();
    expect(screen.getByText('Certificate of Completion')).toBeInTheDocument();
    expect(screen.getAllByText('Alice Student').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Fullstack TypeScript Bootcamp').length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText('Smart Workshop Attendance & Verified Certificate Platform')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download certificate pdf/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /verification qr code/i })).toBeInTheDocument();
  });

  it('displays Revoked status and blocks Certificate of Completion preview', async () => {
    vi.mocked(certificatesService.verifyPublic).mockResolvedValue({
      status: 'Revoked',
      certificate: {
        certificateId: 'CERT-REV-001',
        participantName: 'Bob Student',
        workshopTitle: 'API Security Lab',
        issuedAt: '2026-12-10T10:00:00.000Z',
        revokedAt: '2026-12-22T10:00:00.000Z',
        revokeReason: 'Attendance audit mismatch',
      },
    });

    renderVerify('/verify-certificate/CERT-REV-001');

    expect(await screen.findByText('Certificate Revoked')).toBeInTheDocument();
    expect(screen.getByText('Attendance audit mismatch')).toBeInTheDocument();
    expect(screen.queryByText('Certificate of Completion')).not.toBeInTheDocument();
  });

  it('displays Certificate Not Found for nonexistent IDs', async () => {
    vi.mocked(certificatesService.verifyPublic).mockResolvedValue({
      status: 'Not found',
      certificate: null,
    });

    renderVerify('/verify-certificate/CERT-UNKNOWN-999');

    expect(await screen.findByText('Certificate Not Found')).toBeInTheDocument();
    expect(screen.getByText('CERT-UNKNOWN-999')).toBeInTheDocument();
  });

  it('validates invalid/short Certificate IDs before calling backend', async () => {
    const user = userEvent.setup();
    renderVerify('/verify-certificate');

    await user.type(screen.getByLabelText(/certificate id/i), 'AB');
    await user.click(screen.getByRole('button', { name: /verify certificate/i }));

    expect(await screen.findByText(/please enter a valid certificate id/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(certificatesService.verifyPublic).not.toHaveBeenCalled();
    });
  });

  it('allows clicking a Reference Certificate button to verify via backend', async () => {
    const user = userEvent.setup();
    vi.mocked(certificatesService.verifyPublic).mockResolvedValue({
      status: 'Valid',
      certificate: {
        certificateId: 'CERT-DEMO-2026-0001',
        participantName: 'Alice Student',
        workshopTitle: 'Fullstack TypeScript Bootcamp',
        issuedAt: '2026-12-20T10:00:00.000Z',
      },
    });

    renderVerify('/verify-certificate');

    await user.click(screen.getByRole('button', { name: /CERT-DEMO-2026-0001/i }));

    expect(await screen.findByText('Certificate Verified')).toBeInTheDocument();
    expect(certificatesService.verifyPublic).toHaveBeenCalledWith('CERT-DEMO-2026-0001');
  });
});
