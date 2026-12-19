import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './components/DashboardLayout';
import LoginPage from './pages/LoginPage';
import RegisterOrgPage from './pages/RegisterOrgPage';
import OverviewPage from './pages/OverviewPage';
import CoursesPage from './pages/CoursesPage';
import StaffPage from './pages/StaffPage';
import StudentsPage from './pages/StudentsPage';
import AssignmentsPage from './pages/AssignmentsPage';
import LeavesPage from './pages/LeavesPage';
import LocationSettingsPage from './pages/LocationSettingsPage';
import AdminsPage from './pages/AdminsPage';
import SubCoursesPage from './pages/SubCoursesPage';
import ActivityLogsPage from './pages/ActivityLogsPage';
import PaymentPage from './pages/PaymentPage';
import TransactionHistoryPage from './pages/TransactionHistoryPage';
import FeeManagementPage from './pages/FeeManagementPage';
import CertificatesPage from './pages/CertificatesPage';
import ReferralsPage from './pages/ReferralsPage';
import BannersPage from './pages/BannersPage';
import InternshipsPage from './pages/InternshipsPage';
import SitePagesPage from './pages/SitePagesPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterOrgPage />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<OverviewPage />} />
              <Route path="courses" element={<CoursesPage />} />
              <Route path="syllabus" element={<SubCoursesPage />} />
              <Route path="staff" element={<StaffPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="assignments" element={<AssignmentsPage />} />
              <Route path="leaves" element={<LeavesPage />} />
              <Route path="activity-logs" element={<ActivityLogsPage />} />
              <Route path="location" element={<LocationSettingsPage />} />
              <Route path="admins" element={<AdminsPage />} />
              <Route path="payment" element={<PaymentPage />} />
              <Route path="payment/transactions" element={<TransactionHistoryPage />} />
              <Route path="payment/fees" element={<FeeManagementPage />} />
              <Route path="certificates" element={<CertificatesPage />} />
              <Route path="referrals" element={<ReferralsPage />} />
              <Route path="banners" element={<BannersPage />} />
              <Route path="internships" element={<InternshipsPage />} />
              <Route path="site-pages" element={<SitePagesPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
