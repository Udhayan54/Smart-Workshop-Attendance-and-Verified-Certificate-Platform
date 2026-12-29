import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  LifeBuoy,
  Loader2,
  Presentation,
  RefreshCw,
} from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type { ApiSuccessResponse, DashboardSummary, Workshop } from '../types/api';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canViewSummary = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const workshopsPromise = api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops');
      const summaryPromise = canViewSummary
        ? api.get<ApiSuccessResponse<DashboardSummary>>('/reports/dashboard')
        : Promise.resolve(null);

      const [wsRes, sumRes] = await Promise.all([workshopsPromise, summaryPromise]);
      setWorkshops(wsRes.data.data.workshops);
      if (sumRes) {
        setSummary(sumRes.data.data);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [canViewSummary]);

  const statCards = summary
    ? [
        {
          label: 'Total Workshops',
          value: summary.totalWorkshops,
          sub: `${summary.workshopsByStatus?.Published ?? 0} Published`,
          icon: Presentation,
          accent: 'from-violet-600 to-indigo-600',
        },
        {
          label: 'Active Students',
          value: summary.totalStudents,
          sub: 'Registered student accounts',
          icon: GraduationCap,
          accent: 'from-cyan-500 to-blue-600',
        },
        {
          label: 'Confirmed Registrations',
          value: summary.confirmedRegistrations,
          sub: `${summary.cancelledRegistrations} Cancelled`,
          icon: ClipboardList,
          accent: 'from-emerald-500 to-teal-600',
        },
        {
          label: 'Present Attendance',
          value: summary.presentAttendanceRecords,
          sub: 'Verified check-ins',
          icon: CalendarCheck,
          accent: 'from-violet-500 to-fuchsia-600',
        },
        {
          label: 'Issued Certificates',
          value: summary.issuedCertificates,
          sub: `${summary.revokedCertificates} Revoked`,
          icon: Award,
          accent: 'from-amber-500 to-orange-600',
        },
        {
          label: 'Open Support Tickets',
          value: summary.openTickets,
          sub: 'Open / InProgress / Reopened',
          icon: LifeBuoy,
          accent: 'from-rose-500 to-pink-600',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">
            Live metrics from <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">/api/v1/reports/dashboard</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-xs disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

      {!canViewSummary && (
        <AlertBanner
          type="info"
          message="Dashboard summary statistics (/reports/dashboard) are restricted to Administrator and Coordinator roles. Showing your assigned workshops below."
        />
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
          <span className="text-sm">Loading dashboard metrics...</span>
        </div>
      ) : (
        <>
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                          {card.label}
                        </p>
                        <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
                        <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
                      </div>
                      <div
                        className={`w-11 h-11 rounded-xl bg-gradient-to-br ${card.accent} flex items-center justify-center text-white shadow-md`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Recent Workshops */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Recent Workshops</h2>
              <span className="text-xs text-slate-500">{workshops.length} total</span>
            </div>
            {workshops.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No workshops found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">Title</th>
                      <th className="px-6 py-3 font-medium">Mode</th>
                      <th className="px-6 py-3 font-medium">Seats</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workshops.slice(0, 6).map((w) => (
                      <tr key={w._id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5 font-medium text-slate-900">{w.title}</td>
                        <td className="px-6 py-3.5 capitalize text-slate-600">{w.mode}</td>
                        <td className="px-6 py-3.5 text-slate-600">
                          {w.reservedCount} / {w.capacity}
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200">
                            {w.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
