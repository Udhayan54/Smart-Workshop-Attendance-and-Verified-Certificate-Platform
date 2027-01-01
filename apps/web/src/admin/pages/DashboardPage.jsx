import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Compass,
  GraduationCap,
  Loader2,
  Presentation,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { DonutChartCard } from '@/components/charts/AnalyticsCharts';
import { ScrollReveal, TiltCard } from '@/components/motion/InteractiveMotion';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const RANGE_OPTIONS = [
  { key: '7d', label: '7 Days', days: 7 },
  { key: '30d', label: '30 Days', days: 30 },
  { key: '90d', label: '90 Days', days: 90 },
  { key: 'all', label: 'All Time', days: null },
];

function withinDays(isoDate, days) {
  if (!days) return true;
  if (!isoDate) return false;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return false;
  return ts >= Date.now() - days * 86_400_000;
}

export const DashboardPage = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [workshops, setWorkshops] = useState([]);
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [rangeKey, setRangeKey] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, wsRes, usrRes, sessRes, certRes] = await Promise.allSettled([
        api.get('/reports/dashboard'),
        api.get('/workshops'),
        api.get('/users'),
        api.get('/sessions'),
        api.get('/certificates'),
      ]);

      const firstError = [sumRes, wsRes, usrRes, sessRes, certRes].find(
        (r) => r.status === 'rejected'
      );
      if (firstError && firstError.status === 'rejected') {
        setError(getApiErrorMessage(firstError.reason, 'Failed to load dashboard metrics'));
      }

      if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data.data);
      if (wsRes.status === 'fulfilled') setWorkshops(wsRes.value.data.data.workshops || []);
      if (usrRes.status === 'fulfilled') setUsers(usrRes.value.data.data.users || []);
      if (sessRes.status === 'fulfilled') setSessions(sessRes.value.data.data.sessions || []);
      if (certRes.status === 'fulfilled')
        setCertificates(certRes.value.data.data.certificates || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const totalStudents =
    summary?.totalStudents ?? users.filter((u) => u.role === 'Student').length;
  const totalWorkshops = summary?.totalWorkshops ?? workshops.length;
  const completedWorkshops = workshops.filter((w) => w.status === 'Completed').length;
  const confirmedRegistrations = summary?.confirmedRegistrations ?? 0;
  const issuedCertificates =
    summary?.issuedCertificates ??
    certificates.filter((c) => c.status === 'Issued').length;
  const pendingAttendance = sessions.filter(
    (s) => s.status !== 'Finalized' && s.status !== 'Cancelled'
  ).length;
  const pendingCertificates = certificates.filter(
    (c) => c.status === 'PendingApproval'
  ).length;
  const pendingApprovals = pendingAttendance + pendingCertificates;

  const statCards = [
    {
      label: 'Total Workshops',
      value: totalWorkshops,
      icon: Presentation,
      iconBg: 'bg-teal-tint text-teal-deep',
      to: '/admin/workshops',
    },
    {
      label: 'Total Students',
      value: totalStudents,
      icon: GraduationCap,
      iconBg: 'bg-emerald-50 text-emerald-700',
      to: '/admin/reports',
    },
    {
      label: 'Completed Workshops',
      value: completedWorkshops,
      icon: CheckCircle2,
      iconBg: 'bg-teal-tint text-teal-deep',
      to: '/admin/workshops',
    },
    {
      label: 'Confirmed Registrations',
      value: confirmedRegistrations,
      icon: Ticket,
      iconBg: 'bg-cream-light text-teal-deep',
      to: '/admin/registrations',
    },
    {
      label: 'Certificates Issued',
      value: issuedCertificates,
      icon: Award,
      iconBg: 'bg-accent-soft text-accent',
      to: '/admin/certificates',
    },
    {
      label: 'Pending Approvals',
      value: pendingApprovals,
      icon: CalendarCheck,
      iconBg: 'bg-teal-tint text-teal-deep',
      to: '/admin/attendance',
    },
  ];

  const activeDays = RANGE_OPTIONS.find((r) => r.key === rangeKey)?.days ?? null;

  const analytics = useMemo(() => {
    const filteredWs = workshops.filter((w) => withinDays(w.createdAt, activeDays));
    const filteredCerts = certificates.filter((c) => withinDays(c.createdAt, activeDays));

    const wsStatusData = [
      {
        name: 'Published',
        value: filteredWs.filter((w) => w.status === 'Published').length,
        color: '#10B981',
      },
      {
        name: 'Completed',
        value: filteredWs.filter((w) => w.status === 'Completed').length,
        color: '#013230',
      },
      {
        name: 'Draft',
        value: filteredWs.filter((w) => w.status === 'Draft').length,
        color: '#EAB308',
      },
      {
        name: 'Cancelled',
        value: filteredWs.filter((w) => w.status === 'Cancelled').length,
        color: '#DC2626',
      },
    ];

    const certCounts = ['PendingApproval', 'Issued', 'Failed', 'Revoked'].map((status) => ({
      status,
      count: filteredCerts.filter((c) => c.status === status).length,
    }));
    const maxCertCount = Math.max(1, ...certCounts.map((c) => c.count));

    return { wsStatusData, certCounts, maxCertCount };
  }, [workshops, certificates, activeDays]);

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-teal-deep sm:text-3xl">
            Welcome back, {user?.name || 'Platform Administrator'}
          </h1>
          <p className="mt-1 text-sm text-teal-muted">
            Here is your live overview of workshops, registrations, attendance, and certificates.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="btn-outline py-2 text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link to="/admin/workshops" className="btn-primary py-2 text-sm">
            <Compass className="h-4 w-4" />
            Manage Workshops
          </Link>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-teal-muted">
          <Loader2 className="h-5 w-5 animate-spin text-teal-deep" />
          <span className="text-sm">Loading dashboard analytics...</span>
        </div>
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <TiltCard key={card.label} maxTilt={5} className="rounded-2xl">
                  <Link
                    to={card.to}
                    className="card flex h-full items-center justify-between p-5 hover:border-teal-deep/25 hover:shadow-card-hover"
                  >
                    <div>
                      <p className="text-xs font-medium text-teal-muted">{card.label}</p>
                      <p className="mt-1.5 text-2xl font-bold tabular-nums text-teal-deep">
                        {card.value}
                      </p>
                    </div>
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </Link>
                </TiltCard>
              );
            })}
          </div>

          {/* Platform Analytics Filter Bar */}
          <ScrollReveal>
          <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-teal-deep">Platform Analytics</h2>
              <p className="text-xs text-teal-muted">
                Live workshop status distribution, certificate pipeline, and staff summary.
              </p>
            </div>
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Analytics time range"
            >
              {RANGE_OPTIONS.map((opt) => {
                const active = rangeKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRangeKey(opt.key)}
                    aria-pressed={active}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-teal-deep text-white shadow-sm'
                        : 'border border-surface-gray bg-white text-teal-dark hover:bg-cream-light'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <DonutChartCard
              title="Workshop Overview"
              description="Distribution of Published, Completed, Draft, and Cancelled workshops."
              data={analytics.wsStatusData}
              emptyMessage="No workshops found for the selected time range."
            />

            <section className="card p-5">
              <h3 className="text-base font-semibold text-teal-deep">Certificate Pipeline</h3>
              <p className="mt-0.5 text-xs text-teal-muted">
                Status breakdown of pending, issued, failed, and revoked certificates.
              </p>
              <div className="mt-5 space-y-4">
                {analytics.certCounts.map((item) => {
                  const pct = Math.round((item.count / analytics.maxCertCount) * 100);
                  const barColor =
                    item.status === 'Issued'
                      ? 'bg-emerald-500'
                      : item.status === 'Failed' || item.status === 'Revoked'
                      ? 'bg-rose-500'
                      : 'bg-accent';
                  return (
                    <div key={item.status}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-teal-dark">{item.status}</span>
                        <span className="font-semibold tabular-nums text-teal-deep">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-cream-light">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
          </ScrollReveal>
        </>
      )}
    </div>
  );
};
