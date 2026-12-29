import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, RefreshCw, Search, X } from 'lucide-react';
import { AlertBanner, NotIntegratedBadge } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type { ApiSuccessResponse, PublicUser, UserRole, UserStatus } from '../types/api';

interface UsersDirectoryPageProps {
  roleFilter: Extract<UserRole, 'Trainer' | 'Coordinator' | 'Student'>;
  title: string;
  subtitle: string;
}

export const UsersDirectoryPage: React.FC<UsersDirectoryPageProps> = ({
  roleFilter,
  title,
  subtitle,
}) => {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'Administrator';
  const canCreateStaff = isAdmin && (roleFilter === 'Trainer' || roleFilter === 'Coordinator');

  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    institution: '',
    department: '',
  });

  const loadUsers = async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<ApiSuccessResponse<{ users: PublicUser[] }>>('/users');
      setUsers(res.data.data.users.filter((u) => u.role === roleFilter));
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to load ${title.toLowerCase()}`));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [roleFilter, isAdmin]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.institution || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const handleStatusChange = async (userId: string, nextStatus: UserStatus) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.patch<ApiSuccessResponse<{ user: PublicUser }>>(`/users/${userId}/status`, {
        status: nextStatus,
      });
      const updated = res.data.data.user;
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(`Updated ${updated.name} status to ${updated.status}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update user status'));
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ user: PublicUser }>>('/users/staff', {
        ...form,
        role: roleFilter,
      });
      setUsers((prev) => [res.data.data.user, ...prev]);
      setSuccess(`${roleFilter} account created for ${res.data.data.user.name}.`);
      setForm({ name: '', email: '', password: '', phone: '', institution: '', department: '' });
      setShowCreateModal(false);
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to create ${roleFilter.toLowerCase()}`));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{title}</h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canCreateStaff ? (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-violet-600/20 hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              Add {roleFilter}
            </button>
          ) : (
            <NotIntegratedBadge label="Create/Delete Student: Not in backend" />
          )}
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading || !isAdmin}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {!isAdmin && (
        <AlertBanner
          type="info"
          message="The backend GET /users, POST /users/staff, and PATCH /users/:id/status endpoints require the Administrator role."
        />
      )}

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {isAdmin && (
        <>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${title.toLowerCase()} by name, email, institution...`}
                className="w-full rounded-xl bg-white border border-slate-200 pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-violet-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm focus:outline-none focus:border-violet-500"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
                <span className="text-sm">Loading {title.toLowerCase()}...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No {title.toLowerCase()} match your filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Name & Email</th>
                      <th className="px-5 py-3 font-medium">Institution / Dept</th>
                      <th className="px-5 py-3 font-medium">Phone</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Manage Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          <p>{u.institution || '—'}</p>
                          <p className="text-xs text-slate-400">{u.department || ''}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">{u.phone || '—'}</td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : u.status === 'suspended'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <select
                            value={u.status}
                            onChange={(e) => void handleStatusChange(u.id, e.target.value as UserStatus)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:outline-none focus:border-violet-500"
                          >
                            <option value="active">active</option>
                            <option value="inactive">inactive</option>
                            <option value="suspended">suspended</option>
                          </select>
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

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Create {roleFilter} Account</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password * (min 8 chars, letters + numbers)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Institution</label>
                  <input
                    value={form.institution}
                    onChange={(e) => setForm({ ...form, institution: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <input
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : `Create ${roleFilter}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
