import { useEffect, useState } from "react";
import { api } from "../../api/apiClient";
import DetailLoadingDialog from "../appointments/DetailLoadingDialog";
import { StatusBadge } from "../UI";
import { consultationTime } from "../appointments/PersonalConsultationDetails";

export default function AvailabilityCalendarDetails({ selection, onClose }) {
  const [result, setResult] = useState({ loading: true });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResult({ loading: true });
    api(`/availability/${selection.id}/calendar-details`, { signal: controller.signal, cache: "no-store" })
      .then(data => { if (!controller.signal.aborted) setResult({ data: data.availability }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ error: true }); });
    return () => controller.abort();
  }, [selection, retry]);
  const slot = result.data;
  return <DetailLoadingDialog title="Availability details" opener={selection.opener} onClose={onClose}>
    {result.loading ? <p>Loading availability details…</p> : result.error ? <><p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-red-700">Unable to load this availability. It may no longer be available.</p><button type="button" className="btn-secondary" onClick={() => setRetry(value => value + 1)}>Retry details</button></> : <dl className="grid gap-3 sm:grid-cols-2">
      <div className="min-w-0 rounded-md border border-line bg-cream/60 p-3"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Status</dt><dd className="mt-1"><StatusBadge variant="availability" status={slot.status} compact /></dd></div>
      <div className="min-w-0 rounded-md border border-line bg-cream/60 p-3"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Start (Asia/Manila)</dt><dd className="mt-1 break-words text-sm text-ink">{consultationTime(slot.startAt)}</dd></div>
      <div className="min-w-0 rounded-md border border-line bg-cream/60 p-3"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">End (Asia/Manila)</dt><dd className="mt-1 break-words text-sm text-ink">{consultationTime(slot.endAt)}</dd></div>
      <div className="min-w-0 rounded-md border border-line bg-cream/60 p-3"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Mode</dt><dd className="mt-1 break-words text-sm text-ink">{slot.mode}</dd></div>
      <div className="min-w-0 rounded-md border border-line bg-cream/60 p-3"><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">{slot.mode === "Online" ? "Platform" : "Location"}</dt><dd className="mt-1 break-words text-sm text-ink">{(slot.mode === "Online" ? slot.meetingPlatform : slot.location) || "Not provided"}</dd></div>
    </dl>}
    <button type="button" className="btn-secondary" onClick={onClose}>Close details</button>
  </DetailLoadingDialog>;
}
