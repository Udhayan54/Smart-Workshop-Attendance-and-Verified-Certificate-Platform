import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CalendarCheck,
  ChevronDown,
  Compass,
  Layers,
  QrCode,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/apiClient';
import { categoriesService, workshopsService } from '@/services/endpoints';
import { Category, Workshop } from '@/types/api';
import { WorkshopCard } from '@/components/workshop/WorkshopCard';
import { SkeletonCard } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { FluidHeroBackdrop, FluidWaveDivider } from '@/components/common/FluidBackdrop';
import {
  CursorSpotlight,
  MagneticWrapper,
  ScrollReveal,
  TiltCard,
} from '@/components/motion/InteractiveMotion';

const PLATFORM_ROLES = [
  {
    num: '01',
    role: 'Student Portal',
    detail: 'Discover workshops, reserve seats with instant QR tickets, monitor attendance %, and download approved certificates.',
  },
  {
    num: '02',
    role: 'Trainer Workspace',
    detail: 'View assigned workshops and sessions, mark Present/Absent/Excused rosters, and review attendance history.',
  },
  {
    num: '03',
    role: 'Coordinator Hub',
    detail: 'Monitor workshop operations, audit trainer submissions, finalize session attendance, and export reports.',
  },
  {
    num: '04',
    role: 'Admin CRM',
    detail: 'Manage workshops, sessions, staff assignments, attendance approvals, and official certificate issuance.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Workshop Registration',
    description: 'Explore published workshops, check live seat availability, and reserve your spot.',
    icon: UserPlus,
  },
  {
    step: '02',
    title: 'QR-Based Attendance',
    description: 'Present your server-generated QR ticket at each session for instant check-in.',
    icon: QrCode,
  },
  {
    step: '03',
    title: 'Attendance Verification',
    description: 'Trainers submit rosters and Coordinators verify and finalize session records.',
    icon: CalendarCheck,
  },
  {
    step: '04',
    title: 'Digital Certificate',
    description: 'Meet the 75% attendance threshold to receive an approved, QR-verifiable PDF.',
    icon: Award,
  },
];

const TESTIMONIALS = [
  {
    quote:
      'QR check-ins eliminated paper sign-in sheets across our 4-session TypeScript bootcamp, and students loved seeing live eligibility progress.',
    author: 'Maya R.',
    role: 'Workshop Trainer',
  },
  {
    quote:
      'Having attendance verification, finalization, and certificate approval in one connected workflow saved our coordination team hours every week.',
    author: 'Ravi K.',
    role: 'Program Coordinator',
  },
];

const DEMO_STAGES = [
  {
    key: 'qr',
    label: '1. QR Ticket',
    title: 'Instant Enrollment & QR Attendance Pass',
    summary:
      'Every confirmed workshop registration generates a tamper-evident QR ticket in the Student Portal, eliminating manual roll calls.',
    badge: 'Student Portal · Confirmed',
    metric: '100% Automated',
  },
  {
    key: 'attendance',
    label: '2. Verification',
    title: 'Trainer Marking & Coordinator Finalization',
    summary:
      'Trainers submit session rosters and Coordinators review, audit-correct, and finalize attendance before eligibility is locked.',
    badge: 'Coordinator Hub · Audited',
    metric: '75% Threshold',
  },
  {
    key: 'certificate',
    label: '3. Certificate',
    title: 'Admin Approval & Public QR Verification',
    summary:
      'Eligible students receive an official PDF certificate with a unique Certificate ID anyone can verify without signing in.',
    badge: 'Public Registry · Valid',
    metric: 'Zero-Login Check',
  },
] as const;

