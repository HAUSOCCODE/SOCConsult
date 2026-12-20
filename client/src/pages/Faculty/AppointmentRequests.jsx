import { createPortal } from "react-dom";
import useDialogFocus from "../../hooks/useDialogFocus";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import { EmptyState, ErrorState, Loading, StaleNotice, StatusBadge } from "../../components/UI";
import AppointmentRequestDetailsModal from "../../components/appointments/AppointmentRequestDetailsModal";
import OneTimeScheduleRequests from "../../components/appointments/OneTimeScheduleRequests";
import Pagination from "../../components/Pagination";
import { preferredTimeLabel, requestedDateLabel } from "../../utils/appointmentSchedule";
import { formatManilaDisplay } from "../../utils/formatDateTime";
import { useToast } from "../../context/ToastContext";
import { isRecoverableUiError, safeUiError } from "../../utils/safeUiErrors";

import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";

const filters = ["Pending", "Reschedule Proposed", "Confirmed", "Rejected", "Cancelled", "Expired", "All"];
const timestamp = value => value && Number.isFinite(new Date(value).getTime()) ? formatManilaDisplay(new Date(value), undefined, "timestamp") : "Not scheduled";

export default function AppointmentRequests({ embedded = false, directOnly = false, initialAppointmentId = "", onDirectClose, onDirectDecision } = {}) {
  const toast = useToast();
  const searchParams = new URLSearchParams(window.location?.search || "");
  const linkedAppointment = searchParams.getAll("appointment").length === 1 && /^[a-f\d]{24}$/i.test(searchParams.get("appointment") || "")
    ? searchParams.get("appointment") : "";
  const [status, setStatus] = useState("Pending");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState({ loading: true });
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState({});
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [legacyReview, setLegacyReview] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const listRequest = useRef(null);
  const detailRequest = useRef(null);
  const busyRef = useRef(false);
  useEffect(() => {
    if (directOnly) return undefined;
    let controller;
    const load = async () => {
      controller?.abort(); controller = new AbortController();
      const current = controller; listRequest.current = current;
      // Refreshes of the same filter and page keep the current records on screen.
      const view = `${status}:${page}`;
      setList(current => current.data && current.view === view ? current : { loading: true });
      try {
        const data = await api(`/appointments/requests?status=${encodeURIComponent(status)}&page=${page}`, { signal: current.signal, cache: "no-store" });
        if (!current.signal.aborted) {
          if (page > Math.max(1, data.pagination.totalPages)) setPage(Math.max(1, data.pagination.totalPages));
          else setList({ view, data });
        }
      } catch (error) { if (!current.signal.aborted) setList(previous => previous.data ? { ...previous, stale: true }
        : { requestError: error, error: safeUiError(error, "Unable to load appointment requests. Please try again.") }); }
    };
    void load();
    const focus = () => { if (!busyRef.current) void load(); };
    window.addEventListener("focus", focus);
    return () => { controller?.abort(); window.removeEventListener("focus", focus); };
  }, [status, page, revision]);
  const close = () => {
    if (busyRef.current) return;
    detailRequest.current?.abort(); setSelectedId(""); setDetail({}); setRejecting(false); setNote(""); setConfirming(false); setDecisionError("");
    if (linkedAppointment) { const next = new URLSearchParams(window.location?.search || ""); next.delete("appointment");
      window.history?.replaceState(window.history.state, "", `${window.location?.pathname || ""}${next.size ? `?${next}` : ""}${window.location?.hash || ""}`); }
    onDirectClose?.();
  };
  const open = async id => {
    detailRequest.current?.abort();
    const controller = new AbortController(); detailRequest.current = controller;
    setSelectedId(id); setDetail({ loading: true }); setRejecting(false); setNote(""); setConfirming(false); setDecisionError("");
    try {
      const data = await api(`/appointments/requests/${id}`, { signal: controller.signal, cache: "no-store" });
      if (!controller.signal.aborted) setDetail({ appointment: data.appointment });
    } catch (error) { if (!controller.signal.aborted) setDetail({ error: safeUiError(error, "Unable to load this request. Please try again.") }); }
  };
  useEffect(() => () => { listRequest.current?.abort(); detailRequest.current?.abort(); }, []);
  useEffect(() => { if (linkedAppointment && linkedAppointment !== selectedId) void open(linkedAppointment); }, [linkedAppointment]);
  useEffect(() => { if (initialAppointmentId && initialAppointmentId !== selectedId) void open(initialAppointmentId); }, [initialAppointmentId]);
  const decide = async decision => {
    if (busyRef.current || !detail.appointment) return;
    if (!Number.isInteger(detail.appointment.__v)) { setDecisionError("Reload these details before deciding."); return; }
    if (decision === "Rejected" && !note.trim()) { setDecisionError("A rejection reason is required (up to 500 characters)."); return; }
    busyRef.current = true; setBusy(true);
    const appointment = detail.appointment;
    try {
      const legacy = appointment.bookingMethod === "schedule_request";
      await api(legacy ? `/schedule-requests/${appointment._id}/reject` : `/appointments/${appointment._id}/status`, {
        method: "PUT", body: JSON.stringify({ ...(!legacy && { status: decision }), note, expectedVersion: appointment.__v }),
      });
      toast.success(decision === "Confirmed" ? "Appointment approved successfully." : "Appointment request rejected.");
      busyRef.current = false; close(); setRevision(value => value + 1);
    } catch {
      toast.error("Unable to update this request. Please review its latest details and try again.");
      await open(appointment._id);
    } finally { busyRef.current = false; setBusy(false); }
  };
  const appointment = detail.appointment;
  const pending = appointment?.status === "Pending" && appointment.initiatedByRole !== "faculty";
  return <div className={directOnly ? "contents" : "min-w-0 space-y-5"}>
    {!directOnly && <>
    {!embedded && <header className="min-w-0"><p className="eyebrow">Faculty · Requests</p><h1 className="page-title mt-2">Appointment Requests</h1>
    <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">Review your Student requests. Times are shown in Asia/Manila.</p></header>}
    {!embedded && <label className="block max-w-xs text-sm font-semibold text-ink">Status
      <select className="field mt-1" value={status} onChange={event => { close(); setStatus(event.target.value); setPage(1); }}>
        {filters.map(value => <option key={value} value={value}>{getAppointmentStatusLabel(value)}</option>)}
      </select>
    </label>}
    {status === "All" && <p className="text-sm text-stone-600">All includes attendance, finalized, and retained legacy records.</p>}
    {status === "Pending" && <p className="text-sm text-stone-600">Earliest requested schedule first. Unscheduled requests appear last.</p>}
    {list.loading ? <Loading message="Loading consultation requests..." /> : list.error ? <ErrorState message={list.error} onRetry={() => setRevision(value => value + 1)} retryable={isRecoverableUiError(list.requestError)} /> : <>
      {list.stale && <StaleNotice />}
      {!list.data?.requests.length ? <EmptyState title={status === "Pending" ? "No pending consultation requests." : "No appointment requests match this filter."} text="New matching requests will appear here." /> : <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        {list.data.requests.map(request => <article key={request._id} className="surface-card space-y-2 p-4 text-sm text-stone-600 sm:p-5">
          <h2 className="break-words font-display text-lg font-semibold leading-snug tracking-[-0.02em] text-ink">{request.student.name}</h2>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-700">{request.initiatedByRole === "faculty" ? "Requested by You" : "Requested by Student"}</p>
          <StatusBadge appointment status={request.status} allowWrap />
          {request.initiatedByRole === "faculty" && request.status === "Pending" && <p>Waiting for the Student to answer.</p>}
          <p className="break-words"><strong className="text-ink">Subject / Course:</strong> {request.subject}</p>
          <p className="whitespace-pre-wrap break-words"><strong className="text-ink">Consultation Concern:</strong> {request.reason}</p>
          <p>{request.requestedConsultationDate ? `Requested date: ${requestedDateLabel(request.requestedConsultationDate)}` : `Requested schedule: ${timestamp(request.startAt)}${request.endAt ? ` - ${timestamp(request.endAt)}` : ""}`}</p>
          {request.requestedConsultationTime && <p>Preferred time: {preferredTimeLabel(request.requestedConsultationTime)} (Asia/Manila)</p>}
          <p>Mode: {request.consultationMode || "Not scheduled"}</p>
          <p>Submitted: {request.createdAt ? timestamp(request.createdAt) : "Not available"}</p>
          <p>{request.hasSupportingDocuments ? "Supporting document attached" : "No supporting documents"}</p>
          <div className="border-t border-line pt-3"><button className="btn-secondary" onClick={() => void open(request._id)}>View Details</button></div>
        </article>)}
      </div>}
      {list.data?.pagination.total > 0 && <Pagination card currentPage={page} totalItems={list.data.pagination.total} itemsPerPage={list.data.pagination.limit} itemLabel="requests" onPageChange={setPage} />}
    </>}
    </>}
    {selectedId && !appointment && <RequestLoadingDialog loading={detail.loading} onClose={close} onRetry={() => void open(selectedId)} />}
    {appointment && !legacyReview && <AppointmentRequestDetailsModal appointment={appointment} personalRequest onClose={close} actions={pending && <>
      {decisionError && <p role="alert" className="w-full rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{decisionError}</p>}
      {confirming && <p role="status" className="w-full text-sm font-medium text-ink">Confirm this request at its current schedule?</p>}
      {(confirming || rejecting) && <button className="btn-secondary" disabled={busy} onClick={() => { setConfirming(false); setRejecting(false); setDecisionError(""); }}>Back</button>}
      {rejecting ? <label className="w-full text-sm font-semibold text-ink">Rejection reason (required)<textarea required className="field mt-1.5" maxLength={500} value={note} disabled={busy} onChange={event => setNote(event.target.value)} /></label> : null}
      {!rejecting && appointment.bookingMethod === "schedule_request" ? <button className="btn-primary" disabled={busy} onClick={() => setLegacyReview(appointment)}>Review Request</button> : !rejecting && appointment.startAt && appointment.endAt ? <button className="btn-primary" disabled={busy} onClick={() => confirming ? void decide("Confirmed") : setConfirming(true)}>{confirming ? "Confirm appointment" : "Confirm"}</button> : null}
      <button className="btn-secondary border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700" disabled={busy} onClick={() => rejecting ? void decide("Rejected") : setRejecting(true)}>{busy ? "Saving..." : rejecting ? "Confirm rejection" : "Reject"}</button>
    </>} />}
    {legacyReview && <OneTimeScheduleRequests key={legacyReview._id} reviewRequest={legacyReview} onClose={() => setLegacyReview(null)} onConflict={async () => { setLegacyReview(null); await open(appointment._id); }} onDecided={() => { close(); setRevision(value => value + 1); onDirectDecision?.(); }} />}
  </div>;
}

function RequestLoadingDialog({ loading, onClose, onRetry }) {
  const ref = useRef(null);
  useDialogFocus(ref, { onClose });
  return createPortal(<div className="fixed inset-0 z-[9999] flex items-center justify-center bg-ink/55 p-4">
    <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="request-loading-title" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]">
      <div aria-hidden="true" className="pixel-divider" />
      <div className="space-y-4 p-5 sm:p-6">
      <h2 id="request-loading-title" className="font-display text-xl font-semibold tracking-[-0.03em] text-ink">Appointment Request Details</h2>
      {loading ? <p role="status" className="text-sm text-stone-600">Loading request details...</p> : <div role="alert" className="space-y-3 text-sm text-red-700">This record is unavailable or you no longer have access to it. <button className="btn-secondary" onClick={onRetry}>Retry</button></div>}
      <button className="btn-secondary" onClick={onClose}>Close</button>
      </div>
    </section>
  </div>, document.body);
}
