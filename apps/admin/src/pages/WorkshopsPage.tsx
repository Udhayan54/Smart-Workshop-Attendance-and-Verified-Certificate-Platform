import React, { useEffect, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  CheckCircle,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  X,
  XCircle,
} from 'lucide-react';
import { AlertBanner, NotIntegratedBadge } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiSuccessResponse,
  Category,
  Workshop,
  WorkshopMode,
  WorkshopSession,
} from '../types/api';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const WorkshopsPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrator';
  const canManageSessions = user?.role === 'Administrator' || user?.role === 'Coordinator';

  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    categoryId: '',
    title: '',
    slug: '',
    description: '',
    mode: 'offline' as WorkshopMode,
    venue: '',
    onlineMeetingLink: '',
    capacity: 50,
    eligibilityPercentage: 75,
  });

  const [selectedWorkshop, setSelectedWorkshop] = useState<Workshop | null>(null);
  const [sessions, setSessions] = useState<WorkshopSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    title: '',
    startTime: '',
    endTime: '',
  });
  const [creatingSession, setCreatingSession] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const catUrl = isAdmin ? '/categories?includeInactive=true' : '/categories';
      const [wsRes, catRes] = await Promise.all([
        api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops'),
        api.get<ApiSuccessResponse<{ categories: Category[] }>>(catUrl),
      ]);
      setWorkshops(wsRes.data.data.workshops);
      const cats = catRes.data.data.categories;
      setCategories(cats);
      if (cats.length > 0 && !form.categoryId) {
        setForm((prev) => ({ ...prev, categoryId: cats[0]._id }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load workshops'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        ...form,
        slug: form.slug.trim() || slugify(form.title),
        capacity: Number(form.capacity),
        eligibilityPercentage: Number(form.eligibilityPercentage),
      };
      const res = await api.post<ApiSuccessResponse<{ workshop: Workshop }>>('/workshops', payload);
      setWorkshops((prev) => [res.data.data.workshop, ...prev]);
      setSuccess(`Draft workshop "${res.data.data.workshop.title}" created.`);
      setShowCreate(false);
      setForm({
        categoryId: categories[0]?._id ?? '',
        title: '',
        slug: '',
        description: '',
        mode: 'offline',
        venue: '',
        onlineMeetingLink: '',
        capacity: 50,
        eligibilityPercentage: 75,
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create workshop'));
    } finally {
      setCreating(false);
    }
  };

  const handleLifecycle = async (
    workshopId: string,
    action: 'publish' | 'complete' | 'cancel' | 'archive'
  ) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ workshop: Workshop }>>(
        `/workshops/${workshopId}/${action}`
      );
      const updated = res.data.data.workshop;
      setWorkshops((prev) => prev.map((w) => (w._id === updated._id ? updated : w)));
      setSuccess(`Workshop "${updated.title}" is now ${updated.status}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to ${action} workshop`));
    }
  };

  const openSessionsModal = async (workshop: Workshop) => {
    setSelectedWorkshop(workshop);
    setLoadingSessions(true);
    setError(null);
    try {
      const res = await api.get<
        ApiSuccessResponse<{ workshop: Workshop; sessions: WorkshopSession[] }>
      >(`/workshops/${workshop._id}`);
      setSessions(res.data.data.sessions);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load workshop sessions'));
    } finally {
      setLoadingSessions(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkshop) return;
    setCreatingSession(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ session: WorkshopSession }>>('/sessions', {
        workshopId: selectedWorkshop._id,
        title: sessionForm.title,
        startTime: new Date(sessionForm.startTime).toISOString(),
        endTime: new Date(sessionForm.endTime).toISOString(),
      });
      setSessions((prev) => [...prev, res.data.data.session]);
      setSessionForm({ title: '', startTime: '', endTime: '' });
      setSuccess(`Session "${res.data.data.session.title}" added.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create session'));
    } finally {
      setCreatingSession(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Workshop Management</h1>
          <p className="text-sm text-slate-500">
            Create drafts, manage sessions, and control workshop lifecycle
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NotIntegratedBadge label="Delete Workshop: Not in backend (uses Archive/Cancel)" />
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-violet-600/20 hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              New Workshop
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
            <span className="text-sm">Loading workshops...</span>
          </div>
        ) : workshops.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No workshops found. Create a draft workshop to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Mode</th>
                  <th className="px-5 py-3 font-medium">Seats</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workshops.map((w) => {
                  const catName =
                    typeof w.categoryId === 'object' && w.categoryId !== null
                      ? w.categoryId.name
                      : '—';
                  return (
                    <tr key={w._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{w.title}</p>
                        <p className="text-xs text-slate-500 font-mono">{w.slug}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{catName}</td>
                      <td className="px-5 py-3.5 capitalize text-slate-600">{w.mode}</td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {w.reservedCount} / {w.capacity}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-violet-50 text-violet-700 border border-violet-200">
                          {w.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void openSessionsModal(w)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          Sessions
                        </button>
                        {isAdmin && w.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(w._id, 'publish')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <Rocket className="w-3.5 h-3.5" />
                            Publish
                          </button>
                        )}
                        {isAdmin && w.status === 'Published' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(w._id, 'complete')}
                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-cyan-700"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            Complete
                          </button>
                        )}
                        {isAdmin && (w.status === 'Draft' || w.status === 'Published') && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(w._id, 'cancel')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                        {isAdmin && w.status !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(w._id, 'archive')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            Archive
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Workshop Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Create Draft Workshop</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {categories.length === 0 ? (
              <AlertBanner
                type="info"
                message="No categories found in the database. Create a category via POST /api/v1/categories before creating a workshop."
              />
            ) : (
              <form onSubmit={handleCreateWorkshop} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
                    <input
                      required
                      minLength={3}
                      value={form.title}
                      onChange={(e) =>
                        setForm({ ...form, title: e.target.value, slug: slugify(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Slug *</label>
                    <input
                      required
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Description * (min 10 chars)
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Mode *</label>
                    <select
                      value={form.mode}
                      onChange={(e) => setForm({ ...form, mode: e.target.value as WorkshopMode })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="offline">offline</option>
                      <option value="online">online</option>
                      <option value="hybrid">hybrid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Capacity *</label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={form.capacity}
                      onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Eligibility %
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.eligibilityPercentage}
                      onChange={(e) =>
                        setForm({ ...form, eligibilityPercentage: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Venue</label>
                    <input
                      value={form.venue}
                      onChange={(e) => setForm({ ...form, venue: e.target.value })}
                      placeholder="Required for offline/hybrid"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Meeting Link
                    </label>
                    <input
                      value={form.onlineMeetingLink}
                      onChange={(e) => setForm({ ...form, onlineMeetingLink: e.target.value })}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                  >
                    {creating ? 'Creating...' : 'Create Draft'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Sessions Modal */}
      {selectedWorkshop && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Sessions — {selectedWorkshop.title}
                </h2>
                <p className="text-xs text-slate-500">
                  At least one non-cancelled session is required before publishing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWorkshop(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingSessions ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
                Loading sessions...
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No sessions scheduled yet.</p>
            ) : (
              <div className="space-y-2 mb-5">
                {sessions.map((s) => (
                  <div
                    key={s._id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{s.title}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(s.startTime).toLocaleString()} —{' '}
                        {new Date(s.endTime).toLocaleString()}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {s.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {canManageSessions && (
              <form
                onSubmit={handleCreateSession}
                className="border-t border-slate-100 pt-4 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900">Add Session</h3>
                <input
                  required
                  minLength={2}
                  placeholder="Session title (e.g. Day 1 Morning)"
                  value={sessionForm.title}
                  onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Start Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={sessionForm.startTime}
                      onChange={(e) =>
                        setSessionForm({ ...sessionForm, startTime: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">End Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={sessionForm.endTime}
                      onChange={(e) => setSessionForm({ ...sessionForm, endTime: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingSession}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                  >
                    {creatingSession ? 'Adding...' : 'Add Session'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
