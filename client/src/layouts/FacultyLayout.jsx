import {
  Bell,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  History,
  LayoutDashboard,
  Settings,
  UserRound,
  FileBarChart,
} from "lucide-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { legacyFacultyDestination } from "../utils/deanWorkspace";
import { useAuth } from "../context/AuthContext";
import RoleLayout from "../components/RoleLayout";
const navigation = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/faculty/dashboard" },
  { icon: UserRound, label: "Find Student", path: "/faculty/students" },
  {
    icon: CalendarClock,
    label: "Availability",
    path: "/faculty/availability",
  },
  {
    icon: CalendarDays,
    label: "Calendar",
    path: "/faculty/calendar",
  },
  {
    icon: ClipboardList,
    label: "Consultations / Requests",
    path: "/faculty/consultations",
  },
  { icon: History, label: "Consultation History", path: "/faculty/history" },
  { icon: FileBarChart, label: "Reports", path: "/faculty/reports" },
  { icon: Bell, label: "Notifications", path: "/faculty/notifications" },
  { icon: Settings, label: "Account Settings", path: "/faculty/account" },
];
export default function FacultyLayout() {
  const { user, recommendPasswordChange } = useAuth();
  const location = useLocation();
  if (user?.role === "dean")
    return (
      <Navigate
        to={legacyFacultyDestination(
          location.pathname,
          location.search,
          location.hash,
        )}
        replace
      />
    );
  return (
    <>
      {/* Gold notice like Pending pills. The margin follows the sidebar: 18rem, or 5rem when
          RoleLayout's <aside> (next sibling) is collapsed to lg:w-20 (CSS :has, no state). */}
      {recommendPasswordChange && <div role="status" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-gold-200 bg-gold-50 px-4 py-2.5 text-sm text-ink transition-[margin] duration-200 md:px-6 lg:ml-72 xl:px-7 lg:[&:has(+div_aside[class~='lg:w-20'])]:ml-20">
        <span aria-hidden="true" className="mr-1 h-2 w-2 shrink-0 rounded-full bg-gold-deep" />
        We recommend changing your initial password. <Link to="/faculty/account" state={{ tab: "password" }} className="inline-flex items-center font-semibold text-maroon-800 underline hover:text-maroon-700 max-md:min-h-11 [@media(pointer:coarse)]:min-h-11">Account Settings</Link>
      </div>}
      <RoleLayout role="faculty" navigation={navigation} />
    </>
  );
}
