import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { supportService } from '@/services/endpoints';
import { CmsContent } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';

const FAQS = [
  {
    q: 'How do I register for a workshop?',
    a: 'Browse the Workshops page, open a published workshop, sign in with your Student account (or create one), and click Register Now. Your seat is reserved immediately if capacity is available.',
  },
  {
    q: 'Can I register with a Trainer, Coordinator, or Administrator role?',
    a: 'No. Public registration always creates a Student account. Staff accounts are provisioned exclusively by an Administrator.',
  },
  {
    q: 'Where can I find my QR ticket?',
    a: 'Once registered, open My Registrations in the Student Portal and click View QR Ticket. Present that official QR code at session check-in.',
  },
  {
    q: 'When can I cancel my registration?',
    a: 'Students can cancel a Confirmed registration before the workshop cancellation cutoff. After that deadline, contact a Coordinator or Administrator through Support. Cancelled registrations cannot access private online meeting links.',
  },
  {
    q: 'How is certificate eligibility calculated?',
    a: 'Eligibility requires meeting the workshop attendance threshold (typically 75% of non-cancelled sessions). Excused records are tracked separately and do not count as Present. Final eligibility and certificate approval are determined by the backend and Administrator.',
  },
  {
    q: 'Why is my certificate showing "Awaiting Approval"?',
    a: 'All workshops must be completed and have finalized attendance before certificates can be issued. Once an Administrator approves and issues your certificate, the Download PDF button will unlock.',
  },
  {
    q: 'Can others see my email address when verifying my certificate?',
    a: 'No. The public verification page never exposes email addresses, phone numbers, or other private contact data. Even your full name is masked unless you opted in during registration.',
  },
];

export function FaqPage() {
  const [cmsContent, setCmsContent] = useState<CmsContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  useEffect(() => {
    supportService
      .getContent('faq')
      .then(setCmsContent)
      .catch(() => setCmsContent(null))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={cmsContent?.title || 'Frequently Asked Questions'}
        description="Answers to common questions about registration, QR attendance, cancellations, and certificates."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'FAQ' }]}
      />

      {loading ? (
        <PageLoader label="Loading FAQ..." />
      ) : cmsContent ? (
        <div className="card p-6 sm:p-8">
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-base">
            {cmsContent.body}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-surface-gray overflow-hidden rounded-2xl border border-surface-gray bg-white shadow-card">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-cream-light"
                >
                  <span className="text-sm font-semibold text-teal-deep sm:text-base">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-accent transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-6 pb-5 text-sm leading-relaxed text-teal-dark">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="card mt-8 flex flex-col items-center justify-between gap-4 p-6 sm:flex-row">
        <div>
          <h2 className="text-base font-semibold text-teal-deep">Still have questions?</h2>
          <p className="text-sm text-teal-muted">
            Reach out to our team and we will get back to you promptly.
          </p>
        </div>
        <Link to="/contact" className="btn-primary shrink-0">
          Contact Us
        </Link>
      </div>
    </div>
  );
}
