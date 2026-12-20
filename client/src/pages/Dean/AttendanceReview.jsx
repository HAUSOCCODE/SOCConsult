import ResponsiveTable from "../../components/ResponsiveTable";
import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import { formatManilaDate, formatManilaDateTime } from "../../utils/formatDateTime";
import Pagination from "../../components/Pagination";
import { ErrorState, Loading } from "../../components/UI";
import AttendanceReviewDetails from "../../components/attendance/AttendanceReviewDetails";
import ResolvedReviews from "../../components/attendance/ResolvedReviews";
import { moveBetweenTabs } from "../../utils/tabKeys";

export const reviewTriggers = {
  responses_conflict: "Responses differ",
  student_response_missing: "Student response missing",
  faculty_response_missing: "Faculty response missing",
  both_responses_missing: "Both responses missing",
  initiator_report_disputed: "Initiator report disputed",
};

function ParticipantFilter({ role, value, onChange }) {
  const [search, setSearch] = useState(""), [data, setData] = useState(null), [error, setError] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError(false);
    const timer = setTimeout(() => api(`/dean/attendance-review/filter-options?${new URLSearchParams({ role, search, limit: "20" })}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); }).catch(() => { if (!controller.signal.aborted) setError(true); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [role, search, retry]);
  const label = role === "student" ? "Student" : "Faculty";
  return <fieldset className="min-w-0 space-y-2 text-sm"><legend className="font-semibold text-ink">{label}</legend>
    <input className="field" aria-label={`Find ${label}`} maxLength={100} value={search} placeholder="Find by name" onChange={event => setSearch(event.target.value)} />
    <select aria-describedby={error ? `review-${role}-options-error` : undefined} className="field" aria-label={label} value={value || ""} onChange={event => onChange(event.target.value)}>
      <option value="">All {label.toLowerCase()}</option>{value && !data?.options.some(option => option.userId === value) && <option value={value}>Selected {label.toLowerCase()}</option>}{data?.options.map(option => <option key={option.userId} value={option.userId}>{option.name}</option>)}
    </select>
    {error ? <p id={`review-${role}-options-error`} role="alert" className="text-xs text-red-700">Options unavailable. <button type="button" className="inline-flex min-h-11 min-w-11 items-center font-semibold underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p> : !data ? <p role="status" className="text-xs text-stone-500">Loading options…</p> : data.hasMore ? <p className="text-xs text-stone-500">Refine the name search for more options.</p> : null}
  </fieldset>;
}

export default function AttendanceReview() {
  const { reviewId } = useParams(), navigate = useNavigate();
  const [params, setParams] = useSearchParams(), query = params.toString(), resolved = params.get("tab") === "resolved";
  const [search, setSearch] = useState(""), [term, setTerm] = useState("");
  const [dates, setDates] = useState({ start: params.get("start") || "", end: params.get("end") || "" }), [dateError, setDateError] = useState("");
  const [data, setData] = useState(null), [error, setError] = useState(""), [retry, setRetry] = useState(0), [details, setDetails] = useState(null);
  useEffect(() => { if (reviewId) setDetails(reviewId); }, [reviewId]);
  useEffect(() => { const timer = setTimeout(() => setTerm(search.trim().toLocaleLowerCase()), 300); return () => clearTimeout(timer); }, [search]);
  useEffect(() => { setDates({ start: params.get("start") || "", end: params.get("end") || "" }); }, [query]);
  useEffect(() => {
    if (resolved) return undefined;
    const controller = new AbortController(); setData(null); setError("");
    api(`/dean/attendance-review${query ? `?${query}` : ""}`, { signal: controller.signal }).then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(err.status === 400 ? "Invalid filters. Check the review dates and filter values." : "Unable to load attendance reviews."); });
    return () => controller.abort();
  }, [query, retry]);
  const update = changes => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    next.set("page", "1"); setParams(next);
  };
  const changeDate = (key, value) => {
    const next = { ...dates, [key]: value }; setDates(next);
    if (!next.start && !next.end) { setDateError(""); update({ start: "", end: "" }); return; }
    if (!next.start || !next.end) { setDateError("Choose both start and end dates."); if (params.has("start") || params.has("end")) update({ start: "", end: "" }); return; }
    const days = (Date.parse(`${next.end}T00:00:00Z`) - Date.parse(`${next.start}T00:00:00Z`)) / 86400000;
    if (!Number.isFinite(days) || days < 0 || days > 365) { setDateError("Choose a date range of up to 366 days, with the start before the end."); return; }
    setDateError(""); update(next);
  };
  const advanced = ["start", "studentId", "facultyId", "reviewReason", "sort"].filter(key => params.has(key)).length;
  const page = data?.pagination.page || 1;
  const rows = (data?.reviews || []).filter(row => !term || [row.studentName, row.facultyName, row.subject, reviewTriggers[row.reviewReason]].some(value => String(value || "").toLocaleLowerCase().includes(term)));
  const paginate = next => { const updated = new URLSearchParams(params); updated.set("page", String(next)); setParams(updated); };
  const review = row => <button type="button" className="btn-action-sm whitespace-nowrap" aria-label={`Review ${row.subject || "consultation"} for ${row.studentName || "student"}`} onClick={() => setDetails(row.recordId)}>Review</button>;
  return <div className="w-full min-w-0 space-y-5 pb-16">
    <header className="min-w-0"><p className="eyebrow">Dean · Attendance</p><h1 className="page-title mt-2">Attendance Review</h1><p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">{resolved ? "Decisions already recorded by the Dean." : "Unresolved attendance records."} Times are shown in Asia/Manila.</p></header>
    <div role="tablist" aria-label="Attendance review groups" className="flex border-b border-line" onKeyDown={moveBetweenTabs}>{[["Unresolved", false], ["Resolved", true]].map(([label, value]) => <button key={label} type="button" role="tab" aria-selected={resolved === value} tabIndex={resolved === value ? 0 : -1} onClick={() => { if (resolved !== value) setParams(value ? { tab: "resolved" } : {}); }} className={`min-h-11 border-b-2 px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-maroon-700 ${resolved === value ? "border-maroon-800 text-maroon-800" : "border-transparent text-stone-500 hover:text-maroon-800"}`}>{label}</button>)}</div>
    {resolved ? <ResolvedReviews onOpen={setDetails} /> : <>
    <section aria-label="Attendance review filters" className="surface-card p-4 sm:p-5">
      <label className="block max-w-xl text-sm font-semibold text-ink">Search this page<input type="search" maxLength={150} className="field mt-2" placeholder="Student, faculty, subject, or reason" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <p className="mt-1 text-xs text-stone-500">Searches the current page of reviews. Use More filters to narrow the full queue.</p>
      <details className="mt-4"><summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold text-maroon-800 hover:text-maroon-700">More filters{advanced ? ` · ${advanced} active` : ""}</summary>
        <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
          <fieldset className="min-w-0 space-y-2 text-sm"><legend className="font-semibold text-ink">Review date · Asia/Manila</legend><div className="flex flex-wrap gap-2"><label className="min-w-32 flex-1 text-stone-600">Start<input aria-label="Review start date" type="date" className="field mt-1" value={dates.start} onChange={event => changeDate("start", event.target.value)} /></label><label className="min-w-32 flex-1 text-stone-600">End<input aria-label="Review end date" type="date" className="field mt-1" value={dates.end} onChange={event => changeDate("end", event.target.value)} /></label></div>{dateError && <p role="alert" className="text-xs text-red-700">{dateError}</p>}</fieldset>
          <ParticipantFilter role="student" value={params.get("studentId")} onChange={value => update({ studentId: value })} />
          <ParticipantFilter role="faculty" value={params.get("facultyId")} onChange={value => update({ facultyId: value })} />
          <label className="text-sm font-semibold text-ink">Review reason<select className="field mt-2" value={params.get("reviewReason") || ""} onChange={event => update({ reviewReason: event.target.value })}><option value="">All reasons</option>{Object.entries(reviewTriggers).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="text-sm font-semibold text-ink">Sort<select className="field mt-2" value={params.get("sort") || "newest"} onChange={event => update({ sort: event.target.value })}><option value="newest">Newest reviews first</option><option value="oldest">Oldest reviews first</option></select></label>
        </div>
      </details>
    </section>
    <section aria-label="Attendance reviews" aria-busy={!data && !error}>
      {error ? <ErrorState message={error} onRetry={() => setRetry(n => n + 1)} /> : !data ? <Loading message="Loading attendance reviews…" /> : <>
        {!rows.length ? <p role="status" className="rounded-[10px] border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">{term && data.reviews.length ? "No reviews on this page match your search." : advanced ? "No attendance reviews match these filters." : page > 1 ? "No attendance reviews on this page." : "No unresolved attendance reviews."}</p> : <>
          <div className="space-y-3 min-[1200px]:hidden">{rows.map(row => <article key={row.recordId} className="surface-card p-4 text-sm"><h2 className="break-words font-display font-semibold tracking-[-0.02em] text-ink">{row.subject || "Subject not recorded"}</h2><p className="mt-1 text-stone-700">{row.studentName || "Student unavailable"} · {row.facultyName || "Faculty unavailable"}</p><p className="mt-2 text-stone-600">{reviewTriggers[row.reviewReason] || "Reason unavailable"} · {formatManilaDate(row.reviewStartedAt)}</p><div className="mt-3">{review(row)}</div></article>)}</div>
          <ResponsiveTable label="Attendance reviews" className="hidden overflow-x-auto rounded-[10px] border border-line bg-white min-[1200px]:block"><table className="w-full min-w-[780px] bg-white text-left text-sm"><caption className="sr-only">Unresolved attendance reviews</caption><thead className="border-b border-line bg-cream text-xs uppercase tracking-[0.1em] text-stone-600"><tr>{["Student", "Faculty", "Subject/course", "Review reason", "Review date", "Action"].map(label => <th scope="col" className="px-3 py-2.5 font-semibold" key={label}>{label}</th>)}</tr></thead><tbody>{rows.map(row => <tr className="border-t border-line align-middle text-stone-700 transition-colors hover:bg-cream/70" key={row.recordId}><td className="min-w-[9rem] max-w-[12rem] px-3 py-3 font-medium text-ink">{row.studentName || "Unavailable"}</td><td className="min-w-[9rem] max-w-[12rem] px-3 py-3">{row.facultyName || "Unavailable"}</td><td className="min-w-[12rem] max-w-[20rem] break-words px-3 py-3">{row.subject || "Not recorded"}</td><td className="min-w-[11rem] px-3 py-3">{reviewTriggers[row.reviewReason] || "Unavailable"}</td><td className="whitespace-nowrap px-3 py-3" title={formatManilaDateTime(row.reviewStartedAt)}>{formatManilaDate(row.reviewStartedAt)}</td><td className="px-3 py-3">{review(row)}</td></tr>)}</tbody></table></ResponsiveTable>
        </>}
        {data.pagination.total > 0 && <div className="mt-4"><Pagination card currentPage={page} totalItems={data.pagination.total} itemsPerPage={data.pagination.limit || 20} itemLabel="reviews" onPageChange={paginate} /></div>}
      </>}
    </section>
    </>}
    {details && <AttendanceReviewDetails key={details} recordId={details} onClose={() => { setDetails(null); if (reviewId) navigate("/dean/attendance-review", { replace: true }); }} onChanged={() => setRetry(n => n + 1)} />}
  </div>;
}
