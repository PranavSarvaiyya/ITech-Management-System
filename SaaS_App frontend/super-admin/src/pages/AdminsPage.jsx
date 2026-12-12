import { useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function AdminsPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdAdmins, setCreatedAdmins] = useState([]);

  const { user } = useAuth();
  const { showToast } = useToast();

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiClient.post('/auth/register-admin', {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      const newAdmin = res.data.data.user;
      setCreatedAdmins((prev) => [newAdmin, ...prev]);
      setName('');
      setEmail('');
      setPassword('');
      showToast(`Co-Admin ${newAdmin.name} added`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to add co-admin'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Co-Admins</h1>
        <p className="mt-1 text-sm text-slate-500">
          Add another Super Admin inside{' '}
          <span className="font-semibold text-slate-800">{user?.organizationName}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Add Co-Admin Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Add Co-Admin</h2>
              <p className="text-xs text-slate-500">
                New admin automatically belongs to your organization
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Operations Head"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="coadmin@institute.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Creating...' : 'Create Co-Admin'}
            </button>
          </form>
        </div>

        {/* Info & Recently Added */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Your Current Session</h3>
            </div>
            <div className="mt-3 space-y-1 text-sm text-slate-600">
              <p>
                <span className="font-medium text-slate-800">Name:</span> {user?.name}
              </p>
              <p>
                <span className="font-medium text-slate-800">Email:</span> {user?.email}
              </p>
              <p>
                <span className="font-medium text-slate-800">Organization:</span>{' '}
                {user?.organizationName}
              </p>
            </div>
          </div>

          {createdAdmins.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Added in This Session</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {createdAdmins.map((admin) => (
                  <li key={admin.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-medium text-slate-900">{admin.name}</p>
                      <p className="text-xs text-slate-400">{admin.email}</p>
                    </div>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      Super Admin
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
