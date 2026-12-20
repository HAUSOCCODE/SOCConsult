import { formatManilaDateTime } from "../../utils/formatDateTime";
import useDialogFocus from "../../hooks/useDialogFocus";
import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import { StatusBadge } from "../UI";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import ConsultationDocumentViewer from "./ConsultationDocumentViewer";

export function monitoringDate(value) { return formatManilaDateTime(value); }
const schedule = value => value ? `${monitoringDate(value.startAt)} – ${monitoringDate(value.endAt)} · ${value.mode || "Unavailable"}${value.location ? ` · ${value.location}` : ""}` : "Unavailable";

function DetailSection({ title, fields }) {
  return <section className="space-y-3"><h3 className="border-b border-line pb-2 font-display text-base font-semibold tracking-[-0.02em] text-ink">{title}</h3><dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
    {fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-ink">{value || "Unavailable"}</dd></div>)}
  </dl></section>;
}

export default function ConsultationDetailsDialog({ recordId, onClose }) {
  const dialog = useRef(null);
  const [data, setData] = useState(null), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  const opener = useRef(document.activeElement);
  useEffect(() => { const panel = dialog.current; panel.showModal(); return () => panel.close(); }, []);
  useDialogFocus(dialog, { restoreTarget: opener.current, onClose });
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    api(`/dean/consultations/${recordId}`, { signal: controller.signal }).then(result => { if (!controller.signal.aborted) setData(result.consultation); })
      .catch(error => { if (!controller.signal.aborted) setError(deanUiError(error, "document")); });
    return () => controller.abort();
  }, [recordId, retry]);
  return <dialog tabIndex={-1} ref={dialog} onCancel={onClose} aria-labelledby="consultation-detail-title" className="max-h-[90dvh] w-[95vw] max-w-3xl overflow-y-auto rounded-[10px] border border-line bg-white p-4 shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] backdrop:bg-ink/55 sm:p-6">
    <div aria-hidden="true" className="pixel-divider -mx-4 -mt-4 mb-4 sm:-mx-6 sm:-mt-6 sm:mb-5" />
    <div className="flex items-center justify-between gap-3"><h2 id="consultation-detail-title" className="font-display text-xl font-semibold tracking-[-0.03em] text-ink">Consultation details</h2><button autoFocus type="button" className="btn-secondary" onClick={onClose}>Close</button></div>
    {error ? <div role="alert" className="mt-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" className="inline-flex min-h-11 min-w-11 items-center font-semibold underline" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : !data ? <p role="status" className="mt-5 text-sm text-stone-600">Loading details…</p> : <div className="mt-6 space-y-7">
      <div className="flex flex-wrap items-center gap-2"><StatusBadge appointment status={data.status || "Unavailable"} allowWrap />{data.legacy && <span className="text-xs text-stone-500">Legacy record</span>}</div>
      <DetailSection title="Consultation" fields={[
        ["Student", data.studentName], ["Faculty", data.facultyName], ["Subject/course", data.subject], ["Consultation concern", data.concern],
        ["Booking method", data.bookingMethod], ["Consultation mode", data.mode], ["Record ID", data.recordId],
      ]} />
      <DetailSection title="Schedule" fields={[
        ["Current/requested schedule", schedule(data.currentSchedule)], ["Original/requested schedule", schedule(data.originalSchedule)],
        ["Proposed schedule", schedule(data.proposedSchedule)],
      ]} />
      <DetailSection title="Attendance" fields={[
        ["Attendance verification", data.attendance?.verification === "two_party_workflow" ? "Legacy two-party workflow" : data.attendance?.verification === "initiator_report" ? "Initiator outcome report" : "Not verified"],
        ["Final attendance outcome", data.attendance?.finalOutcome || "Unresolved / not verified"],
        ["Attendance review category", data.attendance?.reviewReason],
        ["Missing response roles", data.attendance?.missingRoles?.join(", ")],
        ["Attendance opens (Asia/Manila)", monitoringDate(data.attendance?.attendanceOpensAt)],
        ["Response deadline (Asia/Manila)", monitoringDate(data.attendance?.responseDeadlineAt)],
        ["Finalization source", data.attendance?.finalizationSource],
      ]} />
      {(data.status === "Attendance Review" || data.attendance?.finalizationSource === "dean_review") && <p className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Attendance Review is handled separately. <Link className="font-medium text-maroon-800 underline" to={`/dean/attendance-review/${recordId}`}>Open Attendance Review</Link>.</p>}
      <DetailSection title="Record dates" fields={[["Created · Asia/Manila", monitoringDate(data.createdAt)], ["Updated · Asia/Manila", monitoringDate(data.updatedAt)]]} />
      <section className="space-y-3"><h3 className="border-b border-line pb-2 font-display text-base font-semibold tracking-[-0.02em] text-ink">Status history</h3>{!data.statusHistory.length ? <p className="text-sm text-stone-600">No recorded status history.</p> : <ol className="space-y-3">{data.statusHistory.map((entry, index) => <li key={index} className="border-l-2 border-gold-500 pl-3 text-sm">
        <p className="font-medium text-ink">{getAppointmentStatusLabel(entry.from)} → {getAppointmentStatusLabel(entry.to)}</p><p className="mt-1 text-xs text-stone-600">{entry.actorRole} · {entry.actorType} · {monitoringDate(entry.timestamp)} · {entry.source}</p>{entry.reason && <p className="mt-1 break-words text-stone-700">{entry.reason}</p>}
      </li>)}</ol>}</section>
      <ConsultationDocumentViewer recordId={recordId} documents={data.documents} />
    </div>}
  </dialog>;
}
