import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, UserX, UserCheck, GraduationCap, CheckSquare, Download } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import TopicProgressModal from '../components/TopicProgressModal';
import { downloadCsv } from '../utils/exportCsv';
import { downloadStudentReportPdf } from '../utils/exportPdf';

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
  const [allTopics, setAllTopics] = useState([]);
  const [topicStaffMap, setTopicStaffMap] = useState({});
  const [bulkStaffByCourse, setBulkStaffByCourse] = useState({});
  const [courseFeeMap, setCourseFeeMap] = useState({});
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
      const [studentsRes, coursesRes, staffRes, syllabusRes] = await Promise.all([
        apiClient.get('/students'),
        apiClient.get('/courses', { params: { isActive: 'true' } }),
        apiClient.get('/staff', { params: { isActive: 'true' } }),
        apiClient.get('/syllabus'),
      ]);
      setStudents(studentsRes.data.data.students || []);
      setCourses(coursesRes.data.data.courses || []);
      setStaffList(staffRes.data.data.staff || []);
      setAllTopics((syllabusRes.data?.data?.topics || []).filter((t) => t.isActive));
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
    setTopicStaffMap({});
    setBulkStaffByCourse({});
    setCourseFeeMap({});
    setModalOpen(true);
  }

  async function openEditModal(student) {
    setEditingStudent(student);
    setForm({
      name: student.name || '',
      email: student.email || '',
      password: '',
      phone: student.phone || '',
      courseIds: (student.courses || []).map((c) => c._id || c),
      staffIds: (student.assignedStaff || []).map((s) => s.id),
    });
    const nextTopicMap = {};
    for (const item of student.topicAssignments || []) {
      if (!nextTopicMap[item.topicId]) nextTopicMap[item.topicId] = [];
      if (!nextTopicMap[item.topicId].includes(item.staffId)) {
        nextTopicMap[item.topicId].push(item.staffId);
      }
    }
    setTopicStaffMap(nextTopicMap);
    setBulkStaffByCourse({});

    const nextFeeMap = {};
    for (const c of student.courses || []) {
      const cId = c._id || c;
      const courseObj = courses.find((item) => item._id === cId);
      nextFeeMap[cId] = {
        originalFee: String(courseObj?.price ?? 0),
        discountAmount: '0',
      };
    }
    setCourseFeeMap(nextFeeMap);
    setModalOpen(true);

    try {
      const feeRes = await apiClient.get('/fees/students', { params: { studentId: student.id } });
      const list = feeRes.data?.data || [];
      if (list.length > 0) {
        setCourseFeeMap((prev) => {
          const updated = { ...prev };
          for (const f of list) {
            const cId = f.courseId?._id || f.courseId;
            if (cId) {
              updated[cId] = {
                originalFee: String(f.originalFee ?? 0),
                discountAmount: String(f.discountAmount ?? 0),
              };
            }
          }
          return updated;
        });
      }
    } catch {
      // keep default course price if fee record not loaded
    }
  }

  function toggleTopicStaff(topicId, staffId) {
    setTopicStaffMap((prev) => {
      const current = prev[topicId] || [];
      const exists = current.includes(staffId);
      return {
        ...prev,
        [topicId]: exists ? current.filter((id) => id !== staffId) : [...current, staffId],
      };
    });
  }

  function applyBulkStaffToCourse(courseId) {
    const staffId = bulkStaffByCourse[courseId];
    if (!staffId) return;
    const courseTopics = allTopics.filter((t) => String(t.courseId) === String(courseId));
    setTopicStaffMap((prev) => {
      const next = { ...prev };
      for (const t of courseTopics) {
        const cur = next[t._id] || [];
        if (!cur.includes(staffId)) {
          next[t._id] = [...cur, staffId];
        }
      }
      return next;
    });
  }

  function toggleCourseId(courseId) {
    const exists = form.courseIds.includes(courseId);
    if (!exists) {
      const courseObj = courses.find((c) => c._id === courseId);
      setCourseFeeMap((prev) => {
        if (prev[courseId]) return prev;
        return {
          ...prev,
          [courseId]: {
            originalFee: String(courseObj?.price ?? 0),
            discountAmount: '0',
          },
        };
      });
    }
    setForm((prev) => ({
      ...prev,
      courseIds: exists
        ? prev.courseIds.filter((id) => id !== courseId)
        : [...prev.courseIds, courseId],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const topicAssignments = [];
      for (const cId of form.courseIds) {
        const courseTopics = allTopics.filter((t) => String(t.courseId) === String(cId));
        for (const t of courseTopics) {
          const sIds = topicStaffMap[t._id] || [];
          if (sIds.length > 0) {
            topicAssignments.push({
              courseId: cId,
              topicId: t._id,
              staffIds: sIds,
            });
          }
        }
      }

      const courseFees = form.courseIds.map((cId) => {
        const entry = courseFeeMap[cId];
        const courseObj = courses.find((c) => c._id === cId);
        return {
          courseId: cId,
          originalFee: entry ? Number(entry.originalFee || 0) : Number(courseObj?.price || 0),
          discountAmount: entry ? Number(entry.discountAmount || 0) : 0,
        };
      });

      if (editingStudent) {
        await apiClient.patch(`/students/${editingStudent.id}`, {
          name: form.name,
          phone: form.phone,
          courseIds: form.courseIds,
          staffIds: form.staffIds,
          topicAssignments,
          courseFees,
        });
        showToast('Student updated');
      } else {
        await apiClient.post('/students', {
          ...form,
          topicAssignments,
          courseFees,
        });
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

  async function handleDownloadReport(student = null) {
    try {
      const params = student ? { studentId: student.id } : {};
      const res = await apiClient.get('/analytics/student-report', { params });
      const report = res.data?.data?.report || [];

      if (student && report.length > 0) {
        downloadStudentReportPdf(report[0]);
      } else {
        const headers = [
          'Name',
          'Email',
          'Phone',
          'Status',
          'Enrolled Courses',
          'Assigned Staff',
          'Total Topics',
          'Completed Topics',
          'In Progress Topics',
          'Completion %',
          'Total Leaves',
          'Approved Leaves',
          'Created At',
        ];
        const rows = report.map((r) => [
          r.name,
          r.email,
          r.phone,
          r.status,
          r.enrolledCourses,
          r.assignedStaff,
          r.totalTopics,
          r.completedTopics,
          r.inProgressTopics,
          `${r.completionPercent}%`,
          r.leaveTotal,
          r.leaveApproved,
          r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '',
        ]);
        downloadCsv(`students-analysis-report.csv`, headers, rows);
      }
      showToast('Student analysis report downloaded');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to download report'), 'error');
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
            Add student
          </button>
        </div>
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
                <th className="px-4 py-3">Created At</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading students...
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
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
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                      {student.createdAt
                        ? new Date(student.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            student.isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {student.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <span className="whitespace-nowrap text-[11px] text-slate-400">
                          {student.isActive
                            ? student.activatedAt || student.createdAt
                              ? `Active: ${new Date(
                                  student.activatedAt || student.createdAt
                                ).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : ''
                            : student.deactivatedAt || student.updatedAt
                              ? `Inactive: ${new Date(
                                  student.deactivatedAt || student.updatedAt
                                ).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}`
                              : ''}
                        </span>
                      </div>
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
                          onClick={() => handleDownloadReport(student)}
                          title="Download Student Analysis Report"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-emerald-700"
                        >
                          <Download className="h-3.5 w-3.5" />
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

          {/* Per-Student Editable Course Fee & Discount (Edit Student only) */}
          {editingStudent && form.courseIds.length > 0 && (
            <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
              <div className="text-xs font-semibold uppercase text-emerald-800">
                Student Course Fee & Discount (Auto-Unlocks Topics Proportionally)
              </div>
              {form.courseIds.map((cId) => {
                const courseObj = courses.find((c) => c._id === cId);
                if (!courseObj) return null;
                const feeEntry = courseFeeMap[cId] || {
                  originalFee: String(courseObj.price ?? 0),
                  discountAmount: '0',
                };
                const netPayable = Math.max(
                  0,
                  Number(feeEntry.originalFee || 0) - Number(feeEntry.discountAmount || 0)
                );

                return (
                  <div
                    key={cId}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-4 sm:items-end"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800">{courseObj.title}</p>
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        Net: INR {netPayable.toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Course Fee
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={feeEntry.originalFee}
                        onChange={(e) =>
                          setCourseFeeMap((prev) => ({
                            ...prev,
                            [cId]: { ...feeEntry, originalFee: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                        Discount / Scholarship
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={feeEntry.discountAmount}
                        onChange={(e) =>
                          setCourseFeeMap((prev) => ({
                            ...prev,
                            [cId]: { ...feeEntry, discountAmount: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="text-right text-[11px] text-slate-500">
                      100% = INR {netPayable.toLocaleString('en-IN')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Topic-wise Staff Assignment for Selected Courses */}
          {form.courseIds.length > 0 && staffList.length > 0 && (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <div className="text-xs font-semibold uppercase text-slate-700">
                Topic-wise Staff Assignment (Optional)
              </div>
              {form.courseIds.map((cId) => {
                const courseObj = courses.find((c) => c._id === cId);
                const courseTopics = allTopics.filter((t) => String(t.courseId) === String(cId));
                if (!courseObj || courseTopics.length === 0) return null;

                return (
                  <div key={cId} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="text-xs font-semibold text-slate-800">{courseObj.title}</span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={bulkStaffByCourse[cId] || ''}
                          onChange={(e) =>
                            setBulkStaffByCourse((prev) => ({ ...prev, [cId]: e.target.value }))
                          }
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] outline-none"
                        >
                          <option value="">Quick assign staff to all topics...</option>
                          {staffList.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => applyBulkStaffToCourse(cId)}
                          className="rounded bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                        >
                          Apply All
                        </button>
                      </div>
                    </div>

                    <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                      {courseTopics.map((topic) => {
                        const selectedIds = topicStaffMap[topic._id] || [];
                        return (
                          <div key={topic._id} className="space-y-1">
                            <p className="text-xs font-medium text-slate-700">{topic.name}</p>
                            <div className="flex flex-wrap gap-1.5">
                              {staffList.map((st) => {
                                const active = selectedIds.includes(st.id);
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => toggleTopicStaff(topic._id, st.id)}
                                    className={`rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                                      active
                                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                    }`}
                                  >
                                    {st.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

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
