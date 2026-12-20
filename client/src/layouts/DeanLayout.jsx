import {
  BarChart3,
  Bell,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileBarChart,
  History,
  LayoutDashboard,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";
import { useLocation } from "react-router-dom";
import RoleLayout from "../components/RoleLayout";
import { deanWorkspace } from "../utils/deanWorkspace";
const management = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/dean/dashboard" },
  { icon: Users, label: "Account Management", path: "/dean/users" },
  {
    icon: BarChart3,
    label: "Consultation Monitoring",
    path: "/dean/consultations",
  },
  {
    icon: ClipboardList,
    label: "Attendance Review",
    path: "/dean/attendance-review",
  },
  { icon: FileBarChart, label: "Reports & Analytics", path: "/dean/reports" },
  { icon: ScrollText, label: "Audit Logs", path: "/dean/audit-logs" },
];
const personal = [
  {
    icon: LayoutDashboard,
    label: "Dashboard",
    path: "/dean/faculty/dashboard",
  },
  { icon: Users, label: "Find Student", path: "/dean/faculty/students" },
  {
    icon: CalendarClock,
    label: "Availability",
    path: "/dean/faculty/availability",
  },
  {
    icon: CalendarDays,
    label: "Calendar",
    path: "/dean/faculty/calendar",
  },
  {
    icon: ClipboardList,
    label: "Consultations / Requests",
    path: "/dean/faculty/consultations",
  },
  {
    icon: History,
    label: "Consultation History",
    path: "/dean/faculty/history",
  },
  {
    icon: FileBarChart,
    label: "Reports",
    path: "/dean/faculty/reports",
  },
];
export default function DeanLayout() {
  const { pathname, search } = useLocation();
  const faculty = deanWorkspace(pathname, search) === "faculty";
  const suffix = faculty ? "?workspace=faculty" : "";
  const navigation = [
    ...(faculty ? personal : management),
    {
      icon: Bell,
      label: "Notifications",
      path: "/dean/notifications" + suffix,
    },
    {
      icon: Settings,
      label: "Account Settings",
      path: "/dean/account" + suffix,
    },
  ];
  return (
    <RoleLayout
      role="dean"
      navigation={navigation}
      workspaceLabel={faculty ? "My Faculty Workspace" : "Dean Management"}
      notificationsPath={"/dean/notifications" + suffix}
    />
  );
}
