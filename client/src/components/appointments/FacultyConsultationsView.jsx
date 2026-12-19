import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/apiClient";
import { EmptyState, ErrorState, Loading, StaleNotice, StatusBadge } from "../UI";
import FacultyAppointmentDetailsModal from "./FacultyAppointmentDetailsModal";
import FacultyRescheduleModal from "./FacultyRescheduleModal";
import ConfirmDialog from "../ConfirmDialog";
import DetailLoadingDialog from "./DetailLoadingDialog";
import { consultationTime } from "./PersonalConsultationDetails";
import { isRecoverableUiError, safeUiError } from "../../utils/safeUiErrors";
import FacultyConsultationRequestModal from "./FacultyConsultationRequestModal";
import AppointmentRequests from "../../pages/Faculty/AppointmentRequests";

const tabs = [
  { label: "All", section: "All" },
  { label: "Incoming Requests", section: "Incoming Requests" },
  { label: "Sent Requests", section: "Sent Requests" },
  { label: "Upcoming Consultations", section: "Upcoming" },
  { label: "Reschedule Proposals", section: "Reschedule Proposed" },
];
export default function FacultyConsultationsView({ detailOnly = false, selection, onChanged, onDetailClose } = {}) {
  const { user } = useAuth();
  const searchParams = new URLSearchParams(window.location?.search || "");
  const linkedAppointment = searchParams.getAll("appointment").length === 1 && /^[a-f\d]{24}$/i.test(searchParams.get("appointment") || "")
    ? searchParams.get("appointment") : "";
  const base = user.role === "dean" ? "/dean/faculty" : "/faculty";
  const [section, setSection] = useState("All"), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [list, setList] = useState({ loading: true }), [detail, setDetail] = useState(null), [selected, setSelected] = useState("");
  const [proposing, setProposing] = useState(false), [cancelling, setCancelling] = useState(false), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [actionError, setActionError] = useState("");
  const listRequest = useRef(null), detailRequest = useRef(null), busyRef = useRef(false), opener = useRef(null);
  const [reasonError, setReasonError] = useState("");
  const [requesting, setRequesting] = useState(false), [proposalDecision, setProposalDecision] = useState("");
  const [directReviewId, setDirectReviewId] = useState("");
  useEffect(() => {
    if (detailOnly || section === "Incoming Requests") return undefined;
    const load = async () => {
      listRequest.current?.abort(); const c = new AbortController(); listRequest.current = c;
      // Refreshes of the same section and page keep the current records on screen.
      const view = `${section}:${page}`;
      setList(current => current.data && current.view === view ? current : { loading: true });
      try {
        const data = await api(`/appointments/consultations?section=${encodeURIComponent(section)}&page=${page}`, { signal: c.signal, cache: "no-store" });
        if (!c.signal.aborted) {
          const last = Math.max(1, data.pagination.totalPages);
          if (page > last) setPage(last); else setList({ view, data });
        }
      } catch (error) { if (!c.signal.aborted) setList(current => current.data ? { ...current, stale: true }
        : { requestError: error, error: safeUiError(error, "Unable to load your consultations. Please try again.") }); }
    };
    void load(); const refresh = () => { if (!busyRef.current) void load(); };
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 60000);
    return () => { listRequest.current?.abort(); clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [section, page, revision, detailOnly]);
  useEffect(() => () => detailRequest.current?.abort(), []);
  const close = () => { if (busyRef.current || proposing || cancelling) return; detailRequest.current?.abort(); setSelected(""); setDetail(null);
    if (linkedAppointment) { const next = new URLSearchParams(window.location?.search || ""); next.delete("appointment");
      window.history?.replaceState(null, "", `${window.location?.pathname || ""}${next.size ? `?${next}` : ""}${window.location?.hash || ""}`); }
    opener.current?.focus(); onDetailClose?.(); };
  const open = async (id, target) => {
    if (target) opener.current = target;
    detailRequest.current?.abort(); const c = new AbortController(); detailRequest.current = c;
    setSelected(id); setDetail({ loading: true }); setActionError("");
    try { const data = await api(`/appointments/consultations/${id}`, { signal: c.signal, cache: "no-store" }); if (!c.signal.aborted) setDetail({ appointment: data.appointment }); }
    catch (error) { if (!c.signal.aborted) setDetail({ error: safeUiError(error, "Unable to load this consultation. Please try again.") }); }
  };
  const cancel = async () => {
    if (busyRef.current) return;
    if (!reason.trim() || reason.trim().length > 500) {
      setReasonError("Enter a cancellation reason between 1 and 500 characters."); return;
    }
    if (!detail?.appointment?.actions?.cancel || !Number.isInteger(detail?.appointment?.__v)) return;
    busyRef.current = true; setBusy(true); setActionError("");
    try {
      await api(`/appointments/${selected}/status`, { method: "PUT", body: JSON.stringify({ status: "Cancelled", reason: reason.trim(), expectedVersion: detail.appointment.__v }) });
      setCancelling(false); setReason(""); setRevision(v => v + 1); onChanged?.(); await open(selected);
    } catch { setCancelling(false); setRevision(v => v + 1); onChanged?.(); await open(selected); setActionError("Unable to cancel. Review the latest consultation details before trying again."); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const respondToStudentProposal = async () => {
    if (busyRef.current || !proposalDecision) return;
    if (!a?.proposedAt) {
      setProposalDecision("");
      setActionError("Your response was not sent because this proposal is missing some details. Close this consultation, open it again, and retry. If this keeps happening, contact the Dean's office.");
      return;
    }
    busyRef.current = true; setBusy(true); setActionError("");
    try {
      await api(`/appointments/${selected}/proposal-response`, { method: "PUT", body: JSON.stringify({ decision: proposalDecision, proposedAt: a.proposedAt, expectedVersion: a.__v }) });
      setProposalDecision(""); setRevision(v => v + 1); onChanged?.(); await open(selected);
    } catch (error) {
      setProposalDecision("");
      if ([404, 409].includes(error.status)) {
        setRevision(v => v + 1); onChanged?.(); await open(selected);
      }
      setActionError(safeUiError(error, "Unable to respond to the Student proposal. Refresh and try again.",
        { conflict: "The proposed time may have been booked or the consultation changed. Review the latest details." }));
    }
    finally { busyRef.current = false; setBusy(false); }
  };
  useEffect(() => {
    if (selection?.id) void open(selection.id, selection.opener);
    return () => { if (selection) detailRequest.current?.abort(); };
  }, [selection]);
  useEffect(() => { if (!detailOnly && linkedAppointment && linkedAppointment !== selected) void open(linkedAppointment); }, [detailOnly, linkedAppointment]);
  const a = detail?.appointment;
  const openDirectReview = id => {
    detailRequest.current?.abort();
    setSelected(""); setDetail(null); setActionError(""); setDirectReviewId(id);
  };
  return <div className="min-w-0 space-y-5">
    {!detailOnly && <>
    <header className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><p className="eyebrow">Faculty · Consultations</p><h1 className="page-title mt-2">Consultations / Requests</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-[15px]">Manage your consultation requests, upcoming appointments, and scheduling responses.</p></div><button type="button" className="btn-primary" onClick={() => setRequesting(true)}>Request Consultation</button></header>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5" role="tablist" aria-label="Consultation sections">{tabs.map(tab => <button type="button" role="tab" key={tab.section} aria-selected={section === tab.section} className={`flex min-h-11 min-w-0 items-center rounded-md border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${section === tab.section ? "border-maroon-200 bg-maroon-50 text-maroon-800" : "border-line bg-white text-stone-700 hover:border-maroon-200 hover:text-maroon-800"}`} onClick={() => { setSection(tab.section); setPage(1); }}>{tab.label}</button>)}</div>
    <h2 className="section-title">{tabs.find(tab => tab.section === section)?.label || section}</h2>
    {section === "Recently Finalized" && <p className="text-sm text-stone-600">Latest 20 finalized records. <Link className="font-semibold text-maroon-800 underline hover:text-maroon-700" to={`${base}/history`}>Full Consultation History</Link></p>}
    {section === "Compatibility" && <p className="text-sm text-stone-600">Latest 20 historical or malformed records requiring review. Read-only; retired statuses are historical labels.</p>}
    {section === "Awaiting Attendance Update" && <p className="text-sm text-stone-600">Submit your attendance response from the consultation details. Responses are accepted once and cannot be edited.</p>}
    {section === "Incoming Requests" ? <AppointmentRequests embedded /> : list.loading ? <Loading message="Loading your consultations..." /> : list.error ? <ErrorState message={list.error} onRetry={() => setRevision(v => v + 1)} retryable={isRecoverableUiError(list.requestError)} /> : <>
      {list.stale && <StaleNotice />}
      {!list.data.appointments.length ? <EmptyState title={section === "Upcoming" ? "No upcoming consultations." : "No consultations in this section."} /> : <div className="grid min-w-0 gap-3 lg:grid-cols-2">{list.data.appointments.map(row => {
        const ended = Number.isFinite(new Date(row.endAt).getTime()) && new Date(row.endAt).getTime() <= Date.now();
        const initiatorWorkflow = row.attendanceWorkflow === "initiator_report";
        const canReportOutcome = (!initiatorWorkflow || row.initiatedByRole === "faculty") && ended && ["Confirmed", "Awaiting Attendance Update"].includes(row.status);
        const awaitingOtherReporter = initiatorWorkflow && row.initiatedByRole !== "faculty" && ended && ["Confirmed", "Awaiting Attendance Update"].includes(row.status);
        return <article key={row._id} className="surface-card space-y-2 p-4 sm:p-5"><h3 className="break-words font-display text-lg font-semibold leading-snug tracking-[-0.02em] text-ink">{row.student?.name}</h3><p className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-700">{row.initiatedByRole === "faculty" ? "Requested by You" : "Requested by Student"}</p><StatusBadge appointment status={row.status} /><p className="break-words font-medium text-ink">{row.subject || "Consultation"}</p><p className="text-sm text-stone-600">{row.startAt ? `${consultationTime(row.startAt)} - ${consultationTime(row.endAt)}` : row.requestedConsultationDate ? `Requested date: ${row.requestedConsultationDate}` : "Not scheduled"}</p><p className="text-sm text-stone-600">{row.consultationMode}</p><div className="flex flex-wrap gap-2 border-t border-line pt-3"><button type="button" className="btn-secondary" onClick={e => open(row._id, e.currentTarget)}>View Details</button>{canReportOutcome && <button type="button" className="btn-primary" onClick={e => open(row._id, e.currentTarget)}>Report Outcome</button>}{awaitingOtherReporter && <p className="self-center text-sm font-semibold text-stone-600">Awaiting Student Outcome Report</p>}</div></article>;
      })}</div>}
      {!["Recently Finalized", "Compatibility"].includes(section) && <nav className="flex flex-wrap items-center justify-center gap-3" aria-label="Consultation pagination"><button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><span className="text-sm text-stone-600">Page {page} of {Math.max(1, list.data.pagination.totalPages)}</span><button type="button" className="btn-secondary" disabled={page >= list.data.pagination.totalPages} onClick={() => setPage(p => p + 1)}>Next</button></nav>}
    </>}
    </>}
    {selected && !a && <DetailLoadingDialog onClose={close} opener={opener.current}>{detail?.loading ? "Loading consultation details..." : <><p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-red-700">{detail?.error}</p><button type="button" className="btn-secondary" onClick={() => open(selected)}>Retry details</button></>}<button type="button" className="btn-secondary" onClick={close}>Close details</button></DetailLoadingDialog>}
    {a && <FacultyAppointmentDetailsModal appointment={a} personal opener={opener.current} onClose={close} onAttendanceSubmitted={async () => { setRevision(v => v + 1); onChanged?.(); await open(selected); }}>
      <div className="flex flex-wrap gap-3">
        {a.status === "Pending" && (a.actions.confirm || a.actions.reject || a.actions.propose) && <button type="button" className="btn-secondary" onClick={() => openDirectReview(a._id)}>Review Request Decisions</button>}
        {a.status === "Confirmed" && a.actions.propose && <button type="button" className="btn-secondary" onClick={() => setProposing(true)}>Propose reschedule</button>}
        {a.status === "Reschedule Proposed" && a.actions.accept_proposal && <button type="button" className="btn-primary" onClick={() => setProposalDecision("accept")}>Accept Student Proposal</button>}
        {a.status === "Reschedule Proposed" && a.actions.reject_proposal && <button type="button" className="btn-secondary" onClick={() => setProposalDecision("reject")}>Reject Student Proposal</button>}
        {a.actions.cancel && <button type="button" className="btn-secondary" onClick={() => { setReason(""); setReasonError(""); setCancelling(true); }}>Cancel consultation</button>}
      </div>{actionError && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</p>}
    </FacultyAppointmentDetailsModal>}
    {proposing && a && <FacultyRescheduleModal appointment={a} opener={opener.current} onClose={() => setProposing(false)} onConflict={async () => { setProposing(false); setRevision(v => v + 1); onChanged?.(); await open(selected); }} onSuccess={async () => { setProposing(false); setRevision(v => v + 1); onChanged?.(); await open(selected); }} />}
    <ConfirmDialog open={cancelling} title="Cancel consultation" message="Cancel this consultation?" inputLabel="Cancellation reason (required, up to 500 characters)" inputRequired inputError={reasonError} inputMaxLength={500} inputValue={reason} onInputChange={value => { setReason(value); setReasonError(""); }} confirmLabel="Cancel consultation" loadingLabel="Cancelling..." loading={busy} onCancel={() => !busyRef.current && setCancelling(false)} onConfirm={cancel} />
    <FacultyConsultationRequestModal open={requesting} onClose={() => setRequesting(false)} onSuccess={async () => { setRevision(v => v + 1); setSection("Sent Requests"); }} />
    <ConfirmDialog open={Boolean(proposalDecision)} title={`${proposalDecision === "accept" ? "Accept" : "Reject"} Student proposal`} message={`${proposalDecision === "accept" ? "Accept" : "Reject"} the Student's proposed schedule?`} confirmLabel={`${proposalDecision === "accept" ? "Accept" : "Reject"} Proposal`} loading={busy} loadingLabel="Saving..." onCancel={() => !busyRef.current && setProposalDecision("")} onConfirm={respondToStudentProposal} />
    {directReviewId && <AppointmentRequests embedded directOnly initialAppointmentId={directReviewId}
      onDirectClose={() => { const id = directReviewId; setDirectReviewId(""); setRevision(value => value + 1); void open(id); }}
      onDirectDecision={() => { setRevision(value => value + 1); onChanged?.(); }} />}
  </div>;
}
