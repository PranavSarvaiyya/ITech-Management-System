import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileText, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';

const MAX_MB = 20;

function formatBytes(bytes = 0) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SyllabusMaterialsModal({ target, onClose }) {
  const isChapter = target?.type === 'chapter';
  const [activeTab, setActiveTab] = useState('pdfs');
  const [pdfs, setPdfs] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [pdfForm, setPdfForm] = useState({ title: '', description: '', file: null });
  const [noteForm, setNoteForm] = useState({ title: '', description: '', file: null });
  const [submitting, setSubmitting] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    setActiveTab('pdfs');
    setPdfForm({ title: '', description: '', file: null });
    setNoteForm({ title: '', description: '', file: null });
  }, [target]);

  const fetchMaterials = useCallback(async () => {
    if (!target) return;
    setLoading(true);
    try {
      const resourceParams = {
        courseId: target.courseId,
        topicId: target.topicId,
        chapterId: isChapter ? target.chapterId : 'null',
      };
      const requests = [apiClient.get('/resources', { params: resourceParams })];
      if (isChapter) {
        requests.push(
          apiClient.get('/chapter-notes', {
            params: {
              courseId: target.courseId,
              topicId: target.topicId,
              chapterId: target.chapterId,
            },
          })
        );
      }

      const [resPdfs, resNotes] = await Promise.all(requests);
      setPdfs(resPdfs.data?.data?.resources || []);
      setNotes(resNotes ? resNotes.data?.data?.notes || [] : []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load PDFs and notes'), 'error');
    } finally {
      setLoading(false);
    }
  }, [target, isChapter, showToast]);

  useEffect(() => {
    fetchMaterials();
  }, [fetchMaterials]);

  function validatePdfFile(file) {
    if (!file) return true;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      showToast('Only PDF files (.pdf) are allowed', 'error');
      return false;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      showToast(`PDF size must be ${MAX_MB} MB or smaller`, 'error');
      return false;
    }
    return true;
  }

  async function handleUploadPdf(e) {
    e.preventDefault();
    if (!pdfForm.file) {
      showToast('Please select a PDF file', 'error');
      return;
    }
    if (!validatePdfFile(pdfForm.file)) return;

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('courseId', target.courseId);
      fd.append('topicId', target.topicId);
      if (isChapter) fd.append('chapterId', target.chapterId);
      fd.append('title', pdfForm.title);
      fd.append('description', pdfForm.description);
      fd.append('pdf', pdfForm.file);

      await apiClient.post('/resources', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('PDF uploaded');
      setPdfForm({ title: '', description: '', file: null });
      await fetchMaterials();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to upload PDF'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReplaceFile(endpoint, file) {
    if (!file || !validatePdfFile(file)) return;
    try {
      const fd = new FormData();
      fd.append('pdf', file);
      await apiClient.patch(endpoint, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('PDF replaced');
      await fetchMaterials();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to replace PDF'), 'error');
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (noteForm.file && !validatePdfFile(noteForm.file)) return;

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('courseId', target.courseId);
      fd.append('topicId', target.topicId);
      fd.append('chapterId', target.chapterId);
      fd.append('title', noteForm.title);
      fd.append('description', noteForm.description);
      if (noteForm.file) fd.append('pdf', noteForm.file);

      await apiClient.post('/chapter-notes', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      showToast('Chapter note added');
      setNoteForm({ title: '', description: '', file: null });
      await fetchMaterials();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add note'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenProtectedPdf(endpoint, fileName, download = false) {
    try {
      const res = await apiClient.get(endpoint, {
        params: download ? { download: 'true' } : {},
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'document.pdf';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to open PDF'), 'error');
    }
  }

  async function handleDelete(endpoint, label) {
    if (!window.confirm(`Remove "${label}"?`)) return;
    try {
      await apiClient.delete(endpoint);
      showToast('Removed');
      await fetchMaterials();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to remove item'), 'error');
    }
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`${isChapter ? 'Chapter' : 'Topic'} Materials — ${target?.name || ''}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {isChapter && (
          <div className="flex gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('pdfs')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'pdfs'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Chapter PDFs ({pdfs.length})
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
              Chapter Notes ({notes.length})
            </button>
          </div>
        )}

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading...</p>
        ) : activeTab === 'pdfs' || !isChapter ? (
          <div className="space-y-4">
            <form onSubmit={handleUploadPdf} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={pdfForm.title}
                  onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })}
                  placeholder="PDF Title *"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <input
                  type="text"
                  value={pdfForm.description}
                  onChange={(e) => setPdfForm({ ...pdfForm, description: e.target.value })}
                  placeholder="Short description (optional)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setPdfForm({ ...pdfForm, file: e.target.files?.[0] || null })}
                  className="text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-emerald-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {submitting ? 'Uploading...' : 'Upload PDF (Max 20 MB)'}
                </button>
              </div>
            </form>

            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {pdfs.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No PDF uploaded for this {isChapter ? 'chapter' : 'topic'} yet.
                </p>
              ) : (
                pdfs.map((item) => (
                  <div key={item._id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {item.fileName} &bull; {formatBytes(item.fileSize)}
                        {item.description ? ` • ${item.description}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenProtectedPdf(`/resources/${item._id}/file`, item.fileName, false)}
                        title="View PDF"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenProtectedPdf(`/resources/${item._id}/file`, item.fileName, true)}
                        title="Download PDF"
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                      <label
                        title="Replace PDF"
                        className="cursor-pointer rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={(e) => handleReplaceFile(`/resources/${item._id}`, e.target.files?.[0])}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDelete(`/resources/${item._id}`, item.title)}
                        title="Remove PDF"
                        className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
            <form onSubmit={handleAddNote} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={noteForm.title}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                  placeholder="Note Title *"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <input
                  type="text"
                  value={noteForm.description}
                  onChange={(e) => setNoteForm({ ...noteForm, description: e.target.value })}
                  placeholder="Short description (optional)"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setNoteForm({ ...noteForm, file: e.target.files?.[0] || null })}
                  className="text-xs text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-emerald-50 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {submitting ? 'Saving...' : 'Add Chapter Note'}
                </button>
              </div>
            </form>

            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {notes.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400">
                  No notes added for this chapter yet.
                </p>
              ) : (
                notes.map((note) => (
                  <div key={note._id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{note.title}</p>
                      {note.description && (
                        <p className="truncate text-xs text-slate-500">{note.description}</p>
                      )}
                      {note.fileName && (
                        <p className="truncate text-[11px] text-emerald-700">
                          PDF: {note.fileName} ({formatBytes(note.fileSize)})
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {note.gridFsFileId && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenProtectedPdf(`/chapter-notes/${note._id}/file`, note.fileName, false)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenProtectedPdf(`/chapter-notes/${note._id}/file`, note.fileName, true)}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </>
                      )}
                      <label
                        title="Attach / Replace PDF"
                        className="cursor-pointer rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={(e) => handleReplaceFile(`/chapter-notes/${note._id}`, e.target.files?.[0])}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleDelete(`/chapter-notes/${note._id}`, note.title)}
                        className="rounded border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
