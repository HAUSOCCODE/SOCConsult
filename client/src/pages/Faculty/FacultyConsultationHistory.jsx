import { CalendarDays, Eye, FilterX, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import useAddressFilters, { dateFromAddress, pageFromAddress, pageInAddress } from "../../hooks/useAddressFilters";
import Pagination from "../../components/Pagination";
import FacultyAppointmentDetailsModal from "../../components/appointments/FacultyAppointmentDetailsModal";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import { EmptyState, ErrorState, Loading, Modal, StatusBadge } from "../../components/UI";
import { formatManilaHistorySchedule } from "../../utils/appointmentSchedule";
import { formatPersonName } from "../../utils/formatPersonName";
import { isRecoverableUiError, safeUiError } from "../../utils/safeUiErrors";

const STATUSES = ["Completed", "Cancelled", "Rejected", "Expired", "Attendance Review"];
const OUTCOMES = ["Completed", "Student No-show", "Faculty No-show"];
const MODES = ["Online", "Face-to-Face"];
const EMPTY = { from: "", to: "", status: "", attendanceOutcome: "", mode: "", search: "" };
const choice = (params, name, allowed) => allowed.includes(params.get(name)) ? params.get(name) : "";
const filtersFromAddress = params => ({
  from: dateFromAddress(params, "from"), to: dateFromAddress(params, "to"), status: choice(params, "status", STATUSES),
  attendanceOutcome: choice(params, "attendanceOutcome", OUTCOMES), mode: choice(params, "mode", MODES), search: (params.get("search") || "").slice(0, 100),
});
const safeMessage = error => safeUiError(error, "We couldn't load consultation history. Please try again.", {
  validation: "Review the selected history filters and try again.",
});

export default function FacultyConsultationHistory() {
  const searchParams = new URLSearchParams(window.location?.search || "");
  const linkedAppointment = searchParams.getAll("appointment").length === 1 && /^[a-f\d]{24}$/i.test(searchParams.get("appointment") || "")
    ? searchParams.get("appointment") : "";
  const [draft, setDraft] = useState(() => filtersFromAddress(searchParams)), [filters, setFilters] = useState(draft);
  const [page, setPage] = useState(() => pageFromAddress(searchParams)), [revision, setRevision] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: "", requestError: null });
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState({ loading: false, error: "", appointment: null });
  const sequence = useRef(0), detailSequence = useRef(0);
  useAddressFilters({ ...filters, page: pageInAddress(page) });
  const dateError = draft.from && draft.to && draft.from > draft.to ? "Date From must be on or before Date To." : "";

  useEffect(() => {
    const current = ++sequence.current, controller = new AbortController();
    const query = new URLSearchParams({ page: String(page), limit: "10" });
    Object.entries(filters).forEach(([key, value]) => value && query.set(key, value));
    setState(previous => ({ ...previous, loading: true, error: "" }));
    api(`/appointments/faculty-history?${query}`, { signal: controller.signal })
      .then(data => current === sequence.current && setState({ loading: false, data, error: "", requestError: null }))
      .catch(error => error.name !== "AbortError" && current === sequence.current && setState({ loading: false, data: null, error: safeMessage(error), requestError: error }));
    return () => controller.abort();
  }, [filters, page, revision]);

  const apply = event => { event.preventDefault(); if (!dateError) { setPage(1); setFilters({ ...draft, search: draft.search.trim() }); } };
  const clear = () => { setDraft(EMPTY); setFilters(EMPTY); setPage(1); };
  const closeDetails = () => { detailSequence.current += 1; setSelected(null); setDetail({ loading: false, error: "", appointment: null });
    if (linkedAppointment) { const next = new URLSearchParams(window.location?.search || ""); next.delete("appointment");
      window.history?.replaceState(window.history.state, "", `${window.location?.pathname || ""}${next.size ? `?${next}` : ""}${window.location?.hash || ""}`); } };
  const openDetails = async id => {
    const current = ++detailSequence.current;
    setSelected(id); setDetail({ loading: true, error: "", appointment: null });
    try {
      const response = await api(`/appointments/consultations/${id}`);
      if (current === detailSequence.current) setDetail({ loading: false, error: "", appointment: response.appointment || response });
    } catch (error) {
      if (current === detailSequence.current) setDetail({ loading: false, error: safeMessage(error), appointment: null });
    }
  };
  const consultations = state.data?.consultations || [], pagination = state.data?.pagination;
  const filtered = Object.values(filters).some(Boolean);
  useEffect(() => { if (linkedAppointment && linkedAppointment !== selected) void openDetails(linkedAppointment); }, [linkedAppointment]);

  return <div className="min-w-0 space-y-5 pb-16 md:pb-0">
    <header className="min-w-0">
      <p className="eyebrow">Faculty Records</p>
      <h1 className="page-title mt-2">Consultation History</h1>
      <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">Review your completed and closed personal consultations.</p>
    </header>
    <form onSubmit={apply} className="surface-card p-4 sm:p-5" aria-labelledby="faculty-history-filters">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="faculty-history-filters" className="section-title">Filter history</h2><button type="button" onClick={clear} disabled={!Object.values(draft).some(Boolean) && !filtered} className="btn-secondary"><FilterX size={16} /> Clear Filters</button></div>
      <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Date From"><input className="field" type="date" value={draft.from} onChange={e => setDraft(v => ({ ...v, from: e.target.value }))} /></Field>
        <Field label="Date To"><input className="field" type="date" value={draft.to} onChange={e => setDraft(v => ({ ...v, to: e.target.value }))} /></Field>
        <Field label="Appointment Status"><Select value={draft.status} onChange={status => setDraft(v => ({ ...v, status }))} empty="All historical statuses" values={STATUSES} formatLabel={getAppointmentStatusLabel} /></Field>
        <Field label="Attendance Outcome"><Select value={draft.attendanceOutcome} onChange={attendanceOutcome => setDraft(v => ({ ...v, attendanceOutcome }))} empty="All outcomes" values={OUTCOMES} /></Field>
        <Field label="Consultation Mode"><Select value={draft.mode} onChange={mode => setDraft(v => ({ ...v, mode }))} empty="All modes" values={MODES} /></Field>
        <Field label="Student name or institutional ID"><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={16} /><input className="field pl-9" maxLength={100} value={draft.search} onChange={e => setDraft(v => ({ ...v, search: e.target.value }))} placeholder="Search Student" /></div></Field>
      </div>
      <p className="mt-3 text-sm text-stone-600">Date filters use recorded appointment schedules. Requests without an assigned schedule appear when date filters are cleared.</p>
      {dateError && <p className="mt-3 text-sm font-semibold text-red-700" role="alert">{dateError}</p>}
      <button type="submit" disabled={Boolean(dateError)} className="btn-primary mt-4 disabled:opacity-50">Apply Filters</button>
    </form>
    {state.loading && !state.data ? <Loading message="Loading consultation history..." /> : state.error ? <ErrorState message={state.error} onRetry={() => setRevision(value => value + 1)} retryable={isRecoverableUiError(state.requestError)} /> : consultations.length === 0 ? <EmptyState title={filtered ? "No historical consultations match the selected filters." : "No consultation history yet."} /> : <section className="space-y-3" aria-live="polite">
      {consultations.map(item => <HistoryItem key={item._id} item={item} onView={() => openDetails(item._id)} />)}
      <Pagination card currentPage={pagination.page} totalItems={pagination.total} itemsPerPage={pagination.limit} itemLabel="consultation records" disabled={state.loading} onPageChange={setPage} />
    </section>}
    {selected && detail.loading && <DetailState title="Loading consultation record..." onClose={closeDetails} />}
    {selected && detail.error && <DetailState title={detail.error} onClose={closeDetails} />}
    {selected && detail.appointment && <FacultyAppointmentDetailsModal personal appointment={detail.appointment} onClose={closeDetails} />}
  </div>;
}

