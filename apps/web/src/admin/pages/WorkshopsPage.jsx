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
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner } from '../components/StatusBanner';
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
  const [createdWorkshopId, setCreatedWorkshopId] = useState(null);
  const [modalError, setModalError] = useState(null);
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
  const emptyDraftSession = () => ({
    title: '',
    date: '',
    startTime: '',
    endTime: '',
    trainerId: '',
    saved: false,
  });
  const [draftSessions, setDraftSessions] = useState([emptyDraftSession()]);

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
    setCreatedWorkshopId(null);
    setModalError(null);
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
    setDraftSessions([emptyDraftSession()]);
    setShowCreate(true);
  };

  const openEditModal = (w) => {
    setEditingWorkshop(w);
    setCreatedWorkshopId(null);
    setModalError(null);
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

  const handleAddDraftSession = () => {
    setModalError(null);
    setDraftSessions((prev) => [...prev, emptyDraftSession()]);
  };

  const handleRemoveDraftSession = (index) => {
    setModalError(null);
    setDraftSessions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDraftSessionChange = (index, field, value) => {
    setModalError(null);
    setDraftSessions((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  };

  const validateDraftSessions = () => {
    if (draftSessions.length < 1) {
      return 'At least one session is required before creating a draft workshop.';
    }
    for (let i = 0; i < draftSessions.length; i += 1) {
      const s = draftSessions[i];
      if (s.saved) continue;
      const num = i + 1;
      if (!s.title.trim() || s.title.trim().length < 2) {
        return `Session ${num}: Title must be at least 2 characters.`;
      }
      if (!s.date) {
        return `Session ${num}: Date is required.`;
      }
      if (!s.startTime || !s.endTime) {
        return `Session ${num}: Start time and end time are required.`;
      }
      const startDt = new Date(`${s.date}T${s.startTime}`);
      const endDt = new Date(`${s.date}T${s.endTime}`);
      if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
        return `Session ${num}: Invalid date or time.`;
      }
      if (endDt <= startDt) {
        return `Session ${num}: End time must be later than start time.`;
      }
    }
    return null;
  };

  const handleSaveWorkshop = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setModalError(null);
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
        setShowCreate(false);
        return;
      }

      const sessionValidationErr = validateDraftSessions();
      if (sessionValidationErr) {
        setModalError(sessionValidationErr);
        return;
      }

      let workshopId = createdWorkshopId;
      let createdTitle = form.title.trim();

      if (!workshopId) {
        const wsRes = await api.post('/workshops', payload);
        const createdWs = wsRes.data.data.workshop;
        workshopId = createdWs.id || createdWs._id;
        createdTitle = createdWs.title;
        setCreatedWorkshopId(workshopId);
        setWorkshops((prev) => [createdWs, ...prev]);
      }

      const updatedSessions = [...draftSessions];
      for (let i = 0; i < updatedSessions.length; i += 1) {
        const s = updatedSessions[i];
        if (s.saved) continue;
        try {
          await api.post('/sessions', {
            workshopId,
            title: s.title.trim(),
            trainerId: s.trainerId || null,
            startTime: new Date(`${s.date}T${s.startTime}`).toISOString(),
            endTime: new Date(`${s.date}T${s.endTime}`).toISOString(),
          });
          updatedSessions[i] = { ...s, saved: true };
          setDraftSessions([...updatedSessions]);
        } catch (sessErr) {
          setDraftSessions([...updatedSessions]);
          const msg = getApiErrorMessage(sessErr, 'Failed to create session');
          setModalError(
            `Workshop "${createdTitle}" was saved, but Session ${i + 1} failed: ${msg}. Fix it and click Retry Save Sessions (no duplicate workshop will be created).`
          );
          return;
        }
      }

      setCreatedWorkshopId(null);
      setSuccess(
        `Draft workshop "${createdTitle}" and ${updatedSessions.length} session(s) created.`
      );
      setShowCreate(false);
    } catch (err) {
      setModalError(getApiErrorMessage(err, 'Failed to save workshop'));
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
          <h1 className="text-2xl font-bold text-[#092F2D] tracking-tight">Workshop Management</h1>
          <p className="text-sm text-[#4A6866]">
            Create, edit, inspect, assign staff, and manage workshop lifecycle statuses
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3] whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="admin-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm whitespace-nowrap transition-opacity"
          >
            <Plus className="w-4 h-4" />
            Create Workshop
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#4A6866] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search workshops by title, slug, or venue..."
            className="w-full rounded-xl bg-white border border-[#E8EAE7] pl-10 pr-4 py-2.5 text-sm text-[#092F2D] focus:border-[#013230] focus:outline-none focus:ring-2 focus:ring-[#013230]/15"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2.5 text-sm text-[#092F2D] focus:border-[#013230] focus:outline-none focus:ring-2 focus:ring-[#013230]/15"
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
          className="rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2.5 text-sm text-[#092F2D] focus:border-[#013230] focus:outline-none focus:ring-2 focus:ring-[#013230]/15"
        >
          <option value="all">All Modes</option>
          <option value="offline">Offline</option>
          <option value="online">Online</option>
          <option value="hybrid">Hybrid</option>
        </select>
      </div>

      <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-[#4A6866] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
            <span className="text-sm">Loading workshops...</span>
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4A6866]">
            No workshops match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F9F5EE] text-xs uppercase text-[#4A6866]">
                <tr>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Seats</th>
                  <th className="px-4 py-3 font-medium whitespace-nowrap">Status</th>
                  <th className="px-5 py-3 font-medium text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAE7]">
                {paginated.map((w) => {
                  const wid = w.id || w._id;
                  const catName =
                    typeof w.categoryId === 'object' && w.categoryId !== null
                      ? w.categoryId.name
                      : '—';
                  return (
                    <tr key={wid} className="hover:bg-[#F9F5EE]/50">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#092F2D]">{w.title}</p>
                        <p className="text-xs text-[#4A6866] mt-0.5">
                          <span className="inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium bg-[#EDF4F3] text-[#013230] mr-1.5">
                            {catName}
                          </span>
                          <span className="capitalize">{w.mode}</span>
                          <span className="mx-1.5 text-[#E8EAE7]">·</span>
                          <span className="font-mono text-[#4A6866]">{w.slug}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-[#092F2D] whitespace-nowrap">
                        {w.reservedCount} / {w.capacity}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium bg-[#EDF4F3] text-[#013230] border border-[#E8EAE7]">
                          {w.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDetailsModal(w)}
                            title="View workshop details"
                            aria-label="View workshop details"
                            className="inline-flex items-center justify-center rounded-lg border border-[#E8EAE7] p-1.5 text-[#4A6866] hover:bg-[#EDF4F3] hover:text-[#013230] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(w)}
                            title="Edit workshop"
                            aria-label="Edit workshop"
                            className="inline-flex items-center justify-center rounded-lg border border-[#E8EAE7] p-1.5 text-[#4A6866] hover:bg-[#EDF4F3] hover:text-[#013230] transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openStaffModal(w)}
                            title="Assign trainers & coordinators"
                            aria-label="Assign trainers & coordinators"
                            className="inline-flex items-center justify-center rounded-lg border border-[#E8EAE7] p-1.5 text-[#4A6866] hover:bg-[#EDF4F3] hover:text-[#013230] transition-colors"
                          >
                            <UserPlus className="w-4 h-4" />
                          </button>
                          {w.status === 'Draft' && (
                            <button
                              type="button"
                              onClick={() => void handleLifecycle(wid, 'publish')}
                              className="admin-btn-publish inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                            >
                              <Rocket className="w-3.5 h-3.5" />
                              Publish
                            </button>
                          )}
                          {w.status === 'Published' && (
                            <button
                              type="button"
                              onClick={() => void handleLifecycle(wid, 'complete')}
                              className="admin-btn-complete inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              Complete
                            </button>
                          )}
                          {(w.status === 'Draft' || w.status === 'Published') && (
                            <button
                              type="button"
                              onClick={() => void handleLifecycle(wid, 'cancel')}
                              title="Cancel workshop"
                              aria-label="Cancel workshop"
                              className="admin-btn-cancel inline-flex items-center justify-center rounded-lg border p-1.5 transition-colors"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                          {w.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => void handleLifecycle(wid, 'archive')}
                              title="Archive workshop"
                              aria-label="Archive workshop"
                              className="inline-flex items-center justify-center rounded-lg border border-[#E8EAE7] p-1.5 text-[#4A6866] hover:bg-[#EDF4F3] hover:text-[#013230] transition-colors"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 max-h-[90vh] overflow-y-auto">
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

            {modalError && (
              <div className="mb-4">
                <AlertBanner
                  type="error"
                  message={modalError}
                  onDismiss={() => setModalError(null)}
                />
              </div>
            )}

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

                {!editingWorkshop && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">Sessions *</h3>
                        <p className="text-xs text-slate-500">
                          Add at least one session so this workshop can be published.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddDraftSession}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Session
                      </button>
                    </div>

                    {draftSessions.length === 0 ? (
                      <p className="text-xs text-rose-600">
                        No sessions added. Click &ldquo;+ Add Session&rdquo; to add at least one.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {draftSessions.map((sess, idx) => (
                          <div
                            key={idx}
                            className={`rounded-xl border p-3.5 space-y-2.5 ${
                              sess.saved
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-900">
                                Session {idx + 1} {sess.saved ? '· Saved' : ''}
                              </span>
                              {!sess.saved && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDraftSession(idx)}
                                  title="Remove session"
                                  aria-label={`Remove session ${idx + 1}`}
                                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Session Title *
                                </label>
                                <input
                                  type="text"
                                  disabled={sess.saved}
                                  value={sess.title}
                                  onChange={(e) =>
                                    handleDraftSessionChange(idx, 'title', e.target.value)
                                  }
                                  placeholder="e.g. Day 1 Morning"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Trainer (Optional)
                                </label>
                                <select
                                  disabled={sess.saved}
                                  value={sess.trainerId}
                                  onChange={(e) =>
                                    handleDraftSessionChange(idx, 'trainerId', e.target.value)
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                >
                                  <option value="">Workshop default trainers</option>
                                  {trainers.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.email})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Session Date *
                                </label>
                                <input
                                  type="date"
                                  disabled={sess.saved}
                                  value={sess.date}
                                  onChange={(e) =>
                                    handleDraftSessionChange(idx, 'date', e.target.value)
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Start Time *
                                </label>
                                <input
                                  type="time"
                                  disabled={sess.saved}
                                  value={sess.startTime}
                                  onChange={(e) =>
                                    handleDraftSessionChange(idx, 'startTime', e.target.value)
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  End Time *
                                </label>
                                <input
                                  type="time"
                                  disabled={sess.saved}
                                  value={sess.endTime}
                                  onChange={(e) =>
                                    handleDraftSessionChange(idx, 'endTime', e.target.value)
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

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
                    className="rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {saving
                      ? 'Saving...'
                      : editingWorkshop
                        ? 'Save Changes'
                        : createdWorkshopId
                          ? 'Retry Save Sessions'
                          : 'Create Draft'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Details & Sessions Modal */}
      {detailWorkshop && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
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

            <h3 className="text-sm font-semibold text-[#092F2D] mb-2 flex items-center gap-1.5">
              <CalendarPlus className="w-4 h-4 text-[#013230]" />
              Sessions ({detailSessions.length})
            </h3>

            {loadingDetail ? (
              <div className="py-6 flex items-center justify-center gap-2 text-[#4A6866] text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-[#013230]" />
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
                  className="rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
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
                  className="rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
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
