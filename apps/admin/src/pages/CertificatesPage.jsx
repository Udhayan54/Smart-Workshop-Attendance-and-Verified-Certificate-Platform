import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { Pagination } from '../components/Pagination';
import { AlertBanner } from '../components/StatusBanner';
import { api, getApiErrorMessage } from '../services/api';

const PAGE_SIZE = 8;

export const CertificatesPage = () => {
  const [certificates, setCertificates] = useState([]);
  const [studentEligibility, setStudentEligibility] = useState([]);
  const [registrationsMap, setRegistrationsMap] = useState({});
  const [workshops, setWorkshops] = useState([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const [confirmIssueRow, setConfirmIssueRow] = useState(null);
  const [reasonModalRow, setReasonModalRow] = useState(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (selectedWorkshopId) params.workshopId = selectedWorkshopId;

      const [certRes, wsRes, regRes] = await Promise.all([
        api.get('/certificates', { params }),
        api.get('/workshops'),
        api.get('/registrations', { params }),
      ]);

      const certList = certRes.data?.data?.certificates || [];
      const wsList = wsRes.data?.data?.workshops || [];
      const regList = regRes.data?.data?.registrations || [];

      setCertificates(certList);
      setWorkshops(wsList);

      const nextRegMap = {};
      for (const reg of regList) {
        const rid = String(reg.id || reg._id);
        const studentObj = typeof reg.studentId === 'object' && reg.studentId ? reg.studentId : null;
        const wsObj = typeof reg.workshopId === 'object' && reg.workshopId ? reg.workshopId : null;
        nextRegMap[rid] = {
          registrationRef: reg.registrationRef || '—',
          studentName: studentObj?.name || '',
          studentEmail: studentObj?.email || '',
          workshopTitle: wsObj?.title || '',
        };
      }
      setRegistrationsMap(nextRegMap);

      const targetWorkshops = selectedWorkshopId
        ? wsList.filter((w) => String(w.id || w._id) === String(selectedWorkshopId))
        : wsList.filter((w) => w.status === 'Completed');

      if (targetWorkshops.length > 0) {
        const eligResults = await Promise.allSettled(
          targetWorkshops.map(async (w) => {
            const wid = String(w.id || w._id);
            const res = await api.get(`/attendance/workshops/${wid}/eligibility`);
            return {
              workshopId: wid,
              workshopTitle: w.title,
              students: res.data?.data?.students || [],
            };
          })
        );

        const mergedStudents = [];
        for (const result of eligResults) {
          if (result.status === 'fulfilled') {
            for (const item of result.value.students) {
              mergedStudents.push({
                ...item,
                workshopId: result.value.workshopId,
                workshopTitle: result.value.workshopTitle,
              });
            }
          }
        }
        setStudentEligibility(mergedStudents);
      } else {
        setStudentEligibility([]);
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

  const unifiedRows = useMemo(() => {
    const certByRegId = new Map();
    for (const c of certificates) {
      const rid =
        typeof c.registrationId === 'object' && c.registrationId
          ? String(c.registrationId._id || c.registrationId.id)
          : String(c.registrationId || '');
      if (rid) certByRegId.set(rid, c);
    }

    const eligByRegId = new Map();
    for (const item of studentEligibility) {
      if (item.registrationId) {
        eligByRegId.set(String(item.registrationId), item);
      }
    }

    const studentRows = [];
    for (const item of studentEligibility) {
      const rid = String(item.registrationId || '');
      if (!rid || certByRegId.has(rid)) continue;
      const regInfo = registrationsMap[rid];
      studentRows.push({
        rowKey: `student-${rid}`,
        certId: null,
        registrationId: rid,
        registrationRef: item.registrationRef || regInfo?.registrationRef || '—',
        certificateId: 'Pending Approval',
        isPendingEligible: true,
        isEligible: Boolean(item.isEligible),
        requiredPercentage: item.requiredPercentage ?? 75,
        studentName: item.student?.name || regInfo?.studentName || '—',
        studentEmail: item.student?.email || regInfo?.studentEmail || '—',
        workshopTitle: item.workshopTitle || regInfo?.workshopTitle || '—',
        attendancePercentage: item.attendancePercentage ?? 0,
        status: 'Pending',
        rawStatus: 'Pending',
        revokeReason: '',
      });
    }

    const certRows = certificates.map((c) => {
      const cid = String(c._id || c.id);
      const rid =
        typeof c.registrationId === 'object' && c.registrationId
          ? String(c.registrationId._id || c.registrationId.id)
          : String(c.registrationId || '');
      const regInfo = registrationsMap[rid];
      const eligInfo = eligByRegId.get(rid);
      const wsObj = typeof c.workshopId === 'object' && c.workshopId ? c.workshopId : null;
      const displayStatus = c.status === 'PendingApproval' ? 'Pending' : c.status;

      return {
        rowKey: cid,
        certId: cid,
        registrationId: rid,
        registrationRef: eligInfo?.registrationRef || regInfo?.registrationRef || '—',
        certificateId: c.certificateId,
        isPendingEligible: false,
        isEligible: eligInfo ? Boolean(eligInfo.isEligible) : true,
        requiredPercentage: eligInfo?.requiredPercentage ?? 75,
        studentName: c.studentNameSnapshot || regInfo?.studentName || '—',
        studentEmail: eligInfo?.student?.email || regInfo?.studentEmail || '—',
        workshopTitle: c.workshopTitleSnapshot || wsObj?.title || regInfo?.workshopTitle || '—',
        attendancePercentage: c.attendancePercentageSnapshot ?? eligInfo?.attendancePercentage ?? 0,
        status: displayStatus,
        rawStatus: c.status,
        revokeReason: c.revokeReason || '',
      };
    });

    return [...studentRows, ...certRows];
  }, [certificates, studentEligibility, registrationsMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (row.certificateId || '').toLowerCase().includes(q) ||
        (row.studentName || '').toLowerCase().includes(q) ||
        (row.studentEmail || '').toLowerCase().includes(q) ||
        (row.workshopTitle || '').toLowerCase().includes(q) ||
        (row.registrationRef || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedRows, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleApproveClick = (row) => {
    setError(null);
    setSuccess(null);
    if (row.status === 'Issued') {
      setSuccess(
        `Certificate ${row.certificateId} is already Issued for ${row.studentName}. No duplicate certificate was created.`
      );
      return;
    }
    if (row.status === 'Revoked' || row.status === 'Rejected') {
      setError(
        `Cannot approve ${row.studentName}: certificate is already ${row.status.toLowerCase()}.`
      );
      return;
    }
    if (row.isEligible === false) {
      setError(
        `Eligibility warning: ${row.studentName} has ${row.attendancePercentage}% attendance (minimum ${row.requiredPercentage}% required).`
      );
      return;
    }
    setConfirmIssueRow(row);
  };

  const handleRejectClick = (row) => {
    setError(null);
    setSuccess(null);
    if (row.status === 'Issued') {
      setError(
        `Certificate ${row.certificateId} is already Issued. Use the Revoke button to invalidate it.`
      );
      return;
    }
    if (row.status === 'Revoked' || row.status === 'Rejected') {
      setError(
        `Certificate for ${row.studentName} is already ${row.status.toLowerCase()}.`
      );
      return;
    }
    openReasonModal(row, 'reject');
  };

  const handleConfirmApproveAndIssue = async () => {
    if (!confirmIssueRow?.registrationId) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post('/certificates/issue', {
        registrationId: confirmIssueRow.registrationId,
      });
      const issuedCert = res.data?.data?.certificate;
      setSuccess(
        `Certificate ${issuedCert?.certificateId || ''} approved & issued for ${confirmIssueRow.studentName}.`
      );
      setConfirmIssueRow(null);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to approve & issue certificate'));
    } finally {
      setSubmitting(false);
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

  const openReasonModal = (row, mode) => {
    setReasonModalRow({ ...row, mode });
    setReasonText('');
    setReasonError(null);
  };

  const handleSubmitReason = async (e) => {
    e.preventDefault();
    const trimmed = reasonText.trim();
    if (trimmed.length < 3) {
      setReasonError('Please enter a reason of at least 3 characters.');
      return;
    }

    setSubmitting(true);
    setReasonError(null);
    setError(null);
    setSuccess(null);
    try {
      if (reasonModalRow.mode === 'reject') {
        if (reasonModalRow.certId) {
          await api.post(`/certificates/${reasonModalRow.certId}/reject`, { reason: trimmed });
        } else {
          await api.post('/certificates/reject', {
            registrationId: reasonModalRow.registrationId,
            reason: trimmed,
          });
        }
        setSuccess(`Certificate request for ${reasonModalRow.studentName} rejected.`);
      } else {
        await api.post(`/certificates/${reasonModalRow.certId}/revoke`, { reason: trimmed });
        setSuccess(`Certificate ${reasonModalRow.certificateId} revoked.`);
      }
      setReasonModalRow(null);
      setReasonText('');
      await loadData();
    } catch (err) {
      setReasonError(getApiErrorMessage(err, 'Action failed'));
    } finally {
      setSubmitting(false);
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
          <h1 className="text-2xl font-bold text-[#092F2D] tracking-tight">
            Certificate Approval
          </h1>
          <p className="text-sm text-[#4A6866]">
            Review eligible students, approve & issue PDFs, reject/revoke, and verify certificate IDs
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      <form
        onSubmit={handleVerify}
        className="flex flex-col sm:flex-row gap-3 rounded-2xl bg-white border border-[#E8EAE7] p-4 shadow-sm"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#4A6866] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value)}
            placeholder="Verify Certificate ID (e.g. CERT-2026-...)"
            className="w-full rounded-xl border border-[#E8EAE7] pl-10 pr-4 py-2 text-sm font-mono"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-[#FF6A1F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E55A14]"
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
          <Search className="w-4 h-4 text-[#4A6866] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Certificate ID, student, email, reg ref, or workshop..."
            className="w-full rounded-xl bg-white border border-[#E8EAE7] pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={selectedWorkshopId}
          onChange={(e) => {
            setSelectedWorkshopId(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm"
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
          className="rounded-xl bg-white border border-[#E8EAE7] px-3.5 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Issued">Issued</option>
          <option value="Rejected">Rejected</option>
          <option value="Revoked">Revoked</option>
          <option value="Failed">Failed</option>
        </select>
        {selectedWorkshopId && (
          <button
            type="button"
            onClick={() => void handleBatchIssue()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white"
          >
            <Award className="w-4 h-4" />
            Batch Approve & Issue
          </button>
        )}
      </div>

      {/* Certificates & Pending Approvals Table */}
      <div className="rounded-2xl bg-white border border-[#E8EAE7] shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-[#4A6866] gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#013230]" />
            <span className="text-sm">Loading certificates...</span>
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4A6866]">
            No pending or issued certificates found for the selected filters.
          </div>
        ) : (
          <div className="w-full">
            <table className="w-full table-fixed text-left text-xs">
              <thead className="bg-[#F9F5EE] text-[11px] uppercase text-[#4A6866]">
                <tr>
                  <th className="w-[15%] px-3 py-2.5 font-medium">Certificate ID</th>
                  <th className="w-[19%] px-3 py-2.5 font-medium">Student</th>
                  <th className="w-[18%] px-3 py-2.5 font-medium">Workshop</th>
                  <th className="w-[12%] px-3 py-2.5 font-medium">Reg Ref</th>
                  <th className="w-[9%] px-3 py-2.5 font-medium">Attendance</th>
                  <th className="w-[9%] px-3 py-2.5 font-medium">Status</th>
                  <th className="w-[18%] px-3 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAE7]">
                {paginated.map((row) => (
                  <tr key={row.rowKey} className="hover:bg-[#F9F5EE]/50 align-middle">
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-[#092F2D] break-all">
                      {row.isPendingEligible ? (
                        <span className="text-[#4A6866] font-sans font-normal italic break-normal">
                          Not issued yet
                        </span>
                      ) : (
                        row.certificateId
                      )}
                    </td>
                    <td className="px-3 py-2.5 break-words">
                      <p className="font-medium text-[#092F2D] leading-snug">{row.studentName}</p>
                      <p className="text-[11px] text-[#4A6866] break-all leading-snug">{row.studentEmail}</p>
                    </td>
                    <td className="px-3 py-2.5 text-[#4A6866] break-words leading-snug">
                      {row.workshopTitle}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#4A6866] break-all">
                      {row.registrationRef}
                    </td>
                    <td className="px-3 py-2.5 text-[#092F2D] font-medium">
                      <span>{row.attendancePercentage}%</span>
                      {row.status === 'Pending' && row.isEligible === false && (
                        <p className="text-[10px] font-normal text-rose-600 leading-tight mt-0.5">
                          Ineligible (&lt;{row.requiredPercentage}%)
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                          row.status === 'Issued'
                            ? 'bg-[#EDF4F3] text-[#013230] border-[#E8EAE7]'
                            : row.status === 'Revoked' || row.status === 'Rejected' || row.status === 'Failed'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {row.status}
                      </span>
                      {row.revokeReason && (
                        <p className="mt-1 text-[10px] text-rose-700 break-words leading-tight" title={row.revokeReason}>
                          Reason: {row.revokeReason}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right align-middle">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex flex-row items-center justify-end flex-nowrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApproveClick(row)}
                            className="inline-flex items-center justify-center gap-1 h-7 rounded-md bg-[#013230] px-2.5 text-[11px] font-medium text-white hover:bg-[#092F2D] whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectClick(row)}
                            className="inline-flex items-center justify-center gap-1 h-7 rounded-md border border-rose-200 px-2.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                          >
                            <XCircle className="w-3 h-3 shrink-0" />
                            Reject
                          </button>
                        </div>
                        {row.status === 'Issued' && row.certId && (
                          <div className="flex flex-row items-center justify-end flex-nowrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDownload(row.certId, row.certificateId)}
                              className="inline-flex items-center justify-center gap-1 h-7 rounded-md border border-[#E8EAE7] px-2.5 text-[11px] font-medium text-[#092F2D] hover:bg-[#EDF4F3] whitespace-nowrap shrink-0"
                            >
                              <Download className="w-3 h-3 shrink-0" />
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => openReasonModal(row, 'revoke')}
                              className="inline-flex items-center justify-center gap-1 h-7 rounded-md border border-rose-200 px-2.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0"
                            >
                              <ShieldAlert className="w-3 h-3 shrink-0" />
                              Revoke
                            </button>
                          </div>
                        )}
                        {row.status === 'Failed' && row.certId && (
                          <div className="flex flex-row items-center justify-end flex-nowrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRetry(row.certId)}
                              className="inline-flex items-center justify-center gap-1 h-7 rounded-md border border-[#E8EAE7] px-2.5 text-[11px] font-medium text-[#092F2D] hover:bg-[#EDF4F3] whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-3 h-3 shrink-0" />
                              Retry
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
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

      {/* Confirmation Dialog for Approve & Issue */}
      {confirmIssueRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E8EAE7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#092F2D]">Confirm Certificate Issuance</h2>
              <button
                type="button"
                onClick={() => setConfirmIssueRow(null)}
                className="text-[#4A6866] hover:text-[#092F2D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#4A6866]">
              Are you sure you want to approve and issue a verified certificate for this student?
            </p>
            <div className="rounded-xl bg-[#F9F5EE] border border-[#E8EAE7] p-3.5 text-sm space-y-1">
              <p>
                <span className="font-semibold text-[#092F2D]">Student:</span>{' '}
                {confirmIssueRow.studentName} ({confirmIssueRow.studentEmail})
              </p>
              <p>
                <span className="font-semibold text-[#092F2D]">Workshop:</span>{' '}
                {confirmIssueRow.workshopTitle}
              </p>
              <p>
                <span className="font-semibold text-[#092F2D]">Registration Ref:</span>{' '}
                <span className="font-mono">{confirmIssueRow.registrationRef}</span>
              </p>
              <p>
                <span className="font-semibold text-[#092F2D]">Attendance:</span>{' '}
                {confirmIssueRow.attendancePercentage}%
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmIssueRow(null)}
                disabled={submitting}
                className="rounded-xl border border-[#E8EAE7] px-4 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmApproveAndIssue()}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FF6A1F] hover:bg-[#E55A14] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Issuing...' : 'Approve & Issue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reason Modal for Reject / Revoke */}
      {reasonModalRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E8EAE7] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#092F2D]">
                {reasonModalRow.mode === 'reject' ? 'Reject Certificate' : 'Revoke Certificate'}
              </h2>
              <button
                type="button"
                onClick={() => setReasonModalRow(null)}
                className="text-[#4A6866] hover:text-[#092F2D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F9F5EE] border border-[#E8EAE7] p-3 text-xs space-y-1 text-[#4A6866]">
              <p>
                <span className="font-semibold text-[#092F2D]">Student:</span>{' '}
                {reasonModalRow.studentName}
              </p>
              <p>
                <span className="font-semibold text-[#092F2D]">Workshop:</span>{' '}
                {reasonModalRow.workshopTitle}
              </p>
              {!reasonModalRow.isPendingEligible && (
                <p>
                  <span className="font-semibold text-[#092F2D]">Certificate ID:</span>{' '}
                  <span className="font-mono">{reasonModalRow.certificateId}</span>
                </p>
              )}
            </div>
            <form onSubmit={handleSubmitReason} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#092F2D] mb-1">
                  Reason (required, min 3 characters) *
                </label>
                <textarea
                  rows={3}
                  value={reasonText}
                  onChange={(e) => {
                    setReasonText(e.target.value);
                    setReasonError(null);
                  }}
                  placeholder="Enter reason for rejection or revocation..."
                  className="w-full rounded-xl border border-[#E8EAE7] px-3 py-2 text-sm"
                />
                {reasonError && <p className="mt-1 text-xs text-rose-600">{reasonError}</p>}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReasonModalRow(null)}
                  disabled={submitting}
                  className="rounded-xl border border-[#E8EAE7] px-4 py-2 text-sm font-medium text-[#092F2D] hover:bg-[#EDF4F3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting
                    ? 'Submitting...'
                    : reasonModalRow.mode === 'reject'
                      ? 'Confirm Reject'
                      : 'Confirm Revoke'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
