import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Archive, RotateCcw, BookOpen, Wrench } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import CourseExtrasModal from '../components/CourseExtrasModal';

const emptyForm = { title: '', description: '', duration: '' };

export default function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [extrasCourse, setExtrasCourse] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/courses');
      setCourses(res.data.data.courses || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load courses'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (statusTab === 'active' && !c.isActive) return false;
      if (statusTab === 'archived' && c.isActive) return false;
      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const match =
          c.title?.toLowerCase().includes(term) ||
          c.description?.toLowerCase().includes(term) ||
          c.duration?.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });
  }, [courses, statusTab, searchQuery]);

  function openCreateModal() {
    setEditingCourse(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEditModal(course) {
    setEditingCourse(course);
    setForm({
      title: course.title || '',
      description: course.description || '',
      duration: course.duration || '',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingCourse) {
        await apiClient.patch(`/courses/${editingCourse._id}`, form);
        showToast('Course updated');
      } else {
        await apiClient.post('/courses', form);
        showToast('Course created');
      }
      setModalOpen(false);
      fetchCourses();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save course'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(course) {
    try {
      await apiClient.patch(`/courses/${course._id}/status`, { isActive: !course.isActive });
      showToast(course.isActive ? 'Course archived' : 'Course activated');
      fetchCourses();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update course status'), 'error');
    }
  }

  const activeCount = courses.filter((c) => c.isActive).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Courses</h1>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-full bg-blue-600 px-3 py-0.5 text-xs font-semibold text-white">
              Active: {activeCount}
            </span>
            <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-xs font-medium text-slate-600">
              Total: {courses.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          Add course
        </button>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex items-center gap-5">
            {[
              { id: 'all', label: 'All Courses' },
              { id: 'active', label: 'Active' },
              { id: 'archived', label: 'Archived' },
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
                placeholder="Search courses..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Course Title</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading courses...
                  </td>
                </tr>
              ) : filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center">
                    <BookOpen className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No courses found</p>
                  </td>
                </tr>
              ) : (
                filteredCourses.map((course) => (
                  <tr key={course._id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{course.title}</td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-slate-500">
                      {course.description || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{course.duration || '—'}</td>
                    <td className="px-4 py-3.5 text-slate-500">
                      {new Date(course.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          course.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {course.isActive ? 'Active' : 'Archived'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExtrasCourse(course)}
                          title="Manage Tools & Notes"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Tools & Notes
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(course)}
                          title="Edit course"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(course)}
                          title={course.isActive ? 'Archive course' : 'Activate course'}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          {course.isActive ? (
                            <Archive className="h-3.5 w-3.5" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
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
        title={editingCourse ? 'Edit Course' : 'Add New Course'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Course Title *
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Full Stack MERN Bootcamp"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Duration
            </label>
            <input
              type="text"
              value={form.duration}
              onChange={(e) => setForm({ ...form, duration: e.target.value })}
              placeholder="e.g. 12 weeks"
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
              placeholder="Course syllabus or notes..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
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
              {submitting ? 'Saving...' : editingCourse ? 'Save Changes' : 'Create Course'}
            </button>
          </div>
        </form>
      </Modal>

      <CourseExtrasModal course={extrasCourse} onClose={() => setExtrasCourse(null)} />
    </div>
  );
}