const FAQ_PREVIEW = [
  {
    q: 'How do I qualify for a workshop certificate?',
    a: 'You must meet the workshop’s minimum attendance threshold (typically 75% of non-cancelled sessions). Certificates are issued after attendance is finalized and approved by an Administrator.',
  },
  {
    q: 'Can I cancel my registration after signing up?',
    a: 'Yes, you can cancel your confirmed registration from the Student Portal before the cancellation cutoff. Your seat is released automatically and the record is preserved as Cancelled.',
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
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [certQuery, setCertQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeStage, setActiveStage] = useState<(typeof DEMO_STAGES)[number]['key']>('qr');

  const loadFeatured = async () => {
    setLoading(true);
    setError(null);
    try {
      const [wsRes, catRes] = await Promise.allSettled([
        workshopsService.listPublic({ page: 1, limit: 3 }),
        categoriesService.listPublic(),
      ]);
      if (wsRes.status === 'fulfilled') {
        setFeatured(wsRes.value.workshops);
      } else {
        setError(getErrorMessage(wsRes.reason, 'Could not load featured workshops right now.'));
      }
      if (catRes.status === 'fulfilled') {
        setCategories(catRes.value.slice(0, 6));
      }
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
      {/* 1. Asymmetrical Editorial Hero */}
      <section className="relative overflow-hidden bg-white pb-20 pt-14 sm:pb-28 sm:pt-20">
        <FluidHeroBackdrop />
        <CursorSpotlight />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Editorial Copy (Left 7 cols) */}
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-teal-deep/15 bg-cream-light px-3.5 py-1.5 text-xs font-semibold text-teal-deep shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                Smart Workshop Attendance &amp; Verified Certificate Platform
              </span>

              <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-teal-deep sm:text-5xl lg:text-[3.5rem]">
                Register. Attend.{' '}
                <span className="relative inline-block text-accent">
                  Get Certified.
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 left-0 h-1.5 w-full rounded-full bg-accent/25"
                  />
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-teal-dark sm:text-lg">
                An integrated EdTech workshop platform connecting hands-on learning, instant QR
                check-in passes, transparent attendance verification, and publicly verifiable
                digital certificates.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <MagneticWrapper>
                  <Link to="/workshops" className="btn-primary w-full px-6 py-3.5 text-base sm:w-auto">
                    Explore Workshops
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </MagneticWrapper>
                <MagneticWrapper>
                  <Link
                    to={isAuthenticated && isStudent ? '/student/dashboard' : '/login'}
                    className="btn-secondary w-full px-6 py-3.5 text-base sm:w-auto"
                  >
                    {isAuthenticated && isStudent ? 'Go to Student Portal' : 'Login'}
                  </Link>
                </MagneticWrapper>
                <Link
                  to="/verify-certificate"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-teal-deep hover:text-accent"
                >
                  <ShieldCheck className="h-4 w-4 text-accent" />
                  Verify Certificate
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-surface-gray pt-6 sm:max-w-lg">
                <div>
                  <p className="text-lg font-bold text-teal-deep sm:text-xl">QR Tickets</p>
                  <p className="text-xs text-teal-muted">Instant session check-in</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-teal-deep sm:text-xl">75% Rule</p>
                  <p className="text-xs text-teal-muted">Audited eligibility</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-teal-deep sm:text-xl">Public ID</p>
                  <p className="text-xs text-teal-muted">Zero-login verification</p>
                </div>
              </div>
            </div>

            {/* Overlapping Creative Visual Composition (Right 5 cols) */}
            <div className="relative lg:col-span-5">
              <TiltCard maxTilt={9} className="mx-auto max-w-md rounded-3xl">
                <div className="relative">
                  {/* Main Deep Teal Credential Card */}
                  <div className="rounded-3xl bg-teal-deep p-6 text-white shadow-card-hover sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-cream/80">
                      <Award className="h-4 w-4 text-accent" />
                      Verified Credential
                    </span>
                    <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                      Active
                    </span>
                  </div>
                  <p className="mt-6 text-xs uppercase tracking-wider text-cream/70">
                    Certificate of Completion
                  </p>
                  <p className="mt-1 text-xl font-bold text-white">
                    Fullstack TypeScript &amp; Cloud
                  </p>
                  <div className="mt-6 flex items-center justify-between border-t border-white/15 pt-4 text-xs">
                    <div>
                      <p className="text-cream/70">Verification ID</p>
                      <p className="mt-0.5 font-mono font-semibold text-white">
                        CERT-2026-VERIFIED
                      </p>
                    </div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-teal-deep">
                      <QrCode className="h-6 w-6" />
                    </div>
                  </div>
                </div>

                {/* Overlapping Floating QR Pass Card */}
                <div className="mt-4 rounded-2xl border border-surface-gray bg-cream-light p-4 shadow-card sm:-mt-8 sm:ml-8 sm:mr-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
                        <CalendarCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-teal-deep">
                          Attendance Finalized
                        </p>
                        <p className="text-[11px] text-teal-muted">
                          4 / 4 sessions present · 100% eligible
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Approved
                    </span>
                  </div>
                </div>
                </div>
              </TiltCard>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Platform Overview (Asymmetrical Editorial Split) */}
      <ScrollReveal>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">
              Platform Overview
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-teal-deep sm:text-4xl">
              One connected system from enrollment to credential.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-teal-dark sm:text-base">
              Built for institutions, training cohorts, and technical communities. Every role
              operates on the same source of truth with strict permissions and audit logs.
            </p>
            <div className="mt-6">
              <Link to="/about" className="btn-outline">
                Learn About the Platform
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="divide-y divide-surface-gray rounded-2xl border border-surface-gray bg-white shadow-card lg:col-span-7">
            {PLATFORM_ROLES.map((item) => (
              <div
                key={item.num}
                className="flex flex-col gap-2 p-5 sm:flex-row sm:items-start sm:gap-5 sm:p-6"
              >
                <span className="font-mono text-sm font-bold text-accent">{item.num}</span>
                <div>
                  <h3 className="text-base font-semibold text-teal-deep">{item.role}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-teal-dark">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive 3-Stage Platform Demonstration */}
        <div className="mt-10 rounded-3xl border border-surface-gray bg-white p-6 shadow-card sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-surface-gray pb-5 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                Interactive Workflow Preview
              </p>
              <h3 className="mt-1 text-lg font-bold text-teal-deep">
                See How Attendance Connects to Verification
              </h3>
            </div>
            <div
              className="flex flex-wrap gap-1.5 rounded-xl bg-cream-light p-1"
              role="tablist"
              aria-label="Platform workflow stages"
            >
              {DEMO_STAGES.map((stage) => {
                const selected = activeStage === stage.key;
                return (
                  <button
                    key={stage.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveStage(stage.key)}
                    className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      selected ? 'text-white' : 'text-teal-dark hover:text-teal-deep'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="home-demo-tab"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-lg bg-teal-deep"
                      />
                    )}
                    <span className="relative z-10">{stage.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {DEMO_STAGES.filter((s) => s.key === activeStage).map((stage) => (
              <motion.div
                key={stage.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mt-6 grid items-center gap-6 md:grid-cols-12"
              >
                <div className="md:col-span-8">
                  <span className="inline-flex rounded-full bg-teal-tint px-3 py-1 text-xs font-semibold text-teal-deep">
                    {stage.badge}
                  </span>
                  <h4 className="mt-3 text-xl font-bold text-teal-deep">{stage.title}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-teal-dark">{stage.summary}</p>
                </div>
                <div className="flex flex-col items-start justify-center rounded-2xl bg-cream-light p-5 md:col-span-4 md:items-end">
                  <span className="text-xs font-medium text-teal-muted">Platform Guarantee</span>
                  <span className="mt-1 text-2xl font-extrabold text-accent">{stage.metric}</span>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </section>
      </ScrollReveal>

      {/* 3. Workshop Listings & Categories */}
      <section className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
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

        {categories.length > 0 && (
          <div className="mb-8 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-teal-muted">Categories:</span>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/workshops?categoryId=${encodeURIComponent(cat.id)}`}
                className="rounded-full border border-surface-gray bg-white px-3.5 py-1 text-xs font-medium text-teal-deep transition-colors hover:border-teal-deep/40 hover:bg-cream-light"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        )}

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

      {/* 4. How It Works */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                Simple Workflow
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
                How It Works
              </h2>
            </div>
            <p className="max-w-md text-sm text-teal-muted">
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
                    <span className="font-mono text-xs font-bold tracking-wider text-teal-muted/70">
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

      {/* 5. Platform Features (Bento Grid) */}
      <ScrollReveal>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Platform Features
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
            Engineered for Trust, Accuracy &amp; Scale
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-6">
          <div className="rounded-2xl bg-teal-deep p-6 text-white shadow-card md:col-span-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
              <CalendarCheck className="h-5 w-5 text-accent" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-white">Smart Attendance Tracking</h3>
            <p className="mt-2 text-sm leading-relaxed text-cream/85">
              Session-level attendance rosters with Present, Absent, and Excused statuses,
              coordinator finalization, and audit-logged corrections.
            </p>
          </div>

          <div className="card p-6 md:col-span-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-tint">
              <QrCode className="h-5 w-5 text-accent" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-teal-deep">QR Code Verification</h3>
            <p className="mt-2 text-sm leading-relaxed text-teal-dark">
              Every confirmed enrollment generates a unique QR check-in ticket and every issued
              certificate carries a public verification QR link.
            </p>
          </div>

          <div className="card p-6 md:col-span-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft">
              <Award className="h-5 w-5 text-accent" />
            </div>
            <h3 className="mt-4 text-base font-bold text-teal-deep">
              Digital Certificate Generation
            </h3>
            <p className="mt-1.5 text-sm text-teal-dark">
              Automated eligibility checks (75%+ of held sessions) before Admin certificate
              approval and PDF generation.
            </p>
          </div>

          <div className="card p-6 md:col-span-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint">
              <ShieldCheck className="h-5 w-5 text-teal-deep" />
            </div>
            <h3 className="mt-4 text-base font-bold text-teal-deep">Certificate Verification</h3>
            <p className="mt-1.5 text-sm text-teal-dark">
              Privacy-first public lookup distinguishes Valid, Revoked, and Not Found credentials.
            </p>
          </div>

          <div className="card p-6 md:col-span-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream-light">
              <Layers className="h-5 w-5 text-accent" />
            </div>
            <h3 className="mt-4 text-base font-bold text-teal-deep">Workshop Management</h3>
            <p className="mt-1.5 text-sm text-teal-dark">
              End-to-end lifecycle control from Draft and Session scheduling to Trainer assignment
              and Completion.
            </p>
          </div>
        </div>

        {/* Interactive 3-Stage Platform Demonstration */}
        <div className="mt-10 rounded-3xl border border-surface-gray bg-white p-6 shadow-card sm:p-8">
          <div className="flex flex-col justify-between gap-4 border-b border-surface-gray pb-5 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                Interactive Workflow Preview
              </p>
              <h3 className="mt-1 text-lg font-bold text-teal-deep">
                See How Attendance Connects to Verification
              </h3>
            </div>
            <div
              className="flex flex-wrap gap-1.5 rounded-xl bg-cream-light p-1"
              role="tablist"
              aria-label="Platform workflow stages"
            >
              {DEMO_STAGES.map((stage) => {
                const selected = activeStage === stage.key;
                return (
                  <button
                    key={stage.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveStage(stage.key)}
                    className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      selected ? 'text-white' : 'text-teal-dark hover:text-teal-deep'
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="home-demo-tab"
                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                        className="absolute inset-0 rounded-lg bg-teal-deep"
                      />
                    )}
                    <span className="relative z-10">{stage.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {DEMO_STAGES.filter((s) => s.key === activeStage).map((stage) => (
              <motion.div
                key={stage.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mt-6 grid items-center gap-6 md:grid-cols-12"
              >
                <div className="md:col-span-8">
                  <span className="inline-flex rounded-full bg-teal-tint px-3 py-1 text-xs font-semibold text-teal-deep">
                    {stage.badge}
                  </span>
                  <h4 className="mt-3 text-xl font-bold text-teal-deep">{stage.title}</h4>
                  <p className="mt-2 text-sm leading-relaxed text-teal-dark">{stage.summary}</p>
                </div>
                <div className="flex flex-col items-start justify-center rounded-2xl bg-cream-light p-5 md:col-span-4 md:items-end">
                  <span className="text-xs font-medium text-teal-muted">Platform Guarantee</span>
                  <span className="mt-1 text-2xl font-extrabold text-accent">{stage.metric}</span>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </section>
      </ScrollReveal>

      {/* 6. Certificate Verification Banner */}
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
                Verify Certificate Authenticity in Seconds
              </h2>
              <p className="mt-2 text-sm text-cream/90 sm:text-base">
                Enter a Certificate ID (e.g. <code className="font-mono">CERT-DEMO-2026-0001</code>)
                to inspect official status without signing in.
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

      {/* 7. Testimonials & FAQ Preview */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Testimonials */}
          <div className="space-y-4 lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Community Voices
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-teal-deep">
              Trusted by Cohorts &amp; Trainers
            </h2>
            <div className="space-y-4 pt-2">
              {TESTIMONIALS.map((t) => (
                <blockquote key={t.author} className="card p-5">
                  <Quote className="h-5 w-5 text-accent/70" />
                  <p className="mt-2 text-sm leading-relaxed text-teal-dark">“{t.quote}”</p>
                  <footer className="mt-3 flex items-center gap-2 text-xs">
                    <UserCheck className="h-3.5 w-3.5 text-teal-deep" />
                    <span className="font-semibold text-teal-deep">{t.author}</span>
                    <span className="text-teal-muted">· {t.role}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>

          {/* FAQ Accordion */}
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Questions &amp; Answers
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-teal-deep">
              Frequently Asked Questions
            </h2>
            <div className="mt-5 divide-y divide-surface-gray overflow-hidden rounded-2xl border border-surface-gray bg-white shadow-card">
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
                      <span className="text-sm font-semibold text-teal-deep sm:text-base">
                        {item.q}
                      </span>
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
            <div className="mt-4">
              <Link
                to="/faq"
                className="text-sm font-semibold text-accent hover:text-accent-hover hover:underline"
              >
                View all FAQs →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
