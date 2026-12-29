import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, ShieldCheck } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { certificatesService } from '@/services/endpoints';
import { Certificate, CertificateStatus } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { CertificateCard } from '@/components/student/CertificateCard';

type CertTab = 'All' | CertificateStatus;

const TAB_LABELS: Record<CertTab, string> = {
  All: 'All',
  Issued: 'Approved',
  PendingApproval: 'Awaiting Approval',
  Revoked: 'Revoked',
  Failed: 'Pending Retry',
};

export function MyCertificatesPage() {
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<CertTab>('All');

  const loadCertificates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await certificatesService.listMy();
      setCertificates(list);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load your certificates.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCertificates();
  }, [loadCertificates]);

  const filtered = useMemo(
    () =>
      activeTab === 'All'
        ? certificates
        : certificates.filter((c) => c.status === activeTab),
    [certificates, activeTab]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Certificates"
        description="Download approved PDF certificates and share tamper-evident verification links."
        actions={
          <Link to="/verify-certificate" className="btn-secondary">
            <ShieldCheck className="h-4 w-4" />
            Verify a Certificate
          </Link>
        }
      />

      {certificates.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Certificate status filter">
          {(['All', 'Issued', 'PendingApproval', 'Revoked', 'Failed'] as CertTab[]).map((tab) => {
            const count =
              tab === 'All'
                ? certificates.length
                : certificates.filter((c) => c.status === tab).length;
            if (tab !== 'All' && count === 0) return null;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? 'bg-teal-deep text-white'
                    : 'bg-white text-teal-dark ring-1 ring-surface-gray hover:bg-cream-light'
                }`}
              >
                {TAB_LABELS[tab]} ({count})
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading your certificates..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCertificates} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Award className="h-6 w-6" />}
          title="No certificates yet"
          description="Once you complete a workshop with the required attendance and an Administrator approves your certificate, it will appear here for download."
          action={
            <Link to="/attendance" className="btn-secondary">
              Check Attendance &amp; Eligibility
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {filtered.map((cert) => (
            <CertificateCard key={cert.id} certificate={cert} />
          ))}
        </div>
      )}
    </div>
  );
}
