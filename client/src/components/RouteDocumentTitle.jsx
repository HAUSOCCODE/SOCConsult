import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const titles = {
  "/dean/import": "Account Management | SOCConsult",
  "/dean/attendance-review": "Attendance Review | SOCConsult",
  "/dean/account": "Account Settings | SOCConsult",
  "/dean/faculty": "My Faculty Dashboard | SOCConsult",
  "/dean/faculty/dashboard": "My Faculty Dashboard | SOCConsult",
  "/dean/faculty/requests": "Consultations / Requests | SOCConsult",
  "/dean/faculty/availability": "Availability | SOCConsult",
  "/dean/faculty/history": "My Consultation History | SOCConsult",
  "/dean/faculty/reports": "My Faculty PDF Reports | SOCConsult",
  "/dean/faculty/calendar": "My Consultation Calendar | SOCConsult",
  "/": "SOCConsult | HAU School of Computing",
  "/get-started": "Get Started | SOCConsult",
  "/student/login": "Student Sign In | SOCConsult",
  "/student": "Student Dashboard | SOCConsult",
  "/student/dashboard": "Dashboard | SOCConsult",
  "/student/faculty": "Find Faculty | SOCConsult",
  "/student/availability": "Availability | SOCConsult",
  "/student/consultations": "Consultations / Requests | SOCConsult",
  "/student/calendar": "Calendar | SOCConsult",
  "/student/history": "Consultation History | SOCConsult",
  "/student/notifications": "Notifications | SOCConsult",
  "/student/account": "Account Settings | SOCConsult",
  "/faculty/login": "Faculty Sign In | SOCConsult",
  "/faculty": "Faculty Dashboard | SOCConsult",
  "/faculty/dashboard": "Faculty Dashboard | SOCConsult",
  "/faculty/calendar": "Consultation Calendar | SOCConsult",
  "/faculty/requests": "Consultations / Requests | SOCConsult",
  "/faculty/history": "Consultation History | SOCConsult",
  "/faculty/availability": "Availability | SOCConsult",
  "/faculty/students": "Find Student | SOCConsult",
  "/faculty/consultations": "Consultations / Requests | SOCConsult",
  "/dean/faculty/students": "Find Student | SOCConsult",
  "/dean/faculty/consultations": "Consultations / Requests | SOCConsult",
  "/faculty/notifications": "Notifications | SOCConsult",
  "/faculty/account": "Account Settings | SOCConsult",
  "/faculty/reports": "Reports | SOCConsult",
  "/dean/login": "Dean Sign In | SOCConsult",
  "/dean": "Dean Dashboard | SOCConsult",
  "/dean/dashboard": "Dean Dashboard | SOCConsult",
  "/dean/audit-logs": "Audit Logs | SOCConsult",
  "/dean/users": "Account Management | SOCConsult",
  "/dean/consultations": "Consultation Monitoring | SOCConsult",
  "/dean/appointments": "Consultation Monitoring | SOCConsult",
  "/dean/consultation-overview": "Consultation Monitoring | SOCConsult",
  "/dean/reports": "Reports & Analytics | SOCConsult",
  "/dean/notifications": "Notifications | SOCConsult",
  "/dean/logs": "Audit Logs | SOCConsult",
  "/dean/settings": "Account Settings | SOCConsult",
};

export default function RouteDocumentTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalizedPath =
      pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    document.title = titles[normalizedPath] ||
      (/^\/dean\/attendance-review\/[^/]+$/.test(normalizedPath) ? titles["/dean/attendance-review"] : "Page Not Found | SOCConsult");
  }, [pathname]);

  return null;
}
