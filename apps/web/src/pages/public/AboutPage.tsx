import { useEffect, useState } from 'react';
import { Award, CalendarCheck, ShieldCheck } from 'lucide-react';
import { supportService } from '@/services/endpoints';
import { CmsContent } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';

export function AboutPage() {
  const [content, setContent] = useState<CmsContent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supportService
      .getContent('about')
      .then(setContent)
      .catch(() => setContent(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={content?.title || 'About Smart Workshop Platform'}
        description="Register. Attend. Get Certified."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'About Us' }]}
      />

      {loading ? (
        <PageLoader label="Loading..." />
      ) : (
        <div className="space-y-6">
          <div className="card p-6 sm:p-8">
            <p className="whitespace-pre-line text-sm leading-relaxed text-teal-dark sm:text-base">
              {content?.body ||
                'Smart Workshop Attendance and Verified Certificate Platform streamlines workshop discovery, seat reservation, QR-based attendance tracking, and verifiable digital certificate issuance in one trustworthy platform.'}
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div className="card p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
                <CalendarCheck className="h-5 w-5 text-accent" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-teal-deep">Verified Attendance</h2>
              <p className="mt-1.5 text-sm text-teal-dark">
                QR check-ins and finalized session logs ensure every attendance record is accurate
                and auditable.
              </p>
            </div>
            <div className="card p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
                <Award className="h-5 w-5 text-accent" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-teal-deep">Approved Credentials</h2>
              <p className="mt-1.5 text-sm text-teal-dark">
                Certificates are generated only after meeting eligibility requirements and receiving
                Administrator approval.
              </p>
            </div>
            <div className="card p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
                <ShieldCheck className="h-5 w-5 text-accent" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-teal-deep">Instant Validation</h2>
              <p className="mt-1.5 text-sm text-teal-dark">
                Public certificate verification confirms Valid or Revoked status while keeping
                personal contact details private.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
