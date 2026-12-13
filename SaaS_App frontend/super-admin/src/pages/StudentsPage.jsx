import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, UserX, UserCheck, GraduationCap, CheckSquare } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import TopicProgressModal from '../components/TopicProgressModal';

const emptyForm = { name: '', email: '', password: '', phone: '', courseIds: [], staffIds: [] };

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function StudentsPage() {
  const [searchParams] = useSearchParams();
  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [courseFilter, setCourseFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [progressStudent, setProgressStudent] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearchQuery(q);
  }, [searchParams]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [studentsRes, coursesRes, staffRes] = await Promise.all([
        apiClient.get('/students'),
        apiClient.get('/courses', { params: { isActive: 'true' } }),
        apiClient.get('/staff', { params: { isActive: 'true' } }),
      ]);
      setStudents(studentsRes.data.data.students || []);
      setCourses(coursesRes.data.data.courses || []);
      setStaffList(staffRes.data.data.staff || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load students'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (statusTab === 'active' && !s.isActive) return false;
      if (statusTab === 'inactive' && s.isActive) return false;
      if (courseFilter) {
        const hasCourse = (s.courses || []).some((c) => (c._id || c) === courseFilter);
        if (!hasCourse) return false;
      }
      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const match =
          s.name?.toLowerCase().includes(term) ||
          s.email?.toLowerCase().includes(term) ||
          s.phone?.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });
  }, [students, statusTab, courseFilter, searchQuery]);

  function openCreateModal() {
    setEditingStudent(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEditModal(student) {
    setEditingStudent(student);
    setForm({
      name: student.name || '',
      email: student.email || '',
      password: '',
      phone: student.phone || '',
      courseIds: (student.courses || []).map((c) => c._id || c),
      staffIds: (student.assignedStaff || []).map((s) => s.id),
    });
    setModalOpen(true);
  }

  function toggleCourseId(courseId) {
    setForm((prev) => {
      const exists = prev.courseIds.includes(courseId);
      return {
        ...prev,
        courseIds: exists
          ? prev.courseIds.filter((id) => id !== courseId)
          : [...prev.courseIds, courseId],
      };
    });
  }

  function toggleStaffId(staffId) {
    setForm((prev) => {
      const exists = prev.staffIds.includes(staffId);
      return {
        ...prev,
        staffIds: exists
          ? prev.staffIds.filter((id) => id !== staffId)
          : [...prev.staffIds, staffId],
      };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingStudent) {
        await apiClient.patch(`/students/${editingStudent.id}`, {
          name: form.name,
          phone: form.phone,
          courseIds: form.courseIds,
          staffIds: form.staffIds,
        });
        showToast('Student updated');
      } else {
        await apiClient.post('/students', form);
        showToast('Student created');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save student'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(student) {
    try {
      await apiClient.patch(`/students/${student.id}/status`, { isActive: !student.isActive });
      showToast(student.isActive ? 'Student deactivated' : 'Student activated');
      fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update student status'), 'error');
    }
  }

  const activeCount = students.filter((s) => s.isActive).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Students</h1>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">
              Active: {activeCount}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-medium text-slate-600">
              Total: {students.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          Add student
        </button>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex items-center gap-5">
            {[
              { id: 'all', label: 'All Students' },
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

          <div className="flex flex-wrap items-center gap-2 pb-2.5">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.title}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search students..."
                className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Enrolled Courses</th>
                <th className="px-4 py-3">Assigned Staff</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading students...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <GraduationCap className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No students found</p>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-700">
                          {getInitials(student.name)}
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">{student.name}</p>
                          <p className="text-xs text-slate-400">{student.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{student.phone || '—'}</td>
                    <td className="px-4 py-3.5">
                      {student.courses?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {student.courses.map((course) => (
                            <span
                              key={course._id || course}
                              className="inline-flex rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700"
                            >
                              {course.title || 'Course'}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No courses</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {student.assignedStaff?.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {student.assignedStaff.map((staff) => (
                            <span
                              key={staff.id}
                              className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
                            >
                              {staff.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          student.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {student.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setProgressStudent(student)}
                          title="Topic Progress"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                          Progress
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          title="Edit student"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(student)}
                          title={student.isActive ? 'Deactivate student' : 'Activate student'}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          {student.isActive ? (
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
        title={editingStudent ? 'Edit Student' : 'Add New Student'}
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
              placeholder="e.g. Priya Patel"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {!editingStudent && (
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
                  placeholder="priya@institute.com"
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

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Phone
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="9876501234"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
              Enrolled Courses
            </label>
            {courses.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400">
                No active courses available yet. Create a course first.
              </p>
            ) : (
              <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {courses.map((course) => (
                  <label
                    key={course._id}
                    className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={form.courseIds.includes(course._id)}
                      onChange={() => toggleCourseId(course._id)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="flex-1 text-slate-800">{course.title}</span>
                    {course.duration && (
                      <span className="text-xs text-slate-400">{course.duration}</span>
                    )}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
              Assign Staff / Trainers (Multiple Allowed)
            </label>
            {staffList.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400">
                No active staff available yet. Add staff first.
              </p>
            ) : (
              <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {staffList.map((staff) => (
                  <label
                    key={staff.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1 text-sm hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={form.staffIds.includes(staff.id)}
                      onChange={() => toggleStaffId(staff.id)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="flex-1 text-slate-800">{staff.name}</span>
                    {staff.specialization && (
                      <span className="text-xs text-slate-400">{staff.specialization}</span>
                    )}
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
              disabled={submitting}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : editingStudent ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </Modal>

      <TopicProgressModal student={progressStudent} onClose={() => setProgressStudent(null)} />
    </div>
  );
}
