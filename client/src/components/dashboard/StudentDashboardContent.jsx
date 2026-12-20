import AttendanceSummary from "../appointments/AttendanceSummary";
import NeedsResponse from "./NeedsResponse";
import {
  Bell,
  CalendarCheck2,
  ChevronRight,
  Clock3,
  ClipboardCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import { useAuth } from "../../context/AuthContext";
import { formatPersonName } from "../../utils/formatPersonName";
import { EmptyState, ErrorState, Loading, StatusBadge } from "../UI";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";
import { TERMINAL_STATUSES } from "../../utils/appointmentStatus";

const MANILA_DATE = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  dateStyle: "medium",
});
const MANILA_TIME = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const MANILA_DATE_TIME = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  dateStyle: "medium",
  timeStyle: "short",
});

const STAT_CARDS = [
  {
    key: "upcomingCount",
    label: "Upcoming Confirmed Consultations",
    helper: "Confirmed consultations ahead",
    icon: CalendarCheck2,
    to: "/student/consultations?tab=upcoming",
  },
  {
    key: "pendingCount",
    label: "Pending Requests",
    helper: "Waiting for Faculty response",
    icon: Clock3,
    to: "/student/consultations?tab=sent",
  },
  {
    key: "attendanceRequiredCount",
    label: "Attendance Updates Required",
    helper: "Consultations waiting for your response",
    icon: ClipboardCheck,
    to: "/student/consultations?tab=attendance",
  },
  {
    key: "unreadNotificationCount",
    label: "Unread Notifications",
    helper: "Updates you have not read",
    icon: Bell,
    to: "/student/notifications",
  },
];

// Finished consultations open in History; open ones in Consultations.
const recordPath = (consultation) =>
  `/student/${TERMINAL_STATUSES.includes(consultation.status) ? "history" : "consultations"}?appointment=${consultation._id}`;
const validDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
};

