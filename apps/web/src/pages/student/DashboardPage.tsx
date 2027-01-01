import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bell,
  CalendarCheck,
  CheckCircle2,
  Compass,
  LifeBuoy,
  Ticket,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/apiClient';
import {
  attendanceService,
  certificatesService,
  registrationsService,
  supportService,
} from '@/services/endpoints';
import {
  AttendanceRecord,
  Certificate,
  EligibilitySummary,
  NotificationItem,
  Registration,
} from '@/types/api';
import {
  formatDate,
  formatModeLabel,
  formatRelativeTime,
  getWorkshopIdFromRef,
  getWorkshopSummary,
} from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ScrollReveal, TiltCard } from '@/components/motion/InteractiveMotion';
import {
  CHART_COLORS,
  ComparisonBarChartCard,
  DonutChartCard,
  TrendLineChartCard,
} from '@/components/charts/AnalyticsCharts';
import {
  DateRangeFilter,
  DateRangeValue,
  DEFAULT_DATE_RANGE,
  isDateInRange,
} from '@/components/charts/DateRangeFilter';

interface WorkshopEligibilityEntry {
  workshopId: string;
  workshopTitle: string;
  eligibility: EligibilitySummary;
  records: AttendanceRecord[];
}

export function DashboardPage() {
  const { user } = useAuth();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [eligibilities, setEligibilities] = useState<WorkshopEligibilityEntry[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [regs, certs, notifs] = await Promise.all([
        registrationsService.listMy(),
        certificatesService.listMy(),
        supportService.listNotifications(),
      ]);
      setRegistrations(regs);
      setCertificates(certs);
      setNotifications(notifs);

      // Load real eligibility data per unique confirmed workshop
      const confirmedByWorkshop = new Map<string, string>();
      for (const reg of regs) {
        if (reg.status !== 'Confirmed') continue;
        const wId = getWorkshopIdFromRef(reg.workshopId);
        if (!wId || confirmedByWorkshop.has(wId)) continue;
        const summary = getWorkshopSummary(reg.workshopId);
        confirmedByWorkshop.set(wId, summary?.title || 'Workshop');
      }

      const eligibilityResults = await Promise.all(
        Array.from(confirmedByWorkshop.entries()).map(async ([workshopId, workshopTitle]) => {
          try {
            const att = await attendanceService.getMyForWorkshop(workshopId);
            return {
              workshopId,
              workshopTitle,
              eligibility: att.eligibility,
              records: att.records ?? [],
            };
          } catch {
            return null;
          }
        })
      );
      setEligibilities(
        eligibilityResults.filter((x): x is WorkshopEligibilityEntry => x !== null)
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const studentAnalytics = useMemo(() => {
    const allRecords = eligibilities.flatMap((e) =>
      e.records.map((r) => ({ ...r, workshopTitle: e.workshopTitle }))
    );
    const filteredRecords = allRecords.filter((r) => {
      const dateRef =
        typeof r.sessionId === 'object' && r.sessionId?.startTime
          ? r.sessionId.startTime
          : r.markedAt;
      return isDateInRange(dateRef, dateRange);
    });

    let present = 0;
    let absent = 0;
    let excused = 0;
    for (const r of filteredRecords) {
      if (r.status === 'Present') present += 1;
      else if (r.status === 'Absent') absent += 1;
      else if (r.status === 'Excused') excused += 1;
    }

    const overviewData = [
      { name: 'Present', value: present, color: CHART_COLORS.present },
      { name: 'Absent', value: absent, color: CHART_COLORS.absent },
      { name: 'Excused', value: excused, color: CHART_COLORS.excused },
    ];

    const sortedRecords = [...filteredRecords].sort((a, b) => {
      const aTime =
        typeof a.sessionId === 'object' && a.sessionId?.startTime
          ? a.sessionId.startTime
          : a.markedAt;
      const bTime =
        typeof b.sessionId === 'object' && b.sessionId?.startTime
          ? b.sessionId.startTime
          : b.markedAt;
      return new Date(aTime).getTime() - new Date(bTime).getTime();
    });

    let runningPresent = 0;
    const progressData = sortedRecords.map((rec, idx) => {
      if (rec.status === 'Present') runningPresent += 1;
      const title =
        typeof rec.sessionId === 'object' && rec.sessionId?.title
          ? rec.sessionId.title
          : `Session ${idx + 1}`;
      return {
        label: title.length > 14 ? `${title.slice(0, 14)}…` : title,
        value: Math.round((runningPresent / (idx + 1)) * 100),
      };
    });

    const workshopComparisonData = eligibilities.map((e) => ({
      label:
        e.workshopTitle.length > 16
          ? `${e.workshopTitle.slice(0, 16)}…`
          : e.workshopTitle,
      attendance: Math.round(e.eligibility.attendancePercentage),
    }));

    return { overviewData, progressData, workshopComparisonData };
  }, [eligibilities, dateRange]);

  if (loading) {
    return <PageLoader label="Loading your student dashboard..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }

  const confirmedRegs = registrations.filter((r) => r.status === 'Confirmed');
  const cancelledRegs = registrations.filter((r) => r.status === 'Cancelled');
  const upcomingRegs = confirmedRegs.filter((r) => {
    const w = getWorkshopSummary(r.workshopId);
    return w?.status === 'Published';
  });
  const completedRegs = confirmedRegs.filter((r) => {
    const w = getWorkshopSummary(r.workshopId);
    return w?.status === 'Completed';
  });
  const issuedCerts = certificates.filter((c) => c.status === 'Issued');
  const eligibleCount = eligibilities.filter((e) => e.eligibility.isEligible).length;
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  const avgAttendance =
    eligibilities.length > 0
      ? Math.round(
          eligibilities.reduce((sum, e) => sum + e.eligibility.attendancePercentage, 0) /
            eligibilities.length
        )
      : null;

  const stats = [
    {
      label: 'Total Registrations',
      value: registrations.length,
      icon: Ticket,
      tone: 'bg-teal-tint text-teal-deep',
    },
    {
      label: 'Active / Upcoming',
      value: upcomingRegs.length,
      icon: Compass,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Completed Workshops',
      value: completedRegs.length,
      icon: CheckCircle2,
      tone: 'bg-teal-tint text-teal-deep',
    },
    {
      label: 'Cancelled',
      value: cancelledRegs.length,
      icon: XCircle,
      tone: 'bg-cream-light text-teal-muted',
    },
    {
      label: 'Certificates Earned',
      value: issuedCerts.length,
      icon: Award,
      tone: 'bg-accent-soft text-accent',
    },
    {
      label: 'Eligible Workshops',
      value: eligibleCount,
      icon: CalendarCheck,
      tone: 'bg-teal-tint text-teal-deep',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name || 'Student'}`}
        description="Here is your live overview of registrations, attendance, eligibility, and certificates."
        actions={
          <Link to="/workshops" className="btn-primary">
            <Compass className="h-4 w-4" />
            Explore Workshops
          </Link>
        }
      />

      {/* Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <TiltCard key={stat.label} maxTilt={5} className="rounded-2xl">
              <div className="card flex h-full items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                    {stat.value}
                  </p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </TiltCard>
          );
        })}
      </div>

      {/* Analytics Filter & Charts */}
      <ScrollReveal>
      <div className="space-y-4">
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-teal-deep">Attendance Analytics</h2>
            <p className="text-xs text-teal-muted">
              Your live attendance breakdown, session progress, and workshop comparison.
            </p>
          </div>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <DonutChartCard
            title="My Attendance Overview"
            description="Distribution of Present, Absent, and Excused sessions."
            data={studentAnalytics.overviewData}
            emptyMessage="No attendance records found for this period."
          />
          <TrendLineChartCard
            title="Attendance Progress"
            description="Cumulative attendance percentage across recorded sessions."
            data={studentAnalytics.progressData}
            valueLabel="Cumulative Attendance"
            color={CHART_COLORS.verified}
            emptyMessage="No recorded sessions yet to plot progress."
          />
        </div>

        <ComparisonBarChartCard
          title="Workshop Attendance Comparison"
          description="Attendance percentage across your confirmed workshops (75% required)."
          data={studentAnalytics.workshopComparisonData}
          series={[
            {
              key: 'attendance',
              label: 'Attendance %',
              color: CHART_COLORS.verified,
            },
          ]}
          unit="%"
          emptyMessage="Register for a workshop to compare attendance."
        />
      </div>
      </ScrollReveal>

      {/* Quick Actions */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <Link to="/registrations" className="btn-secondary py-2">
            <Ticket className="h-4 w-4" />
            View QR Tickets
          </Link>
          <Link to="/attendance" className="btn-secondary py-2">
            <CalendarCheck className="h-4 w-4" />
            Check Attendance
          </Link>
          <Link to="/certificates" className="btn-secondary py-2">
            <Award className="h-4 w-4" />
            My Certificates
          </Link>
          <Link to="/support" className="btn-secondary py-2">
            <LifeBuoy className="h-4 w-4" />
            Get Support
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upcoming Workshops */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Upcoming Workshops</h2>
            <Link
              to="/registrations"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {upcomingRegs.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              You have no upcoming active workshops right now.{' '}
              <Link to="/workshops" className="font-semibold text-brand-700 hover:underline">
                Browse published workshops
              </Link>
              .
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {upcomingRegs.slice(0, 4).map((reg) => {
                const w = getWorkshopSummary(reg.workshopId);
                return (
                  <li key={reg.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link
                        to={`/workshops/${w?.slug || getWorkshopIdFromRef(reg.workshopId)}`}
                        className="block truncate text-sm font-semibold text-slate-900 hover:text-brand-700"
                      >
                        {w?.title || 'Workshop'}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatModeLabel(w?.mode || 'offline')}
                        {w?.venue ? ` · ${w.venue}` : ''} · Ref {reg.registrationRef}
                      </p>
                    </div>
                    <StatusBadge status={reg.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Attendance & Eligibility Summary */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Attendance &amp; Eligibility</h2>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              Full Report
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {eligibilities.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Attendance summaries will appear once you register for a workshop.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {avgAttendance !== null && (
                <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
                  <span className="text-slate-600">Average attendance across workshops: </span>
                  <span className="font-bold tabular-nums text-slate-900">{avgAttendance}%</span>
                </div>
              )}
              <ul className="space-y-3">
                {eligibilities.slice(0, 3).map((item) => (
                  <li key={item.workshopId}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-slate-900">
                        {item.workshopTitle}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                        {item.eligibility.attendancePercentage}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          item.eligibility.isEligible ? 'bg-emerald-500' : 'bg-brand-600'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(0, item.eligibility.attendancePercentage))}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.eligibility.presentSessions} / {item.eligibility.totalSessions} sessions
                      present · Required: {item.eligibility.requiredPercentage}%
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Recent Registrations */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Recent Registrations</h2>
            <Link
              to="/registrations"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {registrations.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No registrations recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {registrations.slice(0, 4).map((reg) => {
                const w = getWorkshopSummary(reg.workshopId);
                return (
                  <li key={reg.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {w?.title || 'Workshop'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {reg.registrationRef} · {formatDate(reg.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={reg.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Certificates & Notifications */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Certificates Summary</h2>
            <Link
              to="/certificates"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {certificates.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No certificates issued yet. Complete workshops with the required attendance to become
              eligible.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {certificates.slice(0, 3).map((cert) => (
                <li key={cert.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {cert.workshopTitleSnapshot}
                    </p>
                    <p className="font-mono text-xs text-slate-500">{cert.certificateId}</p>
                  </div>
                  <StatusBadge status={cert.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent Notifications */}
      <section className="card p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Bell className="h-4 w-4 text-slate-500" />
            Recent Notifications
            {unreadNotifications > 0 && (
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">
                {unreadNotifications} unread
              </span>
            )}
          </h2>
          <Link
            to="/notifications"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            View All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {notifications.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">You are all caught up — no notifications yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {notifications.slice(0, 4).map((notif) => (
              <li key={notif.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {!notif.isRead && (
                      <span
                        className="mr-2 inline-block h-2 w-2 rounded-full bg-brand-600 align-middle"
                        aria-label="Unread"
                      />
                    )}
                    {notif.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{notif.message}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">
                  {formatRelativeTime(notif.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
