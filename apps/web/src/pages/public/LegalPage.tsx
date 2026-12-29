import { useEffect, useState } from 'react';
import { supportService } from '@/services/endpoints';
import { CmsContent } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';

interface LegalPageProps {
  cmsKey: 'privacy' | 'terms';
  defaultTitle: string;
  sections: Array<{ heading: string; body: string }>;
}

export function LegalPage({ cmsKey, defaultTitle, sections }: LegalPageProps) {
  const [content, setContent] = useState<CmsContent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supportService
      .getContent(cmsKey)
      .then(setContent)
      .catch(() => setContent(null))
      .finally(() => setLoading(false));
  }, [cmsKey]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={content?.title || defaultTitle}
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: content?.title || defaultTitle }]}
      />

      {loading ? (
        <PageLoader label="Loading document..." />
      ) : content ? (
        <div className="card p-6 sm:p-8">
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-base">
            {content.body}
          </p>
        </div>
      ) : (
        <div className="card space-y-6 p-6 sm:p-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-semibold text-slate-900">{section.heading}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{section.body}</p>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export const PRIVACY_SECTIONS = [
  {
    heading: 'Information We Collect',
    body: 'We collect the account details you provide during registration (name, email, phone, institution, and department), workshop registration records, attendance records, certificates issued, and support messages.',
  },
  {
    heading: 'Authentication & Security',
    body: 'Passwords are stored exclusively as salted cryptographic hashes. Sessions use secure HTTP-only cookies and CSRF protection. We never store passwords or session secrets in browser localStorage.',
  },
  {
    heading: 'Public Certificate Verification',
    body: 'Public certificate verification displays only the Certificate ID, workshop title, issue date, verification status, and participant name (masked by default unless you provide consent during registration). Email addresses and phone numbers are never publicly displayed.',
  },
  {
    heading: 'Private Meeting Links',
    body: 'Online meeting links are restricted to confirmed participants of active workshops and are hidden from visitors and cancelled registrations.',
  },
];

export const TERMS_SECTIONS = [
  {
    heading: 'Account Usage',
    body: 'Public registrations create Student accounts only. You are responsible for keeping your login credentials confidential and ensuring your profile information is accurate.',
  },
  {
    heading: 'Workshop Registrations & Cancellations',
    body: 'Seats are allocated strictly based on real-time backend capacity. Duplicate active registrations for the same workshop are not permitted. Cancellations may be performed within the allowed cancellation cutoff and preserve your registration history as Cancelled.',
  },
  {
    heading: 'Attendance & Certificates',
    body: 'Attendance is recorded by authorized staff via QR check-in or manual marking and finalized at the end of each session. Certificates are issued only after meeting eligibility requirements and receiving Administrator approval. Revoked certificates are no longer valid or downloadable.',
  },
  {
    heading: 'Acceptable Use',
    body: 'Attempting to share or forge QR tickets, bypass authorization checks, or interfere with platform availability may result in account suspension or certificate revocation.',
  },
];
