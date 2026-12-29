import React, { useEffect, useState } from 'react';
import {
  Award,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { AlertBanner } from '../components/StatusBanner';
import { useAuth } from '../context/AuthContext';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiSuccessResponse,
  Certificate,
  EligibilityStudent,
  Workshop,
} from '../types/api';

export const CertificatesPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Administrator';
  const canAccess = isAdmin || user?.role === 'Coordinator';

  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [selectedWorkshopId, setSelectedWorkshopId] = useState('');
  const [eligible, setEligible] = useState<EligibilityStudent[]>([]);

  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = async () => {
    if (!canAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (selectedWorkshopId) params.workshopId = selectedWorkshopId;

      const [certRes, wsRes] = await Promise.all([
        api.get<ApiSuccessResponse<{ certificates: Certificate[] }>>('/certificates', { params }),
        api.get<ApiSuccessResponse<{ workshops: Workshop[] }>>('/workshops'),
      ]);
      setCertificates(certRes.data.data.certificates);
      setWorkshops(wsRes.data.data.workshops);

      if (selectedWorkshopId) {
        const eligRes = await api.get<ApiSuccessResponse<{ eligible: EligibilityStudent[] }>>(
          `/certificates/workshops/${selectedWorkshopId}/eligible`
        );
        setEligible(eligRes.data.data.eligible);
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
  }, [selectedWorkshopId, canAccess]);

  const handleIssueSingle = async (registrationId: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.post<ApiSuccessResponse<{ certificate: Certificate }>>(
        '/certificates/issue',
        { registrationId }
      );
      setSuccess(`Certificate ${res.data.data.certificate.certificateId} issued.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to issue certificate'));
    }
  };

  const handleBatchIssue = async () => {
    if (!selectedWorkshopId) return;
    setError(null);
    setSuccess(null);
    try {
      if (isAdmin) {
        const res = await api.post<
          ApiSuccessResponse<{ issuedCount: number; skippedCount: number }>
        >('/certificates/issue-batch', { workshopId: selectedWorkshopId });
        setSuccess(
          `Batch issuance complete: ${res.data.data.issuedCount} issued, ${res.data.data.skippedCount} skipped.`
        );
      } else {
        const res = await api.post<ApiSuccessResponse<{ submittedCount: number }>>(
          '/certificates/submit-batch',
          { workshopId: selectedWorkshopId }
        );
        setSuccess(`Submitted ${res.data.data.submittedCount} certificates for approval.`);
      }
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Batch action failed'));
    }
  };

  const handleRetry = async (certId: string) => {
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

  const handleRevoke = async (certId: string, certificateCode: string) => {
    const reason = window.prompt(`Enter revocation reason for ${certificateCode} (min 3 chars):`);
    if (!reason || reason.trim().length < 3) return;
    setError(null);
    setSuccess(null);
    try {
      await api.post(`/certificates/${certId}/revoke`, { reason: reason.trim() });
      setSuccess(`Certificate ${certificateCode} revoked.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Revocation failed'));
    }
  };

  const handleDownload = async (certId: string, certificateCode: string) => {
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

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setVerifyResult(null);
    setError(null);
    try {
      const res = await api.get<
        ApiSuccessResponse<{
          status: string;
          certificate: { certificateId: string; participantName: string; workshopTitle: string } | null;
        }>
      >(`/certificates/verify/${encodeURIComponent(verifyCode.trim())}`);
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
            Certificate Management
          </h1>
          <p className="text-sm text-slate-500">
            Issue, batch-process, download, verify, and revoke verifiable certificates
          </p>
        </div>

        {canAccess && (
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {!canAccess && (
        <AlertBanner
          type="info"
          message="Certificate management endpoints (/certificates) are available to Administrator and Coordinator roles."
        />
      )}

      {error && <AlertBanner type="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onDismiss={() => setSuccess(null)} />}

      {/* Public Verify Lookup */}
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

      {canAccess && (
        <>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <select
              value={selectedWorkshopId}
              onChange={(e) => setSelectedWorkshopId(e.target.value)}
              className="rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm flex-1"
            >
              <option value="">All Workshops</option>
              {workshops.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.title} ({w.status})
                </option>
              ))}
            </select>
            {selectedWorkshopId && (
              <button
                type="button"
                onClick={() => void handleBatchIssue()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white"
              >
                <Award className="w-4 h-4" />
                {isAdmin ? 'Batch Issue Eligible' : 'Submit Batch for Approval'}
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
                            : 'Not issued'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {isAdmin && !item.certificate && (
                            <button
                              type="button"
                              onClick={() => void handleIssueSingle(item.registrationId)}
                              className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-700"
                            >
                              Issue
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

          {/* Certificates List */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center py-14 text-slate-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-violet-600" />
                <span className="text-sm">Loading certificates...</span>
              </div>
            ) : certificates.length === 0 ? (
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
                    {certificates.map((c) => (
                      <tr key={c._id} className="hover:bg-slate-50/70">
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
                          {c.status === 'Issued' && (
                            <button
                              type="button"
                              onClick={() => void handleDownload(c._id, c.certificateId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          )}
                          {isAdmin && c.status !== 'Revoked' && c.status !== 'Issued' && (
                            <button
                              type="button"
                              onClick={() => void handleRetry(c._id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Retry
                            </button>
                          )}
                          {isAdmin && c.status !== 'Revoked' && (
                            <button
                              type="button"
                              onClick={() => void handleRevoke(c._id, c.certificateId)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          )}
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
