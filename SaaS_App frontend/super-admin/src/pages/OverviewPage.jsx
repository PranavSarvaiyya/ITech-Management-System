import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Users,
  GraduationCap,
  Search,
  Calendar,
  Plus,
  Clock,
} from 'lucide-react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import DonutCard from '../components/DonutCard';

function getTodayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(minutes = 0) {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const STATUS_BADGE = {
  checked_in: { label: 'Checked In', classes: 'bg-emerald-100 text-emerald-700' },
  on_break: { label: 'On Break', classes: 'bg-amber-100 text-amber-700' },
  checked_out: { label: 'Checked Out', classes: 'bg-sky-100 text-sky-700' },
};

export default function OverviewPage() {
  const [selectedDate, setSelectedDate] = useState(getTodayISO);
  const [statusTab, setStatusTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');

  const [overview, setOverview] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    let ignore = false;

    async function fetchDashboardData() {
      setLoading(true);
      try {
        const attendanceParams = { date: selectedDate };
        if (selectedStaffId) attendanceParams.staffProfileId = selectedStaffId;

        const [overviewRes, attendanceRes, leavesRes, staffRes] = await Promise.all([
          apiClient.get('/analytics/overview', { params: { date: selectedDate } }),
          apiClient.get('/analytics/attendance', { params: attendanceParams }),
          apiClient.get('/leaves'),
          apiClient.get('/staff'),
        ]);

        if (ignore) return;
        setOverview(overviewRes.data.data);
        setAttendance(attendanceRes.data.data.attendance || []);
        setLeaves(leavesRes.data.data.leaves || []);
        setStaffList(staffRes.data.data.staff || []);
      } catch (err) {
        if (!ignore) {
          showToast(getApiErrorMessage(err, 'Failed to load dashboard data'), 'error');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchDashboardData();
    return () => {
      ignore = true;
    };
  }, [selectedDate, selectedStaffId, showToast]);

  const leaveCounts = useMemo(() => {
    const counts = { pending: 0, approved: 0, rejected: 0, on_hold: 0 };
    for (const leave of leaves) {
      if (counts[leave.status] !== undefined) {
        counts[leave.status] += 1;
      }
    }
    return counts;
  }, [leaves]);

  const filteredAttendance = useMemo(() => {
    return attendance.filter((row) => {
      if (statusTab !== 'all' && row.status !== statusTab) return false;
      if (searchQuery.trim()) {
        const term = searchQuery.trim().toLowerCase();
        const name = row.staff?.name?.toLowerCase() || '';
        const email = row.staff?.email?.toLowerCase() || '';
        const spec = row.staff?.specialization?.toLowerCase() || '';
        if (!name.includes(term) && !email.includes(term) && !spec.includes(term)) {
          return false;
        }
      }
      return true;
    });
  }, [attendance, statusTab, searchQuery]);

  const counts = overview?.counts || {
    activeCourses: 0,
    activeStaff: 0,
    activeStudents: 0,
    activeAssignments: 0,
    pendingLeaves: 0,
  };

  const attSummary = overview?.attendanceSummary || {
    totalRecords: 0,
    checkedIn: 0,
    onBreak: 0,
    checkedOut: 0,
  };

  return (
    <div className="space-y-5">
      {/* Page Title & Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Overview</h1>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate(getTodayISO())}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                selectedDate === getTodayISO()
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Today
            </button>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 border border-slate-200">
              {selectedDate}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/assignments')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-600"
        >
          <Plus className="h-4 w-4" />
          Assign student
        </button>
      </div>

      {/* 4-Card Analytics Row (Reference-Matched) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="mb-3.5 text-sm font-semibold text-slate-800">Summary</h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 text-orange-600">
                <BookOpen className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Active Courses</p>
                <p className="text-base font-bold text-slate-900">{counts.activeCourses}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-pink-100 text-pink-600">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Active Staff</p>
                <p className="text-base font-bold text-slate-900">{counts.activeStaff}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <GraduationCap className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Active Students</p>
                <p className="text-base font-bold text-slate-900">{counts.activeStudents}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Staff Attendance Donut */}
        <DonutCard
          title="Staff Attendance"
          total={attSummary.totalRecords}
          segments={[
            { label: 'Checked In', value: attSummary.checkedIn, color: '#10B981' },
            { label: 'On Break', value: attSummary.onBreak, color: '#F59E0B' },
            { label: 'Checked Out', value: attSummary.checkedOut, color: '#0EA5E9' },
          ]}
        />

        {/* Card 3: Leave Requests Donut */}
        <DonutCard
          title="Leave Requests"
          total={leaves.length}
          segments={[
            { label: 'Pending', value: leaveCounts.pending, color: '#F59E0B' },
            { label: 'Approved', value: leaveCounts.approved, color: '#10B981' },
            { label: 'Rejected', value: leaveCounts.rejected, color: '#F43F5E' },
            { label: 'On Hold', value: leaveCounts.on_hold, color: '#8B5CF6' },
          ]}
        />

        {/* Card 4: Operations Donut */}
        <DonutCard
          title="Operations"
          total={counts.activeAssignments + counts.activeCourses}
          segments={[
            { label: 'Assignments', value: counts.activeAssignments, color: '#3B82F6' },
            { label: 'Courses', value: counts.activeCourses, color: '#10B981' },
            { label: 'Pending Leaves', value: counts.pendingLeaves, color: '#F59E0B' },
          ]}
        />
      </div>

      {/* Daily Staff Attendance Table Section */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Sub-tabs + Filters Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pt-3">
          <div className="flex items-center gap-5">
            {[
              { id: 'all', label: 'All Staff' },
              { id: 'checked_in', label: 'Checked In' },
              { id: 'on_break', label: 'On Break' },
              { id: 'checked_out', label: 'Checked Out' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`border-b-2 pb-3 text-sm font-medium transition ${
                  statusTab === tab.id
                    ? 'border-blue-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pb-2.5">
            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff..."
                className="w-40 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>

            {/* Staff Filter */}
            <select
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
            >
              <option value="">All Staff Members</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            {/* Date Picker */}
            <div className="relative flex items-center">
              <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3">Staff Member</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Check In</th>
                <th className="px-4 py-3">Check Out</th>
                <th className="px-4 py-3">Breaks</th>
                <th className="px-4 py-3">Net Work</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-400">
                    Loading attendance report...
                  </td>
                </tr>
              ) : filteredAttendance.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <Clock className="mb-2 h-7 w-7 text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">
                        No staff attendance records for {selectedDate}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Check-in, break, and check-out logs will appear here once staff mark attendance.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAttendance.map((row) => {
                  const badge = STATUS_BADGE[row.status] || {
                    label: row.status,
                    classes: 'bg-slate-100 text-slate-700',
                  };

                  return (
                    <tr key={row.id} className="transition hover:bg-slate-50/80">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-700">
                            {getInitials(row.staff?.name)}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900">{row.staff?.name || 'Staff'}</p>
                            <p className="text-xs text-slate-400">
                              {row.staff?.specialization || row.staff?.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{row.date}</td>
                      <td className="px-4 py-3.5 font-medium text-slate-800">
                        {formatTime(row.checkInAt)}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{formatTime(row.checkOutAt)}</td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {row.breaks?.length || 0} ({formatDuration(row.totalBreakMinutes)})
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-800">
                        {formatDuration(row.netWorkMinutes)}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {row.checkInLocation?.insideCampus === true ? (
                          <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                            Campus ({row.checkInLocation.distanceMeters ?? 0}m)
                          </span>
                        ) : row.checkInLocation?.insideCampus === false ? (
                          <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                            Outside ({row.checkInLocation.distanceMeters ?? 0}m)
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>Showing {filteredAttendance.length} record(s)</span>
          <span>Date: {selectedDate}</span>
        </div>
      </div>
    </div>
  );
}
