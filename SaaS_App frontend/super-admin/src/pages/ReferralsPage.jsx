import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, Eye, Search, Share2, Users, XCircle } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const STATUS_BADGE = {
  registered: 'bg-sky-50 text-sky-700',
  enrolled: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-rose-50 text-rose-700',
};

export default function ReferralsPage() {
  const [tab, setTab] = useState('tracking');
  const [referrals, setReferrals] = useState([]);
  const [codes, setCodes] = useState([]);
  const [summary, setSummary] = useState({
    totalReferrals: 0,
    registeredCount: 0,
    enrolledCount: 0,
    cancelledCount: 0,
    activeCodesCount: 0,
  });

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedReferral, setSelectedReferral] = useState(null);

  const { showToast } = useToast();

  const fetchReferrals = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await apiClient.get('/referrals', { params });
      const data = res.data?.data || {};
      setReferrals(data.referrals || []);
      setCodes(data.codes || []);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load referrals'), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    fetchReferrals();
  }, [fetchReferrals]);

  async function handleStatusChange(referralId, nextStatus) {
    try {
      await apiClient.patch(`/referrals/${referralId}/status`, {
        status: nextStatus,
        note: `Updated by Super Admin to ${nextStatus}`,
      });
      showToast(`Referral marked as ${nextStatus}`);
      await fetchReferrals();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update status'), 'error');
    }
  }

  function copyCode(code) {
    navigator.clipboard?.writeText(code);
    showToast(`Copied referral code: ${code}`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Referrals & Tracking</h1>
          <p className="text-sm text-slate-500">
            Manage referral codes, shareable links, and lifecycle status (Registered / Enrolled / Cancelled)
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Total Referrals</span>
            <Share2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.totalReferrals}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Registered</span>
            <Users className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.registeredCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Enrolled</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.enrolledCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-slate-500">Cancelled</span>
            <XCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.cancelledCount}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('tracking')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            tab === 'tracking' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Referral Tracking ({referrals.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('codes')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            tab === 'codes' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Referral Codes ({codes.length})
        </button>
      </div>

      {tab === 'tracking' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by referral code..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm outline-none focus:border-emerald-500"
            >
              <option value="">All Statuses</option>
              <option value="registered">Registered</option>
              <option value="enrolled">Enrolled</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Referrer</th>
                    <th className="px-4 py-3">Referred Student</th>
                    <th className="px-4 py-3">Registered At</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Loading referrals...
                      </td>
                    </tr>
                  ) : referrals.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-400">
                        No referrals recorded yet.
                      </td>
                    </tr>
                  ) : (
                    referrals.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-700">
                          {r.code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{r.referrerUserId?.name || '-'}</p>
                          <p className="text-xs text-slate-400">{r.referrerUserId?.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{r.referredUserId?.name || '-'}</p>
                          <p className="text-xs text-slate-400">{r.referredUserId?.email}</p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                          {new Date(r.registeredAt || r.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={r.status}
                            onChange={(e) => handleStatusChange(r._id, e.target.value)}
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize outline-none ${
                              STATUS_BADGE[r.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <option value="registered">Registered</option>
                            <option value="enrolled">Enrolled</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedReferral(r)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Total Referrals</th>
                  <th className="px-4 py-3 text-right">Copy Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {codes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">
                      No student referral codes generated yet. Codes appear here automatically when students generate them in the mobile app.
                    </td>
                  </tr>
                ) : (
                  codes.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{c.userId?.name || '-'}</p>
                        <p className="text-xs text-slate-400">{c.userId?.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{c.userRole}</td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-emerald-700">
                        {c.code}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{c.totalReferrals}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => copyCode(c.code)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Code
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

      {/* Status History Modal */}
      <Modal
        open={Boolean(selectedReferral)}
        onClose={() => setSelectedReferral(null)}
        title={`Referral History — ${selectedReferral?.code || ''}`}
      >
        {selectedReferral && (
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {(selectedReferral.statusHistory || []).length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-400">No history entries yet.</p>
            ) : (
              selectedReferral.statusHistory.map((h, i) => (
                <div key={i} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                  <div>
                    <span className="font-semibold capitalize text-slate-800">{h.status}</span>
                    {h.note && <p className="text-slate-500">{h.note}</p>}
                  </div>
                  <span className="text-slate-400">
                    {new Date(h.changedAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
