import { CalendarDays, Clock3, Eye, MapPin, Monitor, UserRound } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import { useToast } from "../../context/ToastContext";
import { formatPersonName } from "../../utils/formatPersonName";
import {
  LEGACY_APPOINTMENT_STATUSES,
  TERMINAL_STATUSES,
  canStudentCancelAppointment,
  getAppointmentDisplayStatus,
} from "../../utils/appointmentStatus";
import { preferredTimeLabel, requestedDateLabel } from "../../utils/appointmentSchedule";
import { moveBetweenTabs } from "../../utils/tabKeys";
import { EmptyState, ErrorState, Loading, StaleNotice, StatusBadge } from "../UI";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";
import ConfirmDialog from "../ConfirmDialog";
import StudentAppointmentDetailsModal from "./StudentAppointmentDetailsModal";
import StudentRescheduleResponseModal from "./StudentRescheduleResponseModal";
import FacultyRequestResponseModal from "./FacultyRequestResponseModal";
import { useAuth } from "../../context/AuthContext";

const TABS = [
  { id: "all", label: "All", emptyTitle: "No consultations yet", empty: "Choose a Faculty member and request your first consultation." },
  { id: "incoming", label: "Incoming Requests", emptyTitle: "No incoming requests", empty: "Requests from Faculty that need your answer will appear here." },
  { id: "sent", label: "Sent Requests", emptyTitle: "No sent requests", empty: "Requests you sent that are waiting for an answer will appear here." },
  { id: "upcoming", label: "Upcoming Consultations", emptyTitle: "No upcoming consultations", empty: "Confirmed consultations will appear here." },
  { id: "reschedule", label: "Reschedule Proposals", emptyTitle: "No reschedule proposals", empty: "New schedules that need your answer will appear here." },
  { id: "attendance", label: "Attendance Updates", emptyTitle: "No attendance updates needed", empty: "Finished consultations that still need an outcome will appear here." },
];
const hasEnded = appointment => validDate(appointment.endAt)?.getTime() <= Date.now();
const needsAttendance = appointment => appointment.status === "Awaiting Attendance Update" ||
  appointment.status === "Confirmed" && hasEnded(appointment);
const tabFor = appointment => needsAttendance(appointment) ? "attendance" : appointment.status === "Confirmed" ? "upcoming"
  : appointment.status === "Pending" ? appointment.initiatedByRole === "faculty" ? "incoming" : "sent" : "all";
const validDate = (value) => {
  if (value == null) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};
const dateLabel = (value) =>
  validDate(value)?.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric", year: "numeric",
  }) || "Schedule not available";
const timeLabel = (value) =>
  validDate(value)?.toLocaleTimeString("en-PH", {
    timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit",
  }) || "Not available";

