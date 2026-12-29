import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Check, Copy, Download, ExternalLink, ShieldAlert } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { certificatesService } from '@/services/endpoints';
import { Certificate } from '@/types/api';
import { formatDate } from '@/utils/format';
import { StatusBadge } from '@/components/common/StatusBadge';

export function CertificateCard({ certificate }: { certificate: Certificate }) {
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const canDownload = certificate.status === 'Issued' && Boolean(certificate.pdfFile);
  const verifyPath = `/verify-certificate/${certificate.certificateId}`;
  const verifyUrl = `${window.location.origin}${verifyPath}`;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await certificatesService.downloadPdf(certificate.id, `${certificate.certificateId}.pdf`);
      toast.success('Certificate download started.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to download certificate PDF.'));
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      setCopied(true);
      toast.success('Verification link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link. Please copy it from the verification page.');
    }
  };

  return (
    <article className="card flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div
          className={
            certificate.status === 'Issued'
              ? 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal-deep'
              : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cream-light text-teal-muted'
          }
        >
          {certificate.status === 'Revoked' ? (
            <ShieldAlert className="h-5 w-5 text-red-600" />
          ) : (
            <Award className="h-5 w-5 text-accent" />
          )}
        </div>
        <StatusBadge status={certificate.status} />
      </div>

      <h3 className="mt-4 text-lg font-semibold leading-snug text-slate-900">
        {certificate.workshopTitleSnapshot}
      </h3>
      <p className="mt-1 font-mono text-xs font-medium text-slate-500">
        ID: {certificate.certificateId}
      </p>

      <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Recipient</dt>
          <dd className="font-medium text-slate-900">{certificate.studentNameSnapshot}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Attendance</dt>
          <dd className="font-medium tabular-nums text-slate-900">
            {certificate.attendancePercentageSnapshot}%
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Issued On</dt>
          <dd className="font-medium text-slate-900">
            {certificate.issuedAt ? formatDate(certificate.issuedAt) : 'Pending approval'}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-slate-500">Public Name</dt>
          <dd className="font-medium text-slate-700">
            {certificate.consentToDisplayName ? 'Full name shown' : 'Masked for privacy'}
          </dd>
        </div>
      </dl>

      {certificate.status === 'Revoked' && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <p className="font-semibold">This certificate has been revoked.</p>
          {certificate.revokeReason && <p className="mt-0.5">Reason: {certificate.revokeReason}</p>}
          {certificate.revokedAt && (
            <p className="mt-0.5 text-red-600/90">Revoked on {formatDate(certificate.revokedAt)}</p>
          )}
        </div>
      )}

      {certificate.status === 'PendingApproval' && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Submitted and awaiting Administrator approval before download is enabled.
        </p>
      )}

      {certificate.status === 'Failed' && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          PDF generation encountered an issue. An Administrator can retry generation while keeping
          the same certificate ID.
        </p>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!canDownload || downloading}
          className="btn-primary flex-1"
        >
          <Download className="h-4 w-4" />
          {downloading ? 'Downloading...' : 'Download PDF'}
        </button>
        {certificate.status === 'Issued' && (
          <>
            <button
              type="button"
              onClick={handleCopyLink}
              className="btn-secondary px-3"
              title="Copy verification URL"
              aria-label="Copy verification URL"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
            <Link
              to={verifyPath}
              className="btn-secondary px-3"
              title="Open public verification page"
              aria-label="Open public verification page"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
          </>
        )}
      </div>
    </article>
  );
}