export default function StudentDashboardContent() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [retry, setRetry] = useState(0);
  const load = useCallback(() => {
    let active = true;
    api("/dashboard/student")
      .then((response) => {
        if (!active) return;
        setData(response);
        setError("");
      })
      .catch((requestError) => {
        if (!active) return;
        setData(null);
        setErrorRetryable(isRecoverableStudentError(requestError));
        setError(safeStudentError(requestError, "Unable to load your dashboard right now."));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => load(), [load, retry]);
  useEffect(() => {
    const refresh = () => {
      api("/dashboard/student")
        .then((response) => {
          setData(response);
          setError("");
        })
        .catch(() => {});
    };
    window.addEventListener("notifications:updated", refresh);
    return () => window.removeEventListener("notifications:updated", refresh);
  }, []);

  if (error)
    return (
      <div className="min-w-0 space-y-5">
        <header>
          <p className="eyebrow">Student</p>
          <h1 className="page-title mt-2">Dashboard</h1>
        </header>
        <ErrorState
          message={error}
          onRetry={() => setRetry((value) => value + 1)}
          retryable={errorRetryable}
        />
      </div>
    );
  if (!data) return <Loading />;

  const consultations = Array.isArray(data.recentConsultations)
    ? data.recentConsultations
    : [];
  const notifications = Array.isArray(data.recentNotifications)
    ? data.recentNotifications
    : [];
  const displayName = formatPersonName(user) || "Student";
  const firstName = user?.firstName || displayName.split(/\s+/)[0];

  return (
    <div className="w-full min-w-0 space-y-5 pb-8 sm:space-y-6">
      {/* Ink summary strip, like the landing's dark section. */}
      <section className="ink-panel px-5 py-7 sm:px-8 sm:py-9">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-300">
          Student dashboard
        </p>
        <h1 className="mt-3 break-words font-display text-[clamp(1.75rem,4.5vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-white">
          Welcome back, <span className="text-gold-300">{firstName}</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-[15px] sm:leading-7">
          Review your consultation requests, upcoming schedule, and recent
          updates.
        </p>

        <div
          role="group"
          aria-label="Student consultation summary"
          className="mt-8 grid min-w-0 grid-cols-1 gap-x-6 gap-y-3 border-t border-white/10 pt-6 min-[380px]:grid-cols-2 xl:grid-cols-4"
        >
          {STAT_CARDS.map(({ key, label, helper, icon: Icon, to }) => (
            <Link
              key={key}
              to={to}
              className="group -mx-2 flex min-h-11 min-w-0 flex-col rounded-md px-2 py-2 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300"
            >
              <strong
                className={`block break-words font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] ${key === "pendingCount" ? "text-gold-300" : "text-white"}`}
              >
                {Number(data[key] || 0)}
              </strong>
              <span className="mt-3 flex min-w-0 items-start gap-1.5 break-words text-sm font-semibold leading-5 text-white">
                <Icon size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-gold-300" />
                {label}
              </span>
              <span className="mt-0.5 text-sm leading-5 text-white/60">{helper}</span>
            </Link>
          ))}
        </div>
      </section>

      <NeedsResponse role="student" dashboard={data} consultationsPath="/student/consultations" />
      <AttendanceSummary counts={data.attendanceSummary} />
      <NextConsultation consultation={data.nextConsultation} />
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <RecentConsultations consultations={consultations} />
        <RecentNotifications notifications={notifications} />
      </div>
    </div>
  );
}

function NextConsultation({ consultation }) {
  if (!consultation)
    return (
      <section>
        <h2 className="section-title mb-3">
          Next Consultation
        </h2>
        <EmptyState
          title="No upcoming confirmed consultation"
          text="Your next confirmed consultation will appear here."
        />
      </section>
    );

  const start = validDate(consultation.startAt);
  const end = validDate(consultation.endAt);
  const place =
    consultation.consultationMode === "Online"
      ? consultation.meetingPlatform || "Online platform not provided"
      : consultation.location || "Location not provided";

  return (
    <section className="surface-card p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="eyebrow">
            Next Consultation
          </h2>
          <p className="mt-2 break-words font-display text-xl font-semibold tracking-[-0.02em] text-maroon-800 sm:text-2xl">
            {consultation.subject || "Consultation"}
          </p>
          <p className="mt-1 text-sm text-stone-600">
            {formatPersonName(consultation.faculty) || "Faculty Member"}
          </p>
          <dl className="mt-5 grid min-w-0 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <Detail
              label="Date"
              value={start ? MANILA_DATE.format(start) : "Not provided"}
            />
            <Detail
              label="Time"
              value={
                start && end
                  ? `${MANILA_TIME.format(start)} – ${MANILA_TIME.format(end)}`
                  : "Not provided"
              }
            />
            <Detail
              label="Mode"
              value={consultation.consultationMode || "Not provided"}
            />
            <Detail label="Location / Platform" value={place} />
          </dl>
        </div>
        <Link to={recordPath(consultation)} className="btn-secondary shrink-0">
          View Details
        </Link>
      </div>
    </section>
  );
}

function Detail({ label, value }) {
  return (
    <div className="min-w-0 rounded-md border border-line bg-cream/60 px-3 py-2.5">
      <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
        {label}
      </dt>
      <dd className="mt-1 break-words font-semibold text-ink">{value}</dd>
    </div>
  );
}

function RecentConsultations({ consultations }) {
  return (
    <section className="surface-card overflow-hidden">
      <CardHeader
        title="Recent Requests"
        to="/student/consultations"
        label="View All"
      />
      {consultations.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            title="No recent requests"
            text="Your consultation requests will appear here."
          />
        </div>
      ) : (
        <div className="divide-y divide-line">
          {consultations.map((consultation) => {
            const start = validDate(consultation.startAt);
            return (
              <Link
                key={consultation._id}
                to={recordPath(consultation)}
                className="flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-cream sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-ink">
                    {consultation.subject || "Consultation"}
                  </p>
                  <p className="mt-1 break-words text-xs text-stone-600">
                    {formatPersonName(consultation.faculty) || "Faculty Member"}
                  </p>
                  <p className="mt-1 text-xs text-stone-500">
                    {start
                      ? MANILA_DATE_TIME.format(start)
                      : "Schedule not yet available"}
                  </p>
                </div>
                <span className="max-w-36 shrink-0">
                  <StatusBadge appointment status={consultation.status} compact allowWrap />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function RecentNotifications({ notifications }) {
  return (
    <section className="surface-card overflow-hidden">
      <CardHeader
        title="Recent Notifications"
        to="/student/notifications"
        label="View All"
      />
      {notifications.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            title="No recent notifications"
            text="Your latest notifications will appear here."
          />
        </div>
      ) : (
        <div className="divide-y divide-line">
          {notifications.map((notification) => {
            const created = validDate(notification.createdAt);
            return (
              <Link
                key={notification._id}
                to="/student/notifications"
                className="flex min-w-0 items-start gap-3 px-4 py-3.5 transition-colors hover:bg-cream sm:px-5"
              >
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${notification.isRead ? "bg-stone-300" : "bg-gold-deep"}`}
                  aria-label={notification.isRead ? "Read" : "Unread"}
                />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-ink">
                    {notification.title || "Notification"}
                  </p>
                  <p className="mt-1 break-words text-xs leading-5 text-stone-600">
                    {notification.message || "No additional details."}
                  </p>
                  {created && (
                    <p className="mt-1 text-xs text-stone-500">
                      {MANILA_DATE_TIME.format(created)}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CardHeader({ title, to, label }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
      <h2 className="section-title min-w-0">{title}</h2>
      <Link
        to={to}
        className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-maroon-800 hover:text-maroon-700"
      >
        {label}
        <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </header>
  );
}
