import CalendarDownload from "./CalendarDownload";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { StatusBadge } from "../UI";
import SupportingDocumentViewer from "./SupportingDocumentViewer";
import OnlineMeetingDetails from "./OnlineMeetingDetails";
import {
  canStudentCancelAppointment,
  getAppointmentDisplayStatus,
  getAppointmentStatusLabel,
  REQUEST_TIMEOUT_EXPLANATION,
  TERMINAL_STATUSES,
} from "../../utils/appointmentStatus";
import { formatPersonName } from "../../utils/formatPersonName";
import { api } from "../../api/apiClient";
import StudentAttendanceResponseForm from "../attendance/StudentAttendanceResponseForm";
import AttendanceResponseSummary from "../attendance/AttendanceResponseSummary";
import { safeStudentError } from "../../utils/studentUiErrors";
import StudentConsultationRecord from "../consultations/StudentConsultationRecord";
import OutcomeReportSummary from "../attendance/OutcomeReportSummary";
import useDialogFocus from "../../hooks/useDialogFocus";
import { leaveForm } from "../../hooks/useUnsavedChanges";
import RequestedAvailability from "./RequestedAvailability";
import { hasConfirmedSchedule } from "../../utils/appointmentSchedule";

const ATTENDANCE_STATUSES = new Set([
  "Awaiting Attendance Update",
  "Attendance Review",
  "Completed",
  "Expired",
]);

const safeDate = (value, options) => {
  if (!value) return "Not scheduled yet";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-PH", { timeZone: "Asia/Manila", ...(options || { dateStyle: "medium", timeStyle: "short" }) })
    : "Not provided";
};
const clock = (value) =>
  safeDate(value, { hour: "numeric", minute: "2-digit" });
