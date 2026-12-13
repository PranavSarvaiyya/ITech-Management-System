import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Edit3,
  Layers,
  Plus,
  Power,
  Trash2,
} from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

export default function SubCoursesPage() {
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [topics, setTopics] = useState([]);
  const [expandedTopics, setExpandedTopics] = useState({});
  const [loading, setLoading] = useState(true);
  const [syllabusLoading, setSyllabusLoading] = useState(false);

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState(null);
  const [topicForm, setTopicForm] = useState({ name: '', description: '' });

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [activeTopicForChapter, setActiveTopicForChapter] = useState(null);
  const [editingChapter, setEditingChapter] = useState(null);
  const [chapterForm, setChapterForm] = useState({ name: '', description: '' });

  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    async function loadCourses() {
      setLoading(true);
      try {
        const res = await apiClient.get('/courses');
        const list = res.data?.data?.courses || [];
        setCourses(list);
        if (list.length > 0) {
          setSelectedCourseId(list[0]._id);
        }
      } catch (err) {
        showToast(getApiErrorMessage(err, 'Failed to load courses'), 'error');
      } finally {
        setLoading(false);
      }
    }
    loadCourses();
  }, [showToast]);

  async function fetchSyllabus(courseId) {
    if (!courseId) {
      setTopics([]);
      return;
    }
    setSyllabusLoading(true);
    try {
      const res = await apiClient.get('/syllabus', { params: { courseId } });
      const list = res.data?.data?.topics || [];
      setTopics(list);
      const nextExpanded = {};
      list.forEach((t) => {
        nextExpanded[t._id] = true;
      });
      setExpandedTopics((prev) => ({ ...nextExpanded, ...prev }));
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load syllabus'), 'error');
    } finally {
      setSyllabusLoading(false);
    }
  }

  useEffect(() => {
    fetchSyllabus(selectedCourseId);
  }, [selectedCourseId]);

  function openCreateTopic() {
    setEditingTopic(null);
    setTopicForm({ name: '', description: '' });
    setTopicModalOpen(true);
  }

  function openEditTopic(topic) {
    setEditingTopic(topic);
    setTopicForm({ name: topic.name || '', description: topic.description || '' });
    setTopicModalOpen(true);
  }

  async function handleTopicSubmit(e) {
    e.preventDefault();
    if (!selectedCourseId) return;
    setSaving(true);
    try {
      if (editingTopic) {
        await apiClient.patch(`/syllabus/topics/${editingTopic._id}`, topicForm);
        showToast('Topic updated');
      } else {
        await apiClient.post('/syllabus/topics', {
          courseId: selectedCourseId,
          ...topicForm,
        });
        showToast('Topic created');
      }
      setTopicModalOpen(false);
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save topic'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleTopicStatus(topic) {
    try {
      await apiClient.patch(`/syllabus/topics/${topic._id}`, { isActive: !topic.isActive });
      showToast(`Topic ${topic.isActive ? 'deactivated' : 'activated'}`);
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update topic status'), 'error');
    }
  }

  async function handleDeleteTopic(topic) {
    if (!window.confirm(`Delete topic "${topic.name}" and its chapters?`)) return;
    try {
      await apiClient.delete(`/syllabus/topics/${topic._id}`);
      showToast('Topic deleted');
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete topic'), 'error');
    }
  }

  async function moveTopic(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= topics.length) return;
    const reordered = [...topics];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setTopics(reordered);
    try {
      await apiClient.patch('/syllabus/topics/reorder', {
        orderedIds: reordered.map((t) => t._id),
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reorder topics'), 'error');
      await fetchSyllabus(selectedCourseId);
    }
  }

  function openCreateChapter(topic) {
    setActiveTopicForChapter(topic);
    setEditingChapter(null);
    setChapterForm({ name: '', description: '' });
    setChapterModalOpen(true);
  }

  function openEditChapter(topic, chapter) {
    setActiveTopicForChapter(topic);
    setEditingChapter(chapter);
    setChapterForm({ name: chapter.name || '', description: chapter.description || '' });
    setChapterModalOpen(true);
  }

  async function handleChapterSubmit(e) {
    e.preventDefault();
    if (!activeTopicForChapter) return;
    setSaving(true);
    try {
      if (editingChapter) {
        await apiClient.patch(`/syllabus/chapters/${editingChapter._id}`, chapterForm);
        showToast('Chapter updated');
      } else {
        await apiClient.post('/syllabus/chapters', {
          topicId: activeTopicForChapter._id,
          ...chapterForm,
        });
        showToast('Chapter added');
      }
      setChapterModalOpen(false);
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save chapter'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleChapterStatus(chapter) {
    try {
      await apiClient.patch(`/syllabus/chapters/${chapter._id}`, { isActive: !chapter.isActive });
      showToast(`Chapter ${chapter.isActive ? 'deactivated' : 'activated'}`);
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update chapter status'), 'error');
    }
  }

  async function handleDeleteChapter(chapter) {
    if (!window.confirm(`Delete chapter "${chapter.name}"?`)) return;
    try {
      await apiClient.delete(`/syllabus/chapters/${chapter._id}`);
      showToast('Chapter deleted');
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete chapter'), 'error');
    }
  }

  async function moveChapter(topic, index, direction) {
    const chapters = topic.chapters || [];
    const target = index + direction;
    if (target < 0 || target >= chapters.length) return;
    const reordered = [...chapters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    try {
      await apiClient.patch('/syllabus/chapters/reorder', {
        orderedIds: reordered.map((c) => c._id),
      });
      await fetchSyllabus(selectedCourseId);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reorder chapters'), 'error');
    }
  }

  const selectedCourse = courses.find((c) => c._id === selectedCourseId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Sub Courses / Topics</h2>
          <p className="text-sm text-slate-500">
            Build structured syllabus hierarchy: Course &rarr; Topic / Sub-course &rarr; Chapters
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateTopic}
          disabled={!selectedCourseId}
          className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add Topic
        </button>
      </div>

      {/* Course selector */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <BookOpen className="h-4 w-4 text-emerald-600" />
          <span>Select Course:</span>
        </div>
        {loading ? (
          <span className="text-sm text-slate-400">Loading courses...</span>
        ) : (
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="min-w-[260px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
          >
            {courses.map((c) => (
              <option key={c._id} value={c._id}>
                {c.title} {!c.isActive ? '(Archived)' : ''}
              </option>
            ))}
          </select>
        )}
        {selectedCourse && (
          <span className="text-xs text-slate-500">
            {topics.length} topic(s) &bull;{' '}
            {topics.reduce((acc, t) => acc + (t.chapters?.length || 0), 0)} chapter(s)
          </span>
        )}
      </div>

      {/* Topics + Chapters */}
      <div className="space-y-3">
        {syllabusLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
            Loading syllabus...
          </div>
        ) : topics.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Layers className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">No topics yet for this course</p>
            <p className="mt-1 text-xs text-slate-500">
              Click "Add Topic" to start building the syllabus.
            </p>
          </div>
        ) : (
          topics.map((topic, tIdx) => {
            const isOpen = Boolean(expandedTopics[topic._id]);
            const chapters = topic.chapters || [];
            return (
              <div
                key={topic._id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTopics((prev) => ({ ...prev, [topic._id]: !prev[topic._id] }))
                    }
                    className="flex flex-1 items-center gap-2.5 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {tIdx + 1}. {topic.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            topic.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {topic.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <span className="text-xs text-slate-400">
                          ({chapters.length} chapters)
                        </span>
                      </div>
                      {topic.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{topic.description}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCreateChapter(topic)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Chapter
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTopic(tIdx, -1)}
                      disabled={tIdx === 0}
                      title="Move Up"
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTopic(tIdx, 1)}
                      disabled={tIdx === topics.length - 1}
                      title="Move Down"
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditTopic(topic)}
                      title="Edit Topic"
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTopicStatus(topic)}
                      title={topic.isActive ? 'Deactivate' : 'Activate'}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTopic(topic)}
                      title="Delete Topic"
                      className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="divide-y divide-slate-100 px-4 py-2">
                    {chapters.length === 0 ? (
                      <p className="py-3 text-xs text-slate-400">
                        No chapters added under this topic yet.
                      </p>
                    ) : (
                      chapters.map((chapter, cIdx) => (
                        <div
                          key={chapter._id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 pl-6"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-slate-800">
                                {cIdx + 1}. {chapter.name}
                              </span>
                              {!chapter.isActive && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                  Inactive
                                </span>
                              )}
                            </div>
                            {chapter.description && (
                              <p className="text-xs text-slate-500">{chapter.description}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveChapter(topic, cIdx, -1)}
                              disabled={cIdx === 0}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveChapter(topic, cIdx, 1)}
                              disabled={cIdx === chapters.length - 1}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditChapter(topic, chapter)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleChapterStatus(chapter)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChapter(chapter)}
                              className="rounded p-1 text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Topic Modal */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title={editingTopic ? 'Edit Topic' : 'Add Topic'}
      >
        <form onSubmit={handleTopicSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Topic / Sub-course Name *
            </label>
            <input
              type="text"
              required
              value={topicForm.name}
              onChange={(e) => setTopicForm({ ...topicForm, name: e.target.value })}
              placeholder="e.g. Python, SQL, Advanced Python"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Short Description / About
            </label>
            <textarea
              rows={3}
              value={topicForm.description}
              onChange={(e) => setTopicForm({ ...topicForm, description: e.target.value })}
              placeholder="Brief overview of this topic..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTopicModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingTopic ? 'Save Changes' : 'Create Topic'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Chapter Modal */}
      <Modal
        open={chapterModalOpen}
        onClose={() => setChapterModalOpen(false)}
        title={
          editingChapter
            ? 'Edit Chapter'
            : `Add Chapter to "${activeTopicForChapter?.name || ''}"`
        }
      >
        <form onSubmit={handleChapterSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Chapter Name *
            </label>
            <input
              type="text"
              required
              value={chapterForm.name}
              onChange={(e) => setChapterForm({ ...chapterForm, name: e.target.value })}
              placeholder="e.g. Introduction, If-Else, Loops"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Short Description (Optional)
            </label>
            <textarea
              rows={2}
              value={chapterForm.description}
              onChange={(e) => setChapterForm({ ...chapterForm, description: e.target.value })}
              placeholder="Chapter details..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setChapterModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingChapter ? 'Save Changes' : 'Add Chapter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
