import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Search } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const STATUS_BADGE = {
  success: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
  failed: 'bg-rose-50 text-rose-700',
  cancelled: 'bg-slate-200 text-slate-600',
  refunded: 'bg-sky-50 text-sky-700',
};

export default function TransactionHistoryPage() {
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [filterOptions, setFilterOptions] = useState({ students: [], courses: [] });

  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [selectedTxn, setSelectedTxn] = useState(null);
  const { showToast } = useToast();

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      if (studentId) params.studentId = studentId;
      if (courseId) params.courseId = courseId;
      if (status) params.status = status;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await apiClient.get('/payments', { params });
      const data = res.data?.data || {};
      setTransactions(data.transactions || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      if (data.filters) {
        setFilterOptions(data.filters);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load transaction history'), 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, studentId, courseId, status, startDate, endDate, showToast]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  function resetFilters() {
    setSearch('');
    setStudentId('');
    setCourseId('');
    setStatus('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Transaction History</h1>
          <p className="text-sm text-slate-500">
            Filterable payment attempts and status audit history by student, course, status, and date
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
          {pagination.total} transaction(s)
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search Payment ID, Order ID, method..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>

        <select
          value={studentId}
          onChange={(e) => {
            setStudentId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
        >
          <option value="">All Students</option>
          {filterOptions.students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
        >
          <option value="">All Courses</option>
          {filterOptions.courses.map((c) => (
            <option key={c._id} value={c._id}>
              {c.title}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
        >
          <option value="">All Statuses</option>
          <option value="success">Success</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>

        <button
          type="button"
          onClick={resetFilters}
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Reset Filters
        </button>

        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
          <label className="text-xs font-medium text-slate-500">From:</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
          />
          <label className="text-xs font-medium text-slate-500">To:</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Gateway Ref</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                    No transactions match the current filters.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {new Date(tx.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {tx.studentId?.userId?.name || 'Student'}
                      </p>
                      <p className="text-xs text-slate-400">{tx.studentId?.userId?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{tx.courseId?.title || '-'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {tx.gatewayPaymentId || tx.gatewayOrderId || '-'}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-600">
                      {tx.paymentMethod || '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {tx.currency} {tx.amount}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          STATUS_BADGE[tx.status] || 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(tx)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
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

        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={pagination.page <= 1}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              disabled={pagination.page >= pagination.totalPages}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Status History Modal */}
      <Modal
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
        title="Transaction Status History"
      >
        {selectedTxn && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <span className="font-semibold text-slate-500">Payment ID:</span>{' '}
                <span className="font-mono text-slate-800">
                  {selectedTxn.gatewayPaymentId || '-'}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Order ID:</span>{' '}
                <span className="font-mono text-slate-800">
                  {selectedTxn.gatewayOrderId || selectedTxn.orderId?.orderNumber || '-'}
                </span>
              </div>
              {selectedTxn.failureReason && (
                <div className="col-span-2 text-rose-600">
                  <span className="font-semibold">Failure Reason:</span>{' '}
                  {selectedTxn.failureReason}
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {(selectedTxn.statusHistory || []).length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">
                  No status transitions recorded.
                </p>
              ) : (
                selectedTxn.statusHistory.map((h, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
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
          </div>
        )}
      </Modal>
    </div>
  );
}
