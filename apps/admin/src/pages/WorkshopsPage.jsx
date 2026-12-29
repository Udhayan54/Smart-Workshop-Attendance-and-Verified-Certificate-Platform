import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  CheckCircle,
  Edit3,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner, NotIntegratedBadge } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const PAGE_SIZE = 8;

export const WorkshopsPage = () => {
  const [workshops, setWorkshops] = useState([]);
  const [categories, setCategories] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [editingWorkshop, setEditingWorkshop] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    categoryId: '',
    title: '',
    slug: '',
    description: '',
    mode: 'offline',
    venue: '',
    onlineMeetingLink: '',
    capacity: 50,
    eligibilityPercentage: 75,
  });

  const [detailWorkshop, setDetailWorkshop] = useState(null);
  const [detailSessions, setDetailSessions] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [sessionForm, setSessionForm] = useState({ title: '', startTime: '', endTime: '' });
  const [creatingSession, setCreatingSession] = useState(false);

  const [staffModalWorkshop, setStaffModalWorkshop] = useState(null);
  const [selectedTrainers, setSelectedTrainers] = useState([]);
  const [selectedCoordinators, setSelectedCoordinators] = useState([]);
  const [savingStaff, setSavingStaff] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [wsRes, catRes, usrRes] = await Promise.allSettled([
        api.get('/workshops'),
        api.get('/categories?includeInactive=true'),
        api.get('/users'),
      ]);

      if (wsRes.status === 'rejected') {
        setError(getApiErrorMessage(wsRes.reason, 'Failed to load workshops'));
      } else {
        setWorkshops(wsRes.value.data.data.workshops || []);
      }

      if (catRes.status === 'fulfilled') {
        const cats = catRes.value.data.data.categories || [];
        setCategories(cats);
        if (cats.length > 0 && !form.categoryId) {
          setForm((prev) => ({ ...prev, categoryId: cats[0]._id || cats[0].id }));
        }
      }

      if (usrRes.status === 'fulfilled') {
        setStaffUsers(usrRes.value.data.data.users || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workshops.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (modeFilter !== 'all' && w.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.slug.toLowerCase().includes(q) ||
        (w.venue || '').toLowerCase().includes(q)
      );
    });
  }, [workshops, search, statusFilter, modeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openCreateModal = () => {
    setEditingWorkshop(null);
    setForm({
      categoryId: categories[0]?._id || categories[0]?.id || '',
      title: '',
      slug: '',
      description: '',
      mode: 'offline',
      venue: '',
      onlineMeetingLink: '',
      capacity: 50,
      eligibilityPercentage: 75,
    });
    setShowCreate(true);
  };

  const openEditModal = (w) => {
    setEditingWorkshop(w);
    setForm({
      categoryId:
        typeof w.categoryId === 'object' && w.categoryId !== null
          ? w.categoryId._id || w.categoryId.id
          : w.categoryId,
      title: w.title,
      slug: w.slug,
      description: w.description || '',
      mode: w.mode,
      venue: w.venue || '',
      onlineMeetingLink: w.onlineMeetingLink || '',
      capacity: w.capacity,
      eligibilityPercentage: w.eligibilityPercentage,
    });
    setShowCreate(true);
  };

  const handleSaveWorkshop = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        ...form,
        slug: form.slug.trim() || slugify(form.title),
        capacity: Number(form.capacity),
        eligibilityPercentage: Number(form.eligibilityPercentage),
      };

      if (editingWorkshop) {
        const wid = editingWorkshop.id || editingWorkshop._id;
        if (editingWorkshop.status !== 'Draft') {
          delete payload.eligibilityPercentage;
        }
        const res = await api.patch(`/workshops/${wid}`, payload);
        const updated = res.data.data.workshop;
        setWorkshops((prev) =>
          prev.map((w) => ((w.id || w._id) === (updated.id || updated._id) ? updated : w))
        );
        setSuccess(`Workshop "${updated.title}" updated.`);
      } else {
        const res = await api.post('/workshops', payload);
        setWorkshops((prev) => [res.data.data.workshop, ...prev]);
        setSuccess(`Draft workshop "${res.data.data.workshop.title}" created.`);
      }
      setShowCreate(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save workshop'));
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycle = async (workshopId, action) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post(`/workshops/${workshopId}/${action}`);
      const updated = res.data.data.workshop;
      setWorkshops((prev) =>
        prev.map((w) => ((w.id || w._id) === (updated.id || updated._id) ? updated : w))
      );
      setSuccess(`Workshop "${updated.title}" is now ${updated.status}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, `Failed to ${action} workshop`));
    }
  };

  const openDetailsModal = async (w) => {
    const wid = w.id || w._id;
    setDetailWorkshop(w);
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await api.get(`/workshops/${wid}`);
      setDetailWorkshop(res.data.data.workshop);
      setDetailSessions(res.data.data.sessions || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load workshop details'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!detailWorkshop) return;
    setCreatingSession(true);
    setError(null);
    setSuccess(null);
    try {
      const wid = detailWorkshop.id || detailWorkshop._id;
      const res = await api.post('/sessions', {
        workshopId: wid,
        title: sessionForm.title,
        startTime: new Date(sessionForm.startTime).toISOString(),
        endTime: new Date(sessionForm.endTime).toISOString(),
      });
      setDetailSessions((prev) => [...prev, res.data.data.session]);
      setSessionForm({ title: '', startTime: '', endTime: '' });
      setSuccess(`Session "${res.data.data.session.title}" added.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create session'));
    } finally {
      setCreatingSession(false);
    }
  };

  const openStaffModal = (w) => {
    setStaffModalWorkshop(w);
    setSelectedTrainers(
      (w.trainerIds || []).map((t) => (typeof t === 'object' ? t._id || t.id : t))
    );
    setSelectedCoordinators(
      (w.coordinatorIds || []).map((c) => (typeof c === 'object' ? c._id || c.id : c))
    );
  };

  const toggleStaffId = (id, list, setter) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    if (!staffModalWorkshop) return;
    setSavingStaff(true);
    setError(null);
    setSuccess(null);
    try {
      const wid = staffModalWorkshop.id || staffModalWorkshop._id;
      const res = await api.patch(`/workshops/${wid}/staff`, {
        trainerIds: selectedTrainers,
        coordinatorIds: selectedCoordinators,
      });
      const updated = res.data.data.workshop;
      setWorkshops((prev) =>
        prev.map((w) => ((w.id || w._id) === (updated.id || updated._id) ? updated : w))
      );
      setSuccess(`Staff assignments updated for "${updated.title}".`);
      setStaffModalWorkshop(null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to assign staff'));
    } finally {
      setSavingStaff(false);
    }
  };

  const trainers = staffUsers.filter((u) => u.role === 'Trainer' && u.status === 'active');
  const coordinators = staffUsers.filter(
    (u) => u.role === 'Coordinator' && u.status === 'active'
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Workshop Management</h1>
          <p className="text-sm text-slate-500">
            Create, edit, inspect, assign staff, and manage workshop lifecycle statuses
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <NotIntegratedBadge label="Delete Workshop: Not in backend (use Cancel / Archive)" />
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-violet-600/20 hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            Create Workshop
          </button>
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

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search workshops by title, slug, or venue..."
            className="w-full rounded-xl bg-white border border-slate-200 pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Published">Published</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
          <option value="Archived">Archived</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => {
            setModeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
        >
          <option value="all">All Modes</option>
          <option value="offline">Offline</option>
          <option value="online">Online</option>
          <option value="hybrid">Hybrid</option>
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
            <span className="text-sm">Loading workshops...</span>
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No workshops match your filters.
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
                {paginated.map((w) => {
                  const wid = w.id || w._id;
                  const catName =
                    typeof w.categoryId === 'object' && w.categoryId !== null
                      ? w.categoryId.name
                      : '—';
                  return (
                    <tr key={wid} className="hover:bg-slate-50/70">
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
                          onClick={() => void openDetailsModal(w)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(w)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openStaffModal(w)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Staff
                        </button>
                        {w.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(wid, 'publish')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <Rocket className="w-3.5 h-3.5" />
                            Publish
                          </button>
                        )}
                        {w.status === 'Published' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(wid, 'complete')}
                            className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-cyan-700"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            Complete
                          </button>
                        )}
                        {(w.status === 'Draft' || w.status === 'Published') && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(wid, 'cancel')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                        {w.status !== 'Archived' && (
                          <button
                            type="button"
                            onClick={() => void handleLifecycle(wid, 'archive')}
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
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Create / Edit Workshop Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingWorkshop ? 'Edit Workshop' : 'Create Draft Workshop'}
              </h2>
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
                message="No categories found in MongoDB. Create a category via POST /api/v1/categories first."
              />
            ) : (
              <form onSubmit={handleSaveWorkshop} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={form.categoryId}
                    onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c._id || c.id} value={c._id || c.id}>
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
                        setForm({
                          ...form,
                          title: e.target.value,
                          slug: editingWorkshop ? form.slug : slugify(e.target.value),
                        })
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
                      onChange={(e) => setForm({ ...form, mode: e.target.value })}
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
                      disabled={editingWorkshop && editingWorkshop.status !== 'Draft'}
                      value={form.eligibilityPercentage}
                      onChange={(e) =>
                        setForm({ ...form, eligibilityPercentage: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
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
                    disabled={saving}
                    className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : editingWorkshop ? 'Save Changes' : 'Create Draft'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Details & Sessions Modal */}
      {detailWorkshop && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{detailWorkshop.title}</h2>
                <p className="text-xs text-slate-500">
                  {detailWorkshop.status} · {detailWorkshop.mode} · {detailWorkshop.reservedCount}/
                  {detailWorkshop.capacity} seats · Min {detailWorkshop.eligibilityPercentage}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailWorkshop(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-700 mb-4">{detailWorkshop.description}</p>

            <h3 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4 text-violet-600" />
              Sessions ({detailSessions.length})
            </h3>

            {loadingDetail ? (
              <div className="py-6 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-violet-600" />
                Loading sessions...
              </div>
            ) : detailSessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No sessions yet (at least 1 session is required to publish).
              </p>
            ) : (
              <div className="space-y-2 mb-5">
                {detailSessions.map((s) => (
                  <div
                    key={s._id || s.id}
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

            <form
              onSubmit={handleCreateSession}
              className="border-t border-slate-100 pt-4 space-y-3"
            >
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Add Session
              </h4>
              <input
                required
                minLength={2}
                placeholder="Session title"
                value={sessionForm.title}
                onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="datetime-local"
                  required
                  value={sessionForm.startTime}
                  onChange={(e) => setSessionForm({ ...sessionForm, startTime: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  type="datetime-local"
                  required
                  value={sessionForm.endTime}
                  onChange={(e) => setSessionForm({ ...sessionForm, endTime: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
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
          </div>
        </div>
      )}

      {/* Assign Staff Modal */}
      {staffModalWorkshop && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Assign Staff — {staffModalWorkshop.title}
              </h2>
              <button
                type="button"
                onClick={() => setStaffModalWorkshop(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Trainers</p>
                {trainers.length === 0 ? (
                  <p className="text-xs text-slate-500">No active trainers found.</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5">
                    {trainers.map((t) => (
                      <label key={t.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selectedTrainers.includes(t.id)}
                          onChange={() => toggleStaffId(t.id, selectedTrainers, setSelectedTrainers)}
                        />
                        <span>{t.name}</span>
                        <span className="text-xs text-slate-400">({t.email})</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Coordinators</p>
                {coordinators.length === 0 ? (
                  <p className="text-xs text-slate-500">No active coordinators found.</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5">
                    {coordinators.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={selectedCoordinators.includes(c.id)}
                          onChange={() =>
                            toggleStaffId(c.id, selectedCoordinators, setSelectedCoordinators)
                          }
                        />
                        <span>{c.name}</span>
                        <span className="text-xs text-slate-400">({c.email})</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStaffModalWorkshop(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                  {savingStaff ? 'Saving...' : 'Save Assignments'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