function Field({ label, children }) { return <label className="min-w-0 text-sm font-semibold text-ink"><span className="mb-1.5 block">{label}</span>{children}</label>; }
function Select({ value, onChange, empty, values, formatLabel = String }) { return <select className="field" value={value} onChange={e => onChange(e.target.value)}><option value="">{empty}</option>{values.map(item => <option key={item} value={item}>{formatLabel(item)}</option>)}</select>; }
function HistoryItem({ item, onView }) { return <article className="surface-card grid gap-3 p-4 sm:p-5 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-center"><div className="min-w-0"><h2 className="break-words font-display text-base font-semibold tracking-[-0.02em] text-ink">{item.subject || "Consultation"}</h2><p className="mt-1 break-words text-sm text-stone-600">{formatPersonName(item.student) || "Student unavailable"}{item.student?.studentId || item.student?.institutionalId ? ` · ${item.student.studentId || item.student.institutionalId}` : ""}</p><p className="mt-2 flex items-start gap-2 text-sm text-stone-600"><CalendarDays size={15} className="mt-0.5 shrink-0 text-maroon-800" />{formatManilaHistorySchedule(item)}</p></div><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Appointment Status</p><div className="mt-1"><StatusBadge appointment status={item.status} allowWrap compact /></div></div><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Attendance Outcome</p><p className="mt-1 break-words text-sm font-semibold text-ink">{item.finalAttendanceOutcome || "Not finalized"}</p><p className="mt-1 text-sm text-stone-600">{item.consultationMode}</p></div><button type="button" onClick={onView} className="btn-primary"><Eye size={16} /> View Details</button></article>; }
function DetailState({ title, onClose }) {
  return <Modal title="Consultation record" onClose={onClose} actions={<button type="button" className="btn-secondary" onClick={onClose}>Close</button>}><p className="break-words text-sm text-stone-700" role="status">{title}</p></Modal>;
}
