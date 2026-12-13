import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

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

        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {loading ? (
            <p className="p-6 text-center text-sm text-slate-400">Loading topic progress...</p>
          ) : progressList.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-400">
              No syllabus topics found for this course yet.
            </p>
          ) : (
            progressList.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {item.topicId?.name || 'Topic'}
                  </p>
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
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
