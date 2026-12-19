import { FileText, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import { formatPersonName } from "../../utils/formatPersonName";
import { safeStudentError } from "../../utils/studentUiErrors";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 25 * 1024 * 1024;
const allowedExtensions = new Set([
  "jpg", "jpeg", "png", "webp", "gif", "pdf", "doc", "docx", "xls",
  "xlsx", "ppt", "pptx", "txt", "csv", "mp4", "webm",
]);
const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
// A conflict has several causes, and only some of them mean that the slot was taken.
const conflictMessages = {
  DUPLICATE_REQUEST: "You already have an active request for this schedule. Open Consultations / Requests to see it.",
  DUPLICATE_SCHEDULE_REQUEST: "You already have an active request with this Faculty member. Open Consultations / Requests to see it.",
  STUDENT_SCHEDULE_CONFLICT: "You already have a consultation at this time. Please choose another time.",
  OUTSIDE_STUDENT_AVAILABILITY: "This time is outside your saved availability. Please choose another time, or update your availability first.",
};
const time = (value) =>
  new Date(value).toLocaleTimeString("en-PH", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function ConsultationRequestForm({
  provider,
  slot,
  initialDraft,
  onDraftChange,
  onCancel,
  onSuccess,
  onChooseAnotherTime,
}) {
  const submittingRef = useRef(false);
  const [subject, setSubject] = useState(initialDraft?.subject || "");
  const [concern, setConcern] = useState(initialDraft?.concern || "");
  const [documents, setDocuments] = useState(initialDraft?.documents || []);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    onDraftChange?.({ subject, concern, documents, submitting });
  }, [subject, concern, documents, submitting]);

  const attach = (fileList) => {
    const incoming = Array.from(fileList || []);
    const combined = [...documents, ...incoming];
    if (combined.length > 5)
      return setError("You can upload up to 5 supporting files.");
    if (incoming.some((file) => file.size > MAX_FILE_SIZE))
      return setError("Each supporting file must be 10 MB or smaller.");
    if (
      incoming.some(
        (file) =>
          !allowedExtensions.has(file.name.split(".").pop()?.toLowerCase()),
      )
    )
      return setError("This file type is not supported.");
    if (combined.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_SIZE)
      return setError("Supporting documents must not exceed 25 MB in total.");
    setError("");
    setDocuments(combined);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const trimmedSubject = subject.trim();
    const trimmedConcern = concern.trim();
    if (!trimmedSubject)
      return setError("Subject or Course is required.");
    if (trimmedSubject.length > 150)
      return setError("Subject or Course must be 150 characters or fewer.");
    if (!trimmedConcern)
      return setError("Consultation Concern is required.");
    if (trimmedConcern.length > 1000)
      return setError("Consultation Concern must be 1,000 characters or fewer.");

    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    setConflict(false);
    try {
      const request = new FormData();
      request.append("availabilityId", slot.availabilityId);
      request.append("startAt", slot.startAt);
      request.append("endAt", slot.endAt);
      request.append("subject", trimmedSubject);
      request.append("reason", trimmedConcern);
      documents.forEach((file) => request.append("documents", file));
      const data = await api("/appointments", { method: "POST", body: request });
      await onSuccess(data);
    } catch (requestError) {
      if (requestError.status === 409) {
        setConflict(true);
        setError(conflictMessages[requestError.code] || "This consultation slot is no longer available. Please choose another time.");
      } else {
        setError(safeStudentError(requestError, "Unable to submit the consultation request. Please review the form and try again."));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      role="dialog"
      aria-modal="true"
      aria-labelledby="consultation-request-title"
      onMouseDown={(event) => event.stopPropagation()}
      className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
    >
      <div aria-hidden="true" className="pixel-divider" />
      <header className="flex items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="consultation-request-title" className="font-display text-xl font-semibold tracking-[-0.03em] text-ink">
            Request Consultation
          </h2>
          <p className="mt-1 break-words text-sm text-stone-600">
            Faculty: {formatPersonName(provider) || "Consultation Provider"}
          </p>
        </div>
        <button type="button" aria-label="Close" onClick={onCancel} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink">
          <X />
        </button>
      </header>

      <div className="space-y-4 px-4 py-5 sm:px-6">
        <div className="min-w-0 rounded-md border border-line bg-cream/60 p-4 text-sm text-stone-700">
          <p className="break-words font-display font-semibold tracking-[-0.02em] text-ink">
            {new Date(slot.startAt).toLocaleDateString("en-PH", {
              timeZone: "Asia/Manila", weekday: "long", month: "long",
              day: "numeric", year: "numeric",
            })}
          </p>
          <p>{time(slot.startAt)} – {time(slot.endAt)}</p>
          <p className="mt-1 break-words">
            {slot.mode} · {slot.mode === "Online"
              ? slot.meetingPlatform || "Meeting platform not provided"
              : slot.location || "Location not provided"}
          </p>
        </div>

        <>
            <label className="block min-w-0 text-sm font-semibold text-ink">
              Subject or Course
              <input className="field mt-2" required maxLength="150" value={subject} onChange={(event) => setSubject(event.target.value)} />
              <span className="mt-1 block text-right text-xs font-normal text-stone-500">{subject.length} / 150</span>
            </label>
            <label className="block min-w-0 text-sm font-semibold text-ink">
              Consultation Concern
              <textarea className="field mt-2 min-h-[110px] resize-y" required maxLength="1000" value={concern} onChange={(event) => setConcern(event.target.value)} />
              <span className="mt-1 block text-right text-xs font-normal text-stone-500">{concern.length} / 1000</span>
            </label>
            <label className="block min-w-0 text-sm font-semibold text-ink">
              Supporting Documents
              <span className="mt-1 block text-xs font-normal leading-5 text-stone-500">
                Optional · Up to 5 files · 10 MB each · 25 MB total
              </span>
              <input className="field mt-2 w-full min-w-0" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.mp4,.webm" onChange={(event) => { attach(event.target.files); event.target.value = ""; }} />
            </label>
            {documents.length > 0 && (
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-line p-2">
                {documents.map((file, index) => (
                  <div key={`${file.name}-${file.lastModified}-${index}`} className="flex min-w-0 items-center gap-2 text-sm">
                    <FileText size={17} className="shrink-0 text-maroon-800" />
                    <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
                    <span className="shrink-0 text-xs text-stone-500">{formatSize(file.size)}</span>
                    <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setDocuments(documents.filter((_, itemIndex) => itemIndex !== index))} className="grid h-11 w-11 shrink-0 place-items-center rounded-md text-red-700 hover:bg-red-50 md:h-9 md:w-9"><Trash2 size={16} /></button>
                  </div>
                ))}
              </div>
            )}
        </>
        {error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <p>{error}</p>
            {conflict && onChooseAnotherTime && (
              <>
                <p className="mt-1">Your subject, concern, and files are kept.</p>
                <button type="button" className="btn-secondary mt-3" onClick={onChooseAnotherTime}>Choose another time</button>
              </>
            )}
          </div>
        )}
      </div>

      <footer className="flex flex-col-reverse gap-3 border-t border-line bg-cream/60 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={submitting}>Cancel</button>
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? "Submitting..." : "Submit Request"}
        </button>
      </footer>
    </form>
  );
}