export default function StudentConsultationsView() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [errorRetryable, setErrorRetryable] = useState(true);
  const requestedTab = searchParams.get("tab");
  const tab = TABS.some(entry => entry.id === requestedTab) ? requestedTab : "all";
  const [details, setDetails] = useState(null);
  const [outcomeMode, setOutcomeMode] = useState(false);
  const [proposalTarget, setProposalTarget] = useState(null);
  const [facultyRequestTarget, setFacultyRequestTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const studentId = String(user?.id || user?._id || "");
  const canRespondToProposal = useCallback(appointment => appointment?.status === "Reschedule Proposed" &&
    Boolean(appointment.proposedAt && appointment.proposedBy && studentId) && String(appointment.proposedBy) !== studentId, [studentId]);
  // The open tab and consultation stay in the address, so links, Back and refresh return to them.
  const updateAddress = (changes) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    return next;
  }, { replace: true });
  const load = () => {
    setError("");
    return api("/appointments/mine")
      .then((data) => {
        const latest = Array.isArray(data?.appointments) ? data.appointments : [];
        setItems(latest);
        // Open details follow the refreshed record instead of showing the old one.
        setDetails(current => current && (latest.find(item => item._id === current._id) || current));
      })
      .catch((requestError) => {
        setErrorRetryable(isRecoverableStudentError(requestError));
        setError(safeStudentError(requestError, "Unable to load consultations. Please try again."));
      });
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    const linkedId = searchParams.get("appointment");
    if (!items || !/^[a-f\d]{24}$/i.test(linkedId || "")) return;
    const linked = items.find(item => String(item._id) === linkedId);
    if (linked) {
      const linkedTab = canRespondToProposal(linked) ? "reschedule" : tabFor(linked);
      if (linkedTab !== tab) updateAddress({ tab: linkedTab });
      setDetails(linked);
    }
  }, [items, searchParams]);
  const closeDetails = () => {
    setDetails(null);
    setOutcomeMode(false);
    if (searchParams.has("appointment")) updateAddress({ appointment: "" });
  };
  const groups = useMemo(() => {
    const source = Array.isArray(items) ? items : [];
    const current = source.filter(item => !LEGACY_APPOINTMENT_STATUSES.includes(item.status));
    const membership = {
      all: current,
      incoming: current.filter(item => item.status === "Pending" && item.initiatedByRole === "faculty"),
      sent: current.filter(item => item.status === "Pending" && item.initiatedByRole !== "faculty"),
      upcoming: current.filter(item => item.status === "Confirmed" && !hasEnded(item)),
      reschedule: current.filter(canRespondToProposal),
      attendance: current.filter(needsAttendance),
    };
    // All shows what is still open first, then the newest request. The other tabs go by schedule.
    const newest = (left, right) => TERMINAL_STATUSES.includes(left.status) - TERMINAL_STATUSES.includes(right.status) ||
      (validDate(right.createdAt)?.getTime() ?? 0) - (validDate(left.createdAt)?.getTime() ?? 0);
    return Object.fromEntries(TABS.map((entry) => [entry.id, entry.id === "all" ? [...current].sort(newest) : membership[entry.id]
      .sort((left, right) => {
        const leftTime = validDate(left.startAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const rightTime = validDate(right.startAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return leftTime - rightTime || String(left._id).localeCompare(String(right._id));
      })]));
  }, [items, canRespondToProposal]);
  const selectedTab = TABS.find((entry) => entry.id === tab) || TABS[0];
  const shown = groups[tab] || [];
  const cancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const data = await api(`/appointments/${cancelTarget._id}/cancel`, {
        method: "PUT",
        body: JSON.stringify({ reason: cancellationReason.trim(), expectedVersion: cancelTarget.__v }),
      });
      toast.success(data.message || "Consultation request cancelled.");
      setCancelTarget(null);
      setCancellationReason("");
      await load();
    } catch (requestError) {
      toast.error(safeStudentError(requestError, "Unable to cancel the consultation. Refresh before trying again."));
      if ([404, 409].includes(requestError.status)) {
        setCancelTarget(null);
        setCancellationReason("");
        await load();
      }
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5 pb-16 md:pb-0">
      <ConfirmDialog open={Boolean(cancelTarget)} title="Cancel Consultation" message="Are you sure you want to cancel this consultation?" supportingText="The consultation will move to Consultation History and cannot be restored here." confirmLabel="Cancel Consultation" loadingLabel="Cancelling..." loading={cancelling} inputLabel="Cancellation Reason (Optional)" inputValue={cancellationReason} onInputChange={setCancellationReason} inputPlaceholder="Briefly explain why you are cancelling" inputMaxLength={500} onCancel={() => { if (!cancelling) { setCancelTarget(null); setCancellationReason(""); } }} onConfirm={cancel} />
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">Consultation Management</p>
          <h1 className="page-title mt-2">Consultations / Requests</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-[15px]">Manage your consultation requests, upcoming appointments, and scheduling responses.</p>
        </div>
        <span className="hidden h-12 w-12 shrink-0 place-items-center rounded-md bg-maroon-800 text-gold-300 md:grid"><CalendarDays size={21} aria-hidden="true" /></span>
      </header>
      {!items ? error ? <ErrorState message={error} onRetry={load} retryable={errorRetryable} /> : <Loading /> : <>
      {error && <StaleNotice />}
      <div className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 xl:grid-cols-3" role="tablist" aria-label="Consultation groups" onKeyDown={moveBetweenTabs}>
        {TABS.map((entry) => (
          <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} tabIndex={tab === entry.id ? 0 : -1} onClick={() => updateAddress({ tab: entry.id === "all" ? "" : entry.id })} className={`flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${tab === entry.id ? "border-maroon-200 bg-maroon-50 text-maroon-800" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}`}>
            <span className="min-w-0 break-words">{entry.label}</span>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${tab === entry.id ? "bg-maroon-800 text-white" : "bg-cream text-stone-600"}`}>{groups[entry.id]?.length || 0}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? <EmptyState title={selectedTab.emptyTitle} text={selectedTab.empty} action={["all", "sent", "upcoming"].includes(tab) ? <Link to="/student/faculty" className="btn-primary">Find Faculty</Link> : undefined} /> : (
        <div className="grid min-w-0 gap-3 lg:grid-cols-2">
          {shown.map((appointment) => {
            const providerName = formatPersonName(appointment.faculty) || "Consultation Provider";
            const mode = appointment.consultationMode || "Not provided";
            const ModeIcon = mode === "Face-to-Face" ? MapPin : Monitor;
            const ended = hasEnded(appointment);
            const initiatorWorkflow = appointment.attendanceSummary?.verification === "initiator_report";
            const studentInitiated = appointment.initiatedByRole !== "faculty";
            const canReportOutcome = (!initiatorWorkflow || studentInitiated) && ended && ["Confirmed", "Awaiting Attendance Update"].includes(appointment.status);
            const awaitingOtherReporter = initiatorWorkflow && !studentInitiated && ended && ["Confirmed", "Awaiting Attendance Update"].includes(appointment.status);
            return (
              <article key={appointment._id} className="surface-card p-4 sm:p-5">
                <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 max-[359px]:basis-full">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-700">{appointment.initiatedByRole === "faculty" ? "Requested by Faculty" : "Requested by You"}</p>
                    <h2 className="mt-1 break-words font-display text-lg font-semibold leading-snug tracking-[-0.02em] text-ink">{appointment.subject || "Subject not provided"}</h2>
                    <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-stone-600"><UserRound size={15} className="shrink-0 text-maroon-800" /><span className="break-words">{providerName}</span></p>
                  </div>
                  <StatusBadge appointment status={getAppointmentDisplayStatus(appointment)} compact allowWrap />
                </div>
                <p className="mt-3 line-clamp-2 break-words text-sm leading-6 text-stone-600"><span className="font-semibold text-ink">Consultation Concern:</span> {appointment.reason || "Not provided"}</p>
                <div className="mt-4 grid min-w-0 gap-2 rounded-md border border-line bg-cream/60 p-3 text-sm text-stone-700 sm:grid-cols-2">
                  <p className="flex min-w-0 items-start gap-2"><CalendarDays size={15} className="mt-0.5 shrink-0 text-maroon-800" /><span className="break-words">{appointment.startAt ? dateLabel(appointment.startAt) : appointment.requestedConsultationDate ? `${requestedDateLabel(appointment.requestedConsultationDate)} (requested)` : dateLabel()}</span></p>
                  {(appointment.startAt || appointment.requestedConsultationTime) && <p className="flex min-w-0 items-start gap-2"><Clock3 size={15} className="mt-0.5 shrink-0 text-maroon-800" /><span className="break-words">{appointment.startAt ? `${timeLabel(appointment.startAt)} – ${timeLabel(appointment.endAt)}` : `${preferredTimeLabel(appointment.requestedConsultationTime)} preferred`}</span></p>}
                  <p className="flex min-w-0 items-start gap-2 sm:col-span-2"><ModeIcon size={15} className="mt-0.5 shrink-0 text-maroon-800" /><span className="break-words">{mode}</span></p>
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button type="button" onClick={() => { setOutcomeMode(false); setDetails(appointment); }} className="btn-primary px-4"><Eye size={16} /> View Details</button>
                  {canReportOutcome && <button type="button" onClick={() => { setOutcomeMode(true); setDetails(appointment); }} className="btn-secondary px-4">Report Outcome</button>}
                  {awaitingOtherReporter && <p className="self-center text-sm font-semibold text-stone-600">Awaiting Faculty Outcome Report</p>}
                  {appointment.status === "Pending" && appointment.initiatedByRole === "faculty" && <button type="button" onClick={() => setFacultyRequestTarget(appointment)} className="btn-secondary px-4">Respond to Faculty Request</button>}
                  {canRespondToProposal(appointment) && <button type="button" onClick={() => setProposalTarget(appointment)} className="btn-secondary px-4">Respond to Proposal</button>}
                  {canStudentCancelAppointment(appointment) && <button type="button" onClick={() => setCancelTarget(appointment)} className="btn-secondary px-4 hover:border-red-200 hover:text-red-700">Cancel Consultation</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      </>}
      {details && <StudentAppointmentDetailsModal appointment={details} outcomeMode={outcomeMode} onClose={closeDetails} onRespondToFacultyRequest={() => { setFacultyRequestTarget(details); closeDetails(); }} onRespondToProposal={canRespondToProposal(details) ? () => { setProposalTarget(details); closeDetails(); } : undefined} onCancelConsultation={() => { setCancelTarget(details); closeDetails(); }} onAttendanceUpdated={load} />}
      {proposalTarget && <StudentRescheduleResponseModal appointment={proposalTarget} onClose={() => setProposalTarget(null)} onCancelConsultation={canStudentCancelAppointment(proposalTarget) ? () => { setCancelTarget(proposalTarget); setProposalTarget(null); } : undefined} onConflict={async () => { setProposalTarget(null); await load(); }} onSuccess={async () => { setProposalTarget(null); setDetails(null); await load(); }} />}
      {facultyRequestTarget && <FacultyRequestResponseModal appointment={facultyRequestTarget} onClose={() => setFacultyRequestTarget(null)} onConflict={async () => { setFacultyRequestTarget(null); await load(); }} onSuccess={async () => { setFacultyRequestTarget(null); setDetails(null); await load(); }} />}
    </div>
  );
}
