import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const FEE_STATUS_BADGE = {
  paid: 'bg-emerald-50 text-emerald-700',
  partial: 'bg-amber-50 text-amber-700',
  unpaid: 'bg-rose-50 text-rose-700',
};

const REQ_STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
};

const PAYMENT_MODES = ['online', 'cash', 'upi', 'card', 'bank_transfer', 'other'];

function getStudentName(student) {
  return student?.userId?.name || student?.name || 'Student';
}

function getStudentEmail(student) {
  return student?.userId?.email || student?.email || '';
}

export default function FeeManagementPage() {
  const [activeTab, setActiveTab] = useState('fees');
  const [loading, setLoading] = useState(true);

  const [studentFees, setStudentFees] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [reqStatusFilter, setReqStatusFilter] = useState('');

  // Thresholds state
  const [thresholdCourseId, setThresholdCourseId] = useState('');
  const [courseTopics, setCourseTopics] = useState([]);
  const [thresholdForm, setThresholdForm] = useState({
    targetType: 'topic',
    topicId: '',
    chapterId: '',
    requiredPercentage: 25,
    note: '',
  });
  const [savingThreshold, setSavingThreshold] = useState(false);

  // Revise Fee Modal
  const [reviseModalOpen, setReviseModalOpen] = useState(false);
  const [selectedFee, setSelectedFee] = useState(null);
  const [reviseForm, setReviseForm] = useState({
    originalFee: '',
    discountAmount: '',
    reason: '',
  });
  const [savingRevision, setSavingRevision] = useState(false);

  // Record Payment Modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    studentId: '',
    courseId: '',
    amount: '',
    paymentMode: 'upi',
    transactionRef: '',
    note: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  // Access Inspector Modal
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessData, setAccessData] = useState(null);

  // Request Decision Modal
  const [decisionModalOpen, setDecisionModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [decisionForm, setDecisionForm] = useState({
    decision: 'approved',
    approvedDiscountAmount: '',
    adminNote: '',
    reason: '',
  });
  const [savingDecision, setSavingDecision] = useState(false);

  const [downloadingId, setDownloadingId] = useState('');
  const { showToast } = useToast();

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    try {
      const [feesRes, coursesRes, studentsRes, reqRes, recRes] = await Promise.all([
        apiClient.get('/fees/students'),
        apiClient.get('/courses'),
        apiClient.get('/students'),
        apiClient.get('/fees/requests'),
        apiClient.get('/fees/receipts'),
      ]);
      setStudentFees(feesRes.data?.data || []);
      const courseList = coursesRes.data?.data?.courses || [];
      setCourses(courseList);
      setStudents(studentsRes.data?.data?.students || []);
      setRequests(reqRes.data?.data || []);
      setReceipts(recRes.data?.data || []);
      setThresholdCourseId((prev) => prev || courseList[0]?._id || '');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load fee management data'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  const loadCourseThresholds = useCallback(
    async (courseId) => {
      if (!courseId) {
        setAllocations([]);
        setCourseTopics([]);
        return;
      }
      try {
        const [allocRes, sylRes] = await Promise.all([
          apiClient.get('/fees/allocations', { params: { courseId } }),
          apiClient.get('/syllabus', { params: { courseId } }),
        ]);
        setAllocations(allocRes.data?.data?.allocations || []);
        setCourseTopics(sylRes.data?.data?.topics || []);
      } catch (err) {
        showToast(getApiErrorMessage(err, 'Failed to load course unlock rules'), 'error');
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (thresholdCourseId) {
      loadCourseThresholds(thresholdCourseId);
    }
  }, [thresholdCourseId, loadCourseThresholds]);

  const filteredFees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentFees.filter((f) => {
      if (statusFilter && f.status !== statusFilter) return false;
      if (!q) return true;
      const sName = getStudentName(f.studentId).toLowerCase();
      const sEmail = getStudentEmail(f.studentId).toLowerCase();
      const cTitle = (f.courseId?.title || '').toLowerCase();
      return sName.includes(q) || sEmail.includes(q) || cTitle.includes(q);
    });
  }, [studentFees, searchQuery, statusFilter]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      if (reqStatusFilter && r.status !== reqStatusFilter) return false;
      if (!q) return true;
      const sName = getStudentName(r.studentId).toLowerCase();
      const cTitle = (r.courseId?.title || '').toLowerCase();
      return sName.includes(q) || cTitle.includes(q) || (r.reason || '').toLowerCase().includes(q);
    });
  }, [requests, reqStatusFilter, searchQuery]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return receipts.filter((r) => {
      if (!q) return true;
      return (
        (r.receiptNumber || '').toLowerCase().includes(q) ||
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.courseTitle || '').toLowerCase().includes(q)
      );
    });
  }, [receipts, searchQuery]);

  const selectedTopicChapters = useMemo(() => {
    const found = courseTopics.find((t) => t._id === thresholdForm.topicId);
    return found?.chapters || [];
  }, [courseTopics, thresholdForm.topicId]);

  function openReviseModal(fee) {
    setSelectedFee(fee);
    setReviseForm({
      originalFee: String(fee.originalFee ?? 0),
      discountAmount: String(fee.discountAmount ?? 0),
      reason: '',
    });
    setReviseModalOpen(true);
  }

  async function handleReviseSubmit(e) {
    e.preventDefault();
    if (!selectedFee) return;
    if (!reviseForm.reason.trim()) {
      showToast('Reason is required for fee revision', 'error');
      return;
    }
    setSavingRevision(true);
    try {
      await apiClient.patch('/fees/student-fee', {
        studentId: selectedFee.studentId?._id || selectedFee.studentId,
        courseId: selectedFee.courseId?._id || selectedFee.courseId,
        originalFee: Number(reviseForm.originalFee),
        discountAmount: Number(reviseForm.discountAmount),
        reason: reviseForm.reason.trim(),
      });
      showToast('Student fee revised successfully', 'success');
      setReviseModalOpen(false);
      await loadBaseData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to revise fee'), 'error');
    } finally {
      setSavingRevision(false);
    }
  }

  function openPaymentModal(prefillFee = null) {
    setPaymentForm({
      studentId: prefillFee ? prefillFee.studentId?._id || prefillFee.studentId : '',
      courseId: prefillFee ? prefillFee.courseId?._id || prefillFee.courseId : '',
      amount: prefillFee && prefillFee.balance > 0 ? String(prefillFee.balance) : '',
      paymentMode: 'upi',
      transactionRef: '',
      note: '',
    });
    setPaymentModalOpen(true);
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!paymentForm.studentId || !paymentForm.courseId || Number(paymentForm.amount) <= 0) {
      showToast('Student, course, and positive amount are required', 'error');
      return;
    }
    setSavingPayment(true);
    try {
      const res = await apiClient.post('/fees/payments', {
        studentId: paymentForm.studentId,
        courseId: paymentForm.courseId,
        amount: Number(paymentForm.amount),
        paymentMode: paymentForm.paymentMode,
        transactionRef: paymentForm.transactionRef.trim(),
        note: paymentForm.note.trim(),
      });
      const rcptNo = res.data?.data?.receipt?.receiptNumber;
      showToast(
        rcptNo ? `Payment recorded (Receipt: ${rcptNo})` : 'Verified payment recorded',
        'success'
      );
      setPaymentModalOpen(false);
      await loadBaseData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to record payment'), 'error');
    } finally {
      setSavingPayment(false);
    }
  }

  async function openAccessInspector(fee) {
    setAccessModalOpen(true);
    setAccessLoading(true);
    setAccessData(null);
    try {
      const res = await apiClient.get('/fees/student-access', {
        params: {
          studentId: fee.studentId?._id || fee.studentId,
          courseId: fee.courseId?._id || fee.courseId,
        },
      });
      setAccessData({
        studentName: getStudentName(fee.studentId),
        courseTitle: fee.courseId?.title || 'Course',
        ...res.data?.data,
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to inspect student access'), 'error');
      setAccessModalOpen(false);
    } finally {
      setAccessLoading(false);
    }
  }

  async function handleSaveThreshold(e) {
    e.preventDefault();
    if (!thresholdCourseId || !thresholdForm.topicId) {
      showToast('Select a course and topic', 'error');
      return;
    }
    if (thresholdForm.targetType === 'chapter' && !thresholdForm.chapterId) {
      showToast('Select a chapter for chapter-level unlock rule', 'error');
      return;
    }
    setSavingThreshold(true);
    try {
      await apiClient.put('/fees/allocations', {
        courseId: thresholdCourseId,
        topicId: thresholdForm.topicId,
        chapterId: thresholdForm.targetType === 'chapter' ? thresholdForm.chapterId : null,
        thresholdType: 'percentage',
        unlockPercentage: Number(thresholdForm.requiredPercentage),
      });
      showToast('Unlock threshold saved', 'success');
      setThresholdForm((prev) => ({ ...prev, note: '' }));
      await loadCourseThresholds(thresholdCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save unlock rule'), 'error');
    } finally {
      setSavingThreshold(false);
    }
  }

  async function handleDeleteThreshold(id) {
    try {
      await apiClient.delete(`/fees/allocations/${id}`);
      showToast('Unlock rule removed', 'success');
      await loadCourseThresholds(thresholdCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete unlock rule'), 'error');
    }
  }

  function openDecisionModal(reqItem, decision) {
    setSelectedRequest(reqItem);
    setDecisionForm({
      decision,
      approvedDiscountAmount: String(reqItem.requestedDiscountAmount ?? 0),
      adminNote: '',
      reason: '',
    });
    setDecisionModalOpen(true);
  }

  async function handleDecisionSubmit(e) {
    e.preventDefault();
    if (!selectedRequest) return;
    setSavingDecision(true);
    try {
      await apiClient.patch(`/fees/requests/${selectedRequest._id}/decision`, {
        decision: decisionForm.decision,
        approvedDiscountAmount:
          decisionForm.decision === 'approved'
            ? Number(decisionForm.approvedDiscountAmount)
            : undefined,
        adminNote: decisionForm.adminNote.trim(),
        reason: decisionForm.reason.trim(),
      });
      showToast(`Request ${decisionForm.decision}`, 'success');
      setDecisionModalOpen(false);
      await loadBaseData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to process request'), 'error');
    } finally {
      setSavingDecision(false);
    }
  }

  async function handleDownloadReceiptPdf(receipt) {
    setDownloadingId(receipt._id);
    try {
      const res = await apiClient.get(`/fees/receipts/${receipt._id}/pdf`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `receipt-${receipt.receiptNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download receipt PDF'), 'error');
    } finally {
      setDownloadingId('');
    }
  }

  const pendingReqCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Fee Control, Unlock Rules & Receipts</h1>
          <p className="text-sm text-slate-500">
            Manage student fee revisions, manual/online payments, topic/chapter unlock thresholds, and PDF receipts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadBaseData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => openPaymentModal(null)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-600"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'fees', label: 'Student Fees', icon: IndianRupee },
            { id: 'thresholds', label: 'Unlock Thresholds', icon: Settings2 },
            {
              id: 'requests',
              label: `Revision Requests${pendingReqCount > 0 ? ` (${pendingReqCount})` : ''}`,
              icon: FileText,
            },
            { id: 'receipts', label: 'Receipts (PDF)', icon: Receipt },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab !== 'thresholds' && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, course, receipt..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-700 outline-none focus:border-emerald-500"
            />
          </div>
        )}
      </div>

      {/* TAB 1: STUDENT FEES */}
      {activeTab === 'fees' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {['', 'paid', 'partial', 'unpaid'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                  statusFilter === st
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Original</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Net Payable</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Loading student fees...
                    </td>
                  </tr>
                ) : filteredFees.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No student fee records found.
                    </td>
                  </tr>
                ) : (
                  filteredFees.map((fee) => (
                    <tr key={fee._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{getStudentName(fee.studentId)}</p>
                        <p className="text-[11px] text-slate-500">{getStudentEmail(fee.studentId)}</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {fee.courseId?.title || 'Course'}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {fee.currency || 'INR'} {Number(fee.originalFee || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-emerald-700">
                        - {Number(fee.discountAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {fee.currency || 'INR'} {Number(fee.finalPayable || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-emerald-700 font-semibold">
                        {Number(fee.amountPaid || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 font-semibold text-rose-600">
                        {Number(fee.balance || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            FEE_STATUS_BADGE[fee.status] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {fee.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAccessInspector(fee)}
                            title="Inspect Topic/Chapter Unlock"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openReviseModal(fee)}
                            title="Revise Fee / Apply Discount"
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openPaymentModal(fee)}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            + Pay
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: UNLOCK THRESHOLDS */}
      {activeTab === 'thresholds' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <form
            onSubmit={handleSaveThreshold}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="text-sm font-bold text-slate-900">Set Unlock Threshold</h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Course</label>
              <select
                value={thresholdCourseId}
                onChange={(e) => {
                  setThresholdCourseId(e.target.value);
                  setThresholdForm((prev) => ({ ...prev, topicId: '', chapterId: '' }));
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title} (INR {Number(c.price || 0).toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Rule Level</label>
              <div className="flex gap-2">
                {['topic', 'chapter'].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() =>
                      setThresholdForm((prev) => ({ ...prev, targetType: lvl, chapterId: '' }))
                    }
                    className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold capitalize ${
                      thresholdForm.targetType === lvl
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lvl} Level
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Topic</label>
              <select
                value={thresholdForm.topicId}
                onChange={(e) =>
                  setThresholdForm((prev) => ({
                    ...prev,
                    topicId: e.target.value,
                    chapterId: '',
                  }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                required
              >
                <option value="">Select topic</option>
                {courseTopics.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {thresholdForm.targetType === 'chapter' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Chapter</label>
                <select
                  value={thresholdForm.chapterId}
                  onChange={(e) =>
                    setThresholdForm((prev) => ({ ...prev, chapterId: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  required
                >
                  <option value="">Select chapter</option>
                  {selectedTopicChapters.map((ch) => (
                    <option key={ch._id} value={ch._id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Required Fee % to Unlock (0 - 100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={thresholdForm.requiredPercentage}
                onChange={(e) =>
                  setThresholdForm((prev) => ({ ...prev, requiredPercentage: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Note (Optional)</label>
              <input
                type="text"
                value={thresholdForm.note}
                onChange={(e) => setThresholdForm((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="e.g. Unlocks after 25% fee payment"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingThreshold}
              className="w-full rounded-lg bg-[#10B981] py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {savingThreshold ? 'Saving...' : 'Save Unlock Rule'}
            </button>
          </form>

          <div className="lg:col-span-2 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">Topic</th>
                  <th className="px-4 py-3">Chapter</th>
                  <th className="px-4 py-3">Required %</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No custom unlock thresholds configured for this course (default is 0% / unlocked).
                    </td>
                  </tr>
                ) : (
                  allocations.map((rule) => (
                    <tr key={rule._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-semibold capitalize text-slate-700">
                        {rule.chapterId ? 'Chapter' : 'Topic'}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{rule.topicId?.name || 'Topic'}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {rule.chapterId?.name || 'All Chapters'}
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700">
                        {rule.thresholdType === 'amount'
                          ? `INR ${Number(rule.unlockThresholdAmount || 0).toLocaleString('en-IN')}`
                          : `${rule.unlockPercentage ?? 0}%`}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{rule.note || '-'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteThreshold(rule._id)}
                          className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FEE REVISION REQUESTS */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {['', 'pending', 'approved', 'rejected'].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setReqStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                  reqStatusFilter === st
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Requested Discount</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No fee revision requests found.
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((reqItem) => (
                    <tr key={reqItem._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">
                          {getStudentName(reqItem.studentId)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {getStudentEmail(reqItem.studentId)}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">
                        {reqItem.courseId?.title || 'Course'}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">{reqItem.requestType}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        INR {Number(reqItem.requestedDiscountAmount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 max-w-xs text-slate-600">{reqItem.reason}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            REQ_STATUS_BADGE[reqItem.status] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {reqItem.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {reqItem.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDecisionModal(reqItem, 'approved')}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => openDecisionModal(reqItem, 'rejected')}
                              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {reqItem.adminNote || 'Processed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: RECEIPTS */}
      {activeTab === 'receipts' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Receipt No</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Amount Paid</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Issued At</th>
                <th className="px-4 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No receipts found.
                  </td>
                </tr>
              ) : (
                filteredReceipts.map((rcpt) => (
                  <tr key={rcpt._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                      {rcpt.receiptNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{rcpt.studentName}</p>
                      <p className="text-[11px] text-slate-500">{rcpt.studentEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{rcpt.courseTitle}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      {rcpt.currency || 'INR'} {Number(rcpt.amountPaid || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-600">{rcpt.paymentMode}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {rcpt.issuedAt ? new Date(rcpt.issuedAt).toLocaleString('en-IN') : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={downloadingId === rcpt._id}
                        onClick={() => handleDownloadReceiptPdf(rcpt)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === rcpt._id ? 'Downloading...' : 'PDF'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* REVISE FEE MODAL */}
      <Modal
        open={reviseModalOpen}
        onClose={() => setReviseModalOpen(false)}
        title="Revise Student Fee & View History"
      >
        {selectedFee && (
          <form onSubmit={handleReviseSubmit} className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <p className="font-semibold">{getStudentName(selectedFee.studentId)}</p>
              <p className="text-slate-500">{selectedFee.courseId?.title}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Original Fee
                </label>
                <input
                  type="number"
                  min={0}
                  value={reviseForm.originalFee}
                  onChange={(e) =>
                    setReviseForm((prev) => ({ ...prev, originalFee: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Discount Amount
                </label>
                <input
                  type="number"
                  min={0}
                  value={reviseForm.discountAmount}
                  onChange={(e) =>
                    setReviseForm((prev) => ({ ...prev, discountAmount: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Revision Reason *
              </label>
              <textarea
                rows={2}
                value={reviseForm.reason}
                onChange={(e) => setReviseForm((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder="Reason for fee/discount update"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                required
              />
            </div>

            {Array.isArray(selectedFee.revisionHistory) && selectedFee.revisionHistory.length > 0 && (
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 text-[11px]">
                <p className="font-semibold text-slate-700">Revision History</p>
                {selectedFee.revisionHistory.map((h, idx) => (
                  <div key={idx} className="border-b border-slate-100 pb-1 last:border-0">
                    <span className="font-medium text-slate-800">
                      Payable: {h.oldFinalPayable} → {h.newFinalPayable}
                    </span>{' '}
                    <span className="text-slate-500">({h.reason})</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviseModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRevision}
                className="rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {savingRevision ? 'Saving...' : 'Save Revision'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* RECORD PAYMENT MODAL */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title="Record Verified Payment"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Student</label>
            <select
              value={paymentForm.studentId}
              onChange={(e) => setPaymentForm((prev) => ({ ...prev, studentId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              required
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
            <label className="mb-1 block text-xs font-semibold text-slate-700">Course</label>
            <select
              value={paymentForm.courseId}
              onChange={(e) => setPaymentForm((prev) => ({ ...prev, courseId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              required
            >
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Amount</label>
              <input
                type="number"
                min={1}
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Payment Mode
              </label>
              <select
                value={paymentForm.paymentMode}
                onChange={(e) =>
                  setPaymentForm((prev) => ({ ...prev, paymentMode: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs uppercase"
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Transaction Ref (Optional)
            </label>
            <input
              type="text"
              value={paymentForm.transactionRef}
              onChange={(e) =>
                setPaymentForm((prev) => ({ ...prev, transactionRef: e.target.value }))
              }
              placeholder="UPI Ref / Receipt Ref"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Note</label>
            <input
              type="text"
              value={paymentForm.note}
              onChange={(e) => setPaymentForm((prev) => ({ ...prev, note: e.target.value }))}
              placeholder="e.g. Installment 1 verified"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPaymentModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPayment}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {savingPayment ? 'Recording...' : 'Record & Generate Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ACCESS INSPECTOR MODAL */}
      <Modal
        open={accessModalOpen}
        onClose={() => setAccessModalOpen(false)}
        title="Topic & Chapter Unlock Status"
      >
        {accessLoading ? (
          <p className="py-6 text-center text-xs text-slate-500">Checking access rules...</p>
        ) : (
          accessData && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                <div>
                  <p className="font-semibold text-slate-800">{accessData.studentName}</p>
                  <p className="text-slate-500">{accessData.courseTitle}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-emerald-700">
                    {accessData.feeSummary?.finalPayable > 0
                      ? Math.round(
                          ((accessData.feeSummary?.amountPaid || 0) /
                            accessData.feeSummary.finalPayable) *
                            100
                        )
                      : 100}
                    % Paid
                  </p>
                  <p className="text-[11px] text-slate-500">
                    INR {Number(accessData.feeSummary?.amountPaid ?? 0).toLocaleString('en-IN')} /{' '}
                    INR {Number(accessData.feeSummary?.finalPayable ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto">
                {(accessData.topicsAccess || []).map((topic) => (
                  <div key={topic.topicId} className="rounded-lg border border-slate-200 p-2.5">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-slate-800">{topic.name || 'Topic'}</span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          topic.isUnlocked ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {topic.isUnlocked ? (
                          <Unlock className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5" />
                        )}
                        {topic.isUnlocked
                          ? `Unlocked (${topic.unlockPercentage ?? 0}% req)`
                          : `Locked (${topic.unlockPercentage ?? 0}% req · need INR ${Number(
                              topic.remainingToUnlock || 0
                            ).toLocaleString('en-IN')} more)`}
                      </span>
                    </div>
                    {Array.isArray(topic.chapters) && topic.chapters.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-slate-100 pt-1.5 pl-2">
                        {topic.chapters.map((ch) => (
                          <div
                            key={ch.chapterId}
                            className="flex items-center justify-between text-[11px]"
                          >
                            <span className="text-slate-600">{ch.name || 'Chapter'}</span>
                            <span className={ch.isUnlocked ? 'text-emerald-600' : 'text-rose-600'}>
                              {ch.isUnlocked
                                ? 'Unlocked'
                                : `Locked (${ch.unlockPercentage ?? 0}% req)`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </Modal>

      {/* REQUEST DECISION MODAL */}
      <Modal
        open={decisionModalOpen}
        onClose={() => setDecisionModalOpen(false)}
        title={
          decisionForm.decision === 'approved'
            ? 'Approve Fee Revision Request'
            : 'Reject Fee Revision Request'
        }
      >
        {selectedRequest && (
          <form onSubmit={handleDecisionSubmit} className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-slate-800">
                {getStudentName(selectedRequest.studentId)} — {selectedRequest.courseId?.title}
              </p>
              <p className="mt-1 text-slate-600">Reason: {selectedRequest.reason}</p>
            </div>

            {decisionForm.decision === 'approved' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Approved Discount Amount
                </label>
                <input
                  type="number"
                  min={0}
                  value={decisionForm.approvedDiscountAmount}
                  onChange={(e) =>
                    setDecisionForm((prev) => ({
                      ...prev,
                      approvedDiscountAmount: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  required
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Admin Note (Optional)
              </label>
              <textarea
                rows={2}
                value={decisionForm.adminNote}
                onChange={(e) =>
                  setDecisionForm((prev) => ({ ...prev, adminNote: e.target.value }))
                }
                placeholder="Note visible in audit log"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecisionModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDecision}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  decisionForm.decision === 'approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {savingDecision
                  ? 'Processing...'
                  : decisionForm.decision === 'approved'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
