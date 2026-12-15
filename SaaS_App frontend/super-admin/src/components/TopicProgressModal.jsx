import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

function getTopicPercent(status) {
  if (status === 'completed') return 100;
  if (status === 'in_progress') return 50;
  return 0;
}

export default function TopicProgressModal({ student, onClose }) {
  const [courseId, setCourseId] = useState('');
  const [progressList, setProgressList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const { showToast } = useToast();

  useEffect(() => {
    const enrolled = student?.courses || [];
    if (enrolled.length > 0) {
      setCourseId(enrolled[0]._id || enrolled[0].id || '');
    } else {
      setCourseId('');
    }
  }, [student]);

  const fetchProgress = useCallback(async () => {
    if (!student?.id || !courseId) {
      setProgressList([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.get('/topic-progress', {
        params: { studentId: student.id, courseId },
      });
      setProgressList(res.data?.data?.progress || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load topic progress'), 'error');
    } finally {
      setLoading(false);
    }
  }, [student?.id, courseId, showToast]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  async function handleStatusChange(item, nextStatus) {
    setUpdatingId(item._id);
    try {
      await apiClient.patch('/topic-progress', {
        studentId: student.id,
        courseId,
        topicId: item.topicId?._id,
        status: nextStatus,
      });
      showToast(`Topic marked as ${nextStatus.replace('_', ' ')}`);
      await fetchProgress();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update progress'), 'error');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleSync() {
    if (!courseId) return;
    try {
      await apiClient.post('/topic-progress/sync', {
        studentId: student.id,
        courseId,
      });
      showToast('Synced syllabus topics');
      await fetchProgress();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to sync topics'), 'error');
    }
  }

  const enrolledCourses = student?.courses || [];
  const totalTopics = progressList.length;
  const completedCount = progressList.filter((p) => p.status === 'completed').length;
  const inProgressCount = progressList.filter((p) => p.status === 'in_progress').length;
  const notStartedCount = Math.max(0, totalTopics - completedCount - inProgressCount);
  const totalChapters = progressList.reduce((sum, p) => sum + (p.chaptersCount || 0), 0);
  const overallPercent =
    totalTopics > 0
      ? Math.round(
          progressList.reduce((sum, p) => sum + getTopicPercent(p.status), 0) / totalTopics
        )
      : 0;

  return (
    <Modal
      open={Boolean(student)}
      onClose={onClose}
      title={`Topic Progress — ${student?.name || ''}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="min-w-[220px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
          >
            {enrolledCourses.length === 0 ? (
              <option value="">No enrolled courses</option>
            ) : (
              enrolledCourses.map((c) => (
                <option key={c._id || c.id} value={c._id || c.id}>
                  {c.title}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={handleSync}
            disabled={!courseId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Syllabus Topics
          </button>
        </div>

        {/* Overall Course Progress Bar */}
        {totalTopics > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">Overall Course Completion</span>
              <span className="font-bold text-emerald-700">{overallPercent}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] text-slate-600">
              <span>
                <strong className="text-emerald-700">{completedCount}</strong> Completed
              </span>
              <span>
                <strong className="text-amber-600">{inProgressCount}</strong> In Progress
              </span>
              <span>
                <strong className="text-slate-700">{notStartedCount}</strong> Not Started
              </span>
              <span className="ml-auto text-slate-500">
                {totalTopics} Topic(s) &bull; {totalChapters} Chapter(s)
              </span>
            </div>
          </div>
        )}

        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {loading ? (
            <p className="p-6 text-center text-sm text-slate-400">Loading topic progress...</p>
          ) : progressList.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              No syllabus topics found for this course yet.
            </p>
          ) : (
            progressList.map((item) => {
              const pct = getTopicPercent(item.status);
              return (
                <div key={item._id} className="space-y-2 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-900">
                          {item.topicId?.name || 'Topic'}
                        </p>
                        {item.chaptersCount > 0 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            {item.chaptersCount} chapter(s)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {item.completedAt
                          ? `Completed: ${new Date(item.completedAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}`
                          : 'Not completed yet'}
                        {item.updatedBy?.name ? ` • Updated by ${item.updatedBy.name}` : ''}
                      </p>
                    </div>

                    <select
                      value={item.status}
                      disabled={updatingId === item._id}
                      onChange={(e) => handleStatusChange(item, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-emerald-500"
                    >
                      <option value="not_started">Not Started</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>

                  {/* Per-topic horizontal progress bar + percentage */}
                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          pct === 100
                            ? 'bg-[#10B981]'
                            : pct === 50
                              ? 'bg-amber-400'
                              : 'bg-slate-300'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-9 text-right text-[11px] font-semibold text-slate-600">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