export default function StudentAppointmentDetailsModal({
  appointment,
  opener,
  onClose,
  onRespondToProposal,
  onRespondToFacultyRequest,
  onCancelConsultation,
  onAttendanceUpdated,
  manageTo,
  outcomeMode = false,
  readOnly = false,
  historyMode = false,
}) {
  const displayStatus = getAppointmentDisplayStatus(appointment);
  const [attendance, setAttendance] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const dialogRef = useRef(null);
  const appointmentId = appointment?._id || appointment?.id;
  const appointmentEnd = new Date(appointment?.endAt);
  const consultationEnded =
    Number.isFinite(appointmentEnd.getTime()) && Date.now() >= appointmentEnd.getTime();
  const confirmedSchedule = hasConfirmedSchedule(appointment);
  const shouldLoadAttendance = Boolean(appointmentId) &&
    (ATTENDANCE_STATUSES.has(appointment?.status) || appointment?.status === "Confirmed" && consultationEnded);
  // An outcome report typed in this window is lost when it closes, so it asks first.
  const close = () => leaveForm(onClose);
  useDialogFocus(dialogRef, { onClose: close, restoreTarget: opener });
  const loadAttendance = async (signal) => {
    if (!shouldLoadAttendance) return null;
    setAttendanceLoading(true);
    setAttendanceError("");
    try {
      const data = await api(`/appointments/${appointmentId}/attendance`, { signal });
      if (signal?.aborted) return null;
      setAttendance(data.attendance || null);
      return data.attendance || null;
    } catch (error) {
      if (!signal?.aborted) setAttendanceError(safeStudentError(error, "Unable to load attendance information. Please try again."));
      return null;
    } finally {
      if (!signal?.aborted) setAttendanceLoading(false);
    }
  };
  const submitAttendance = async (input) => {
    try {
      const body = new FormData(); body.append("outcome", input.outcome);
      if (input.reason) body.append("reason", input.reason);
      if (input.proof) body.append("proof", input.proof);
      await api(`/appointments/${appointmentId}/attendance-responses`, {
        method: "POST",
        body,
      });
    } catch (error) {
      if (error.status === 409) {
        const current = await loadAttendance();
        if (current?.ownResponse) {
          await onAttendanceUpdated?.();
          return;
        }
      }
      throw error;
    }
    setAttendance((current) => ({
      ...(current || {}),
      status: current?.status || appointment.status,
      eligible: false,
      waiting: true,
      ownResponse: {
        outcome: input.outcome,
        reason: input.reason,
        submittedAt: new Date().toISOString(),
      },
    }));
    const refreshed = await loadAttendance();
    if (!refreshed)
      setAttendanceError("Your response was submitted, but the latest attendance status could not be refreshed.");
    await onAttendanceUpdated?.();
  };
  useEffect(() => {
    const controller = new AbortController();
    setAttendance(null);
    setAttendanceError("");
    if (shouldLoadAttendance) void loadAttendance(controller.signal);
    return () => controller.abort();
  }, [appointmentId, appointment?.status]);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex h-[100dvh] w-full min-w-0 items-center justify-center bg-ink/55 p-3 sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-appointment-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
      >
        <div aria-hidden="true" className="pixel-divider" />
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="student-appointment-title"
              className="break-words font-display text-xl font-semibold tracking-[-0.03em] text-ink"
            >
              {outcomeMode ? "Report Consultation Outcome" : historyMode ? "Historical Consultation Details" : "Consultation Details"}
            </h2>
            <p className="mt-1 break-words font-medium text-stone-600">
              {appointment.subject || "Consultation"}
            </p>
            <div className="mt-2">
              <StatusBadge appointment status={displayStatus} allowWrap />
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            autoFocus
            aria-label="Close appointment details"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"
          >
            <X />
          </button>
        </header>

        <div className="space-y-5 px-4 py-5 sm:space-y-6 sm:px-6">
          <div className="grid min-w-0 gap-6 md:grid-cols-2">
            <Section title="Consultation Information">
              <Detail label="Subject or Course" value={appointment.subject} />
              <Detail
                label="Consultation Concern"
                value={appointment.reason}
                wide
              />
              <Detail label="Status" value={displayStatus} />
              {(appointment.attendanceSummary?.finalOutcome || ["Attendance Review", "Completed"].includes(appointment.status)) && (
                <Detail label="Final attendance outcome" value={appointment.attendanceSummary?.finalOutcome || (appointment.status === "Attendance Review" ? "Waiting for the Dean's decision" : "Not recorded")} />
              )}
              <Detail
                label="Date Submitted"
                value={safeDate(appointment.createdAt)}
              />
            </Section>
            <Section title="Faculty Information">
              <Detail
                label="Faculty Name"
                value={formatPersonName(appointment.faculty)}
              />
              <Detail
                label="Position / Designation"
                value={appointment.faculty?.position || "Position not provided"}
              />
              <Detail
                label="Specialization"
                value={appointment.faculty?.specialization}
              />
              <Detail label="Office" value={appointment.faculty?.office} />
            </Section>
          </div>

          <RequestedAvailability appointment={appointment} />
          <Section title={confirmedSchedule ? "Confirmed Schedule" : appointment.startAt ? historyMode ? "Recorded Appointment Schedule" : "Proposed Appointment Schedule" : "Schedule"}>
            <Detail
              label="Consultation Date"
              value={safeDate(appointment.startAt, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            />
            <Detail
              label="Consultation Time"
              value={
                appointment.startAt && appointment.endAt
                  ? `${clock(appointment.startAt)} – ${clock(appointment.endAt)}`
                  : "Not scheduled yet"
              }
            />
            <Detail
              label="Consultation Mode"
              value={appointment.consultationMode}
            />
            {appointment.consultationMode === "Face-to-Face" && appointment.location && (
              <Detail label="Location" value={appointment.location} />
            )}
          </Section>

          {shouldLoadAttendance && attendanceLoading && !attendance && (
            <p className="rounded-md border border-line bg-cream/60 p-4 text-sm text-stone-700" role="status">Loading attendance information...</p>
          )}
          {shouldLoadAttendance && attendanceError && (
            <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
              <p className="break-words">{attendanceError}</p>
              {!attendance?.ownResponse && <button type="button" onClick={() => loadAttendance()} className="mt-1 inline-flex min-h-11 items-center font-semibold underline">Try again</button>}
            </div>
          )}
          {!readOnly && ["Confirmed", "Awaiting Attendance Update"].includes(appointment.status) && consultationEnded && attendance && !attendance.ownResponse && attendance.eligible && (
            <StudentAttendanceResponseForm onSubmit={submitAttendance} allowProof={attendance.workflow === "initiator_report"} />
          )}
          {["Confirmed", "Awaiting Attendance Update"].includes(appointment.status) && consultationEnded && attendance && !attendance.ownResponse && !attendance.eligible && !attendanceLoading && (
            <p className="rounded-md border border-orange-200 bg-orange-50 p-4 text-sm leading-6 text-orange-900">
              {attendance.workflow === "initiator_report" && attendance.initiatorRole === "faculty"
                ? "Awaiting Faculty Outcome Report. The original Faculty requester is responsible for recording this meeting outcome."
                : "You can't send an attendance response right now. Responses open after the consultation ends and close at the deadline."}
            </p>
          )}
          {attendance?.ownResponse && <AttendanceResponseSummary attendance={attendance} />}
          <OutcomeReportSummary appointmentId={appointmentId} attendance={attendance} viewerRole={readOnly ? undefined : "student"}
            disputeTo={readOnly ? `/student/consultations?appointment=${appointmentId}` : undefined} onChanged={onAttendanceUpdated} />
          {!attendance?.ownResponse && ["Attendance Review", "Completed", "Expired"].includes(appointment.status) && attendance && (
            <AttendanceResponseSummary attendance={attendance} />
          )}

          {confirmedSchedule && <StudentConsultationRecord appointmentId={appointmentId} />}

          <OnlineMeetingDetails
            appointment={appointment}
            allowLink={["Confirmed", "Completed"].includes(appointment.status) && !historyMode}
            actionLabel="Join Meeting"
          />

          {!historyMode && <CalendarDownload key={appointmentId} appointment={appointment} />}

          {appointment.status === "Rejected" && appointment.responseNote && (
            <Section title="Status Details">
              <Detail
                label="Rejection Reason"
                value={appointment.responseNote}
                wide
              />
            </Section>
          )}
          {appointment.status === "Cancelled" && (
            <Section title="Status Details">
              <Detail
                label="Cancellation Reason"
                value={appointment.cancellationReason || "Not provided"}
                wide
              />
            </Section>
          )}
          {appointment.status === "Expired" && (
            <Section title="Status Details">
              <Detail label={displayStatus} value={REQUEST_TIMEOUT_EXPLANATION} wide />
            </Section>
          )}
          {appointment.status === "Completed" && (
            <Section title="Status Details">
              <Detail
                label="Attendance Finalized"
                value={appointment.attendanceSummary?.finalizedAt ? safeDate(appointment.attendanceSummary.finalizedAt) : "Historical Completed: attendance not verified"}
              />
              <Detail
                label="Consultation Summary"
                value={appointment.responseNote || "Not provided"}
              />
            </Section>
          )}
          {appointment.status === "Reschedule Proposed" && appointment.startAt && (
            <Section title="Status Information">
              <Detail
                label="Original Schedule"
                value={`${safeDate(appointment.startAt)} – ${clock(appointment.endAt)}`}
                wide
              />
            </Section>
          )}
          {appointment.status === "Reschedule Proposed" && (
            <Section title="Proposed Schedule">
              <Detail
                label="Date and Time"
                value={`${safeDate(appointment.proposedStartAt)} – ${clock(appointment.proposedEndAt)}`}
                wide
              />
              <Detail label="Mode" value={appointment.proposedConsultationMode} />
              <Detail
                label="Location / Platform"
                value={
                  appointment.proposedConsultationMode === "Face-to-Face"
                    ? appointment.proposedLocation
                    : appointment.proposedMeetingPlatform
                }
              />
              <Detail label="Faculty Note / Reason" value={appointment.proposalNote} wide />
            </Section>
          )}

          {appointment.scheduleHistory?.length > 0 && (
            <Section title="Reschedule History">
              {appointment.scheduleHistory
                .slice()
                .reverse()
                .map((entry) => (
                  <div
                    key={entry._id || entry.createdAt}
                    className="sm:col-span-2 rounded-md border border-gold-200 bg-gold-50 p-3"
                  >
                    <p className="font-semibold text-gold-700">
                      Schedule changed by {entry.initiatedByRole || "Faculty"}
                    </p>
                    <p className="mt-2 text-sm text-stone-700">
                      <strong>Previous:</strong>{" "}
                      {safeDate(entry.previous?.startAt)} –{" "}
                      {clock(entry.previous?.endAt)}
                    </p>
                    <p className="mt-1 text-sm text-stone-700">
                      <strong>New:</strong> {safeDate(entry.next?.startAt)} –{" "}
                      {clock(entry.next?.endAt)}
                    </p>
                    <p className="mt-1 break-words text-sm text-stone-700">
                      <strong>Changed from:</strong> {entry.previous?.mode}
                      {entry.previous?.mode === "Face-to-Face"
                        ? ` · ${entry.previous?.location || "Location not provided"}`
                        : ` · ${entry.previous?.meetingPlatform || "Online meeting"}`}
                    </p>
                    <p className="mt-1 break-words text-sm text-stone-700">
                      <strong>Changed to:</strong> {entry.next?.mode}
                      {entry.next?.mode === "Face-to-Face"
                        ? ` · ${entry.next?.location || "Location not provided"}`
                        : ` · ${entry.next?.meetingPlatform || "Online meeting"}`}
                    </p>
                    <p className="mt-1 break-words text-sm text-stone-700">
                      <strong>Reason:</strong> {entry.reason}
                    </p>
                    {entry.response && (
                      <p className="mt-1 break-words text-sm font-semibold text-stone-700">
                        Student response: {entry.response}
                      </p>
                    )}
                  </div>
                ))}
            </Section>
          )}

          {historyMode && appointment.statusHistory?.length > 0 && (
            <Section title="Status History">
              <ol className="sm:col-span-2 space-y-3">
                {appointment.statusHistory.map((entry, index) => (
                  <li key={`${entry.changedAt}-${index}`} className="min-w-0 rounded-md border border-line bg-cream/60 p-3">
                    <p className="break-words text-sm font-semibold text-ink">
                      {getAppointmentStatusLabel(entry.previousStatus) || "Previous state"} → {getAppointmentStatusLabel(entry.newStatus)}
                    </p>
                    <p className="mt-1 break-words text-xs text-stone-600">
                      {safeDate(entry.changedAt)} · {entry.changedByRole || "System"}
                    </p>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <Section title="Supporting Documents">
            <div className="sm:col-span-2">
              <SupportingDocumentViewer appointment={appointment} />
            </div>
          </Section>
        </div>
        <footer className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-cream px-4 py-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6">
          {!readOnly && canStudentCancelAppointment(appointment) && onCancelConsultation && (
            <button type="button" onClick={onCancelConsultation} className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-red-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-800 sm:w-auto">
              Cancel Consultation
            </button>
          )}
          {!readOnly && appointment.status === "Reschedule Proposed" && onRespondToProposal && (
            <button type="button" onClick={onRespondToProposal} className="btn-primary w-full sm:w-auto">
              View Proposal / Respond
            </button>
          )}
          {!readOnly && appointment.status === "Pending" && appointment.initiatedByRole === "faculty" && onRespondToFacultyRequest && (
            <button type="button" onClick={onRespondToFacultyRequest} className="btn-primary w-full sm:w-auto">
              Respond to Faculty Request
            </button>
          )}
          {manageTo && !TERMINAL_STATUSES.includes(appointment.status) && (
            <Link to={manageTo} className="btn-primary w-full sm:w-auto">
              Open in Consultations
            </Link>
          )}
          <button
            type="button"
            onClick={close}
            className="btn-secondary w-full sm:w-auto"
          >
            Close
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

function Section({ title, children }) {
  return (
    <section className="min-w-0 rounded-[10px] border border-line p-4 sm:p-5">
      <h3 className="mb-4 break-words font-display text-base font-semibold tracking-[-0.02em] text-ink">{title}</h3>
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
function Detail({ label, value, wide = false }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm text-ink">
        {value || "Not provided"}
      </p>
    </div>
  );
}
