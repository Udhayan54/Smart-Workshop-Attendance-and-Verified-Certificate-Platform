import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/apiClient';
import {
  reportsService,
  staffAttendanceService,
  staffRegistrationsService,
  staffSessionsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import {
  AttendanceHistoryItem,
  Session,
  StaffRegistration,
  StaffWorkshop,
} from '@/types/api';
import { formatDateTime, formatRelativeTime } from '@/utils/format';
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

export function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [registrations, setRegistrations] = useState<StaffRegistration[]>([]);
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeValue>(DEFAULT_DATE_RANGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, sess, regs, hist] = await Promise.all([
        staffWorkshopsService.list(),
        staffSessionsService.list(),
        staffRegistrationsService.listForCoordinator(),
        staffAttendanceService.getHistory(),
        reportsService.getDashboard(),
      ]);
      setWorkshops(ws);
      setSessions(sess);
      setRegistrations(regs);
      setHistory(hist);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load Coordinator dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const onFocus = () => void loadData();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadData]);

  const coordinatorAnalytics = useMemo(() => {
    const filteredHistory = history.filter((h) => isDateInRange(h.startTime, dateRange));

    let present = 0;
    let absent = 0;
    let excused = 0;
    let verified = 0;
    let pending = 0;
    let notSubmitted = 0;

    for (const h of filteredHistory) {
      present += h.presentCount;
      absent += h.absentCount;
      excused += h.excusedCount;
      if (h.verificationStatus === 'Verified') verified += 1;
      else if (h.verificationStatus === 'Pending Review') pending += 1;
      else notSubmitted += 1;
    }

    const distributionData = [
      { name: 'Present', value: present, color: CHART_COLORS.present },
      { name: 'Absent', value: absent, color: CHART_COLORS.absent },
      { name: 'Excused', value: excused, color: CHART_COLORS.excused },
    ];

    const verificationData = [
      { name: 'Verified', value: verified, color: CHART_COLORS.verified },
      { name: 'Pending Review', value: pending, color: CHART_COLORS.pending },
      { name: 'Not Submitted', value: notSubmitted, color: CHART_COLORS.returned },
    ];

    const byWorkshop = new Map<string, { title: string; present: number; total: number }>();
    for (const h of filteredHistory) {
      const existing = byWorkshop.get(h.workshopId) ?? {
        title: h.workshopTitle,
        present: 0,
        total: 0,
      };
      existing.present += h.presentCount;
      existing.total += h.totalStudents > 0 ? h.totalStudents : h.markedCount;
      byWorkshop.set(h.workshopId, existing);
    }

    const workshopComparisonData = Array.from(byWorkshop.values()).map((w) => ({
      label: w.title.length > 16 ? `${w.title.slice(0, 16)}…` : w.title,
      attendance: w.total > 0 ? Math.round((w.present / w.total) * 100) : 0,
    }));

    const byMonth = new Map<string, { sortKey: number; label: string; present: number; total: number }>();
    for (const h of filteredHistory) {
      const d = new Date(h.startTime);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const existing = byMonth.get(key) ?? {
        sortKey: d.getFullYear() * 100 + d.getMonth(),
        label,
        present: 0,
        total: 0,
      };
      existing.present += h.presentCount;
      existing.total += h.totalStudents > 0 ? h.totalStudents : h.markedCount;
      byMonth.set(key, existing);
    }

    const monthlyTrendData = Array.from(byMonth.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map((m) => ({
        label: m.label,
        value: m.total > 0 ? Math.round((m.present / m.total) * 100) : 0,
      }));

    // Build trainer lookup from workshops
    const trainerNames = new Map<string, string>();
    const workshopTrainerFallback = new Map<string, string>();
    for (const ws of workshops) {
      for (const t of ws.trainerIds) {
        if (typeof t === 'object' && t) {
          const tid = t.id || t._id;
          if (tid) {
            trainerNames.set(tid, t.name);
            if (!workshopTrainerFallback.has(ws.id)) {
              workshopTrainerFallback.set(ws.id, tid);
            }
          }
        } else if (typeof t === 'string' && t) {
          if (!workshopTrainerFallback.has(ws.id)) {
            workshopTrainerFallback.set(ws.id, t);
          }
        }
      }
    }

    const byTrainer = new Map<string, { name: string; present: number; total: number }>();
    for (const h of filteredHistory) {
      const tid =
        typeof h.trainer === 'object' && h.trainer
          ? h.trainer.id || h.trainer._id || ''
          : h.trainer || workshopTrainerFallback.get(h.workshopId) || '';
      if (!tid) continue;
      const tName =
        (typeof h.trainer === 'object' && h.trainer?.name) ||
        trainerNames.get(tid) ||
        `Trainer ${tid.slice(-4)}`;
      const existing = byTrainer.get(tid) ?? { name: tName, present: 0, total: 0 };
      existing.present += h.presentCount;
      existing.total += h.totalStudents > 0 ? h.totalStudents : h.markedCount;
      byTrainer.set(tid, existing);
    }

    const trainerPerformanceData = Array.from(byTrainer.values()).map((t) => ({
      label: t.name.length > 14 ? `${t.name.slice(0, 14)}…` : t.name,
      attendance: t.total > 0 ? Math.round((t.present / t.total) * 100) : 0,
    }));

    return {
      distributionData,
      verificationData,
      workshopComparisonData,
      monthlyTrendData,
      trainerPerformanceData,
    };
  }, [history, workshops, dateRange]);

  if (loading) return <PageLoader label="Loading coordinator dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const now = Date.now();
  const trainerIdSet = new Set<string>();
  for (const ws of workshops) {
    for (const t of ws.trainerIds) {
      const tid = typeof t === 'object' && t ? t.id || t._id : String(t);
      if (tid) trainerIdSet.add(tid);
    }
  }
  for (const s of sessions) {
    if (s.trainerId) trainerIdSet.add(String(s.trainerId));
  }

  const confirmedStudents = registrations.filter((r) => r.status === 'Confirmed').length;
  const pendingReview = history.filter((h) => h.verificationStatus === 'Pending Review').length;
  const verifiedCount = history.filter((h) => h.verificationStatus === 'Verified').length;
  const completedSessions = sessions.filter((s) => s.status === 'Finalized').length;
  const upcomingSessions = sessions.filter(
    (s) => s.status !== 'Cancelled' && s.status !== 'Finalized' && new Date(s.endTime).getTime() >= now
  ).length;

  const stats = [
    { label: 'Assigned Workshops', value: workshops.length, icon: BookOpen, tone: 'bg-teal-tint text-teal-deep' },
    { label: 'Total Sessions', value: sessions.length, icon: Calendar, tone: 'bg-teal-tint text-teal-deep' },
    { label: 'Assigned Trainers', value: trainerIdSet.size, icon: UserCheck, tone: 'bg-cream-light text-teal-deep' },
    { label: 'Registered Students', value: confirmedStudents, icon: Users, tone: 'bg-teal-tint text-teal-deep' },
    { label: 'Pending Review', value: pendingReview, icon: ClipboardCheck, tone: 'bg-accent-soft text-accent' },
    { label: 'Attendance Verified', value: verifiedCount, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Upcoming Sessions', value: upcomingSessions, icon: Clock, tone: 'bg-cream-light text-teal-deep' },
    { label: 'Completed Sessions', value: completedSessions, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
  ];

  const recentActivity = history
    .filter((h) => h.lastSubmittedAt || h.finalizedAt)
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name || 'Coordinator'}`}
        description="Monitor assigned workshops, review trainer attendance submissions, and verify finalized sessions."
        actions={
          <Link to="/coordinator/attendance-verification" className="btn-primary">
            <CheckCircle2 className="h-4 w-4" />
            Verify Attendance
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <TiltCard key={stat.label} maxTilt={5} className="rounded-2xl">
              <div className="card flex h-full items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-teal-muted">{stat.label}</p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums text-teal-deep">
                    {stat.value}
                  </p>
                </div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.tone}`}>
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
            <h2 className="text-sm font-semibold text-teal-deep">Coordinator Analytics</h2>
            <p className="text-xs text-teal-muted">
              Attendance distribution, verification status, monthly trends, and trainer performance.
            </p>
          </div>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <DonutChartCard
            title="Overall Attendance Distribution"
            description="Present, Absent, and Excused records across assigned workshops."
            data={coordinatorAnalytics.distributionData}
            emptyMessage="No attendance records found for this period."
          />
          <TrendLineChartCard
            title="Monthly Attendance Trends"
            description="Month-by-month attendance percentage across assigned sessions."
            data={coordinatorAnalytics.monthlyTrendData}
            valueLabel="Attendance %"
            color={CHART_COLORS.verified}
            emptyMessage="No monthly session data available for this period."
          />
          <ComparisonBarChartCard
            title="Workshop-wise Attendance"
            description="Attendance percentage comparison across assigned workshops."
            data={coordinatorAnalytics.workshopComparisonData}
            series={[
              {
                key: 'attendance',
                label: 'Attendance %',
                color: CHART_COLORS.verified,
              },
            ]}
            unit="%"
            emptyMessage="No workshop attendance data available."
          />
          <DonutChartCard
            title="Attendance Verification Status"
            description="Session verification progress across assigned workshops."
            data={coordinatorAnalytics.verificationData}
            emptyMessage="No sessions found for this period."
          />
        </div>

        <ComparisonBarChartCard
          title="Trainer-wise Attendance Performance"
          description="Attendance percentage across assigned trainers."
          data={coordinatorAnalytics.trainerPerformanceData}
          series={[
            {
              key: 'attendance',
              label: 'Attendance %',
              color: CHART_COLORS.tealAccent,
            },
          ]}
          unit="%"
          emptyMessage="No trainer-assigned session attendance data available."
        />
      </div>
      </ScrollReveal>

      <section className="card p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-teal-deep">Recent Attendance Activity</h2>
          <Link
            to="/coordinator/attendance-review"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            Review All
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <p className="mt-4 text-sm text-teal-muted">No attendance submissions recorded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-surface-gray">
            {recentActivity.map((item) => (
              <li key={item.sessionId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-teal-deep">
                    {item.sessionTitle}
                  </p>
                  <p className="text-xs text-teal-muted">
                    {item.workshopTitle} · {item.markedCount}/{item.totalStudents} marked ·{' '}
                    {formatDateTime(item.startTime)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={item.verificationStatus} />
                  <span className="text-xs text-teal-muted">
                    {formatRelativeTime(item.finalizedAt || item.lastSubmittedAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
