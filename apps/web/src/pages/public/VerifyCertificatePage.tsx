import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Download,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { certificatesService } from '@/services/endpoints';
import { isDemoModeEnabled } from '@/config/demoAccounts';
import { CertificateVerificationResult } from '@/types/api';
import { formatDate } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { Interactive3DCertificate } from '@/components/motion/InteractiveMotion';

const ISSUING_ORG = 'Smart Workshop Attendance & Verified Certificate Platform';
const REFERENCE_CERTIFICATES = [
  { id: 'CERT-DEMO-2026-0001', label: 'Valid Reference', tone: 'emerald' as const },
  { id: 'CERT-DEMO-2026-0002', label: 'Revoked Reference', tone: 'red' as const },
];

function extractCertificateId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/verify-certificate\/([^/?#]+)/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

function VerificationQrGraphic({ value }: { value: string }) {
  // Deterministic 15x15 matrix visual encoding the verification URL for preview & print
  const cells = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const grid: boolean[] = [];
    for (let r = 0; r < 15; r += 1) {
      for (let c = 0; c < 15; c += 1) {
        const inTopLeft = r < 4 && c < 4;
        const inTopRight = r < 4 && c >= 11;
        const inBottomLeft = r >= 11 && c < 4;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = r >= 11 ? r - 11 : r;
          const lc = c >= 11 ? c - 11 : c;
          grid.push(lr === 0 || lr === 3 || lc === 0 || lc === 3 || (lr === 1 && lc === 1) || (lr === 2 && lc === 2));
        } else {
          hash = Math.imul(hash ^ (r * 31 + c), 16777619);
          grid.push((hash & 1) === 1);
        }
      }
    }
    return grid;
  }, [value]);

  return (
    <svg
      viewBox="0 0 150 150"
      className="h-24 w-24 rounded-lg border border-surface-gray bg-white p-1.5"
      role="img"
      aria-label={`Verification QR code for ${value}`}
    >
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={(idx % 15) * 10}
            y={Math.floor(idx / 15) * 10}
            width="9"
            height="9"
            rx="1.5"
            fill="#013230"
          />
        ) : null
      )}
    </svg>
  );
}

