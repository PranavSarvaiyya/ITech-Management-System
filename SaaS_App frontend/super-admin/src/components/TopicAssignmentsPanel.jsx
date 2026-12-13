import { useCallback, useEffect, useState } from 'react';
import { Check, Layers, Users } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

export default function TopicAssignmentsPanel({ students, staffList }) {
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [topics, setTopics] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [groupedByStaff, setGroupedByStaff] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingTopicId, setSavingTopicId] = useState(null);
  const [draftStaffByTopic, setDraftStaffByTopic] = useState({});

  const { showToast } = useToast();

  useEffect(() => {
    if (students.length > 0 && !studentId) {
      setStudentId(students[0].id);
    }
  }, [students, studentId]);

  const selectedStudent = students.find((s) => s.id === studentId);
  const enrolledCourses = selectedStudent?.courses || [];

  useEffect(() => {
    if (enrolledCourses.length > 0) {
      const firstId = enrolledCourses[0]._id || enrolledCourses[0].id || '';
      setCourseId(firstId);
    } else {
      setCourseId('');
    }
  }, [studentId, enrolledCourses.length]);

  const fetchTopicData = useCallback(async () => {
    if (!studentId || !courseId) {
      setTopics([]);
      setAssignments([]);
      setGroupedByStaff([]);
      setDraftStaffByTopic({});
      return;
    }

    setLoading(true);
    try {
      const [syllabusRes, assignRes] = await Promise.all([
        apiClient.get('/syllabus', { params: { courseId } }),
        apiClient.get('/topic-assignments', { params: { studentId, courseId } }),
      ]);

      const topicList = (syllabusRes.data?.data?.topics || []).filter((t) => t.isActive);
      const assignList = assignRes.data?.data?.assignments || [];
      const grouped = assignRes.data?.data?.groupedByStaff || [];

      setTopics(topicList);
      setAssignments(assignList);
      setGroupedByStaff(grouped);

      const initialDraft = {};
      for (const topic of topicList) {
        const assignedIds = assignList
          .filter((a) => String(a.topicId?._id) === String(topic._id) && a.isActive)
          .map((a) => String(a.staffId?._id));
        initialDraft[topic._id] = assignedIds;
      }
      setDraftStaffByTopic(initialDraft);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load topic assignments'), 'error');
    } finally {
      setLoading(false);
    }
  }, [studentId, courseId, showToast]);

  useEffect(() => {
    fetchTopicData();
  }, [fetchTopicData]);

  function toggleStaffForTopic(topicId, sId) {
    setDraftStaffByTopic((prev) => {
      const current = prev[topicId] || [];
      const exists = current.includes(sId);
      return {
        ...prev,
        [topicId]: exists ? current.filter((id) => id !== sId) : [...current, sId],
      };
    });
  }

  async function saveTopicAssignment(topicId) {
    setSavingTopicId(topicId);
    try {
      await apiClient.post('/topic-assignments', {
        studentId,
        courseId,
        topicId,
        staffIds: draftStaffByTopic[topicId] || [],
        replaceExisting: true,
      });
      showToast('Topic staff assignment saved');
      await fetchTopicData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save topic assignment'), 'error');
    } finally {
      setSavingTopicId(null);
    }
  }

  const activeStaff = staffList.filter((s) => s.isActive);

  return (
    <div className="space-y-5">
      {/* Student + Enrolled Course Selectors */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            1. Select Student
          </label>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.email})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
            2. Enrolled Course
          </label>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-emerald-500"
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
        </div>
      </div>

      {/* Topic-by-Topic Staff Assignment */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="h-4 w-4 text-emerald-600" />
            Assign Staff per Topic
          </h3>
        </div>

        {loading ? (
          <p className="p-6 text-center text-sm text-slate-400">Loading topics...</p>
        ) : topics.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">
            No active topics found for the selected course. Add topics in Sub Courses / Topics first.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {topics.map((topic) => {
              const selectedIds = draftStaffByTopic[topic._id] || [];
              return (
                <div key={topic._id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{topic.name}</p>
                      {topic.description && (
                        <p className="text-xs text-slate-500">{topic.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => saveTopicAssignment(topic._id)}
                      disabled={savingTopicId === topic._id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {savingTopicId === topic._id ? 'Saving...' : 'Save Staff'}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {activeStaff.map((staff) => {
                      const checked = selectedIds.includes(staff.id);
                      return (
                        <button
                          key={staff.id}
                          type="button"
                          onClick={() => toggleStaffForTopic(topic._id, staff.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                            checked
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {staff.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grouped-by-Staff Student View Preview */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Users className="h-4 w-4 text-emerald-600" />
            Student View Preview (Grouped by Staff Member)
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {groupedByStaff.length === 0 ? (
            <p className="p-5 text-center text-xs text-slate-400">
              No topic-wise staff assigned yet for this student and course.
            </p>
          ) : (
            groupedByStaff.map((group) => (
              <div key={group.staffId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{group.staffName}</p>
                  {group.specialization && (
                    <p className="text-xs text-slate-400">{group.specialization}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {group.topics.map((t) => (
                    <span
                      key={t.assignmentId}
                      className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                    >
                      {t.topicName}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
