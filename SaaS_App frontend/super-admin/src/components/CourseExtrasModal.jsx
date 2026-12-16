import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

export default function CourseExtrasModal({ course, onClose }) {
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toolForm, setToolForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const fetchTools = useCallback(async () => {
    if (!course?._id) return;
    setLoading(true);
    try {
      const res = await apiClient.get(`/courses/${course._id}/tools`);
      setTools(res.data?.data?.tools || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load tools and technologies'), 'error');
    } finally {
      setLoading(false);
    }
  }, [course?._id, showToast]);

  useEffect(() => {
    fetchTools();
  }, [fetchTools]);

  async function handleAddTool(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post(`/courses/${course._id}/tools`, toolForm);
      setToolForm({ name: '', description: '' });
      showToast('Tool added');
      await fetchTools();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add tool'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTool(toolId) {
    try {
      await apiClient.delete(`/courses/${course._id}/tools/${toolId}`);
      showToast('Tool removed');
      await fetchTools();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to remove tool'), 'error');
    }
  }

  async function moveTool(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= tools.length) return;
    const next = [...tools];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setTools(next);
    try {
      await apiClient.patch(`/courses/${course._id}/tools/reorder`, {
        orderedIds: next.map((t) => t._id),
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reorder tools'), 'error');
      await fetchTools();
    }
  }

  return (
    <Modal
      open={Boolean(course)}
      onClose={onClose}
      title={`Tools & Technology — ${course?.title || ''}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading...</p>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleAddTool} className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              <input
                type="text"
                required
                value={toolForm.name}
                onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })}
                placeholder="Tool name (e.g. Python, SQL)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500 sm:col-span-2"
              />
              <input
                type="text"
                value={toolForm.description}
                onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })}
                placeholder="Short description"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500 sm:col-span-2"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#10B981] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>

            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {tools.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">
                  No tools & technologies added yet.
                </p>
              ) : (
                tools.map((tool, idx) => (
                  <div key={tool._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{tool.name}</p>
                      {tool.description && (
                        <p className="text-xs text-slate-500">{tool.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveTool(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTool(idx, 1)}
                        disabled={idx === tools.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTool(tool._id)}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
