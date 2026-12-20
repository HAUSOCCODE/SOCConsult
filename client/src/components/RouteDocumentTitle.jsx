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

// Search results show these for the public pages. Every other page keeps the one from index.html.
const descriptions = {
  "/get-started": "Choose how you use SOCConsult: sign in as a Student, Faculty member, or the Dean of the HAU School of Computing.",
  "/student/login": "Students of the HAU School of Computing sign in here to find faculty, request consultations, and follow their requests.",
  "/faculty/login": "Faculty of the HAU School of Computing sign in here to share their availability and answer consultation requests.",
  "/dean/login": "The Dean of the HAU School of Computing signs in here to manage accounts, consultations, and reports.",
};
let homeDescription;

export default function RouteDocumentTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalizedPath =
      pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    document.title = titles[normalizedPath] ||
      (/^\/dean\/attendance-review\/[^/]+$/.test(normalizedPath) ? titles["/dean/attendance-review"] : "Page Not Found | SOCConsult");
    const description = document.querySelector('meta[name="description"]');
    homeDescription ??= description.content;
    description.content = descriptions[normalizedPath] || homeDescription;
  }, [pathname]);

  return null;
}
