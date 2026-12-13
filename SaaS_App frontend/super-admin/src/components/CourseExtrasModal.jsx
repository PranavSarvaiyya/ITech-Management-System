import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, FileText, Plus, Trash2, Wrench } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

export default function CourseExtrasModal({ course, onClose }) {
  const [activeTab, setActiveTab] = useState('tools');
  const [tools, setTools] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [toolForm, setToolForm] = useState({ name: '', description: '' });
  const [noteForm, setNoteForm] = useState({ title: '', url: '', description: '' });
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const fetchData = useCallback(async () => {
    if (!course?._id) return;
    setLoading(true);
    try {
      const [toolsRes, notesRes] = await Promise.all([
        apiClient.get(`/courses/${course._id}/tools`),
        apiClient.get(`/courses/${course._id}/notes`),
      ]);
      setTools(toolsRes.data?.data?.tools || []);
      setNotes(notesRes.data?.data?.notes || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load course tools and notes'), 'error');
    } finally {
      setLoading(false);
    }
  }, [course?._id, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleAddTool(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post(`/courses/${course._id}/tools`, toolForm);
      setToolForm({ name: '', description: '' });
      showToast('Tool added');
      await fetchData();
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
      await fetchData();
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
      await fetchData();
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post(`/courses/${course._id}/notes`, noteForm);
      setNoteForm({ title: '', url: '', description: '' });
      showToast('Note link added');
      await fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add note link'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote(noteId) {
    try {
      await apiClient.delete(`/courses/${course._id}/notes/${noteId}`);
      showToast('Note link removed');
      await fetchData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to remove note link'), 'error');
    }
  }

  async function moveNote(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= notes.length) return;
    const next = [...notes];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setNotes(next);
    try {
      await apiClient.patch(`/courses/${course._id}/notes/reorder`, {
        orderedIds: next.map((n) => n._id),
      });
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reorder notes'), 'error');
      await fetchData();
    }
  }

  return (
    <Modal
      open={Boolean(course)}
      onClose={onClose}
      title={`Course Resources — ${course?.title || ''}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'tools'
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Tools & Technologies ({tools.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'notes'
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Notes Links ({notes.length})
          </button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading...</p>
        ) : activeTab === 'tools' ? (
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
                <p className="p-4 text-center text-xs text-slate-400">No tools added yet.</p>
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
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleAddNote} className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  placeholder="Note title (e.g. SQL Notes)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <input
                  type="url"
                  required
                  value={noteForm.url}
                  onChange={(e) => setNoteForm({ ...noteForm, url: e.target.value })}
                  placeholder="https://example.com/sql-notes"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteForm.description}
                  onChange={(e) => setNoteForm({ ...noteForm, description: e.target.value })}
                  placeholder="Optional short description"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Note
                </button>
              </div>
            </form>

            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {notes.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">No notes links added yet.</p>
              ) : (
                notes.map((note, idx) => (
                  <div key={note._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{note.title}</p>
                      {note.description && (
                        <p className="truncate text-xs text-slate-500">{note.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={note.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        View Notes
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => moveNote(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveNote(idx, 1)}
                        disabled={idx === notes.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note._id)}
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
