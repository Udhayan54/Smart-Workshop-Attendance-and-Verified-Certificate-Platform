import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getErrorMessage } from '@/services/apiClient';
import {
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

export function TrainerDashboardPage() {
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
        staffRegistrationsService.listForTrainer(),
        staffAttendanceService.getHistory(),
      ]);
      setWorkshops(ws);
      setSessions(sess);
      setRegistrations(regs);
      setHistory(hist);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load Trainer dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const trainerAnalytics = useMemo(() => {
    const filteredHistory = history.filter((h) => isDateInRange(h.startTime, dateRange));

    let present = 0;
    let absent = 0;
    let excused = 0;
    for (const h of filteredHistory) {
      present += h.presentCount;
      absent += h.absentCount;
      excused += h.excusedCount;
    }

    const overviewData = [
      { name: 'Present', value: present, color: CHART_COLORS.present },
      { name: 'Absent', value: absent, color: CHART_COLORS.absent },
      { name: 'Excused', value: excused, color: CHART_COLORS.excused },
    ];

    const chronological = [...filteredHistory]
      .filter((h) => h.markedCount > 0 || h.sessionStatus === 'Finalized')
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

    const sessionTrendData = chronological.map((h) => {
      const denom = h.totalStudents > 0 ? h.totalStudents : h.markedCount;
      const pct = denom > 0 ? Math.round((h.presentCount / denom) * 100) : 0;
      return {
        label: h.sessionTitle.length > 14 ? `${h.sessionTitle.slice(0, 14)}…` : h.sessionTitle,
        value: pct,
      };
    });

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

    const sessionPerformanceData = chronological.slice(-8).map((h) => ({
      label: h.sessionTitle.length > 14 ? `${h.sessionTitle.slice(0, 14)}…` : h.sessionTitle,
      present: h.presentCount,
      absent: h.absentCount,
      excused: h.excusedCount,
    }));

    return {
      overviewData,
      sessionTrendData,
      workshopComparisonData,
      sessionPerformanceData,
    };
  }, [history, dateRange]);

  if (loading) return <PageLoader label="Loading trainer dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const now = Date.now();
  const confirmedStudentIds = new Set(
    registrations
      .filter((r) => r.status === 'Confirmed')
      .map((r) =>
        typeof r.studentId === 'object' && r.studentId
          ? r.studentId.id || r.studentId._id || r.id
          : String(r.studentId)
      )
  );
  const completedSessions = sessions.filter((s) => s.status === 'Finalized').length;
  const upcomingSessions = sessions.filter(
    (s) => s.status !== 'Cancelled' && s.status !== 'Finalized' && new Date(s.endTime).getTime() >= now
  );
  const attendancePending = history.filter(
    (h) => h.sessionStatus !== 'Cancelled' && h.verificationStatus !== 'Verified'
  ).length;

  const workshopMap = new Map(workshops.map((w) => [w.id, w]));

  const stats = [
    { label: 'Assigned Workshops', value: workshops.length, icon: BookOpen, tone: 'bg-teal-tint text-teal-deep' },
    { label: 'Assigned Sessions', value: sessions.length, icon: Calendar, tone: 'bg-teal-tint text-teal-deep' },
    { label: 'Registered Students', value: confirmedStudentIds.size, icon: Users, tone: 'bg-accent-soft text-accent' },
    { label: 'Completed Sessions', value: completedSessions, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Upcoming Sessions', value: upcomingSessions.length, icon: Clock, tone: 'bg-cream-light text-teal-deep' },
    { label: 'Attendance Pending', value: attendancePending, icon: CheckSquare, tone: 'bg-accent-soft text-accent' },
  ];

  const recentSubmissions = history
    .filter((h) => h.lastSubmittedAt)
    .sort(
      (a, b) =>
        new Date(b.lastSubmittedAt!).getTime() - new Date(a.lastSubmittedAt!).getTime()
    )
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.name || 'Trainer'}`}
        description="Manage your assigned workshops, upcoming sessions, and attendance submissions."
        actions={
          <Link to="/trainer/mark-attendance" className="btn-primary">
            <CheckSquare className="h-4 w-4" />
            Mark Attendance
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            <h2 className="text-sm font-semibold text-teal-deep">Trainer Attendance Analytics</h2>
            <p className="text-xs text-teal-muted">
              Live attendance distribution, session trends, and workshop performance.
            </p>
          </div>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <DonutChartCard
            title="Attendance Overview"
            description="Present, Absent, and Excused distribution across assigned sessions."
            data={trainerAnalytics.overviewData}
            emptyMessage="No attendance records submitted for this period."
          />
          <TrendLineChartCard
            title="Session Attendance Trends"
            description="Attendance percentage across submitted and completed sessions."
            data={trainerAnalytics.sessionTrendData}
            valueLabel="Attendance %"
            color={CHART_COLORS.verified}
            emptyMessage="No submitted sessions yet to plot trends."
          />
          <ComparisonBarChartCard
            title="Workshop-wise Attendance"
            description="Attendance percentage comparison across your assigned workshops."
            data={trainerAnalytics.workshopComparisonData}
            series={[
              {
                key: 'attendance',
                label: 'Attendance %',
                color: CHART_COLORS.verified,
              },
            ]}
            unit="%"
            emptyMessage="No assigned workshop attendance data for this period."
          />
          <ComparisonBarChartCard
            title="Session Performance"
            description="Student attendance breakdown across individual sessions."
            data={trainerAnalytics.sessionPerformanceData}
            series={[
              { key: 'present', label: 'Present', color: CHART_COLORS.present },
              { key: 'absent', label: 'Absent', color: CHART_COLORS.absent },
              { key: 'excused', label: 'Excused', color: CHART_COLORS.excused },
            ]}
            stacked
            emptyMessage="No session attendance records yet."
          />
        </div>
      </div>
      </ScrollReveal>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upcoming Workshop Schedule */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-teal-deep">Upcoming Workshop Schedule</h2>
            <Link
              to="/trainer/sessions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              All Sessions
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {upcomingSessions.length === 0 ? (
            <p className="mt-4 text-sm text-teal-muted">No upcoming assigned sessions scheduled.</p>
          ) : (
            <ul className="mt-4 divide-y divide-surface-gray">
              {upcomingSessions.slice(0, 5).map((s) => {
                const ws = workshopMap.get(String(s.workshopId));
                return (
                  <li key={s.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-teal-deep">{s.title}</p>
                      <p className="truncate text-xs text-teal-muted">
                        {ws?.title || 'Workshop'} · {formatDateTime(s.startTime)}
                      </p>
                    </div>
                    <StatusBadge status={s.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent Activities */}
        <section className="card p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-teal-deep">Recent Attendance Activity</h2>
            <Link
              to="/trainer/attendance-history"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              View History
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentSubmissions.length === 0 ? (
            <p className="mt-4 text-sm text-teal-muted">
              No attendance submissions recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-surface-gray">
              {recentSubmissions.map((item) => (
                <li key={item.sessionId} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-teal-deep">
                      {item.sessionTitle}
                    </p>
                    <p className="text-xs text-teal-muted">
                      {item.workshopTitle} · {item.presentCount} Present, {item.lateCount} Late,{' '}
                      {item.absentCount} Absent
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={item.verificationStatus} />
                    <span className="mt-1 block text-[11px] text-teal-muted">
                      {formatRelativeTime(item.lastSubmittedAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
