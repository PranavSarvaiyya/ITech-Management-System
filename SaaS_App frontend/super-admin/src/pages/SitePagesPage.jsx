import { useCallback, useEffect, useState } from 'react';
import { Globe, Save } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

const DEFAULT_PAGES = [
  { slug: 'privacy-policy', title: 'Privacy Policy' },
  { slug: 'terms-and-conditions', title: 'Terms & Conditions' },
  { slug: 'about', title: 'About Company' },
];

export default function SitePagesPage() {
  const [selectedSlug, setSelectedSlug] = useState('privacy-policy');
  const [pagesMap, setPagesMap] = useState({});
  const [title, setTitle] = useState('Privacy Policy');
  const [content, setContent] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const fetchPages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/website/pages');
      const list = res.data?.data?.pages || [];
      const map = {};
      for (const p of list) {
        map[p.slug] = p;
      }
      setPagesMap(map);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load site pages'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  useEffect(() => {
    const existing = pagesMap[selectedSlug];
    const preset = DEFAULT_PAGES.find((p) => p.slug === selectedSlug);
    setTitle(existing?.title || preset?.title || '');
    setContent(existing?.content || '');
    setIsPublished(existing ? Boolean(existing.isPublished) : true);
  }, [selectedSlug, pagesMap]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.put('/website/pages', {
        slug: selectedSlug,
        title,
        content,
        isPublished,
      });
      showToast(`Saved /${selectedSlug}`);
      await fetchPages();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save page'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Website Site Controls</h1>
        <p className="text-sm text-slate-500">
          Manage Privacy Policy, Terms & Conditions, and About Company pages without redeployment
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {DEFAULT_PAGES.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => setSelectedSlug(p.slug)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedSlug === p.slug
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {p.title}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading page content...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700">
                Public URL: /{selectedSlug}
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                <span>Published</span>
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Page Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Page Content
              </label>
              <textarea
                rows={10}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write page content here..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save & Publish'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
