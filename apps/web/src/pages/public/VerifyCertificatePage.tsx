import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { certificatesService } from '@/services/endpoints';
import { CertificateVerificationResult } from '@/types/api';
import { formatDate } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { StatusBadge } from '@/components/common/StatusBadge';

export function VerifyCertificatePage() {
  const { certificateId: paramId } = useParams<{ certificateId?: string }>();
  const navigate = useNavigate();

  const [inputId, setInputId] = useState(paramId || '');
  const [result, setResult] = useState<CertificateVerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedId, setSearchedId] = useState<string | null>(null);

  const runVerification = useCallback(async (id: string) => {
    const cleaned = id.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setSearchedId(cleaned.toUpperCase());
    try {
      const data = await certificatesService.verifyPublic(cleaned);
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to verify certificate right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paramId) {
      setInputId(paramId);
      void runVerification(paramId);
    } else {
      setResult(null);
      setSearchedId(null);
      setError(null);
    }
  }, [paramId, runVerification]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputId.trim();
    if (!cleaned) {
      setError('Please enter a Certificate ID to verify.');
      return;
    }
    if (cleaned.toUpperCase() === (paramId || '').toUpperCase()) {
      void runVerification(cleaned);
    } else {
      navigate(`/verify-certificate/${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Verify Certificate"
        description="Validate the authenticity of any Smart Workshop certificate using its Certificate ID."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Verify Certificate' }]}
      />

      <div className="card p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={inputId}
              onChange={(e) => setInputId(e.target.value)}
              placeholder="e.g. CERT-2026-AB12CD34"
              aria-label="Certificate ID"
              className="input-field pl-10 font-mono uppercase placeholder:font-sans placeholder:normal-case"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary px-6">
            <ShieldCheck className="h-4 w-4" />
            {loading ? 'Verifying...' : 'Verify'}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-500">
          For privacy protection, only public verification details are shown. Student email
          addresses and phone numbers are never exposed.
        </p>
      </div>

      <div className="mt-6">
        {loading && <PageLoader label="Checking certificate registry..." />}

        {!loading && error && (
          <div
            role="alert"
            className="card flex items-start gap-3 border-red-200 bg-red-50/50 p-6"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Verification Error</h2>
              <p className="mt-1 text-sm text-slate-600">{error}</p>
            </div>
          </div>
        )}

        {!loading && !error && result && result.status === 'Valid' && result.certificate && (
          <div className="card border-emerald-200 bg-emerald-50/30 p-6 sm:p-8">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Valid Certificate</h2>
                  <p className="text-sm text-emerald-700">
                    This certificate is authentic and currently valid.
                  </p>
                </div>
              </div>
              <StatusBadge status="Valid" />
            </div>

            <dl className="mt-6 divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white text-sm">
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Certificate ID</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {result.certificate.certificateId}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Participant Name</dt>
                <dd className="font-semibold text-slate-900">
                  {result.certificate.participantName}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Workshop</dt>
                <dd className="font-semibold text-slate-900">{result.certificate.workshopTitle}</dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Issue Date</dt>
                <dd className="font-medium text-slate-900">
                  {formatDate(result.certificate.issuedAt)}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge status="Valid" />
                </dd>
              </div>
            </dl>
          </div>
        )}

        {!loading && !error && result && result.status === 'Revoked' && result.certificate && (
          <div className="card border-red-200 bg-red-50/40 p-6 sm:p-8">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-700">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Revoked Certificate</h2>
                  <p className="text-sm text-red-700">
                    This certificate has been revoked and is no longer valid.
                  </p>
                </div>
              </div>
              <StatusBadge status="Revoked" />
            </div>

            <dl className="mt-6 divide-y divide-slate-200/80 rounded-xl border border-slate-200 bg-white text-sm">
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Certificate ID</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {result.certificate.certificateId}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Participant Name</dt>
                <dd className="font-semibold text-slate-900">
                  {result.certificate.participantName}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-slate-500">Workshop</dt>
                <dd className="font-semibold text-slate-900">{result.certificate.workshopTitle}</dd>
              </div>
              {result.certificate.revokedAt && (
                <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                  <dt className="text-slate-500">Revoked On</dt>
                  <dd className="font-medium text-red-700">
                    {formatDate(result.certificate.revokedAt)}
                  </dd>
                </div>
              )}
              {result.certificate.revokeReason && (
                <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                  <dt className="text-slate-500">Reason</dt>
                  <dd className="font-medium text-slate-900">{result.certificate.revokeReason}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {!loading && !error && result && result.status === 'Not found' && (
          <div className="card flex flex-col items-center p-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-cream text-teal-muted">
              <XCircle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-teal-deep">Certificate Not Found</h2>
            <p className="mt-1.5 max-w-md text-sm text-teal-dark">
              No issued certificate matched{' '}
              <span className="font-mono font-semibold text-teal-deep">{searchedId}</span>. Please
              double-check the ID and try again.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
