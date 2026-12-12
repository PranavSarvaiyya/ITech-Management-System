import { useEffect, useState } from 'react';
import { MapPin, Navigation, Save, ShieldAlert } from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

export default function LocationSettingsPage() {
  const [latitude, setLatitude] = useState('20.0012406');
  const [longitude, setLongitude] = useState('73.7618224');
  const [allowedRadiusMeters, setAllowedRadiusMeters] = useState('100');
  const [enforceGeofence, setEnforceGeofence] = useState(true);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    let ignore = false;

    async function fetchLocation() {
      setLoading(true);
      try {
        const res = await apiClient.get('/organization/location');
        const loc = res.data?.data?.location;
        if (!ignore && loc) {
          if (loc.latitude !== null && loc.latitude !== undefined) {
            setLatitude(String(loc.latitude));
          }
          if (loc.longitude !== null && loc.longitude !== undefined) {
            setLongitude(String(loc.longitude));
          }
          if (loc.allowedRadiusMeters) {
            setAllowedRadiusMeters(String(loc.allowedRadiusMeters));
          }
          setEnforceGeofence(Boolean(loc.enforceGeofence));
        }
      } catch (err) {
        if (!ignore) {
          showToast(getApiErrorMessage(err, 'Failed to load location settings'), 'error');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchLocation();
    return () => {
      ignore = true;
    };
  }, [showToast]);

  function handleDetectLocation() {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser', 'error');
      return;
    }

    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(7));
        setLongitude(pos.coords.longitude.toFixed(7));
        setDetecting(false);
        showToast('Current GPS coordinates detected');
      },
      (err) => {
        setDetecting(false);
        showToast(err.message || 'Could not detect location. Please allow GPS access.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSave(e) {
    e.preventDefault();
    const lat = Number(latitude);
    const lng = Number(longitude);
    const radius = Number(allowedRadiusMeters);

    if (Number.isNaN(lat) || Number.isNaN(lng) || Number.isNaN(radius)) {
      showToast('Please enter valid numeric latitude, longitude, and radius', 'error');
      return;
    }

    setSaving(true);
    try {
      await apiClient.patch('/organization/location', {
        latitude: lat,
        longitude: lng,
        allowedRadiusMeters: radius,
        enforceGeofence,
      });
      showToast('Institute geofence location saved');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to save location settings'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Campus Location & Geofencing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure your institute GPS center and allowed check-in radius for Staff & Students
          </p>
        </div>

        <button
          type="button"
          onClick={handleDetectLocation}
          disabled={detecting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          <Navigation className="h-4 w-4 text-blue-600" />
          {detecting ? 'Detecting GPS...' : 'Detect Current Location'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
          {loading ? (
            <p className="py-6 text-sm text-slate-400">Loading location settings...</p>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                    Latitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="20.0012406"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                    Longitude *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="73.7618224"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-600">
                  Allowed Radius (Meters) *
                </label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  required
                  value={allowedRadiusMeters}
                  onChange={(e) => setAllowedRadiusMeters(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-xs text-slate-400">
                  Staff/Students within this distance from campus can check in & check out.
                </p>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Enforce Geofence Check</p>
                  <p className="text-xs text-slate-500">
                    Block check-in & check-out when user is outside allowed radius
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enforceGeofence}
                  onChange={(e) => setEnforceGeofence(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
              </label>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Location Settings'}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-slate-900">
              <MapPin className="h-5 w-5 text-emerald-600" />
              <h3 className="text-sm font-bold">How Geofencing Works</h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              <li>1. Save your campus latitude, longitude, and allowed radius here.</li>
              <li>2. Staff & Student apps send their live GPS coordinates on Check-In / Check-Out.</li>
              <li>3. The backend verifies distance using the Haversine formula and logs it.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              <span>Testing Tip</span>
            </div>
            <p className="mt-1">
              Click <strong>Save Location Settings</strong> to apply{' '}
              <code>{latitude}, {longitude}</code> to your institute in MongoDB.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