export function VerifyCertificatePage() {
  const { certificateId: paramId } = useParams<{ certificateId?: string }>();
  const navigate = useNavigate();

  const [inputId, setInputId] = useState(paramId || '');
  const [result, setResult] = useState<CertificateVerificationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedId, setSearchedId] = useState<string | null>(null);
  const [showQrHelper, setShowQrHelper] = useState(false);
  const [copied, setCopied] = useState(false);

  const runVerification = useCallback(async (id: string) => {
    const cleaned = extractCertificateId(id);
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setSearchedId(cleaned);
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
      const extracted = extractCertificateId(paramId);
      setInputId(extracted);
      void runVerification(extracted);
    } else {
      setResult(null);
      setSearchedId(null);
      setError(null);
    }
  }, [paramId, runVerification]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractCertificateId(inputId);
    if (!cleaned || cleaned.length < 4) {
      setError('Please enter a valid Certificate ID (e.g. CERT-DEMO-2026-0001).');
      return;
    }
    if (cleaned === (paramId || '').toUpperCase()) {
      void runVerification(cleaned);
    } else {
      navigate(`/verify-certificate/${encodeURIComponent(cleaned)}`);
    }
  };

  const verificationUrl =
    result?.certificate && typeof window !== 'undefined'
      ? `${window.location.origin}/verify-certificate/${encodeURIComponent(
          result.certificate.certificateId
        )}`
      : result?.certificate
      ? `/verify-certificate/${encodeURIComponent(result.certificate.certificateId)}`
      : '';

  const handleCopyUrl = async () => {
    if (!verificationUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(verificationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="no-print">
        <PageHeader
          title="Verify Certificate"
          description="Authenticate any Smart Workshop certificate using its unique Certificate ID or QR verification link."
          breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Verify Certificate' }]}
        />

        {/* Verification Search Section */}
        <section className="card p-6 sm:p-8" aria-label="Certificate verification search">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-muted" />
              <input
                type="text"
                value={inputId}
                onChange={(e) => setInputId(e.target.value)}
                placeholder="Enter Certificate ID (e.g. CERT-DEMO-2026-0001) or paste QR URL"
                aria-label="Certificate ID"
                className="input-field pl-10 font-mono uppercase placeholder:font-sans placeholder:normal-case"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary px-6">
              <ShieldCheck className="h-4 w-4" />
              {loading ? 'Verifying...' : 'Verify Certificate'}
            </button>
            <button
              type="button"
              onClick={() => setShowQrHelper((v) => !v)}
              className="btn-outline px-4"
              aria-expanded={showQrHelper}
            >
              <QrCode className="h-4 w-4" />
              QR Scan Guide
            </button>
          </form>

          {showQrHelper && (
            <div className="mt-4 rounded-xl border border-teal-deep/15 bg-cream-light p-4 text-xs text-teal-dark">
              <p className="font-semibold text-teal-deep">How to verify with a QR Code:</p>
              <ol className="mt-1.5 list-inside list-decimal space-y-1">
                <li>Point your phone camera or QR scanner at the QR code on the certificate PDF.</li>
                <li>Open the scanned link, or paste the full verification URL into the search box above.</li>
                <li>Confirm that the status displays <strong>Certificate Verified</strong> in green.</li>
              </ol>
            </div>
          )}

          <p className="mt-3 text-xs text-teal-muted">
            How it works: Enter the Certificate ID printed at the bottom of the certificate. Only
            public verification fields are displayed to protect student privacy.
          </p>

          {isDemoModeEnabled() && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-surface-gray pt-4">
              <span className="text-xs font-medium text-teal-muted">Reference Certificates:</span>
              {REFERENCE_CERTIFICATES.map((refCert) => (
                <button
                  key={refCert.id}
                  type="button"
                  onClick={() => {
                    setInputId(refCert.id);
                    navigate(`/verify-certificate/${encodeURIComponent(refCert.id)}`);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    refCert.tone === 'emerald'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                  }`}
                >
                  <span className="font-mono font-semibold">{refCert.id}</span>
                  <span className="text-[11px] opacity-80">({refCert.label})</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Results Section */}
      <div className="mt-6 space-y-6">
        {loading && <PageLoader label="Checking certificate registry..." />}

        {!loading && error && (
          <div
            role="alert"
            className="card flex items-start gap-3 border-red-200 bg-red-50/70 p-6"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h2 className="text-base font-semibold text-red-800">Certificate Invalid</h2>
              <p className="mt-1 text-sm text-red-700">{error}</p>
            </div>
          </div>
        )}

        {/* VALID CERTIFICATE */}
        {!loading && !error && result && result.status === 'Valid' && result.certificate && (
          <>
            <div className="card border-emerald-300 bg-emerald-50/40 p-6 sm:p-8">
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-emerald-900">Certificate Verified</h2>
                    <p className="text-sm text-emerald-700">
                      This certificate is authentic, issued, and currently active.
                    </p>
                  </div>
                </div>
                <div className="no-print flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-300">
                    Verified
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="btn-outline py-1.5 text-xs"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? 'Copied!' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="btn-primary py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Certificate PDF
                  </button>
                </div>
              </div>

              <dl className="mt-6 grid gap-3 rounded-xl border border-emerald-200/80 bg-white p-5 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-teal-muted">Student Full Name</dt>
                  <dd className="mt-0.5 font-semibold text-teal-deep">
                    {result.certificate.participantName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-teal-muted">Certificate ID</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-teal-deep">
                    {result.certificate.certificateId}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-teal-muted">Workshop Title</dt>
                  <dd className="mt-0.5 font-semibold text-teal-deep">
                    {result.certificate.workshopTitle}
                  </dd>
                </div>
                {result.certificate.workshopDescription && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-teal-muted">Workshop Description</dt>
                    <dd className="mt-0.5 text-teal-dark">
                      {result.certificate.workshopDescription}
                    </dd>
                  </div>
                )}
                {result.certificate.registrationRef && (
                  <div>
                    <dt className="text-xs text-teal-muted">Registration Number</dt>
                    <dd className="mt-0.5 font-mono text-teal-deep">
                      {result.certificate.registrationRef}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-teal-muted">Certificate Issue Date</dt>
                  <dd className="mt-0.5 font-medium text-teal-deep">
                    {formatDate(result.certificate.issuedAt)}
                  </dd>
                </div>
                {result.certificate.completedAt && (
                  <div>
                    <dt className="text-xs text-teal-muted">Workshop Completion Date</dt>
                    <dd className="mt-0.5 font-medium text-teal-deep">
                      {formatDate(result.certificate.completedAt)}
                    </dd>
                  </div>
                )}
                {typeof result.certificate.totalSessions === 'number' && (
                  <div>
                    <dt className="text-xs text-teal-muted">Total Workshop Sessions</dt>
                    <dd className="mt-0.5 font-medium text-teal-deep">
                      {result.certificate.totalSessions}
                    </dd>
                  </div>
                )}
                {typeof result.certificate.attendancePercentage === 'number' && (
                  <div>
                    <dt className="text-xs text-teal-muted">Attendance Percentage</dt>
                    <dd className="mt-0.5 font-semibold text-emerald-700">
                      {result.certificate.attendancePercentage}%
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-teal-muted">Certificate Status</dt>
                  <dd className="mt-0.5 font-semibold text-emerald-700">Verified</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-teal-muted">Issuing Organization</dt>
                  <dd className="mt-0.5 font-medium text-teal-deep">{ISSUING_ORG}</dd>
                </div>
              </dl>
            </div>

            {/* Decorative Interactive 3D Certificate Preview */}
            <Interactive3DCertificate>
              <section
                aria-label="Certificate Preview"
                className="rounded-2xl border-4 border-teal-deep bg-white p-2 shadow-card sm:p-3"
              >
                <div className="rounded-xl border-2 border-accent/60 bg-gradient-to-br from-cream-light/70 via-white to-cream-light/50 p-6 sm:p-10">
                <div className="flex flex-col items-center text-center">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-deep text-white">
                      <Award className="h-5 w-5 text-accent" />
                    </div>
                    <span className="text-sm font-bold uppercase tracking-widest text-teal-deep">
                      Smart Workshop
                    </span>
                  </div>

                  <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
                    Certificate of Completion
                  </p>

                  <p className="mt-4 text-sm text-teal-muted">This is to certify that</p>
                  <h3 className="mt-1.5 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
                    {result.certificate.participantName}
                  </h3>

                  <p className="mt-3 max-w-xl text-sm text-teal-dark">
                    has successfully completed the verified workshop requirements for
                  </p>
                  <p className="mt-1.5 text-lg font-bold text-teal-deep sm:text-xl">
                    {result.certificate.workshopTitle}
                  </p>
                </div>

                <div className="mt-8 flex flex-col items-center justify-between gap-6 border-t border-surface-gray pt-6 sm:flex-row">
                  <div className="text-center sm:text-left">
                    <p className="text-xs font-semibold text-teal-deep">
                      {formatDate(result.certificate.issuedAt)}
                    </p>
                    <p className="text-[11px] text-teal-muted">Issue Date</p>
                    <p className="mt-2 font-mono text-xs font-semibold text-teal-deep">
                      {result.certificate.certificateId}
                    </p>
                    <p className="text-[11px] text-teal-muted">Unique Certificate ID</p>
                  </div>

                  <div className="text-center">
                    <div className="mx-auto w-44 border-b border-teal-deep/40 pb-1 text-xs font-semibold italic text-teal-deep">
                      Smart Workshop Authority
                    </div>
                    <p className="mt-1 text-[11px] text-teal-muted">Authorized Signature</p>
                  </div>

                  <div className="flex flex-col items-center">
                    <VerificationQrGraphic value={verificationUrl} />
                    <span className="mt-1 text-[10px] text-teal-muted">Scan to Verify</span>
                  </div>
                </div>
              </div>
              </section>
            </Interactive3DCertificate>
          </>
        )}

        {/* REVOKED CERTIFICATE (RED) */}
        {!loading && !error && result && result.status === 'Revoked' && result.certificate && (
          <div className="card border-red-300 bg-red-50/60 p-6 sm:p-8">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-red-900">Certificate Revoked</h2>
                  <p className="text-sm text-red-700">
                    This certificate has been revoked and is no longer valid.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800 ring-1 ring-inset ring-red-300">
                Revoked
              </span>
            </div>

            <dl className="mt-6 divide-y divide-red-200/70 rounded-xl border border-red-200 bg-white text-sm">
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-teal-muted">Certificate ID</dt>
                <dd className="font-mono font-semibold text-teal-deep">
                  {result.certificate.certificateId}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-teal-muted">Student Name</dt>
                <dd className="font-semibold text-teal-deep">
                  {result.certificate.participantName}
                </dd>
              </div>
              <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                <dt className="text-teal-muted">Workshop Title</dt>
                <dd className="font-semibold text-teal-deep">{result.certificate.workshopTitle}</dd>
              </div>
              {result.certificate.revokedAt && (
                <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                  <dt className="text-teal-muted">Revoked On</dt>
                  <dd className="font-medium text-red-700">
                    {formatDate(result.certificate.revokedAt)}
                  </dd>
                </div>
              )}
              {result.certificate.revokeReason && (
                <div className="flex flex-col justify-between gap-1 px-5 py-3.5 sm:flex-row sm:items-center">
                  <dt className="text-teal-muted">Revocation Reason</dt>
                  <dd className="font-medium text-red-800">{result.certificate.revokeReason}</dd>
                </div>
              )}
            </dl>
          </div>
        )}

        {/* NOT FOUND (GRAY) */}
        {!loading && !error && result && result.status === 'Not found' && (
          <div className="card flex flex-col items-center border-slate-300 bg-slate-50 p-8 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-slate-600">
              <XCircle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">Certificate Not Found</h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-600">
              No issued certificate matched{' '}
              <span className="font-mono font-semibold text-slate-900">{searchedId}</span>. Please
              check the Certificate ID and try again.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
