import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Layers,
  Users,
  GraduationCap,
  GitBranch,
  CalendarClock,
  Activity,
  ShieldCheck,
  MapPin,
  CreditCard,
  Share2,
  Image,
  Briefcase,
  Globe,
  Menu,
  Search,
  Plus,
  Bell,
  LogOut,
  ChevronDown,
  Award,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/courses', label: 'Courses', icon: BookOpen },
  { to: '/syllabus', label: 'Sub Courses / Topics', icon: Layers },
  { to: '/staff', label: 'Staff', icon: Users },
  { to: '/students', label: 'Students', icon: GraduationCap },
  { to: '/assignments', label: 'Assignments', icon: GitBranch },
  { to: '/leaves', label: 'Leaves', icon: CalendarClock },
  { to: '/certificates', label: 'Certificates', icon: Award },
  { to: '/activity-logs', label: 'Activity Logs', icon: Activity },
  { to: '/referrals', label: 'Referrals', icon: Share2 },
  { to: '/banners', label: 'Banners & Offers', icon: Image },
  { to: '/internships', label: 'Internships', icon: Briefcase },
  { to: '/site-pages', label: 'Site Pages', icon: Globe },
  { to: '/location', label: 'Location', icon: MapPin },
  { to: '/admins', label: 'Co-Admins', icon: ShieldCheck },
  {
    to: '/payment',
    label: 'Payment',
    icon: CreditCard,
    children: [
      { to: '/payment', label: 'Payment', end: true },
      { to: '/payment/fees', label: 'Fees & Access' },
      { to: '/payment/transactions', label: 'Transaction History' },
    ],
  },
];

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function DashboardLayout() {
  const [expanded, setExpanded] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    navigate(`/students?search=${encodeURIComponent(globalSearch.trim())}`);
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Left Slim Dark Rail (Pepper-style) */}
      <aside
        className={`flex h-screen shrink-0 flex-col overflow-y-auto bg-[#1E293B] text-slate-300 transition-all duration-200 ${
          expanded ? 'w-52' : 'w-16'
        }`}
      >
        <div className="flex h-14 items-center justify-center border-b border-slate-700/60 px-3">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-700/70 hover:text-white"
          >
            <Menu className="h-5 w-5" />
          </button>
          {expanded && (
            <span className="ml-2.5 flex-1 truncate text-sm font-semibold text-white">
              Super Admin
            </span>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1.5 px-2.5 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.children) {
              return (
                <div key={item.to} className="space-y-1">
                  {expanded ? (
                    <button
                      type="button"
                      onClick={() => setPaymentOpen((prev) => !prev)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className="flex-1 truncate text-left">{item.label}</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${paymentOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                  ) : (
                    <NavLink
                      to={item.to}
                      title={item.label}
                      className={({ isActive }) =>
                        `flex items-center justify-center rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                          isActive
                            ? 'bg-slate-700/80 text-white shadow-sm'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                        }`
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                    </NavLink>
                  )}

                  {expanded && paymentOpen && (
                    <div className="ml-4 space-y-1 border-l border-slate-700 pl-3">
                      {item.children.map((sub) => (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          end={sub.end}
                          className={({ isActive }) =>
                            `block rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                              isActive
                                ? 'bg-slate-700/80 text-white'
                                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                            }`
                          }
                        >
                          {sub.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={!expanded ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-slate-700/80 text-white shadow-sm'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
                  } ${expanded ? '' : 'justify-center'}`
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                {expanded && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* White Topbar */}
        <header className="z-30 flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-5">
          {/* Brand + Institute Name */}
          <div className="flex items-center gap-2.5">
            <div className="grid grid-cols-3 gap-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="h-1.5 w-1.5 rounded-full bg-slate-800" />
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              {user?.organizationName || 'Institute SaaS'}
            </span>
          </div>

          {/* Center Search Bar */}
          <form onSubmit={handleSearchSubmit} className="hidden w-full max-w-md md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search students, staff, courses..."
                className="w-full rounded-lg border border-slate-200 bg-slate-100/80 py-1.5 pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white"
              />
            </div>
          </form>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5">
            {/* Quick Create Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                title="Quick actions"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <Plus className="h-4 w-4" />
              </button>

              {quickOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/courses');
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    + Add Course
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/staff');
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    + Add Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/students');
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    + Add Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickOpen(false);
                      navigate('/assignments');
                    }}
                    className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                  >
                    + Assign Students
                  </button>
                </div>
              )}
            </div>

            {/* Leaves Bell */}
            <button
              type="button"
              onClick={() => navigate('/leaves')}
              title="Leave Requests"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
            </button>

            {/* User Avatar Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setQuickOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-full p-0.5 transition hover:bg-slate-100"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-xs font-bold text-slate-900">
                  {getInitials(user?.name)}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                    <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Super Admin
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-5 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
