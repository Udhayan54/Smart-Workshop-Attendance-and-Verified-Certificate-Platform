import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Calendar,
  CalendarCheck,
  Clock,
  GraduationCap,
  Loader2,
  Presentation,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

export const DashboardPage = () => {
  const [summary, setSummary] = useState(null);
  const [workshops, setWorkshops] = useState([]);
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [certificates, setCertificates] = useState([]);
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

  const totalTrainers = users.filter((u) => u.role === 'Trainer').length;
  const totalCoordinators = users.filter((u) => u.role === 'Coordinator').length;
  const totalStudents =
    summary?.totalStudents ?? users.filter((u) => u.role === 'Student').length;
  const totalWorkshops = summary?.totalWorkshops ?? workshops.length;

  const upcomingWorkshops = workshops.filter(
    (w) => w.status === 'Published' || w.status === 'Draft'
  );
  const pendingAttendance = sessions.filter(
    (s) => s.status !== 'Finalized' && s.status !== 'Cancelled'
  ).length;
  const pendingCertificates = certificates.filter(
    (c) => c.status === 'PendingApproval'
  ).length;

  const statCards = [
    {
      label: 'Total Workshops',
      value: totalWorkshops,
      sub: `${summary?.workshopsByStatus?.Published ?? upcomingWorkshops.length} Published`,
      icon: Presentation,
      iconBg: 'bg-[#013230] text-white',
      to: '/admin/workshops',
    },
    {
      label: 'Total Students',
      value: totalStudents,
      sub: `${summary?.confirmedRegistrations ?? 0} Confirmed Registrations`,
      icon: GraduationCap,
      iconBg: 'bg-[#EDF4F3] text-[#013230]',
      to: '/admin/reports',
    },
    {
      label: 'Total Trainers',
      value: totalTrainers,
      sub: `${users.filter((u) => u.role === 'Trainer' && u.status === 'active').length} Active`,
      icon: UserCheck,
      iconBg: 'bg-[#013230] text-white',
      to: '/admin/trainers',
    },
    {
      label: 'Total Coordinators',
      value: totalCoordinators,
      sub: `${users.filter((u) => u.role === 'Coordinator' && u.status === 'active').length} Active`,
      icon: ShieldCheck,
      iconBg: 'bg-[#EDF4F3] text-[#013230]',
      to: '/admin/coordinators',
    },
    {
      label: 'Upcoming Workshops',
      value: upcomingWorkshops.length,
      sub: 'Draft & Published',
      icon: Calendar,
      iconBg: 'bg-[#FF6A1F] text-[#092F2D]',
      to: '/admin/workshops',
    },
    {
      label: 'Pending Attendance Approvals',
      value: pendingAttendance,
      sub: 'Unfinalized sessions',
      icon: CalendarCheck,
      iconBg: 'bg-amber-100 text-amber-800',
      to: '/admin/attendance',
    },
    {
      label: 'Pending Certificate Approvals',
      value: pendingCertificates,
      sub: `${summary?.issuedCertificates ?? 0} Issued total`,
      icon: Award,
      iconBg: 'bg-amber-100 text-amber-800',
      to: '/admin/certificates',
    },
  ];

  const workshopStatusCounts = ['Draft', 'Published', 'Completed', 'Cancelled', 'Archived'].map(
    (status) => ({
      status,
      count: workshops.filter((w) => w.status === status).length,
    })
  );
  const maxWsCount = Math.max(1, ...workshopStatusCounts.map((s) => s.count));

  const certStatusCounts = ['PendingApproval', 'Issued', 'Failed', 'Revoked'].map((status) => ({
    status,
    count: certificates.filter((c) => c.status === status).length,
  }));
  const maxCertCount = Math.max(1, ...certStatusCounts.map((c) => c.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#092F2D] tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-[#4A6866]">
            Live platform overview from MongoDB via{' '}
            <code className="text-xs bg-[#EDF4F3] text-[#013230] px-1.5 py-0.5 rounded">/api/v1</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#E8EAE7] px-4 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3] shadow-xs disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-[#4A6866] gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
          <span className="text-sm">Loading dashboard analytics...</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  to={card.to}
                  className="rounded-2xl bg-white border border-[#E8EAE7] p-5 shadow-xs hover:shadow-md hover:border-[#013230]/30 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-[#4A6866]">
                        {card.label}
                      </p>
                      <p className="mt-2 text-3xl font-bold text-[#092F2D]">{card.value}</p>
                      <p className="mt-1 text-xs text-[#4A6866]">{card.sub}</p>
                    </div>
                    <div
                      className={`w-10 h-10 rounded-xl ${card.iconBg} flex items-center justify-center shadow-xs shrink-0`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white border border-[#E8EAE7] p-6 shadow-xs">
              <h2 className="text-base font-semibold text-[#092F2D] mb-4">
                Workshops by Status
              </h2>
              <div className="space-y-3">
                {workshopStatusCounts.map((item) => (
                  <div key={item.status} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium text-[#4A6866]">
                      <span>{item.status}</span>
                      <span className="text-[#092F2D] font-semibold">{item.count}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EDF4F3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#013230] transition-all duration-500"
                        style={{ width: `${(item.count / maxWsCount) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E8EAE7] p-6 shadow-xs">
              <h2 className="text-base font-semibold text-[#092F2D] mb-4">
                Certificate Pipeline Status
              </h2>
              <div className="space-y-3">
                {certStatusCounts.map((item) => (
                  <div key={item.status} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium text-[#4A6866]">
                      <span>{item.status}</span>
                      <span className="text-[#092F2D] font-semibold">{item.count}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EDF4F3] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#FF6A1F] transition-all duration-500"
                        style={{ width: `${(item.count / maxCertCount) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Upcoming Workshops Table */}
          <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8EAE7] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#013230]" />
                <h2 className="text-base font-semibold text-[#092F2D]">Upcoming Workshops</h2>
              </div>
              <Link
                to="/admin/workshops"
                className="text-xs font-semibold text-[#013230] hover:text-[#FF6A1F]"
              >
                Manage All →
              </Link>
            </div>
            {upcomingWorkshops.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#4A6866]">
                No upcoming workshops found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F9F5EE] text-xs uppercase text-[#4A6866]">
                    <tr>
                      <th className="px-6 py-3 font-medium">Title</th>
                      <th className="px-6 py-3 font-medium">Mode</th>
                      <th className="px-6 py-3 font-medium">Capacity</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAE7]">
                    {upcomingWorkshops.slice(0, 6).map((w) => (
                      <tr key={w.id || w._id} className="hover:bg-[#F9F5EE]/50">
                        <td className="px-6 py-3.5 font-medium text-[#092F2D]">{w.title}</td>
                        <td className="px-6 py-3.5 capitalize text-[#4A6866]">{w.mode}</td>
                        <td className="px-6 py-3.5 text-[#4A6866]">
                          {w.reservedCount} / {w.capacity}
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-[#EDF4F3] text-[#013230] border border-[#E8EAE7]">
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
