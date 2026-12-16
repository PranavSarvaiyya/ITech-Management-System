import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Edit3, Plus, Power, Trash2 } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

const emptyForm = {
  title: '',
  description: '',
  bannerUrl: '',
  buttonLabel: 'Apply Now',
  deadline: '',
  notifyStaffIds: [],
  isActive: true,
};

export default function InternshipsPage() {
  const [tab, setTab] = useState('internships');
  const [internships, setInternships] = useState([]);
  const [applications, setApplications] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [intRes, appRes, staffRes] = await Promise.all([
        apiClient.get('/website/internships'),
        apiClient.get('/website/applications'),
        apiClient.get('/staff', { params: { isActive: 'true' } }),
      ]);
      setInternships(intRes.data?.data?.internships || []);
      setApplications(appRes.data?.data?.applications || []);
      setStaffList(staffRes.data?.data?.staff || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load internships'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      bannerUrl: item.bannerUrl || '',
      buttonLabel: item.buttonLabel || 'Apply Now',
      deadline: item.deadline ? item.deadline.slice(0, 10) : '',
      notifyStaffIds: (item.notifyStaffIds || []).map((s) => s._id || s),
      isActive: item.isActive !== false,
    });
    setModalOpen(true);
  }

  function toggleStaff(sId) {
    setForm((prev) => {
      const exists = prev.notifyStaffIds.includes(sId);
      return {
        ...prev,
        notifyStaffIds: exists
          ? prev.notifyStaffIds.filter((id) => id !== sId)
          : [...prev.notifyStaffIds, sId],
      };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiClient.patch(`/website/internships/${editing._id}`, form);
        showToast('Internship updated');
      } else {
        await apiClient.post('/website/internships', form);
        showToast('Internship created');
      }
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save internship'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item) {
    try {
      await apiClient.patch(`/website/internships/${item._id}`, { isActive: !item.isActive });
      showToast(`Internship ${item.isActive ? 'closed' : 'activated'}`);
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update status'), 'error');
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    try {
      await apiClient.delete(`/website/internships/${item._id}`);
      showToast('Internship deleted');
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete internship'), 'error');
    }
  }

  async function handleAppStatus(appId, status) {
    try {
      await apiClient.patch(`/website/applications/${appId}`, { status });
      showToast(`Application marked as ${status}`);
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update application'), 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Internships & Applications</h1>
          <p className="text-sm text-slate-500">
            Manage public internship listings and candidate applications inbox
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          Add Internship
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('internships')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            tab === 'internships'
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Internships ({internships.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('applications')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            tab === 'applications'
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Applications Inbox ({applications.length})
        </button>
      </div>

      {tab === 'internships' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3">Routed Staff</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Loading internships...
                  </td>
                </tr>
              ) : internships.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center">
                    <Briefcase className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-xs text-slate-400">No internships posted yet.</p>
                  </td>
                </tr>
              ) : (
                internships.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{item.title}</p>
                      {item.description && (
                        <p className="max-w-xs truncate text-xs text-slate-500">{item.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {item.deadline ? item.deadline.slice(0, 10) : 'Open'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {(item.notifyStaffIds || []).map((s) => s.userId?.name).filter(Boolean).join(', ') ||
                        'Super Admin only'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Closed'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggle(item)}
                          className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Internship</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400">
                    No applications received yet.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{app.candidateName}</p>
                      <p className="text-xs text-slate-400">
                        {app.candidateEmail} {app.candidatePhone ? `• ${app.candidatePhone}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{app.internshipId?.title || '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(app.submittedAt || app.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={app.status}
                        onChange={(e) => handleAppStatus(app._id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium capitalize outline-none"
                      >
                        <option value="pending">Pending</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="shortlisted">Shortlisted</option>
                        <option value="rejected">Rejected</option>
                        <option value="hired">Hired</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Internship' : 'Add Internship'}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Button Label
              </label>
              <input
                type="text"
                value={form.buttonLabel}
                onChange={(e) => setForm({ ...form, buttonLabel: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Deadline
              </label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {staffList.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Notify / Route Applications to Staff
              </label>
              <div className="flex flex-wrap gap-1.5">
                {staffList.map((st) => {
                  const active = form.notifyStaffIds.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStaff(st.id)}
                      className={`rounded border px-2.5 py-1 text-xs font-medium ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Internship'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
