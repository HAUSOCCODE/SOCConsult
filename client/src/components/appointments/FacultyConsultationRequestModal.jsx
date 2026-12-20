import { useEffect, useId, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import { Modal } from "../UI";
import { safeUiError } from "../../utils/safeUiErrors";
import { manilaInputNow } from "../../utils/formatDateTime";
import { useToast } from "../../context/ToastContext";
import AvailableTimeSlots from "./AvailableTimeSlots";
import { validateAvailableTimeSlots } from "../../utils/availableTimeSlots";
import useUnsavedChanges, { leaveForm } from "../../hooks/useUnsavedChanges";

const initial = { studentId: "", subject: "", reason: "", startAt: "", endAt: "", availableTimeSlots: [{ startTime: "", endTime: "" }], mode: "Face-to-Face", location: "", meetingPlatform: "", meetingLink: "" };
const timestamp = value => value ? `${value}:00+08:00` : "";
const conflictMessages = {
  DUPLICATE_SCHEDULE_REQUEST: "You already have an open request with this Student. Open Consultations / Requests to see it.",
  SCHEDULE_CONFLICT: "This time clashes with another consultation on your schedule or the Student's. Choose a different time.",
};
const scheduleError = ({ startAt, endAt }) => {
  const start = new Date(timestamp(startAt)), end = new Date(timestamp(endAt));
  if (!Number.isFinite(+start) || !Number.isFinite(+end)) return "Choose a valid proposed start and end.";
  if (start <= new Date()) return "The proposed start must be in the future.";
  if (end <= start) return "The proposed end must be after the start.";
  return "";
};
export default function FacultyConsultationRequestModal({ open, onClose, onSuccess, initialStudent }) {
  const toast = useToast();
  const [form, setForm] = useState(initial), [query, setQuery] = useState(""), [students, setStudents] = useState([]);
  const [searching, setSearching] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [slotErrors, setSlotErrors] = useState([]);
  const inFlight = useRef(false);
  const formId = useId();
  useEffect(() => {
    if (open && initialStudent?.id) {
      // A request never shows up for another Student than the one it was written for.
      setForm(current => current.studentId === initialStudent.id ? current : { ...initial, studentId: initialStudent.id });
      setError(""); setSlotErrors([]);
      setStudents([initialStudent]); setQuery(initialStudent.name || "");
    }
  }, [open, initialStudent]);
  const unchanged = { ...initial, studentId: initialStudent?.id || "" };
  useUnsavedChanges(open && JSON.stringify(form) !== JSON.stringify(unchanged));
  const change = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const search = async () => {
    if (query.trim().length < 2 || searching) return;
    setSearching(true); setError("");
    try { const data = await api(`/appointments/faculty-request/students?q=${encodeURIComponent(query.trim())}`); setStudents(data.students || []); }
    catch (requestError) { setError(safeUiError(requestError, "Unable to search Students. Please try again.")); }
    finally { setSearching(false); }
  };
  const submit = async event => {
    event.preventDefault(); if (inFlight.current) return;
    const invalidSchedule = scheduleError(form);
    if (invalidSchedule) { setSlotErrors([]); setError(invalidSchedule); return; }
    const validation = validateAvailableTimeSlots(form.availableTimeSlots, { date: form.startAt.slice(0, 10) });
    if (!validation.valid) { setSlotErrors(validation.errors); setError(validation.message || "Review the highlighted available time slots."); return; }
    inFlight.current = true; setBusy(true); setError(""); setSlotErrors([]);
    try {
      await api("/appointments/faculty-request", { method: "POST", body: JSON.stringify({ ...form,
        startAt: timestamp(form.startAt), endAt: timestamp(form.endAt) }) });
      toast.success("Consultation request sent to the Student.");
      setForm(initial); setStudents([]); setQuery(""); await onSuccess?.(); onClose();
    } catch (requestError) { setError(conflictMessages[requestError.code] || safeUiError(requestError, "Unable to send the consultation request. Review the schedule and try again.",
      { conflict: "The schedule changed while this was being sent. Review the times and try again." })); }
    finally { inFlight.current = false; setBusy(false); }
  };
  if (!open) return null;
  const close = () => { if (!inFlight.current) leaveForm(() => { setForm(initial); setError(""); setSlotErrors([]); onClose(); }); };
  return <Modal onClose={close} title="Request Consultation" busy={busy} maxWidth="2xl" actions={<><button type="button" className="btn-secondary" disabled={busy} onClick={close}>Cancel</button><button type="submit" form={formId} className="btn-primary" disabled={busy || !form.studentId}>{busy ? "Sending..." : "Send Consultation Request"}</button></>}>
    <form id={formId} className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Selected Student</legend>{!initialStudent && <div className="flex flex-col gap-2 sm:flex-row"><label className="min-w-0 flex-1 text-sm font-semibold text-ink">Name or institutional ID<input className="field mt-1 w-full" value={query} onChange={event => setQuery(event.target.value)} /></label><button type="button" className="btn-secondary self-end" disabled={searching || query.trim().length < 2} onClick={search}>{searching ? "Searching..." : "Search"}</button></div>}
        {initialStudent && <div className="rounded-md border border-line bg-cream/60 px-4 py-3"><p className="font-display font-semibold tracking-[-0.02em] text-ink">{initialStudent.name}</p>{(initialStudent.program || initialStudent.yearLevel) && <p className="mt-1 text-sm text-stone-600">{[initialStudent.program, initialStudent.yearLevel].filter(Boolean).join(" · ")}</p>}{initialStudent.institutionalId && <p className="mt-1 text-sm text-stone-600">Student ID: {initialStudent.institutionalId}</p>}</div>}
        {!initialStudent && students.length > 0 && <div className="max-h-40 space-y-1 overflow-y-auto" role="radiogroup" aria-label="Eligible Students">{students.map(student => <label key={student.id} className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md border border-line p-2.5 hover:bg-cream"><input className="mt-1 h-4 w-4 accent-maroon-800" type="radio" name="student" required checked={form.studentId === student.id} onChange={() => change("studentId", student.id)} /><span className="min-w-0 break-words"><strong>{student.name}</strong><br /><span className="text-sm text-stone-600">{student.institutionalId}</span></span></label>)}</div>}
      </fieldset>
      <label className="block text-sm font-semibold text-ink"><span className="required-label">Consultation subject</span><input className="field mt-1 w-full" required maxLength={150} value={form.subject} onChange={event => change("subject", event.target.value)} /></label>
      <label className="block text-sm font-semibold text-ink"><span className="required-label">Reason for consultation</span><textarea className="field mt-1 w-full" required maxLength={1000} rows={4} value={form.reason} onChange={event => change("reason", event.target.value)} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-ink"><span className="required-label">Proposed appointment start (Asia/Manila)</span><input className="field mt-1 w-full" type="datetime-local" min={manilaInputNow()} required value={form.startAt} onChange={event => change("startAt", event.target.value)} /></label><label className="text-sm font-semibold text-ink"><span className="required-label">Proposed appointment end (Asia/Manila)</span><input className="field mt-1 w-full" type="datetime-local" min={form.startAt || manilaInputNow()} required value={form.endAt} onChange={event => change("endAt", event.target.value)} /></label></div>
      <AvailableTimeSlots value={form.availableTimeSlots} onChange={value => { change("availableTimeSlots", value); setSlotErrors([]); }} errors={slotErrors} disabled={busy} idPrefix="faculty-availability" />
      <p className="rounded-md border border-gold-200 bg-gold-50 p-3 text-sm text-stone-700">This proposed time remains a Pending request until the Student accepts. SOCConsult checks conflicts again before confirmation.</p>
      <label className="block text-sm font-semibold text-ink"><span className="required-label">Consultation mode</span><select className="field mt-1 w-full" value={form.mode} onChange={event => change("mode", event.target.value)}><option>Face-to-Face</option><option>Online</option></select></label>
      {form.mode === "Face-to-Face" ? <label className="block text-sm font-semibold text-ink"><span className="required-label">Location</span><input className="field mt-1 w-full" required maxLength={150} value={form.location} onChange={event => change("location", event.target.value)} /></label> : <><label className="block text-sm font-semibold text-ink"><span className="required-label">Meeting platform</span><input className="field mt-1 w-full" required maxLength={100} value={form.meetingPlatform} onChange={event => change("meetingPlatform", event.target.value)} /></label><label className="block text-sm font-semibold text-ink">Meeting link (optional)<input className="field mt-1 w-full" type="url" maxLength={500} value={form.meetingLink} onChange={event => change("meetingLink", event.target.value)} /></label></>}
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </form>
  </Modal>;
}
