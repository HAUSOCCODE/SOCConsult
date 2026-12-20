import { CalendarDays, Eye, FilterX, MapPin, Monitor } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import useAddressFilters, { dateFromAddress, pageFromAddress, pageInAddress } from "../../hooks/useAddressFilters";
import StudentAppointmentDetailsModal from "../../components/appointments/StudentAppointmentDetailsModal";
import Pagination from "../../components/Pagination";
import { EmptyState, ErrorState, Loading, StatusBadge } from "../../components/UI";
import { formatManilaHistorySchedule } from "../../utils/appointmentSchedule";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import { formatPersonName } from "../../utils/formatPersonName";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";

const HISTORY_STATUSES = ["Completed", "Rejected", "Cancelled", "Expired", "Attendance Review"];
const MODES = ["Online", "Face-to-Face"];
const EMPTY_FILTERS = { from: "", to: "", faculty: "", status: "", mode: "" };
const choice = (params, name, allowed) => allowed.includes(params.get(name)) ? params.get(name) : "";
const filtersFromAddress = (params) => ({
  from: dateFromAddress(params, "from"), to: dateFromAddress(params, "to"),
  faculty: /^[a-f\d]{24}$/i.test(params.get("faculty") || "") ? params.get("faculty") : "",
  status: choice(params, "status", HISTORY_STATUSES), mode: choice(params, "mode", MODES),
});

