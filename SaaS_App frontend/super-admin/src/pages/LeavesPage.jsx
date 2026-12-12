import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, PauseCircle, XCircle } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const STATUS_BADGE = {
  pending: { label: 'Pending', classes: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Approved', classes: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', classes: 'bg-rose-100 text-rose-700' },
  on_hold: { label: 'On Hold', classes: 'bg-purple-100 text-purple-700' },
};

export default function LeavesPage() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [roleFilter, setRoleFilter] = useState('');

  const [selectedLeave, setSelectedLeave] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/leaves');
      setLeaves(res.data.data.leaves || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load leave requests'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const filteredLeaves = useMemo(() => {
    return leaves.filter((leave) => {
      if (statusTab !== 'all' && leave.status !== statusTab) return false;
      if (roleFilter && leave.requesterRole !== roleFilter) return false;
      return true;
    });
  }, [leaves, statusTab, roleFilter]);

  function openReviewModal(leave) {
    setSelectedLeave(leave);
    setReviewNote(leave.reviewNote || '');
  }

  async function handleDecision(status) {
    if (!selectedLeave) return;
    setSubmitting(true);
    try {
      await apiClient.patch(`/leaves/${selectedLeave._id}/decision`, {
        status,
        reviewNote,
      });
      showToast(`Leave marked as ${status.replace('_', ' ')}`);
      setSelectedLeave(null);
      fetchLeaves();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update leave status'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const pendingCount = leaves.filter((l) => l.status === 'pending').length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Leave Requests</h1>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-amber-500 px-3 py-0.5 text-xs font-semibold text-white">
              Pending: {pendingCount}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-medium text-slate-600">
              Total: {leaves.length}
            </span>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex flex-wrap items-center gap-5">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending' },
              { id: 'approved', label: 'Approved' },
              { id: 'on_hold', label: 'On Hold' },
              { id: 'rejected', label: 'Rejected' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`border-b-2 pb-3 text-sm font-medium transition ${
                  statusTab === tab.id
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="pb-2.5">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="">All Roles</option>
              <option value="staff">Staff</option>
              <option value="student">Student</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Requester</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Review Note</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading leave requests...
                  </td>
                </tr>
              ) : filteredLeaves.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
                    <CalendarClock className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No leave requests found</p>
                  </td>
                </tr>
              ) : (
                filteredLeaves.map((leave) => {
                  const badge = STATUS_BADGE[leave.status] || {
                    label: leave.status,
                    classes: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={leave._id} className="transition hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {leave.requesterId?.name || 'User'}
                        </p>
                        <p className="text-xs capitalize text-slate-400">{leave.requesterRole}</p>
                      </td>
                      <td className="px-4 py-3.5 capitalize text-slate-600">{leave.leaveType}</td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {new Date(leave.startDate).toLocaleDateString()} →{' '}
                        {new Date(leave.endDate).toLocaleDateString()}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3.5 text-slate-600">
                        {leave.reason}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="max-w-[180px] truncate px-4 py-3.5 text-xs text-slate-500">
                        {leave.reviewNote || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openReviewModal(leave)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Decision Modal */}
      <Modal
        open={Boolean(selectedLeave)}
        onClose={() => setSelectedLeave(null)}
        title="Review Leave Request"
      >
        {selectedLeave && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-3.5 text-sm">
              <p className="font-semibold text-slate-900">
                {selectedLeave.requesterId?.name} ({selectedLeave.requesterRole})
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {new Date(selectedLeave.startDate).toLocaleDateString()} →{' '}
                {new Date(selectedLeave.endDate).toLocaleDateString()} ·{' '}
                <span className="capitalize">{selectedLeave.leaveType}</span>
              </p>
              <p className="mt-2 text-slate-700">{selectedLeave.reason}</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Admin Review Note (Optional)
              </label>
              <textarea
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Add remarks for the requester..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision('rejected')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision('on_hold')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
              >
                <PauseCircle className="h-3.5 w-3.5" />
                Put On Hold
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDecision('approved')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
