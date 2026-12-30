import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, Mail, RefreshCw, Search, X } from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const PAGE_SIZE = 10;

const STATUS_BADGES = {
  OPEN: 'bg-amber-50 text-amber-800 border-amber-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-800 border-blue-200',
  RESOLVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const STATUS_LABELS = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
};

export const ContactMessagesPage = () => {
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [selected, setSelected] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { page, limit: PAGE_SIZE };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get('/admin/contact-messages', { params });
      setMessages(res.data?.data?.messages || []);
      setTotal(Number(res.data?.meta?.total ?? 0));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load contact messages.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const openDetail = async (msg) => {
    setSelected(msg);
    setLoadingDetail(true);
    try {
      const res = await api.get(`/admin/contact-messages/${msg.id}`);
      if (res.data?.data?.message) {
        setSelected(res.data.data.message);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load message details.'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleStatusUpdate = async (id, nextStatus) => {
    setUpdatingStatus(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.patch(`/admin/contact-messages/${id}`, { status: nextStatus });
      const updated = res.data?.data?.message;
      if (updated) {
        setSelected(updated);
        setMessages((prev) => prev.map((m) => (m.id === id ? updated : m)));
      }
      setSuccess(`Status updated to ${STATUS_LABELS[nextStatus] || nextStatus}.`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update contact message status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#013230]">Contact Messages</h1>
          <p className="text-sm text-[#4A6866] mt-1">
            Review inquiries submitted through the public Contact Us form and track resolution status.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMessages}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E8EAE7] bg-white px-4 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3] transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

      <div className="bg-white rounded-2xl border border-[#E8EAE7] p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#4A6866] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by reference, name, email, or subject..."
            className="w-full rounded-xl border border-[#E8EAE7] pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF6A1F]/40"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-[#E8EAE7] px-3.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6A1F]/40 md:w-48"
        >
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-[#E8EAE7] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-[#4A6866] gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading contact messages...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <Mail className="w-10 h-10 text-[#4A6866]/50 mb-3" />
            <p className="text-sm font-semibold text-[#092F2D]">No contact messages found</p>
            <p className="text-xs text-[#4A6866] mt-1">
              Submitted messages from the public Contact page will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#EDF4F3] text-[#013230] text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">Sender</th>
                  <th className="px-4 py-3 font-semibold">Subject & Message</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAE7]">
                {messages.map((msg) => (
                  <tr key={msg.id} className="hover:bg-[#F3EBDD]/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#013230] whitespace-nowrap">
                      {msg.reference}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#092F2D]">{msg.name}</p>
                      <p className="text-xs text-[#4A6866]">{msg.email}</p>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-medium text-[#092F2D] truncate">{msg.subject}</p>
                      <p className="text-xs text-[#4A6866] truncate">{msg.message}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGES[msg.status] || 'bg-gray-50 text-gray-700 border-gray-200'
                        }`}
                      >
                        {STATUS_LABELS[msg.status] || msg.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A6866] whitespace-nowrap">
                      {new Date(msg.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetail(msg)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EAE7] px-3 py-1.5 text-xs font-medium text-[#013230] hover:bg-[#EDF4F3]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#092F2D]/60 p-4">
          <div className="bg-white rounded-2xl border border-[#E8EAE7] shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#E8EAE7] pb-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#FF6A1F]">{selected.reference}</p>
                <h2 className="text-lg font-bold text-[#013230] mt-0.5">{selected.subject}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-[#4A6866] hover:bg-[#EDF4F3]"
                aria-label="Close details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-8 flex items-center justify-center text-[#4A6866] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Loading details...</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4A6866]">Name</p>
                    <p className="text-[#092F2D] font-medium mt-0.5">{selected.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4A6866]">Email</p>
                    <p className="text-[#092F2D] font-medium mt-0.5">{selected.email}</p>
                  </div>
                  {selected.phone && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A6866]">Phone</p>
                      <p className="text-[#092F2D] font-medium mt-0.5">{selected.phone}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4A6866]">Submitted</p>
                    <p className="text-[#092F2D] font-medium mt-0.5">
                      {new Date(selected.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4A6866] mb-1">
                    Message
                  </p>
                  <div className="rounded-xl bg-[#F3EBDD]/40 border border-[#E8EAE7] p-3.5 text-sm text-[#092F2D] whitespace-pre-wrap leading-relaxed">
                    {selected.message}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E8EAE7] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-[#013230]">
                    Status:
                    <select
                      value={selected.status}
                      disabled={updatingStatus}
                      onChange={(e) => handleStatusUpdate(selected.id, e.target.value)}
                      className="rounded-xl border border-[#E8EAE7] px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#FF6A1F]/40"
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="RESOLVED">Resolved</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-xl bg-[#013230] text-white px-4 py-2 text-sm font-medium hover:bg-[#092F2D]"
                  >
                    Close
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
