import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const STATUS_BADGE = {
  pending_approval: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
};

const STATUS_LABEL = {
  pending_approval: 'Pending Approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export default function CertificatesPage() {
  const [certificates, setCertificates] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [checkModalOpen, setCheckModalOpen] = useState(false);
  const [checkForm, setCheckForm] = useState({ studentId: '', courseId: '' });
  const [eligibility, setEligibility] = useState(null);
  const [checking, setChecking] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectedReason, setRejectedReason] = useState('');
  const [decidingId, setDecidingId] = useState('');
  const [downloadingId, setDownloadingId] = useState('');

  const { showToast } = useToast();

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [certRes, stuRes, crsRes] = await Promise.all([
        apiClient.get('/certificates'),
        apiClient.get('/students'),
        apiClient.get('/courses'),
      ]);
      setCertificates(certRes.data?.data || []);
      setStudents(stuRes.data?.data?.students || []);
      setCourses(crsRes.data?.data?.courses || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load certificates'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredCertificates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return certificates.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (!q) return true;
      const sName = (c.studentId?.userId?.name || c.studentName || '').toLowerCase();
      const cTitle = (c.courseId?.title || c.courseTitle || '').toLowerCase();
      const certNo = (c.certificateNumber || '').toLowerCase();
      return sName.includes(q) || cTitle.includes(q) || certNo.includes(q);
    });
  }, [certificates, statusFilter, searchQuery]);

  async function handleCheckEligibility() {
    if (!checkForm.studentId || !checkForm.courseId) {
      showToast('Select both student and course', 'error');
      return;
    }
    setChecking(true);
    setEligibility(null);
    try {
      const res = await apiClient.get('/certificates/eligibility', {
        params: { studentId: checkForm.studentId, courseId: checkForm.courseId },
      });
      setEligibility(res.data?.data || null);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to check eligibility'), 'error');
    } finally {
      setChecking(false);
    }
  }

  async function handleCreateRequest() {
    if (!checkForm.studentId || !checkForm.courseId) return;
    setRequesting(true);
    try {
      await apiClient.post('/certificates/request', checkForm);
      showToast('Certificate request created and staff notified', 'success');
      setCheckModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to create certificate request'), 'error');
    } finally {
      setRequesting(false);
    }
  }

  async function handleApprove(cert) {
    setDecidingId(cert._id);
    try {
      await apiClient.patch(`/certificates/${cert._id}/decision`, { decision: 'approved' });
      showToast('Certificate approved and issued', 'success');
      await loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to approve certificate'), 'error');
    } finally {
      setDecidingId('');
    }
  }

  function openRejectModal(cert) {
    setRejectTarget(cert);
    setRejectedReason('');
    setRejectModalOpen(true);
  }

  async function handleRejectSubmit(e) {
    e.preventDefault();
    if (!rejectTarget) return;
    setDecidingId(rejectTarget._id);
    try {
      await apiClient.patch(`/certificates/${rejectTarget._id}/decision`, {
        decision: 'rejected',
        rejectedReason: rejectedReason.trim(),
      });
      showToast('Certificate request rejected', 'success');
      setRejectModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reject certificate'), 'error');
    } finally {
      setDecidingId('');
    }
  }

  async function handleDownloadPdf(cert) {
    setDownloadingId(cert._id);
    try {
      const res = await apiClient.get(`/certificates/${cert._id}/pdf`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `certificate-${cert.certificateNumber || cert._id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download certificate PDF'), 'error');
    } finally {
      setDownloadingId('');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Course Certificates</h1>
          <p className="text-sm text-slate-500">
            Verify full fee payment & course completion, manage staff/admin approvals, and download PDF certificates
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setCheckForm({ studentId: '', courseId: '' });
              setEligibility(null);
              setCheckModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-600"
          >
            <Plus className="h-4 w-4" />
            Check Eligibility / Request
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: '', label: 'All' },
            { id: 'pending_approval', label: 'Pending Approval' },
            { id: 'approved', label: 'Approved' },
            { id: 'rejected', label: 'Rejected' },
          ].map((st) => (
            <button
              key={st.id || 'all'}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                statusFilter === st.id
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, course, cert no..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-700 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Fee Paid</th>
              <th className="px-4 py-3">Topics Completed</th>
              <th className="px-4 py-3">Certificate No</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  Loading certificates...
                </td>
              </tr>
            ) : filteredCertificates.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                  No certificate records found.
                </td>
              </tr>
            ) : (
              filteredCertificates.map((cert) => (
                <tr key={cert._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">
                      {cert.studentId?.userId?.name || cert.studentName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {cert.studentId?.userId?.email || cert.studentEmail}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {cert.courseId?.title || cert.courseTitle}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        cert.feePaid
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {cert.feePaid ? '100% Paid' : 'Pending'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {cert.completedTopicsCount} / {cert.totalTopicsCount}
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                    {cert.certificateNumber || '-'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[cert.status] || 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {STATUS_LABEL[cert.status] || cert.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {cert.status !== 'approved' && (
                        <button
                          type="button"
                          disabled={decidingId === cert._id}
                          onClick={() => handleApprove(cert)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Approve
                        </button>
                      )}
                      {cert.status === 'pending_approval' && (
                        <button
                          type="button"
                          disabled={decidingId === cert._id}
                          onClick={() => openRejectModal(cert)}
                          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          <XCircle className="h-3 w-3" />
                          Reject
                        </button>
                      )}
                      {cert.status === 'approved' && (
                        <button
                          type="button"
                          disabled={downloadingId === cert._id}
                          onClick={() => handleDownloadPdf(cert)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingId === cert._id ? 'Downloading...' : 'PDF'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* CHECK ELIGIBILITY & REQUEST MODAL */}
      <Modal
        open={checkModalOpen}
        onClose={() => setCheckModalOpen(false)}
        title="Check Certificate Eligibility"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Student</label>
            <select
              value={checkForm.studentId}
              onChange={(e) => {
                setCheckForm((prev) => ({ ...prev, studentId: e.target.value }));
                setEligibility(null);
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Select student</option>
              {students.map((s) => {
                const sid = s.id || s._id;
                return (
                  <option key={sid} value={sid}>
                    {s.name} ({s.email})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Course</label>
            <select
              value={checkForm.courseId}
              onChange={(e) => {
                setCheckForm((prev) => ({ ...prev, courseId: e.target.value }));
                setEligibility(null);
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={handleCheckEligibility}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {checking ? 'Checking...' : 'Check Fee & Course Completion'}
          </button>

          {eligibility && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Full Fee Paid:</span>
                <span className={eligibility.feePaid ? 'font-bold text-emerald-700' : 'font-bold text-rose-600'}>
                  {eligibility.feePaid ? 'Yes (100% Paid)' : `No (Balance: INR ${eligibility.feeSummary?.balance || 0})`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Course Topics Completed:</span>
                <span
                  className={
                    eligibility.courseCompleted ? 'font-bold text-emerald-700' : 'font-bold text-rose-600'
                  }
                >
                  {eligibility.completedTopicsCount} / {eligibility.totalTopicsCount}
                </span>
              </div>

              {eligibility.eligible ? (
                <button
                  type="button"
                  disabled={requesting}
                  onClick={handleCreateRequest}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#10B981] py-2 font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Award className="h-4 w-4" />
                  {requesting ? 'Submitting...' : 'Create Approval Request (Notify Staff)'}
                </button>
              ) : (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  Both 100% fee payment and all topics completed are required before issuing a certificate.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* REJECT MODAL */}
      <Modal
        open={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Certificate Request"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Rejection Reason
            </label>
            <textarea
              rows={2}
              value={rejectedReason}
              onChange={(e) => setRejectedReason(e.target.value)}
              placeholder="Reason for rejecting certificate request"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(decidingId)}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
