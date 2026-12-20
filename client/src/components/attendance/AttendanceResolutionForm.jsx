import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "../ConfirmDialog";
import useUnsavedChanges from "../../hooks/useUnsavedChanges";
import { api } from "../../api/apiClient";

export const resolutionLabels = {
  confirm_completed: "Confirm Completed",
  confirm_student_no_show: "Confirm Student No-show",
  confirm_faculty_no_show: "Confirm Faculty No-show",
  leave_under_review: "Leave Under Review",
};
export default function AttendanceResolutionForm({ recordId, version, onSaved, onStale, onBusy }) {
  const [action, setAction] = useState(""), [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [stale, setStale] = useState(false);
  const submitting = useRef(false);
  const form = useRef(null);
  const mounted = useRef(true);
  useUnsavedChanges(Boolean(action || reason.trim()));
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function submit() {
    if (submitting.current || stale || !action || !reason.trim()) return;
    submitting.current = true; setBusy(true); onBusy(true); setError("");
    try {
      const result = await api(`/dean/attendance-review/${recordId}/actions`, { method: "POST", body: JSON.stringify({ action, reason: reason.trim(), expectedVersion: version }) });
      if (!mounted.current) return;
      setConfirm(false); onSaved(result);
    } catch (err) {
      if (!mounted.current) return;
      setConfirm(false);
      if (err.status === 409) { setStale(true); setError("This review changed or was resolved. Refresh the details before continuing."); }
      else setError(deanUiError(err, "resolution"));
      if (err.status !== 400) setStale(true);
    } finally { submitting.current = false; if (mounted.current) { setBusy(false); onBusy(false); } }
  }
  function request(event) {
    event.preventDefault();
    if (submitting.current || stale || !action || !reason.trim()) return;
    if (action === "leave_under_review") void submit(); else setConfirm(true);
  }
  return <form aria-busy={busy} ref={form} aria-describedby={error ? "resolution-error" : undefined} onSubmit={request} className="max-w-2xl space-y-3">
    <p className="text-sm text-stone-600">Choose an action and explain the decision. Original participant responses remain unchanged.</p>
    <fieldset disabled={busy || stale} className="space-y-3">
      <label className="block text-sm font-semibold text-ink">Action<select aria-describedby={error ? "resolution-error" : undefined} required className="field mt-2 w-full" value={action} onChange={event => setAction(event.target.value)}><option value="">Select an action</option>{Object.entries(resolutionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="block text-sm font-semibold text-ink">Resolution reason (required)<textarea aria-describedby={error ? "resolution-error" : undefined} required maxLength={500} rows={3} className="field mt-2 w-full" value={reason} onChange={event => setReason(event.target.value)} /></label>
      <p className="text-xs text-stone-500">{reason.length}/500 characters. The reason is retained in the protected review record.</p>
      <button type="submit" disabled={!action || !reason.trim() || busy || stale} className="btn-primary">{busy ? "Saving review…" : "Submit review"}</button>
    </fieldset>
    {busy && <p role="status">Saving attendance review...</p>}
    {error && <p id="resolution-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error} {stale && <button className="inline-flex min-h-11 items-center font-semibold underline" type="button" disabled={busy} onClick={onStale}>Refresh details</button>}</p>}
    <ConfirmDialog portalTarget={form.current?.closest("dialog")} open={confirm} title="Confirm final attendance decision" message={`Record “${resolutionLabels[action] || ""}”? This final decision cannot be replaced.`} supportingText={reason.trim()} confirmLabel="Record final decision" loading={busy} onConfirm={submit} onCancel={() => { if (!submitting.current) setConfirm(false); }} />
  </form>;
}
