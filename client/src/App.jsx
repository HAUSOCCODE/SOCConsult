import { Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import LandingPage from "./pages/Public/LandingPage";
import StudentLayout from "./layouts/StudentLayout";
import FacultyLayout from "./layouts/FacultyLayout";
import DeanLayout from "./layouts/DeanLayout";
import { monitoringQuery } from "./utils/deanWorkspace";
import NotFoundPage from "./pages/Public/NotFoundPage";
import RouteDocumentTitle from "./components/RouteDocumentTitle";
import ScrollManager from "./components/ScrollManager";
import UnsavedChangesGuard from "./components/UnsavedChangesGuard";
import { Loading } from "./components/UI";
import lazyPage from "./utils/lazyPage";

const AttendanceReview = lazyPage(() => import("./pages/Dean/AttendanceReview"));
const RoleSelectionPage = lazyPage(() => import("./pages/Public/RoleSelectionPage"));
const StudentLogin = lazyPage(() => import("./pages/Auth/StudentLogin"));
const FacultyLogin = lazyPage(() => import("./pages/Auth/FacultyLogin"));
const DeanLogin = lazyPage(() => import("./pages/Auth/DeanLogin"));
const StudentDashboard = lazyPage(() => import("./pages/Student/StudentDashboard"));
const FindFaculty = lazyPage(() => import("./pages/Student/FindFaculty"));
const StudentAppointments = lazyPage(() => import("./pages/Student/StudentAppointments"));
const StudentHistory = lazyPage(() => import("./pages/Student/StudentConsultationHistory"));
const StudentNotifications = lazyPage(() => import("./pages/Student/StudentNotifications"));
const StudentAvailability = lazyPage(() => import("./pages/Student/StudentAvailability"));
const StudentCalendar = lazyPage(() => import("./pages/Student/StudentCalendar"));
const StudentAccountSettings = lazyPage(() => import("./pages/Student/StudentAccountSettings"));
const FacultyDashboard = lazyPage(() => import("./pages/Faculty/FacultyDashboard"));
const FacultyAppointments = lazyPage(() => import("./pages/Faculty/FacultyAppointments"));
const FacultyConsultationCalendar = lazyPage(() => import("./pages/Faculty/FacultyConsultationCalendar"));
const FacultyHistory = lazyPage(() => import("./pages/Faculty/FacultyConsultationHistory"));
const FacultyReports = lazyPage(() => import("./pages/Faculty/FacultyReports"));
const FacultyNotifications = lazyPage(() => import("./pages/Faculty/FacultyNotifications"));
const FacultyAccountSettings = lazyPage(() => import("./pages/Faculty/FacultyAccountSettings"));
const FacultyAvailabilityCalendar = lazyPage(() => import("./pages/Faculty/FacultyAvailabilityCalendar"));
const FindStudent = lazyPage(() => import("./pages/Faculty/FindStudent"));
const DeferredFeaturePage = lazyPage(() => import("./pages/Dean/DeferredFeaturePage"));
const DeanDashboard = lazyPage(() => import("./pages/Dean/DeanDashboard"));
const UserManagement = lazyPage(() => import("./pages/Dean/UserManagement"));
const ConsultationMonitoring = lazyPage(() => import("./pages/Dean/ConsultationMonitoring"));
const ReportsAnalytics = lazyPage(() => import("./pages/Dean/ReportsAnalytics"));
const DeanAccountSettings = lazyPage(() => import("./pages/Dean/DeanAccountSettings"));
const DeanNotifications = lazyPage(() => import("./pages/Dean/DeanNotifications"));
const AuditLogs = lazyPage(() => import("./pages/Dean/AuditLogs"));

function DeanRouteRedirect({ to, fallbackHash = "" }) {
  const location = useLocation();
  return <Navigate to={to + location.search + (location.hash || fallbackHash)} replace />;
}
function ConsultationMonitoringRedirect() {
  const location = useLocation();
  return <Navigate to={`/dean/consultations${monitoringQuery(location.search)}`} replace />;
}
export default function App() {
  return (
    <>
      <RouteDocumentTitle />
      <ScrollManager />
      <UnsavedChangesGuard />
      {/* Signed-in pages show their own loading message inside the layout (PageErrorBoundary). */}
      <Suspense fallback={<div className="grid min-h-screen place-items-center bg-cream"><Loading message="Loading SOCConsult…" /></div>}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/get-started" element={<RoleSelectionPage />} />
        <Route path="/student/login" element={<StudentLogin />} />
        <Route path="/faculty/login" element={<FacultyLogin />} />
        <Route path="/dean/login" element={<DeanLogin />} />
        <Route element={<ProtectedRoute role="student" />}>
          <Route path="student" element={<StudentLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<StudentDashboard />} />
            <Route path="faculty" element={<FindFaculty />} />
            <Route path="availability" element={<StudentAvailability />} />
            <Route path="consultations" element={<StudentAppointments />} />
            <Route path="calendar" element={<StudentCalendar />} />
            <Route path="history" element={<StudentHistory />} />
            <Route path="notifications" element={<StudentNotifications />} />
            <Route path="account" element={<StudentAccountSettings />} />
            <Route path="book" element={<DeanRouteRedirect to="/student/faculty" />} />
            <Route path="appointments" element={<DeanRouteRedirect to="/student/consultations" />} />
            <Route path="profile" element={<Navigate to="/student/account" replace />} />
            <Route path="security" element={<Navigate to="/student/account" replace />} />
            <Route
              path="*"
              element={<NotFoundPage dashboard="/student/dashboard" />}
            />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role={["faculty", "dean"]} />}>
          <Route path="faculty" element={<FacultyLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<FacultyDashboard />} />
            <Route path="students" element={<FindStudent />} />
            <Route path="consultations" element={<FacultyAppointments />} />
            <Route path="appointments" element={<DeanRouteRedirect to="/faculty/consultations" />} />
            <Route path="calendar" element={<FacultyConsultationCalendar />} />
            <Route path="requests" element={<DeanRouteRedirect to="/faculty/consultations" />} />
            <Route path="history" element={<FacultyHistory />} />
            <Route path="availability" element={<FacultyAvailabilityCalendar />} />
            <Route path="reports" element={<FacultyReports />} />
            <Route path="account" element={<FacultyAccountSettings />} />
            <Route path="notifications" element={<FacultyNotifications />} />
            <Route path="profile" element={<DeanRouteRedirect to="/faculty/account" />} />
            <Route path="security" element={<DeanRouteRedirect to="/faculty/account" />} />
            <Route
              path="*"
              element={<NotFoundPage dashboard="/faculty/dashboard" />}
            />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="dean" />}>
          <Route path="dean" element={<DeanLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DeanDashboard />} />
            <Route path="users" element={<UserManagement />} />
            <Route path="consultations" element={<ConsultationMonitoring />} />
            <Route path="appointments" element={<ConsultationMonitoringRedirect />} />
            <Route path="consultation-overview" element={<ConsultationMonitoringRedirect />} />
            <Route path="reports" element={<ReportsAnalytics />} />
            <Route path="notifications" element={<DeanNotifications />} />
            <Route path="audit-logs" element={<AuditLogs />} />
            <Route
              path="logs"
              element={<Navigate to="/dean/audit-logs" replace />}
            />
            <Route
              path="settings"
              element={<DeanRouteRedirect to="/dean/account" />}
            />
            <Route path="account" element={<DeanAccountSettings />} />
            <Route path="import" element={<DeanRouteRedirect to="/dean/users" fallbackHash="#csv-import" />} />
            <Route
              path="attendance-review"
              element={<AttendanceReview />}
            />
            <Route path="attendance-review/:reviewId" element={<AttendanceReview />} />
            <Route path="faculty">
              <Route
                index
                element={<DeanRouteRedirect to="/dean/faculty/dashboard" />}
              />
              <Route
                path="dashboard"
                element={
                  <FacultyDashboard
                    routeBase="/dean/faculty"
                    consultationsPath="/dean/faculty/consultations"
                  />
                }
              />
              <Route path="students" element={<FindStudent />} />
              <Route path="requests" element={<DeanRouteRedirect to="/dean/faculty/consultations" />} />
              <Route path="availability" element={<FacultyAvailabilityCalendar routeBase="/dean/faculty" consultationsPath="/dean/faculty/consultations" />} />
              <Route path="consultations" element={<FacultyAppointments />} />
              <Route path="history" element={<FacultyHistory />} />
              <Route path="reports" element={<FacultyReports />} />
              <Route
                path="calendar"
                element={
                  <FacultyConsultationCalendar consultationsPath="/dean/faculty/consultations" />
                }
              />
              <Route
                path="appointments"
                element={<DeanRouteRedirect to="/dean/faculty/consultations" />}
              />
              <Route
                path="*"
                element={<NotFoundPage dashboard="/dean/faculty/dashboard" />}
              />
            </Route>
            <Route
              path="*"
              element={<NotFoundPage dashboard="/dean/dashboard" />}
            />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage dashboard="/" />} />
      </Routes>
      </Suspense>
    </>
  );
}
