import { useRef, useState } from "react";
import { Modal } from "../UI";
import ConfirmDialog from "../ConfirmDialog";
import { api } from "../../api/apiClient";
import { safeStudentError } from "../../utils/studentUiErrors";
import { formatManilaDateTime, manilaInputNow } from "../../utils/formatDateTime";
import { useToast } from "../../context/ToastContext";
import useUnsavedChanges, { leaveForm } from "../../hooks/useUnsavedChanges";

const initial = { startAt: "", endAt: "", mode: "Face-to-Face", location: "", meetingPlatform: "", meetingLink: "", reason: "" };
const stamp = value => value ? `${value}:00+08:00` : "";
const clock = value => value ? new Date(`2000-01-01T${value}:00+08:00`).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }) : "Not provided";
const sent = { accept: "Request accepted. Your consultation is confirmed.", decline: "Request declined. The Faculty member has been notified.", propose: "Your proposed schedule was sent." };
export default function FacultyRequestResponseModal({ appointment, onClose, onSuccess, onConflict }) {
  const toast = useToast();
  const earliest = manilaInputNow();
  const [form, setForm] = useState(initial), [decision, setDecision] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [reasonError, setReasonError] = useState("");
  const inFlight = useRef(false), change = (key, value) => setForm(current => ({ ...current, [key]: value }));
  useUnsavedChanges(Object.keys(form).some(key => form[key] !== initial[key]));
  const close = () => { if (!inFlight.current) leaveForm(onClose); };
  const canAccept = Boolean(appointment.startAt) && new Date(appointment.startAt) > new Date();
  const respond = async selected => {
    if (inFlight.current || (selected === "accept" && !canAccept)) return;
    if (selected === "decline" && !form.reason.trim()) { setReasonError("Enter a reason so the Faculty member knows why."); return; }
    if (selected === "propose") {
      const start = new Date(stamp(form.startAt)), end = new Date(stamp(form.endAt));
      if (!(start > new Date()) || !(end > start)) {
        setError("Choose a future start and a later end time in Asia/Manila.");
        return;
      }
      if (form.mode === "Face-to-Face" ? !form.location.trim() : !form.meetingPlatform.trim()) {
        setError("Enter a location or a meeting platform for the selected consultation mode.");
        return;
      }
    }
    inFlight.current = true; setBusy(true); setError("");
    try {
      const body = { decision: selected, expectedVersion: appointment.__v,
        ...(selected === "decline" && { reason: form.reason.trim() }),
        ...(selected === "propose" && { ...form, startAt: stamp(form.startAt), endAt: stamp(form.endAt) }) };
      const data = await api(`/appointments/${appointment._id}/respond`, { method: "PUT", body: JSON.stringify(body) });
      toast.success(sent[selected]);
      await onSuccess(data.appointment);
    } catch (requestError) {
      const message = safeStudentError(requestError, "Unable to respond. Review the schedule and try again.");
      if ([404, 409].includes(requestError.status) && onConflict) {
        toast.error(message);
        await onConflict();
      } else {
        setError(message);
        if (selected !== "propose") setDecision("");
      }
    }
    finally { inFlight.current = false; setBusy(false); }
  };
  return <Modal title="Respond to Faculty Request" busy={busy} onClose={close}><div className="space-y-4">
    <p className="break-words"><strong className="text-ink">{appointment.faculty?.name || "Your Faculty member"}</strong> requested this consultation.</p>
    <div className="rounded-md border border-line bg-cream/60 p-3 text-sm text-stone-700"><p><strong className="text-ink">Subject:</strong> {appointment.subject}</p><p className="mt-1 whitespace-pre-wrap break-words"><strong className="text-ink">Reason:</strong> {appointment.reason}</p></div>
    <p><strong className="text-ink">Faculty proposed schedule (Asia/Manila)</strong><br />{formatManilaDateTime(appointment.startAt)} – {formatManilaDateTime(appointment.endAt)}</p>
    {appointment.availableTimeSlots?.length > 0 && <div className="rounded-md border border-maroon-100 bg-maroon-50/60 p-3 text-sm"><p className="font-semibold text-maroon-800">Faculty available times (Asia/Manila)</p><ul className="mt-1 list-disc space-y-1 pl-5">{appointment.availableTimeSlots.map((slot, index) => <li key={`${slot.startTime}-${slot.endTime}-${index}`}>{clock(slot.startTime)} – {clock(slot.endTime)}</li>)}</ul></div>}
    {decision === "propose" && <div className="space-y-3 rounded-[10px] border border-line p-4"><h3 className="font-display text-base font-semibold tracking-[-0.02em] text-ink">Propose Another Schedule</h3><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-ink"><span className="required-label">Start (Asia/Manila)</span><input className="field mt-1 w-full" type="datetime-local" min={earliest} required value={form.startAt} onChange={e => change("startAt", e.target.value)} /></label><label className="text-sm font-semibold text-ink"><span className="required-label">End (Asia/Manila)</span><input className="field mt-1 w-full" type="datetime-local" min={form.startAt || earliest} required value={form.endAt} onChange={e => change("endAt", e.target.value)} /></label></div><label className="block text-sm font-semibold text-ink"><span className="required-label">Reason</span><input className="field mt-1 w-full" required maxLength={500} value={form.reason} onChange={e => change("reason", e.target.value)} /></label><label className="block text-sm font-semibold text-ink">Mode<select className="field mt-1 w-full" value={form.mode} onChange={e => change("mode", e.target.value)}><option>Face-to-Face</option><option>Online</option></select></label>{form.mode === "Face-to-Face" ? <label className="block text-sm font-semibold text-ink"><span className="required-label">Location</span><input className="field mt-1 w-full" required value={form.location} onChange={e => change("location", e.target.value)} /></label> : <><label className="block text-sm font-semibold text-ink"><span className="required-label">Meeting platform</span><input className="field mt-1 w-full" required value={form.meetingPlatform} onChange={e => change("meetingPlatform", e.target.value)} /></label><label className="block text-sm font-semibold text-ink">Meeting link (optional)<input className="field mt-1 w-full" type="url" value={form.meetingLink} onChange={e => change("meetingLink", e.target.value)} /></label></>}<button type="button" className="btn-primary" disabled={busy || !form.startAt || !form.endAt || !form.reason.trim()} onClick={() => respond("propose")}>{busy ? "Sending..." : "Send Proposal"}</button></div>}
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="-mx-4 -mb-4 flex flex-col gap-2 border-t border-line bg-cream/60 px-4 py-4 sm:-mx-6 sm:-mb-5 sm:flex-row sm:flex-wrap sm:justify-end sm:gap-3 sm:px-6"><button type="button" className="btn-secondary" disabled={busy} onClick={close}>Close</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => setDecision("propose")}>Propose Another Schedule</button><button type="button" className="inline-flex min-h-11 items-center justify-center rounded-md border border-red-200 bg-white px-5 text-sm font-semibold text-red-700 shadow-sm transition-colors hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={() => setDecision("decline")}>Decline</button><button type="button" className="btn-primary" disabled={busy || !canAccept} onClick={() => setDecision("accept")}>Accept</button></div>
    <ConfirmDialog open={decision === "accept"} variant="primary" title="Accept consultation request" message="Accept this proposed schedule?" confirmLabel="Accept Request" loading={busy} loadingLabel="Accepting..." onCancel={() => !busy && setDecision("")} onConfirm={() => respond("accept")} />
    <ConfirmDialog open={decision === "decline"} title="Decline consultation request" message="Decline this Faculty consultation request?" inputLabel="Reason (required)" inputRequired inputError={reasonError} inputValue={form.reason} onInputChange={value => { change("reason", value); setReasonError(""); }} confirmLabel="Decline Request" loading={busy} loadingLabel="Declining..." onCancel={() => { if (!busy) { setDecision(""); setReasonError(""); } }} onConfirm={() => respond("decline")} />
  </div></Modal>;
}
