import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, GitBranch, UserMinus, RotateCcw } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import TopicAssignmentsPanel from '../components/TopicAssignmentsPanel';

export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusTab, setStatusTab] = useState('all');
  const [viewMode, setViewMode] = useState('course');
  const [staffFilter, setStaffFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [assignRes, staffRes, studentRes, courseRes] = await Promise.all([
        apiClient.get('/assignments'),
        apiClient.get('/staff', { params: { isActive: 'true' } }),
        apiClient.get('/students', { params: { isActive: 'true' } }),
        apiClient.get('/courses', { params: { isActive: 'true' } }),
      ]);
      setAssignments(assignRes.data.data.assignments || []);
      setStaffList(staffRes.data.data.staff || []);
      setStudents(studentRes.data.data.students || []);
      setCourses(courseRes.data.data.courses || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load assignments'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (statusTab === 'active' && !a.isActive) return false;
      if (statusTab === 'unassigned' && a.isActive) return false;
      if (staffFilter && (a.staffId?._id || a.staffId) !== staffFilter) return false;

      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const staffName = a.staffId?.userId?.name?.toLowerCase() || '';
        const studentName = a.studentId?.userId?.name?.toLowerCase() || '';
        const courseTitle = a.courseId?.title?.toLowerCase() || '';
        if (
          !staffName.includes(term) &&
          !studentName.includes(term) &&
          !courseTitle.includes(term)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [assignments, statusTab, staffFilter, searchQuery]);

  function openAssignModal() {
    setSelectedStaffId(staffList[0]?.id || '');
    setSelectedCourseId('');
    setSelectedStudentIds([]);
    setModalOpen(true);
  }

  function toggleStudent(studentId) {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  }

  async function handleAssignSubmit(e) {
    e.preventDefault();
    if (!selectedStaffId || selectedStudentIds.length === 0) {
      showToast('Select a staff member and at least one student', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post('/assignments/bulk', {
        staffId: selectedStaffId,
        studentIds: selectedStudentIds,
        courseId: selectedCourseId || null,
      });
      showToast(res.data.message || 'Students assigned');
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to assign students'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(assignment) {
    try {
      await apiClient.patch(`/assignments/${assignment._id}/status`, {
        isActive: !assignment.isActive,
      });
      showToast(assignment.isActive ? 'Student unassigned' : 'Assignment reactivated');
      fetchAll();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update assignment'), 'error');
    }
  }

  const activeCount = assignments.filter((a) => a.isActive).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff–Student Assignments</h1>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">
              Active: {activeCount}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-medium text-slate-600">
              Total: {assignments.length}
            </span>
          </div>
        </div>

        {viewMode === 'course' && (
          <button
            type="button"
            onClick={openAssignModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
          >
            <Plus className="h-4 w-4" />
            Assign students
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setViewMode('course')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            viewMode === 'course'
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Course / General Assignments
        </button>
        <button
          type="button"
          onClick={() => setViewMode('topic')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
            viewMode === 'topic'
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Topic-wise Assignments
        </button>
      </div>

      {viewMode === 'topic' ? (
        <TopicAssignmentsPanel students={students} staffList={staffList} />
      ) : (
        /* Table Card */
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex items-center gap-5">
            {[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'unassigned', label: 'Unassigned' },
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

          <div className="flex flex-wrap items-center gap-2 pb-2.5">
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="">All Staff</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search..."
                className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Staff / Trainer</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Assigned At</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading assignments...
                  </td>
                </tr>
              ) : filteredAssignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <GitBranch className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No assignments found</p>
                  </td>
                </tr>
              ) : (
                filteredAssignments.map((item) => (
                  <tr key={item._id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">
                        {item.staffId?.userId?.name || 'Staff'}
                      </p>
                      <p className="text-xs text-slate-400">{item.staffId?.userId?.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">
                        {item.studentId?.userId?.name || 'Student'}
                      </p>
                      <p className="text-xs text-slate-400">{item.studentId?.userId?.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {item.courseId?.title ? (
                        <span className="inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
                          {item.courseId.title}
                        </span>
                      ) : item.studentId?.courseIds?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {item.studentId.courseIds.map((c) => (
                            <span
                              key={c._id || c}
                              className="inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
                            >
                              {c.title || 'Course'}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No courses</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                      <div>
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                      {!item.isActive && item.unassignedAt && (
                        <div className="text-[11px] text-slate-400">
                          Unassigned:{' '}
                          {new Date(item.unassignedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        title={item.isActive ? 'Unassign' : 'Reactivate'}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        {item.isActive ? (
                          <>
                            <UserMinus className="h-3.5 w-3.5" />
                            Unassign
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Activate
                          </>
                        )}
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

      {/* Bulk Assign Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Assign Students to Staff"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Select Staff / Trainer *
            </label>
            <select
              required
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="">-- Choose Staff --</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.specialization || s.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Course (Optional)
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="">Direct Assignment (No specific course)</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase text-slate-600">
                Select Students ({selectedStudentIds.length} selected) *
              </label>
              {students.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedStudentIds(
                      selectedStudentIds.length === students.length
                        ? []
                        : students.map((s) => s.id)
                    )
                  }
                  className="text-xs font-medium text-emerald-600 hover:underline"
                >
                  {selectedStudentIds.length === students.length ? 'Clear all' : 'Select all'}
                </button>
              )}
            </div>
            {students.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400">
                No active students found. Add students first.
              </p>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {students.map((student) => (
                  <label
                    key={student.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStudentIds.includes(student.id)}
                      onChange={() => toggleStudent(student.id)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="flex-1 font-medium text-slate-800">{student.name}</span>
                    <span className="text-xs text-slate-400">{student.email}</span>
                  </label>
                ))}
              </div>
            )}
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
              disabled={submitting || selectedStudentIds.length === 0}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {submitting ? 'Assigning...' : 'Assign Selected'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
