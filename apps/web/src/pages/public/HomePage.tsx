import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Compass,
  QrCode,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/apiClient';
import { workshopsService } from '@/services/endpoints';
import { Workshop } from '@/types/api';
import { WorkshopCard } from '@/components/workshop/WorkshopCard';
import { SkeletonCard } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FluidHeroBackdrop, FluidWaveDivider } from '@/components/common/FluidBackdrop';

const STEPS = [
  {
    step: '01',
    title: 'Explore Workshops',
    description: 'Browse published workshops by category, mode, schedule, and available seats.',
    icon: Compass,
  },
  {
    step: '02',
    title: 'Register for a Workshop',
    description: 'Reserve your seat instantly and receive your unique QR check-in ticket.',
    icon: UserPlus,
  },
  {
    step: '03',
    title: 'Attend Sessions',
    description: 'Check in seamlessly with your QR ticket and track your live attendance rate.',
    icon: CalendarCheck,
  },
  {
    step: '04',
    title: 'Receive an Approved Certificate',
    description: 'Meet the eligibility requirement and download your verifiable PDF certificate.',
    icon: Award,
  },
];

const BENEFITS = [
  {
    title: 'Instant QR Check-In Tickets',
    description: 'Every confirmed registration includes a unique server-generated QR ticket for fast, accurate check-ins.',
    icon: QrCode,
  },
  {
    title: 'Transparent Attendance Tracking',
    description: 'View every session status and your eligibility percentage calculated directly by the platform.',
    icon: CalendarCheck,
  },
  {
    title: 'Verified Digital Certificates',
    description: 'Approved certificates carry embedded QR codes and unique IDs anyone can verify online.',
    icon: ShieldCheck,
  },
  {
    title: 'Privacy-First Verification',
    description: 'Public verification never exposes private email addresses, phone numbers, or meeting links.',
    icon: CheckCircle2,
  },
];

const FAQ_PREVIEW = [
  {
    q: 'How do I qualify for a workshop certificate?',
    a: 'You must meet the workshop’s minimum attendance threshold (typically 75% of non-cancelled sessions). Excused absences are not counted as present. Certificates are issued after attendance is finalized and approved by an Administrator.',
  },
  {
    q: 'Can I cancel my registration after signing up?',
    a: 'Yes, you can cancel your confirmed registration from the Student Portal within the allowed cancellation period. Your seat is released automatically and the record is preserved as Cancelled.',
  },
  {
    q: 'How can an employer verify my certificate?',
    a: 'They can scan the QR code printed on your certificate PDF or enter the Certificate ID on the Verify Certificate page to check whether it is Valid, Revoked, or Not Found.',
  },
];

export function HomePage() {
  const { isAuthenticated, isStudent } = useAuth();
  const navigate = useNavigate();
  const [featured, setFeatured] = useState<Workshop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [certQuery, setCertQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadFeatured = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workshopsService.listPublic({ page: 1, limit: 3 });
      setFeatured(res.workshops);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load featured workshops right now.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeatured();
  }, []);

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = certQuery.trim();
    if (!cleaned) {
      navigate('/verify-certificate');
      return;
    }
    navigate(`/verify-certificate/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div>
      {/* Hero Section with Subtle Liquid / Fluid Background */}
      <section className="relative overflow-hidden bg-white pb-20 pt-16 sm:pb-28 sm:pt-24">
        <FluidHeroBackdrop />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-deep/15 bg-cream-light px-3.5 py-1 text-xs font-semibold text-teal-deep shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" />
              Smart Workshop Attendance &amp; Verified Certificates
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-teal-deep sm:text-5xl lg:text-6xl">
              Register. Attend.{' '}
              <span className="text-accent">Get Certified.</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-teal-dark sm:text-lg">
              Discover hands-on workshops, reserve your seat with instant QR tickets, track your
              verified attendance, and earn tamper-evident certificates employers can validate in
              seconds.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to="/workshops" className="btn-primary w-full px-6 py-3 text-base sm:w-auto">
                Explore Workshops
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={isAuthenticated && isStudent ? '/student/dashboard' : '/login'}
                className="btn-secondary w-full px-6 py-3 text-base sm:w-auto"
              >
                {isAuthenticated && isStudent ? 'Go to Student Portal' : 'Login'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Workshops on Cream Canvas */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Now Enrolling
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
              Featured Workshops
            </h2>
          </div>
          <Link
            to="/workshops"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-hover"
          >
            View All Workshops
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={loadFeatured} />
        ) : featured.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="No published workshops yet"
            description="New workshops will appear here as soon as they are published by our team."
            action={
              <Link to="/contact" className="btn-secondary">
                Contact Us
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((workshop) => (
              <WorkshopCard key={workshop.id} workshop={workshop} />
            ))}
          </div>
        )}
      </section>

      <FluidWaveDivider fill="#FFFFFF" />

      {/* How It Works */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Simple Workflow
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
              How It Works
            </h2>
            <p className="mt-2 text-sm text-teal-muted sm:text-base">
              Four transparent steps from discovering a workshop to earning a verified credential.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-surface-gray bg-cream-light p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-teal-deep/20 hover:shadow-card"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-deep text-white">
                      <Icon className="h-5 w-5 text-accent" />
                    </div>
                    <span className="text-xs font-bold tracking-wider text-teal-muted/60">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-teal-deep">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-teal-dark">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <FluidWaveDivider fill="#FFFFFF" flip />

      {/* Platform Benefits */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Why Smart Workshop
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
            Built for Trust and Accuracy
          </h2>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div key={benefit.title} className="card flex gap-4 p-6 hover:shadow-card-hover">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
                  <Icon className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-teal-deep">{benefit.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-teal-dark">
                    {benefit.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Certificate Verification Banner (Deep Teal + Cream + Orange) */}
      <section className="relative overflow-hidden bg-teal-deep text-white">
        <div
          className="animate-fluid-blob pointer-events-none absolute -right-16 -top-16 h-64 w-64 opacity-15"
          style={{ background: 'radial-gradient(circle, #FF6A1F 0%, transparent 70%)' }}
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-8 lg:flex-row">
            <div className="max-w-xl text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-cream">
                <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                Public Certificate Verification
              </div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Verify Any Issued Certificate
              </h2>
              <p className="mt-2 text-sm text-cream/90 sm:text-base">
                Enter a Certificate ID (e.g. <code className="font-mono">CERT-2026-AB12CD34</code>)
                to instantly verify authenticity without logging in.
              </p>
            </div>
            <form
              onSubmit={handleVerifySubmit}
              className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-muted" />
                <input
                  type="text"
                  value={certQuery}
                  onChange={(e) => setCertQuery(e.target.value)}
                  placeholder="Enter Certificate ID"
                  aria-label="Certificate ID"
                  className="block w-full rounded-xl border border-transparent bg-white py-3 pl-10 pr-4 text-sm text-teal-deep placeholder-teal-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              <button type="submit" className="btn-primary px-6 py-3">
                Verify
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* FAQ Preview */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-sm text-teal-muted">
            Quick answers about registration, attendance, and certificate verification.
          </p>
        </div>

        <div className="divide-y divide-surface-gray overflow-hidden rounded-2xl border border-surface-gray bg-white shadow-card">
          {FAQ_PREVIEW.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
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

        <div className="mt-6 text-center">
          <Link to="/faq" className="text-sm font-semibold text-accent hover:text-accent-hover hover:underline">
            View all FAQs →
          </Link>
        </div>
      </section>
    </div>
  );
}
