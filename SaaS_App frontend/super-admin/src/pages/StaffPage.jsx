import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, UserX, UserCheck, Users, Download } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import { downloadCsv } from '../utils/exportCsv';
import { downloadStaffReportPdf } from '../utils/exportPdf';

const emptyForm = { name: '', email: '', password: '', phone: '', specialization: '' };

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function StaffPage() {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/staff');
      setStaffList(res.data.data.staff || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load staff'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      if (statusTab === 'active' && !s.isActive) return false;
      if (statusTab === 'inactive' && s.isActive) return false;
      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const match =
          s.name?.toLowerCase().includes(term) ||
          s.email?.toLowerCase().includes(term) ||
          s.specialization?.toLowerCase().includes(term) ||
          s.phone?.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });
  }, [staffList, statusTab, searchQuery]);

  function openCreateModal() {
    setEditingStaff(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEditModal(staff) {
    setEditingStaff(staff);
    setForm({
      name: staff.name || '',
      email: staff.email || '',
      password: '',
      phone: staff.phone || '',
      specialization: staff.specialization || '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingStaff) {
        await apiClient.patch(`/staff/${editingStaff.id}`, {
          name: form.name,
          phone: form.phone,
          specialization: form.specialization,
        });
        showToast('Staff member updated');
      } else {
        await apiClient.post('/staff', form);
        showToast('Staff member added');
      }
      setModalOpen(false);
      fetchStaff();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save staff member'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(staff) {
    try {
      await apiClient.patch(`/staff/${staff.id}/status`, { isActive: !staff.isActive });
      showToast(staff.isActive ? 'Staff member deactivated' : 'Staff member activated');
      fetchStaff();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update staff status'), 'error');
    }
  }

  async function handleDownloadReport(staff = null) {
    try {
      const params = staff ? { staffId: staff.id } : {};
      const res = await apiClient.get('/analytics/staff-report', { params });
      const report = res.data?.data?.report || [];

      if (staff && report.length > 0) {
        downloadStaffReportPdf(report[0]);
      } else {
        const headers = [
          'Name',
          'Email',
          'Phone',
          'Specialization',
          'Status',
          'Assigned Students',
          'Total Assigned Topics',
          'Completed Topics',
          'In Progress Topics',
          'Completion %',
          'Attendance Days',
          'Total Net Work (mins)',
          'Approved Leaves / Total',
        ];
        const rows = report.map((r) => [
          r.name,
          r.email,
          r.phone,
          r.specialization,
          r.status,
          r.assignedStudentsCount,
          r.totalAssignedTopics,
          r.completedTopics,
          r.inProgressTopics,
          `${r.completionPercent}%`,
          r.attendanceDays,
          r.totalNetWorkMinutes,
          `${r.leaveApproved} / ${r.leaveTotal}`,
        ]);
        downloadCsv('staff-progress-report.csv', headers, rows);
      }
      showToast('Staff progress report downloaded');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download staff report'), 'error');
    }
  }

  const activeCount = staffList.filter((s) => s.isActive).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff / Trainers</h1>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">
              Active: {activeCount}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-medium text-slate-600">
              Total: {staffList.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadReport(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            Download Report
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
          >
            <Plus className="h-4 w-4" />
            Add staff
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex items-center gap-5">
            {[
              { id: 'all', label: 'All Staff' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Inactive' },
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
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Staff Member</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Specialization</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading staff...
                  </td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center">
                    <Users className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No staff members found</p>
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff) => (
                  <tr key={staff.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                          {getInitials(staff.name)}
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">{staff.name}</p>
                          <p className="text-xs text-slate-400">{staff.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{staff.phone || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-600">{staff.specialization || '—'}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          staff.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {staff.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadReport(staff)}
                          title="Download Staff Progress PDF"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-emerald-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(staff)}
                          title="Edit staff"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(staff)}
                          title={staff.isActive ? 'Deactivate staff' : 'Activate staff'}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          {staff.isActive ? (
                            <UserX className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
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

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Full Name *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Amit Verma"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {!editingStaff && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="amit@institute.com"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Phone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Specialization
              </label>
              <input
                type="text"
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                placeholder="MERN Stack"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingStaff ? 'Save Changes' : 'Create Staff'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
