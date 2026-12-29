import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import {
  staffAttendanceService,
  staffRegistrationsService,
  staffWorkshopsService,
} from '@/services/endpoints';
import { StaffRegistration, StaffWorkshop } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

export function CoordinatorStudentsPage() {
  const [registrations, setRegistrations] = useState<StaffRegistration[]>([]);
  const [workshops, setWorkshops] = useState<StaffWorkshop[]>([]);
  const [pctByReg, setPctByReg] = useState<Map<string, number>>(new Map());
  const [workshopFilter, setWorkshopFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ws, regs] = await Promise.all([
        staffWorkshopsService.list(),
        staffRegistrationsService.listForCoordinator(),
      ]);
      setWorkshops(ws);
      setRegistrations(regs);

      const eligLists = await Promise.all(
        ws.map(async (w) => {
          try {
            return await staffAttendanceService.getWorkshopEligibility(w.id);
          } catch {
            return [];
          }
        })
      );
      const map = new Map<string, number>();
      for (const list of eligLists) {
        for (const item of list) {
          map.set(item.registrationId, item.attendancePercentage);
        }
      }
      setPctByReg(map);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load workshop students.'));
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registrations.filter((r) => {
      const wId =
        typeof r.workshopId === 'object' && r.workshopId
          ? r.workshopId.id || r.workshopId._id || ''
          : String(r.workshopId);
      if (workshopFilter && wId !== workshopFilter) return false;
      if (!q) return true;
      const stu = typeof r.studentId === 'object' && r.studentId ? r.studentId : null;
      return (
        r.registrationRef.toLowerCase().includes(q) ||
        (stu?.name || '').toLowerCase().includes(q) ||
        (stu?.email || '').toLowerCase().includes(q)
      );
    });
  }, [registrations, workshopFilter, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workshop Students"
        description="Registered students belonging to your assigned workshops."
      />

      <div className="card flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or registration ID..."
            className="input-field pl-10"
          />
        </div>
        <select
          value={workshopFilter}
          onChange={(e) => setWorkshopFilter(e.target.value)}
          aria-label="Filter by workshop"
          className="input-field sm:w-64"
        >
          <option value="">All Assigned Workshops</option>
          {workshops.map((w) => (
            <option key={w.id} value={w.id}>
              {w.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <PageLoader label="Loading students..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No students found"
          description="No registrations matched your current filter."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Student Name</th>
                  <th className="px-5 py-3.5 font-semibold">Email</th>
                  <th className="px-5 py-3.5 font-semibold">Registration ID</th>
                  <th className="px-5 py-3.5 font-semibold">Workshop</th>
                  <th className="px-5 py-3.5 font-semibold">Attendance</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {filtered.map((reg) => {
                  const stu =
                    typeof reg.studentId === 'object' && reg.studentId ? reg.studentId : null;
                  const ws =
                    typeof reg.workshopId === 'object' && reg.workshopId ? reg.workshopId : null;
                  return (
                    <tr key={reg.id} className="hover:bg-cream-light/50">
                      <td className="px-5 py-3.5 font-semibold text-teal-deep">
                        {stu?.name || 'Student'}
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{stu?.email || '—'}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-teal-muted">
                        {reg.registrationRef}
                      </td>
                      <td className="px-5 py-3.5 text-teal-dark">{ws?.title || 'Workshop'}</td>
                      <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                        {reg.status === 'Confirmed' ? `${pctByReg.get(reg.id) ?? 0}%` : '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={reg.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
