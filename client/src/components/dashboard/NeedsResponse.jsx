import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import { useAuth } from "../../context/AuthContext";
import { formatManilaDateTime } from "../../utils/formatDateTime";
import { formatPersonName } from "../../utils/formatPersonName";

const SHOWN = 5;
const KINDS = {
  incoming: { label: "New request", one: "request", many: "requests" },
  reschedule: { label: "New schedule proposed", one: "schedule proposal", many: "schedule proposals" },
  attendance: { label: "Attendance update needed", one: "attendance update", many: "attendance updates" },
};
const time = (value) => (value == null ? NaN : +new Date(value));

// What the signed-in Student or Faculty has to answer, taken from their own consultations.
function itemsFor(appointments, role, userId) {
  const now = Date.now();
  const other = role === "student" ? "faculty" : "student";
  return appointments.flatMap((appointment) => {
    const initiator = appointment.initiatedByRole === "faculty" ? "faculty" : "student";
    const attendance = appointment.attendanceSummary || {};
    const kind = appointment.status === "Pending" && initiator === other ? "incoming"
      : appointment.status === "Reschedule Proposed" && appointment.proposedAt && appointment.proposedBy && String(appointment.proposedBy) !== userId ? "reschedule"
        : ["Confirmed", "Awaiting Attendance Update"].includes(appointment.status) && time(appointment.endAt) <= now &&
          time(attendance.responseDeadlineAt) > now && [null, undefined, role].includes(attendance.initiatorRole) ? "attendance" : "";
    if (!kind) return [];
    return [{
      id: String(appointment._id), kind, subject: appointment.subject || "Consultation",
      person: formatPersonName(appointment[other]) || (other === "faculty" ? "Faculty Member" : "Student unavailable"),
      startAt: kind === "reschedule" ? appointment.proposedStartAt : appointment.startAt,
    }];
  }).sort((first, second) => (time(first.startAt) || Infinity) - (time(second.startAt) || Infinity) || 0);
}

export default function NeedsResponse({ role, dashboard, consultationsPath }) {
  const { user } = useAuth();
  const userId = String(user?.id || user?._id || "");
  const [appointments, setAppointments] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  // The dashboard refreshes by itself; the list is asked for again only when something changed there.
  const version = [dashboard.pendingCount, dashboard.upcomingCount, dashboard.attendanceRequiredCount, dashboard.recentNotifications?.[0]?._id].join();
  useEffect(() => {
    const controller = new AbortController();
    api("/appointments/mine", { signal: controller.signal, cache: "no-store" })
      .then((data) => { if (!controller.signal.aborted) { setAppointments(Array.isArray(data?.appointments) ? data.appointments : []); setError(false); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [version, retry]);

  const found = itemsFor(appointments || [], role, userId);
  const attendanceCount = Number(dashboard.attendanceRequiredCount) || 0;
  // The server knows which attendance answers are still missing. If its count is different, the group is linked instead of naming the wrong consultation.
  const exact = found.filter((item) => item.kind === "attendance").length === attendanceCount;
  const items = exact ? found : found.filter((item) => item.kind !== "attendance");
  const counts = Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, kind === "attendance" ? attendanceCount : items.filter((item) => item.kind === kind).length]));
  const total = counts.incoming + counts.reschedule + counts.attendance;
  const groups = Object.keys(KINDS).filter((kind) => counts[kind] > 0 && (items.length > SHOWN || kind === "attendance" && !exact));

  return (
    <section className="surface-card overflow-hidden" aria-labelledby="needs-response-title" aria-busy={!appointments && !error}>
      <header className="flex min-h-[3.25rem] items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 id="needs-response-title" className="section-title min-w-0">Needs your response</h2>
        {appointments && total > 0 && <span className="shrink-0 rounded-full bg-maroon-800 px-2.5 py-0.5 text-sm font-semibold text-white">{total}<span className="sr-only"> waiting</span></span>}
      </header>
      {!appointments ? error ? (
        <p role="alert" className="px-4 py-3 text-sm text-stone-600 sm:px-5">
          We couldn&apos;t check what is waiting for you.{" "}
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-maroon-800 underline hover:text-maroon-700" onClick={() => { setError(false); setRetry((value) => value + 1); }}>Try again</button>
        </p>
      ) : <p role="status" className="px-4 py-4 text-sm text-stone-600 sm:px-5">Checking what is waiting for you…</p>
        : total === 0 ? <p className="px-4 py-4 text-sm text-stone-600 sm:px-5">You&apos;re all caught up. Nothing is waiting for your response.</p> : (
          <>
            {items.length > 0 && <ul className="divide-y divide-line">
              {items.slice(0, SHOWN).map((item) => (
                <li key={item.id}>
                  <Link to={`${consultationsPath}?appointment=${item.id}`} className="flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-maroon-200 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="inline-block rounded-full border border-gold-200 bg-gold-50 px-2.5 py-0.5 text-xs font-semibold text-gold-700">{KINDS[item.kind].label}</span>
                      <span className="mt-1.5 block break-words text-sm font-semibold text-ink">{item.subject}</span>
                      <span className="mt-0.5 block break-words text-xs leading-5 text-stone-600">{item.person} · {item.startAt ? formatManilaDateTime(item.startAt) : "Not yet scheduled"}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-maroon-800">Respond<ChevronRight size={16} aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>}
            {groups.length > 0 && <div className={`flex flex-wrap gap-x-5 px-4 py-1.5 sm:px-5 ${items.length ? "border-t border-line" : ""}`}>
              {groups.map((kind) => (
                <Link key={kind} to={`${consultationsPath}?tab=${kind}`} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-maroon-800 hover:text-maroon-700">
                  View {counts[kind]} {counts[kind] === 1 ? KINDS[kind].one : KINDS[kind].many}<ChevronRight size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>}
          </>
        )}
    </section>
  );
}
