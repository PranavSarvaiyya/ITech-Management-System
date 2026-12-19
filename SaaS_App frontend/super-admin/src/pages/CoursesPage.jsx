import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Archive, RotateCcw, BookOpen, Wrench } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import CourseExtrasModal from '../components/CourseExtrasModal';

const emptyForm = {
  title: '',
  category: 'General',
  description: '',
  duration: '',
  price: '0',
  currency: 'INR',
  isPublished: true,
};

const ADD_NEW_CATEGORY_VALUE = '__add_new__';

export default function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [extrasCourse, setExtrasCourse] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isAddingNewCategory, setIsAddingNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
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

  const existingCategories = useMemo(() => {
    const set = new Set(
      courses.map((c) => (c.category || 'General').trim()).filter(Boolean)
    );
    if (set.size === 0) set.add('General');
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (statusTab === 'active' && !c.isActive) return false;
      if (statusTab === 'archived' && c.isActive) return false;
      if (categoryFilter && (c.category || 'General') !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const match =
          c.title?.toLowerCase().includes(term) ||
          c.category?.toLowerCase().includes(term) ||
          c.description?.toLowerCase().includes(term) ||
          c.duration?.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });
  }, [courses, statusTab, categoryFilter, searchQuery]);

  function openCreateModal() {
    setEditingCourse(null);
    setForm({
      ...emptyForm,
      category: existingCategories[0] || 'General',
    });
    setIsAddingNewCategory(false);
    setNewCategoryName('');
    setModalOpen(true);
  }

  function openEditModal(course) {
    setEditingCourse(course);
    setForm({
      title: course.title || '',
      category: course.category || 'General',
      description: course.description || '',
      duration: course.duration || '',
      price: String(course.price ?? 0),
      currency: course.currency || 'INR',
      isPublished: course.isPublished !== false,
    });
    setIsAddingNewCategory(false);
    setNewCategoryName('');
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    const resolvedCategory = isAddingNewCategory
      ? newCategoryName.trim() || 'General'
      : form.category || 'General';
    const payload = { ...form, category: resolvedCategory };

    setSubmitting(true);
    try {
      if (editingCourse) {
        await apiClient.patch(`/courses/${editingCourse._id}`, payload);
        showToast('Course updated');
      } else {
        await apiClient.post('/courses', payload);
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

          <div className="flex flex-wrap items-center gap-2 pb-2.5">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="">All Categories</option>
              {existingCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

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
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading courses...
                  </td>
                </tr>
              ) : filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center">
                    <BookOpen className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                    <p className="text-sm font-medium text-slate-600">No courses found</p>
                  </td>
                </tr>
              ) : (
                filteredCourses.map((course) => (
                  <tr key={course._id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{course.title}</p>
                      <span className="mt-0.5 inline-flex rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {course.category || 'General'}
                      </span>
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-slate-500">
                      {course.description || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{course.duration || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                      <span className="font-medium">
                        {course.price > 0 ? `${course.currency || 'INR'} ${course.price}` : 'Free'}
                      </span>
                      {course.isPublished === false && (
                        <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                          Draft
                        </span>
                      )}
                    </td>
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
                          title="Tools & Technology"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <Wrench className="h-3.5 w-3.5" />
                          Tools & Technology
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
              Category *
            </label>
            <select
              value={isAddingNewCategory ? ADD_NEW_CATEGORY_VALUE : form.category}
              onChange={(e) => {
                if (e.target.value === ADD_NEW_CATEGORY_VALUE) {
                  setIsAddingNewCategory(true);
                } else {
                  setIsAddingNewCategory(false);
                  setForm({ ...form, category: e.target.value });
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              {existingCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value={ADD_NEW_CATEGORY_VALUE}>+ Add New Category</option>
            </select>
            {isAddingNewCategory && (
              <input
                type="text"
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Enter new category (e.g. Programming, Data Science, Digital Marketing)"
                className="mt-2 w-full rounded-lg border border-emerald-300 bg-emerald-50/40 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:bg-white"
              />
            )}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Price (0 = Free)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Currency
              </label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="INR">INR</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Publish course on student catalogue</span>
          </label>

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
