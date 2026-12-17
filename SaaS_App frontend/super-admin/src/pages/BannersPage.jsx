import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit3, Image, Plus, Power, Trash2, Upload } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';

function resolveBannerImageSrc(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  const apiBase = apiClient.defaults.baseURL || '';
  const origin = apiBase.replace(/\/api\/?$/, '');
  return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
}

const emptyForm = {
  placement: 'hero',
  title: '',
  description: '',
  imageUrl: '',
  targetUrl: '',
  startDate: '',
  endDate: '',
  isActive: true,
};

export default function BannersPage() {
  const [banners, setBanners] = useState([]);
  const [placementTab, setPlacementTab] = useState('all');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const { showToast } = useToast();

  const fetchBanners = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/website/banners');
      setBanners(res.data?.data?.banners || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load banners'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setImageFile(null);
    setPreviewUrl('');
    setModalOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      placement: item.placement || 'hero',
      title: item.title || '',
      description: item.description || '',
      imageUrl: item.imageUrl || '',
      targetUrl: item.targetUrl || '',
      startDate: item.startDate ? item.startDate.slice(0, 10) : '',
      endDate: item.endDate ? item.endDate.slice(0, 10) : '',
      isActive: item.isActive !== false,
    });
    setImageFile(null);
    setPreviewUrl(resolveBannerImageSrc(item.imageUrl || ''));
    setModalOpen(true);
  }

  function handleImageSelect(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (JPG, PNG, WEBP, GIF)', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image size must be 10 MB or smaller', 'error');
      return;
    }
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('placement', form.placement);
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('imageUrl', form.imageUrl);
      fd.append('targetUrl', form.targetUrl);
      fd.append('startDate', form.startDate || '');
      fd.append('endDate', form.endDate || '');
      fd.append('isActive', String(form.isActive));
      if (imageFile) {
        fd.append('image', imageFile);
      }

      if (editing) {
        await apiClient.patch(`/website/banners/${editing._id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Banner updated');
      } else {
        await apiClient.post('/website/banners', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Banner created');
      }
      setModalOpen(false);
      fetchBanners();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save banner'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item) {
    try {
      await apiClient.patch(`/website/banners/${item._id}`, { isActive: !item.isActive });
      showToast(`Banner ${item.isActive ? 'deactivated' : 'activated'}`);
      fetchBanners();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to update status'), 'error');
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    try {
      await apiClient.delete(`/website/banners/${item._id}`);
      showToast('Banner deleted');
      fetchBanners();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete banner'), 'error');
    }
  }

  const visible = banners.filter((b) => placementTab === 'all' || b.placement === placementTab);

  async function moveBanner(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= visible.length) return;
    const next = [...visible];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    try {
      await apiClient.patch('/website/banners/reorder', {
        orderedIds: next.map((b) => b._id),
      });
      fetchBanners();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to reorder banners'), 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Banners & Offers</h1>
          <p className="text-sm text-slate-500">
            Manage promotional hero banners and offer posters for the public website
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          Add Banner / Offer
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'all', label: 'All' },
          { id: 'hero', label: 'Hero Banners' },
          { id: 'offer', label: 'Offer Posters' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setPlacementTab(t.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              placementTab === t.id
                ? 'bg-emerald-50 text-emerald-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Banner</th>
              <th className="px-4 py-3">Placement</th>
              <th className="px-4 py-3">Schedule</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  Loading banners...
                </td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center">
                  <Image className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                  <p className="text-xs text-slate-400">No banners or offers added yet.</p>
                </td>
              </tr>
            ) : (
              visible.map((b, idx) => (
                <tr key={b._id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {b.imageUrl && (
                        <img
                          src={resolveBannerImageSrc(b.imageUrl)}
                          alt={b.title}
                          className="h-10 w-16 shrink-0 rounded-md border border-slate-200 object-cover"
                        />
                      )}
                      <div>
                        <p className="font-medium text-slate-900">{b.title}</p>
                        {b.description && <p className="text-xs text-slate-500">{b.description}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                      {b.placement}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {b.startDate || b.endDate
                      ? `${b.startDate ? b.startDate.slice(0, 10) : '...'} to ${
                          b.endDate ? b.endDate.slice(0, 10) : '...'
                        }`
                      : 'Always'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        b.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {b.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveBanner(idx, -1)}
                        disabled={idx === 0}
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBanner(idx, 1)}
                        disabled={idx === visible.length - 1}
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(b)}
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b)}
                        className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Banner / Offer' : 'Add Banner / Offer'}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Placement *
            </label>
            <select
              value={form.placement}
              onChange={(e) => setForm({ ...form, placement: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="hero">Hero Section Banner</option>
              <option value="offer">Offer Section Poster</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Title / Heading *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Short Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Banner Image (Upload or URL)
            </label>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Image (Max 10 MB)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => handleImageSelect(e.target.files?.[0])}
                  />
                </label>
                {imageFile && (
                  <span className="truncate text-xs text-slate-600">{imageFile.name}</span>
                )}
              </div>

              <input
                type="text"
                value={form.imageUrl}
                onChange={(e) => {
                  setForm({ ...form, imageUrl: e.target.value });
                  if (!imageFile) setPreviewUrl(resolveBannerImageSrc(e.target.value));
                }}
                placeholder="Or paste image URL (https://...)"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />

              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Banner preview"
                  className="h-28 w-full rounded-lg border border-slate-200 object-cover"
                />
              )}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
              Target URL / Action Link
            </label>
            <input
              type="text"
              value={form.targetUrl}
              onChange={(e) => setForm({ ...form, targetUrl: e.target.value })}
              placeholder="/courses or https://..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Start Date
              </label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                End Date
              </label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <span>Active on website</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Banner'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