export default function StudentConsultationHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedAppointment = searchParams.get("appointment");
  const hasLink = /^[a-f\d]{24}$/i.test(linkedAppointment || "");
  const [filters, setFilters] = useState(() => filtersFromAddress(searchParams));
  const [page, setPage] = useState(() => pageFromAddress(searchParams));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [selected, setSelected] = useState(null);
  const [retry, setRetry] = useState(0);
  const requestSequence = useRef(0);
  useAddressFilters({ ...filters, page: pageInAddress(page) });
  const forgetLink = () => setSearchParams(current => [...current].filter(([name]) => name !== "appointment"), { replace: true });
  const dateError = filters.from && filters.to && filters.from > filters.to
    ? "From date must be on or before To date."
    : "";

  useEffect(() => {
    if (dateError) return undefined;
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    if (hasLink) query.set("appointment", linkedAppointment);
    Object.entries(filters).forEach(([key, value]) => value && query.set(key, value));
    setError("");
    setLoading(true);
    api(`/appointments/student-history?${query}`, { signal: controller.signal })
      .then(response => {
        if (sequence === requestSequence.current) {
          setData(response);
          setLoading(false);
        }
      })
      .catch(requestError => {
        if (requestError.name !== "AbortError" && sequence === requestSequence.current) {
          setErrorRetryable(isRecoverableStudentError(requestError));
          setError(safeStudentError(requestError, "We couldn't load your consultation history. Please try again."));
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [dateError, filters, linkedAppointment, page, retry]);
  useEffect(() => {
    if (linkedAppointment && data?.consultations?.length === 1) setSelected(data.consultations[0]);
  }, [data, linkedAppointment]);
  const closeDetails = () => {
    setSelected(null);
    if (searchParams.has("appointment")) forgetLink();
  };

  const updateFilter = (name, value) => {
    setFilters(current => ({ ...current, [name]: value }));
    setPage(1);
    // Filters search the whole history, so leave the linked consultation.
    if (linkedAppointment) forgetLink();
  };
  const clearFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };
  const consultations = Array.isArray(data?.consultations) ? data.consultations : [];
  const providers = useMemo(() => Array.isArray(data?.providers) ? [...data.providers].sort((a, b) =>
    formatPersonName(a).localeCompare(formatPersonName(b))) : [], [data?.providers]);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="w-full min-w-0 space-y-5 pb-16 md:pb-0">
      <header className="min-w-0">
        <p className="eyebrow">Consultation Records</p>
        <h1 className="page-title mt-2">Consultation History</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-[15px]">Review your completed and closed consultation records. History is read-only.</p>
      </header>

      <section className="surface-card p-4 sm:p-5" aria-labelledby="history-filters-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-filters-title" className="section-title">Filter history</h2>
          <button type="button" onClick={clearFilters} disabled={!filtered} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-50"><FilterX size={16} /> Clear filters</button>
        </div>
        <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Filter label="From (appointment date)"><input type="date" value={filters.from} onChange={event => updateFilter("from", event.target.value)} className="field" /></Filter>
          <Filter label="To (appointment date)"><input type="date" value={filters.to} onChange={event => updateFilter("to", event.target.value)} className="field" /></Filter>
          <Filter label="Faculty / Provider"><select value={filters.faculty} onChange={event => updateFilter("faculty", event.target.value)} className="field"><option value="">All providers</option>{providers.map(provider => <option key={provider._id} value={provider._id}>{formatPersonName(provider) || "Consultation Provider"}</option>)}</select></Filter>
          <Filter label="Status"><select value={filters.status} onChange={event => updateFilter("status", event.target.value)} className="field"><option value="">All statuses</option>{HISTORY_STATUSES.map(status => <option key={status} value={status}>{getAppointmentStatusLabel(status)}</option>)}</select></Filter>
          <Filter label="Consultation mode"><select value={filters.mode} onChange={event => updateFilter("mode", event.target.value)} className="field"><option value="">All modes</option>{MODES.map(mode => <option key={mode}>{mode}</option>)}</select></Filter>
        </div>
        <p className="mt-3 text-sm text-stone-600">Date filters use recorded appointment schedules. Requests without an assigned schedule appear when date filters are cleared.</p>
        {dateError && <p className="mt-3 text-sm font-semibold text-red-700" role="alert">{dateError}</p>}
      </section>

      {dateError ? <p role="status" className="rounded-md border border-gold-200 bg-gold-50 p-4 text-sm text-gold-700">Correct the date range to view consultation history.</p> : loading ? <Loading /> : error ? <ErrorState message={error} onRetry={() => setRetry(value => value + 1)} retryable={errorRetryable} /> : (
        <section aria-live="polite">
          {consultations.length === 0 && hasLink ? <EmptyState title="This consultation isn't in your history yet." text="It may still be open or waiting for an update. You can find it in Consultations / Requests."
            action={<div className="flex flex-col items-center gap-3 sm:flex-row"><Link to={`/student/consultations?appointment=${linkedAppointment}`} className="btn-primary">Open in Consultations</Link><button type="button" className="btn-secondary" onClick={forgetLink}>Show all history</button></div>} />
            : consultations.length === 0 ? <EmptyState title={filtered ? "No historical consultations match the selected filters." : "No consultation history yet."} /> : <HistoryResults consultations={consultations} onView={setSelected} />}
          {data?.pagination?.total > 0 && <div className="mt-4 overflow-hidden rounded-[10px] border border-line"><Pagination currentPage={data.pagination.page} totalItems={data.pagination.total} itemsPerPage={data.pagination.pageSize} itemLabel="consultation records" onPageChange={setPage} /></div>}
        </section>
      )}
      {selected && <StudentAppointmentDetailsModal appointment={selected} readOnly historyMode onClose={closeDetails} />}
    </div>
  );
}

function Filter({ label, children }) {
  return <label className="min-w-0 text-sm font-semibold text-ink"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

function HistoryResults({ consultations, onView }) {
  return <>
    <div className="surface-card hidden overflow-hidden md:block">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.12em] text-stone-600"><tr><th className="w-[16%] px-3 py-3 xl:px-4">Date & Time</th><th className="w-[20%] px-3 py-3 xl:px-4">Subject or Course</th><th className="w-[18%] px-3 py-3 xl:px-4">Faculty / Provider</th><th className="w-[14%] px-3 py-3 xl:px-4">Mode</th><th className="w-[16%] px-3 py-3 xl:px-4">Status</th><th className="w-[16%] px-3 py-3 xl:px-4">Action</th></tr></thead>
        <tbody className="divide-y divide-line">{consultations.map(consultation => <HistoryTableRow key={consultation._id} consultation={consultation} onView={onView} />)}</tbody>
      </table>
    </div>
    <div className="grid min-w-0 gap-3 md:hidden">{consultations.map(consultation => <HistoryCard key={consultation._id} consultation={consultation} onView={onView} />)}</div>
  </>;
}

function schedule(consultation) { return formatManilaHistorySchedule(consultation); }
function provider(consultation) { return formatPersonName(consultation.faculty) || "Consultation Provider"; }
function HistoryTableRow({ consultation, onView }) {
  const ModeIcon = consultation.consultationMode === "Face-to-Face" ? MapPin : Monitor;
  return <tr className="align-middle transition-colors hover:bg-cream/70"><td className="break-words px-3 py-3 xl:px-4 text-stone-600">{schedule(consultation)}</td><td className="break-words px-3 py-3 xl:px-4 font-semibold text-ink">{consultation.subject || "Consultation"}</td><td className="break-words px-3 py-3 xl:px-4 text-stone-700">{provider(consultation)}</td><td className="px-3 py-3 xl:px-4 text-stone-700"><span className="flex min-w-0 items-center gap-2"><ModeIcon size={15} className="shrink-0 text-maroon-800" /><span className="break-words">{consultation.consultationMode || "Not provided"}</span></span></td><td className="px-3 py-3 xl:px-4"><StatusBadge appointment status={consultation.status} compact allowWrap /></td><td className="px-3 py-3 xl:px-4"><button type="button" onClick={() => onView(consultation)} className="btn-action-sm gap-1.5"><Eye size={15} /> Details</button></td></tr>;
}
function HistoryCard({ consultation, onView }) {
  return <article className="surface-card p-4"><div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h2 className="break-words font-display text-base font-semibold tracking-[-0.02em] text-ink">{consultation.subject || "Consultation"}</h2><p className="mt-1 break-words text-sm text-stone-600">{provider(consultation)}</p></div><StatusBadge appointment status={consultation.status} compact allowWrap /></div><p className="mt-3 flex items-start gap-2 break-words text-sm text-stone-600"><CalendarDays size={15} className="mt-0.5 shrink-0 text-maroon-800" />{schedule(consultation)}</p><p className="mt-2 text-sm text-stone-600">{consultation.consultationMode || "Mode not provided"}</p><button type="button" onClick={() => onView(consultation)} className="btn-primary mt-4 w-full"><Eye size={16} /> View Details</button></article>;
}
