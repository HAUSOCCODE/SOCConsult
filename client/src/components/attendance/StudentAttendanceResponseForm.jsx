import { useEffect, useRef, useState } from "react";
import ConfirmDialog from "../ConfirmDialog";
import useUnsavedChanges from "../../hooks/useUnsavedChanges";
import { safeStudentError } from "../../utils/studentUiErrors";
import { useToast } from "../../context/ToastContext";

const OUTCOMES = [
  { value: "Completed", description: "I attended and completed this consultation." },
  { value: "Faculty No-show", description: "I attended, but the Faculty member did not." },
  { value: "Student No-show", description: "I was unable to attend the consultation." },
];

export const ATTENDANCE_REASON_LIMIT = 500;
export const ATTENDANCE_NOTICE =
  "The original consultation requester records the outcome. The other participant does not need to submit a second response.";

export default function StudentAttendanceResponseForm({ onSubmit, allowProof = false }) {
  const toast = useToast();
  const [outcomeGroup, setOutcomeGroup] = useState("");
  const [outcome, setOutcome] = useState("");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [proof, setProof] = useState(null);
  const [preview, setPreview] = useState("");
  const submissionGuard = useRef(false);
  const sent = useUnsavedChanges(Boolean(outcomeGroup || reason.trim() || proof));

  useEffect(() => {
    if (!proof) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(proof); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [proof]);
  const chooseProof = event => {
    const file = event.target.files?.[0] || null;
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024)) {
      event.target.value = ""; setProof(null);
      return setError("Choose a JPEG, PNG, or WebP image no larger than 4 MB.");
    }
    setProof(file); setError("");
  };

  const requestConfirmation = (event) => {
    event.preventDefault();
    if (!outcome) {
      setError("Select one attendance response before continuing.");
      return;
    }
    setError("");
    setConfirming(true);
  };
  const submit = async () => {
    if (submissionGuard.current || !outcome) return;
    submissionGuard.current = true;
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ outcome, reason: reason.trim(), proof });
      sent();
      toast.success("Meeting outcome recorded successfully.");
      setConfirming(false);
    } catch (requestError) {
      setConfirming(false);
      setError(safeStudentError(requestError, "Unable to submit your attendance response. Refresh the consultation before trying again."));
    } finally {
      submissionGuard.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="min-w-0 rounded-[10px] border border-gold-200 bg-gold-50 p-4 sm:p-5" aria-labelledby="student-attendance-heading">
      <h3 id="student-attendance-heading" className="font-display font-semibold tracking-[-0.02em] text-ink">Meeting Outcome</h3>
      <p className="mt-2 break-words rounded-md border border-line bg-white p-3 text-sm leading-6 text-stone-700">As the original requester, record the final consultation outcome. The Faculty member does not need to submit a second response.</p>
      <form className="mt-4 min-w-0 space-y-4" onSubmit={requestConfirmation}>
        <fieldset disabled={submitting} className="grid min-w-0 gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-bold text-ink sm:col-span-2">Did the consultation take place?</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-white p-3 focus-within:ring-2 focus-within:ring-maroon-200">
            <input type="radio" name="meeting-outcome-group" checked={outcomeGroup === "completed"} onChange={() => { setOutcomeGroup("completed"); setOutcome("Completed"); setError(""); }} className="mt-1 h-4 w-4 accent-maroon-800" />
            <span><strong className="block text-sm">Meeting Completed</strong><span className="text-sm text-stone-600">The consultation took place.</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-white p-3 focus-within:ring-2 focus-within:ring-maroon-200">
            <input type="radio" name="meeting-outcome-group" checked={outcomeGroup === "not-proceeded"} onChange={() => { setOutcomeGroup("not-proceeded"); setOutcome(""); setError(""); }} className="mt-1 h-4 w-4 accent-maroon-800" />
            <span><strong className="block text-sm">Did Not Proceed</strong><span className="text-sm text-stone-600">The scheduled consultation did not take place.</span></span>
          </label>
        </fieldset>
        {outcomeGroup === "not-proceeded" && <fieldset disabled={submitting} className="min-w-0 space-y-2 rounded-md border border-gold-200 bg-white/70 p-3">
          <legend className="px-1 text-sm font-bold text-ink">What prevented the meeting?</legend>
          {OUTCOMES.filter(option => option.value !== "Completed").map((option) => (
            <label key={option.value} className="flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-line bg-white p-3 transition hover:border-maroon-300 focus-within:ring-2 focus-within:ring-maroon-200">
              <input type="radio" name="student-attendance-outcome" value={option.value} checked={outcome === option.value} onChange={() => { setOutcome(option.value); setError(""); }} className="mt-1 h-4 w-4 shrink-0 accent-maroon-800" />
              <span className="min-w-0"><strong className="block break-words text-sm text-ink">{option.value}</strong><span className="mt-0.5 block break-words text-sm leading-5 text-stone-600">{option.description}</span></span>
            </label>
          ))}
        </fieldset>}
        <label className="block min-w-0 text-sm font-bold text-ink">
          Remarks or explanation (Optional)
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} disabled={submitting} maxLength={ATTENDANCE_REASON_LIMIT} rows={4} className="field mt-2 min-h-24 w-full resize-y" placeholder="Add context if helpful" />
          <span className="mt-1 block text-right text-xs font-normal text-stone-500">{reason.length}/{ATTENDANCE_REASON_LIMIT}</span>
        </label>
        {allowProof && <div className="rounded-lg border border-line bg-white p-3">
          <label htmlFor="student-outcome-proof" className="block text-sm font-bold text-ink">Attach Photo Proof (Optional)</label>
          <p id="student-outcome-proof-help" className="mt-1 text-sm text-stone-600">You may attach a photo as supporting evidence that the consultation took place. This is optional. Avoid unrelated people, private messages, or sensitive information.</p>
          <input id="student-outcome-proof" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseProof} disabled={submitting} aria-describedby="student-outcome-proof-help" className="field mt-3 w-full" />
          {proof && <div className="mt-3 flex flex-wrap items-start gap-3"><img src={preview} alt="Selected consultation proof preview" className="max-h-40 max-w-full rounded-lg border object-contain" /><div className="min-w-0"><p className="break-all text-sm">{proof.name}</p><button type="button" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline" onClick={() => setProof(null)} disabled={submitting}>Remove photo</button></div></div>}
        </div>}
        {error && <p role="alert" className="break-words rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={submitting} className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">Submit Outcome Report</button>
      </form>
      <ConfirmDialog open={confirming} title="Submit Outcome Report" message="Submit this consultation outcome? You will not be able to change it after submission." supportingText={`Selected outcome: ${outcome}`} confirmLabel="Submit Outcome" cancelLabel="Go Back" loadingLabel="Submitting..." variant="primary" loading={submitting} onCancel={() => !submitting && setConfirming(false)} onConfirm={submit} />
    </section>
  );
}
