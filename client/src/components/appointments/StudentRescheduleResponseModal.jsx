import { CalendarDays, Clock3, MapPin, Monitor, X } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/apiClient";
import { useToast } from "../../context/ToastContext";
import ConfirmDialog from "../ConfirmDialog";
import { safeStudentError } from "../../utils/studentUiErrors";
import useDialogFocus from "../../hooks/useDialogFocus";
import { hasConfirmedSchedule, requestedDateLabel } from "../../utils/appointmentSchedule";

const validDate = (value) => {
  if (value == null) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
};
const dateLabel = (value) =>
  validDate(value)?.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }) || "Schedule not available";
const timeLabel = (value) =>
  validDate(value)?.toLocaleTimeString("en-PH", {
    timeZone: "Asia/Manila",
    hour: "numeric",
    minute: "2-digit",
  }) || "Not available";

const Schedule = ({ title, requestedDate, startAt, endAt, mode, location, platform, accent }) => {
  const ModeIcon = mode === "Face-to-Face" ? MapPin : Monitor;
  return (
    <section className={`min-w-0 rounded-[10px] border p-4 ${accent}`}>
      <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-ink">{title}</h3>
      <div className="mt-3 space-y-2 text-sm text-stone-700">
        <p className="flex min-w-0 gap-2"><CalendarDays size={16} className="mt-0.5 shrink-0" /><span className="break-words">{requestedDate || dateLabel(startAt)}</span></p>
        {startAt && <p className="flex min-w-0 gap-2"><Clock3 size={16} className="mt-0.5 shrink-0" /><span>{timeLabel(startAt)} – {timeLabel(endAt)}</span></p>}
        <p className="flex min-w-0 gap-2"><ModeIcon size={16} className="mt-0.5 shrink-0" /><span className="break-words">{mode || "Mode not provided"}</span></p>
        <p className="break-words text-stone-600">
          {mode === "Face-to-Face"
            ? location || "Location not provided"
            : platform || "Meeting platform not provided"}
        </p>
      </div>
    </section>
  );
};

export default function StudentRescheduleResponseModal({ appointment, onClose, onSuccess, onConflict, onCancelConsultation }) {
  const toast = useToast();
  const [submitting, setSubmitting] = useState("");
  const [confirmDecision, setConfirmDecision] = useState("");
  const dialog = useRef(null);
  const inFlight = useRef(false);
  const now = new Date();
  const proposalPassed = !validDate(appointment.proposedStartAt) || validDate(appointment.proposedStartAt) <= now;
  const currentStarted = hasConfirmedSchedule(appointment) && validDate(appointment.startAt) <= now;
  const acceptUnavailable = proposalPassed || currentStarted;
  useDialogFocus(dialog, { onClose, busy: Boolean(submitting) });

  const respond = async (decision) => {
    if (inFlight.current || (decision === "accept" && acceptUnavailable)) return;
    inFlight.current = true;
    setSubmitting(decision);
    try {
      const data = await api(`/appointments/${appointment._id}/reschedule-response`, {
        method: "PUT",
        body: JSON.stringify({ decision, proposedAt: appointment.proposedAt, expectedVersion: appointment.__v }),
      });
      toast.success(data.message || "Proposal response saved.");
      await onSuccess(data.appointment);
    } catch (error) {
      toast.error(safeStudentError(error, "Unable to respond to the proposal. Refresh the consultation before trying again."));
      setConfirmDecision("");
      if ([404, 409].includes(error.status)) await onConflict?.();
    } finally {
      inFlight.current = false;
      setSubmitting("");
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex h-[100dvh] w-full items-center justify-center bg-ink/55 p-3 sm:p-4" onMouseDown={(event) => event.target === event.currentTarget && !submitting && onClose()}>
      <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="student-proposal-title" onMouseDown={(event) => event.stopPropagation()} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]">
        <div aria-hidden="true" className="pixel-divider" />
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="eyebrow">Faculty Schedule Proposal</p>
            <h2 id="student-proposal-title" className="mt-1.5 break-words font-display text-xl font-semibold tracking-[-0.03em] text-ink">Respond to Reschedule Proposal</h2>
          </div>
          <button type="button" aria-label="Close proposal" disabled={Boolean(submitting)} onClick={onClose} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink disabled:opacity-50"><X /></button>
        </header>
        <div className="space-y-5 p-4 sm:p-6">
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            <Schedule title={!appointment.startAt && appointment.requestedConsultationDate ? "Original Requested Date" : "Original Schedule"} requestedDate={!appointment.startAt && appointment.requestedConsultationDate ? requestedDateLabel(appointment.requestedConsultationDate) : undefined} startAt={appointment.startAt} endAt={appointment.endAt} mode={appointment.consultationMode} location={appointment.location} platform={appointment.meetingPlatform} accent="border-line bg-cream/60" />
            <Schedule title="Proposed Schedule" startAt={appointment.proposedStartAt} endAt={appointment.proposedEndAt} mode={appointment.proposedConsultationMode} location={appointment.proposedLocation} platform={appointment.proposedMeetingPlatform} accent="border-gold-200 bg-gold-100/60" />
          </div>
          <section className="rounded-[10px] border border-line p-4">
            <h3 className="font-display text-base font-semibold tracking-[-0.02em] text-ink">Faculty Note / Reason</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-stone-700">{appointment.proposalNote || "No additional note was provided."}</p>
          </section>
          {acceptUnavailable && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{currentStarted ? "The original consultation has already started." : "The proposed time has passed or is unavailable."} You can still reject the proposal.</p>}
        </div>
        <footer className="sticky bottom-0 flex flex-col gap-2 border-t border-line bg-cream px-4 py-4 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-3 sm:px-6">
          <button type="button" disabled={Boolean(submitting)} onClick={onClose} className="btn-secondary">Close</button>
          {onCancelConsultation && <button type="button" disabled={Boolean(submitting)} onClick={onCancelConsultation} className="inline-flex min-h-11 items-center justify-center rounded-md bg-red-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-800 disabled:opacity-50">Cancel Consultation</button>}
          <button type="button" disabled={Boolean(submitting)} onClick={() => setConfirmDecision("reject")} className="inline-flex min-h-11 items-center justify-center rounded-md border border-gold-300 bg-white px-5 text-sm font-semibold text-gold-700 shadow-sm transition-colors hover:bg-gold-50 disabled:opacity-50">Reject Proposal</button>
          <button type="button" disabled={Boolean(submitting) || acceptUnavailable} onClick={() => respond("accept")} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50">{submitting === "accept" ? "Accepting..." : "Accept Proposal"}</button>
        </footer>
        <ConfirmDialog open={confirmDecision === "reject"} title="Reject Proposal" message="Reject this schedule proposal and return the consultation to Pending for Faculty action?" supportingText="The consultation goes back to Pending, even if it was confirmed before." confirmLabel="Reject Proposal" loadingLabel="Saving..." loading={Boolean(submitting)} onCancel={() => !submitting && setConfirmDecision("")} onConfirm={() => respond("reject")} />
      </section>
    </div>,
    document.body,
  );
}
