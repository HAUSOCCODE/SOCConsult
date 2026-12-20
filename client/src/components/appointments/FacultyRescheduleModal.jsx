import { safeStudentError } from "../../utils/studentUiErrors";
import useDialogFocus from "../../hooks/useDialogFocus";
import useUnsavedChanges, { leaveForm } from "../../hooks/useUnsavedChanges";
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { api } from "../../api/apiClient";
import { formatPersonName } from "../../utils/formatPersonName";
import { useToast } from "../../context/ToastContext";

const TIMEZONE = "Asia/Manila";
const parts = (value) => {
  if (!value || !Number.isFinite(new Date(value).getTime())) return { date: "", time: "" };
  const entries = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const get = (type) => entries.find((entry) => entry.type === type)?.value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
};
const formatDate = (value) => !value ? "Not scheduled" :
  new Intl.DateTimeFormat("en-PH", {
    timeZone: TIMEZONE,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
const formatTime = (value) => !value ? "Not scheduled" :
  new Intl.DateTimeFormat("en-PH", {
    timeZone: TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
const todayInManila = () => parts(new Date()).date;

export default function FacultyRescheduleModal({
  appointment,
  opener,
  onClose,
  onSuccess,
  onConflict,
}) {
  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);
  const submittingRef = useRef(false);
  const toast = useToast();
  const current = parts(appointment.startAt);
  const [form, setForm] = useState({
    consultationDate: current.date,
    startTime: current.time,
    duration: String(appointment.estimatedDurationMinutes || 30),
    mode: appointment.consultationMode || "Online",
    location: appointment.location || "",
    meetingPlatform: appointment.meetingPlatform || "",
    meetingLink: appointment.meetingLink || "",
    reason: "",
  });
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const duration = Number(form.duration);
  const newEndTime = useMemo(() => {
    if (!/^\d{2}:\d{2}$/.test(form.startTime) || !Number.isFinite(duration))
      return "";
    const [hour, minute] = form.startTime.split(":").map(Number);
    const total = hour * 60 + minute + duration;
    return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }, [duration, form.startTime]);

  const unchanged = useRef(form);
  useUnsavedChanges(Object.keys(form).some((key) => form[key] !== unchanged.current[key]));
  const close = () => { if (!submittingRef.current) leaveForm(onClose); };
  useDialogFocus(dialogRef, { onClose: close, busy: submitting, initialFocus: firstFieldRef, restoreTarget: opener });

  const set = (name) => (event) => {
    setForm((currentForm) => ({
      ...currentForm,
      [name]: event.target.value,
    }));
    setError(""); setReviewed(false);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!Number.isInteger(appointment.__v)) { setError("Reload these details before proposing."); return; }
    const start = new Date(`${form.consultationDate}T${form.startTime}:00+08:00`);
    if (!Number.isFinite(start.getTime()) || start <= new Date()) { setError("Choose a valid future time in Asia/Manila."); return; }
    const reason = form.reason.trim();
    if (reason.length < 5) {
      setError("Please provide a meaningful reason of at least 5 characters.");
      return;
    }
    if (form.mode === "Face-to-Face" && !form.location.trim()) {
      setError("Location is required for a face-to-face consultation.");
      return;
    }
    if (form.mode === "Online" && !form.meetingPlatform.trim()) {
      setError("Meeting platform is required for an online consultation.");
      return;
    }
    if (!reviewed) { setReviewed(true); return; }
    setSubmitting(true);
    submittingRef.current = true;
    try {
      const data = await api(
        `/faculty/appointments/${appointment._id}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify({ expectedVersion: appointment.__v,
            ...form,
            duration,
            reason,
            location: form.mode === "Face-to-Face" ? form.location.trim() : "",
            meetingPlatform:
              form.mode === "Online" ? form.meetingPlatform.trim() : "",
            meetingLink: form.mode === "Online" ? form.meetingLink.trim() : "",
          }),
        },
      );
      onSuccess(data);
    } catch (requestError) {
      const message = requestError.status === 409
        ? "The selected time may have been booked or the consultation changed. Review the latest details and choose a time."
        : safeStudentError(requestError, "Unable to propose this schedule. Check the fields and try again.");
      if ([404, 409].includes(requestError.status) && onConflict) {
        toast.error(message);
        await onConflict();
      } else setError(message);
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex h-[100dvh] w-full min-w-0 items-center justify-center bg-ink/55 p-2 sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && close()}
    >
      <section
        ref={dialogRef} tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="faculty-reschedule-title"
        onMouseDown={(event) => event.stopPropagation()}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl min-w-0 flex-col overflow-hidden rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] sm:max-h-[92vh]"
      >
        <div aria-hidden="true" className="pixel-divider shrink-0" />
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id="faculty-reschedule-title"
              className="break-words font-display text-xl font-semibold tracking-[-0.03em] text-ink"
            >
              Propose Schedule
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Times use Asia/Manila. The current schedule stays reserved until the Student accepts.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={submitting}
            aria-label="Close reschedule consultation"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink disabled:opacity-50"
          >
            <X aria-hidden="true" size={21} />
          </button>
        </header>

        <form aria-describedby={error ? "faculty-reschedule-error" : undefined} onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            <section className="rounded-[10px] border border-line bg-cream/60 p-4">
              <h3 className="font-display font-semibold tracking-[-0.02em] text-ink">
                Current Consultation
              </h3>
              <dl className="mt-3 grid min-w-0 gap-3 text-sm sm:grid-cols-2">
                <Detail
                  label="Student"
                  value={formatPersonName(appointment.student?.name)}
                />
                <Detail label="Topic" value={appointment.subject} />
                <Detail
                  label="Current date"
                  value={formatDate(appointment.startAt)}
                />
                <Detail
                  label="Current time"
                  value={`${formatTime(appointment.startAt)} – ${formatTime(appointment.endAt)}`}
                />
                <Detail
                  label="Duration"
                  value={appointment.estimatedDurationMinutes ? `${appointment.estimatedDurationMinutes} minutes` : "Not provided"}
                />
                <Detail label="Mode" value={appointment.consultationMode} />
                <Detail
                  label="Location / Meeting"
                  value={
                    appointment.consultationMode === "Online"
                      ? appointment.meetingLink || appointment.meetingPlatform
                      : appointment.location
                  }
                  wide
                />
              </dl>
            </section>

            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field label="New consultation date" required>
                <input disabled={submitting}
                  ref={firstFieldRef}
                  type="date"
                  min={todayInManila()}
                  required
                  value={form.consultationDate}
                  onChange={set("consultationDate")}
                  className="field mt-1.5"
                />
              </Field>
              <Field label="New start time" required>
                <input disabled={submitting}
                  type="time"
                  required
                  value={form.startTime}
                  onChange={set("startTime")}
                  className="field mt-1.5"
                />
              </Field>
              <Field label="Duration" required>
                <select disabled={submitting}
                  required
                  value={form.duration}
                  onChange={set("duration")}
                  className="field mt-1.5"
                >
                  {[15, 30, 45, 60, 90, 120].map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} minutes
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="New end time">
                <input disabled={submitting}
                  readOnly
                  value={newEndTime}
                  className="field mt-1.5 bg-stone-100"
                  aria-label="Calculated new end time"
                />
              </Field>
              <Field label="Consultation mode" required wide>
                <select disabled={submitting}
                  required
                  value={form.mode}
                  onChange={set("mode")}
                  className="field mt-1.5"
                >
                  <option value="Face-to-Face">Face-to-Face</option>
                  <option value="Online">Online</option>
                </select>
              </Field>
              {form.mode === "Face-to-Face" ? (
                <Field label="Location" required wide>
                  <input disabled={submitting}
                    required
                    maxLength={150}
                    value={form.location}
                    onChange={set("location")}
                    className="field mt-1.5"
                    placeholder="Room or campus location"
                  />
                </Field>
              ) : (
                <>
                  <Field label="Meeting platform" required>
                    <input disabled={submitting}
                      required
                      maxLength={100}
                      value={form.meetingPlatform}
                      onChange={set("meetingPlatform")}
                      className="field mt-1.5"
                      placeholder="Google Meet, Zoom, etc."
                    />
                  </Field>
                  <Field label="Meeting link">
                    <input disabled={submitting}
                      type="url"
                      maxLength={500}
                      value={form.meetingLink}
                      onChange={set("meetingLink")}
                      className="field mt-1.5"
                      placeholder="https://..."
                    />
                  </Field>
                </>
              )}
              <Field label="Reschedule reason" required wide>
                <textarea disabled={submitting}
                  required
                  minLength={5}
                  maxLength={500}
                  rows={4}
                  value={form.reason}
                  onChange={set("reason")}
                  className="field mt-1.5 resize-y"
                  placeholder="Faculty emergency requiring the consultation to be moved to another available time."
                />
                <span className="mt-1 block text-right text-xs text-stone-500">
                  {form.reason.length}/500
                </span>
              </Field>
            </div>
            {reviewed && <p role="status">Review the proposed schedule above, then send it to the Student for acceptance.</p>}
            {error && (
              <p
                id="faculty-reschedule-error" role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </p>
            )}
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-3 border-t border-line bg-cream px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={close}
              disabled={submitting}
              className="btn-secondary whitespace-nowrap disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Sending..." : reviewed ? "Send proposal" : "Review proposal"}
            </button>
          </footer>
        </form>
      </section>
    </div>,
    document.body,
  );
}

function Field({ label, required, wide, children }) {
  return (
    <label
      className={`min-w-0 text-sm font-semibold text-ink ${wide ? "sm:col-span-2" : ""}`}
    >
      {label}
      {required && <span className="text-red-700"> *</span>}
      {children}
    </label>
  );
}
function Detail({ label, value, wide }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
        {label}
      </dt>
      <dd className="mt-1 break-words text-ink">
        {value || "Not provided"}
      </dd>
    </div>
  );
}
