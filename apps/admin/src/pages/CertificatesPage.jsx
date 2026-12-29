import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const PAGE_SIZE = 8;

export const CertificatesPage = () => {
  const [certificates, setCertificates] = useState([]);
  const [workshops, setWorkshops] = useState([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [eligible, setEligible] = useState([]);

  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (selectedWorkshopId) params.workshopId = selectedWorkshopId;

      const [certRes, wsRes] = await Promise.all([
        api.get('/certificates', { params }),
        api.get('/workshops'),
      ]);
      setCertificates(certRes.data.data.certificates || []);
      setWorkshops(wsRes.data.data.workshops || []);

      if (selectedWorkshopId) {
        const eligRes = await api.get(`/certificates/workshops/${selectedWorkshopId}/eligible`);
        setEligible(eligRes.data.data.eligible || []);
      } else {
        setEligible([]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load certificates'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [selectedWorkshopId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certificates.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.certificateId.toLowerCase().includes(q) ||
        (c.studentNameSnapshot || '').toLowerCase().includes(q) ||
        (c.workshopTitleSnapshot || '').toLowerCase().includes(q)
      );
    });
  }, [certificates, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleApproveAndIssue = async (registrationId) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/certificates/issue', { registrationId });
      setSuccess(`Certificate ${res.data.data.certificate.certificateId} approved & issued.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to approve & issue certificate'));
    }
  };

  const handleBatchIssue = async () => {
    if (!selectedWorkshopId) return;
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/certificates/issue-batch', { workshopId: selectedWorkshopId });
      setSuccess(
        `Batch approval complete: ${res.data.data.issuedCount} issued, ${res.data.data.skippedCount} skipped.`
      );
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Batch approval failed'));
    }
  };

  const handleRetry = async (certId) => {
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/certificates/${certId}/retry`);
      setSuccess('Certificate PDF generation retried.');
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Retry failed'));
    }
  };

  const handleRevoke = async (certId, certificateCode) => {
    const reason = window.prompt(
      `Enter rejection/revocation reason for ${certificateCode} (min 3 chars):`
    );
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/certificates/${certId}/revoke`, { reason: reason.trim() });
      setSuccess(`Certificate ${certificateCode} rejected/revoked.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Revocation failed'));
    }
  };

  const handleDownload = async (certId, certificateCode) => {
    setError(null);
    try {
      const res = await api.get(`/certificates/${certId}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${certificateCode}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to download certificate PDF'));
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setVerifyResult(null);
    setError(null);
    try {
      const res = await api.get(`/certificates/verify/${encodeURIComponent(verifyCode.trim())}`);
      const { status, certificate } = res.data.data;
      setVerifyResult(
        certificate
          ? `${status}: ${certificate.certificateId} — ${certificate.participantName} (${certificate.workshopTitle})`
          : `Verification status: ${status}`
      );
    } catch (err) {
      setError(getApiErrorMessage(err, 'Verification lookup failed'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Certificate Approval
          </h1>
          <p className="text-sm text-slate-500">
            Review requests, approve & issue PDFs, reject/revoke, and verify certificate IDs
          </p>
        </div>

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

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      <form
        onSubmit={handleVerify}
        className="flex flex-col sm:flex-row gap-3 rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value)}
            placeholder="Verify Certificate ID (e.g. CERT-2026-...)"
            className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Verify ID
        </button>
      </form>
      {verifyResult && (
        <AlertBanner type="info" message={verifyResult} onDismiss={() => setVerifyResult(null)} />
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Certificate ID, student, or workshop..."
            className="w-full rounded-xl bg-white border border-slate-200 pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={selectedWorkshopId}
          onChange={(e) => {
            setSelectedWorkshopId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
        >
          <option value="">All Workshops</option>
          {workshops.map((w) => (
            <option key={w.id || w._id} value={w.id || w._id}>
              {w.title} ({w.status})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="PendingApproval">PendingApproval</option>
          <option value="Issued">Issued</option>
          <option value="Failed">Failed</option>
          <option value="Revoked">Revoked</option>
        </select>
        {selectedWorkshopId && (
          <button
            type="button"
            onClick={() => void handleBatchIssue()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white"
          >
            <Award className="w-4 h-4" />
            Batch Approve & Issue
          </button>
        )}
      </div>

      {selectedWorkshopId && eligible.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">
              Eligible Students for Selected Workshop
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Attendance</th>
                  <th className="px-5 py-3 font-medium">Certificate</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {eligible.map((item) => (
                  <tr key={item.registrationId}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{item.student.name}</p>
                      <p className="text-xs text-slate-500">{item.student.email}</p>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{item.attendancePercentage}%</td>
                    <td className="px-5 py-3 text-xs">
                      {item.certificate
                        ? `${item.certificate.certificateId} (${item.certificate.status})`
                        : 'Pending'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {(!item.certificate || item.certificate.status === 'PendingApproval') && (
                        <button
                          type="button"
                          onClick={() => void handleApproveAndIssue(item.registrationId)}
                          className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-700"
                        >
                          Approve & Issue
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Certificates Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
            <span className="text-sm">Loading certificates...</span>
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No certificates found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Certificate ID</th>
                  <th className="px-5 py-3 font-medium">Participant</th>
                  <th className="px-5 py-3 font-medium">Workshop</th>
                  <th className="px-5 py-3 font-medium">Attendance</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((c) => {
                  const cid = c._id || c.id;
                  return (
                    <tr key={cid} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-800">
                        {c.certificateId}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {c.studentNameSnapshot}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{c.workshopTitleSnapshot}</td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {c.attendancePercentageSnapshot}%
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                            c.status === 'Issued'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : c.status === 'Revoked'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                        {c.status === 'PendingApproval' && c.registrationId && (
                          <button
                            type="button"
                            onClick={() => void handleApproveAndIssue(c.registrationId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <Award className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}
                        {c.status === 'Issued' && (
                          <button
                            type="button"
                            onClick={() => void handleDownload(cid, c.certificateId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        )}
                        {c.status === 'Failed' && (
                          <button
                            type="button"
                            onClick={() => void handleRetry(cid)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retry
                          </button>
                        )}
                        {c.status !== 'Revoked' && (
                          <button
                            type="button"
                            onClick={() => void handleRevoke(cid, c.certificateId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Reject / Revoke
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
    </div>
  );
};
