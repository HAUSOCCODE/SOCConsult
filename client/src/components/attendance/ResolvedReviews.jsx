import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import { formatManilaDateTime } from "../../utils/formatDateTime";
import Pagination from "../Pagination";
import ResponsiveTable from "../ResponsiveTable";
import { ErrorState, Loading, StatusBadge } from "../UI";

const PER_PAGE = 10;
const OUTCOMES = {
  confirm_completed: "Completed",
  confirm_student_no_show: "Student No-show",
  confirm_faculty_no_show: "Faculty No-show",
};

// The review list has open reviews only. Past decisions are in the activity log, which names
// the consultation; the rest of each row comes from that consultation's own review record.
async function loadDecisions({ page, start, end, signal }) {
  const query = new URLSearchParams({ action: "attendance_review_resolved", page: String(page), limit: String(PER_PAGE),
    ...(start && end && { startDate: start, endDate: end }) });
  const { logs, pagination } = await api(`/dean/audit-logs?${query}`, { signal });
  const rows = await Promise.all(logs.map(async (log) => {
    const recordId = log.relatedRecord?.id;
    const review = recordId && await api(`/dean/attendance-review/${recordId}`, { signal }).then((data) => data.review, () => null);
    return { id: log.id, recordId: review ? recordId : "", decidedAt: log.createdAt,
      outcome: review?.attendance?.finalOutcome || log.changes?.after?.finalOutcome || OUTCOMES[log.metadata?.action],
      subject: review?.subject || "Consultation details unavailable", student: review?.studentName, faculty: review?.facultyName };
  }));
  return { rows, total: pagination.total };
}

export default function ResolvedReviews({ onOpen }) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1), start = params.get("start") || "", end = params.get("end") || "";
  const [dates, setDates] = useState({ start, end }), [dateError, setDateError] = useState("");
  const [data, setData] = useState(null), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    loadDecisions({ page, start, end, signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((err) => { if (!controller.signal.aborted) setError(err.status === 400 ? "Choose a valid date range of up to 366 days." : "Unable to load past decisions."); });
    return () => controller.abort();
  }, [page, start, end, retry]);
  const changeDate = (key, value) => {
    const next = { ...dates, [key]: value }; setDates(next);
    const days = (Date.parse(next.end) - Date.parse(next.start)) / 86400000;
    if (Boolean(next.start) !== Boolean(next.end)) { setDateError("Choose both start and end dates."); return; }
    if (next.start && !(days >= 0 && days <= 365)) { setDateError("Choose a date range of up to 366 days, with the start before the end."); return; }
    setDateError(""); setParams(next.start ? { tab: "resolved", ...next } : { tab: "resolved" });
  };
  const view = (row) => row.recordId && <button type="button" className="btn-action-sm whitespace-nowrap" aria-label={`View decision on ${row.subject} for ${row.student || "student"}`} onClick={() => onOpen(row.recordId)}>View</button>;
  return <>
    <section aria-label="Resolved review filters" className="surface-card p-4 sm:p-5">
      <fieldset className="max-w-xl text-sm"><legend className="font-semibold text-ink">Decision date · Asia/Manila</legend>
        <div className="mt-1 flex flex-wrap gap-2">{[["start", "Start", "Decision start date"], ["end", "End", "Decision end date"]].map(([key, label, name]) => <label key={key} className="min-w-[10rem] flex-1 text-stone-600">{label}<input aria-label={name} aria-describedby={dateError ? "decision-date-error" : undefined} type="date" className="field mt-1" value={dates[key]} onChange={(event) => changeDate(key, event.target.value)} /></label>)}</div>
        {dateError && <p id="decision-date-error" role="alert" className="mt-2 text-xs text-red-700">{dateError}</p>}
      </fieldset>
      <p className="mt-2 text-xs text-stone-500">Without dates, this shows decisions from the last 12 months. Newest first.</p>
    </section>
    <section aria-label="Resolved attendance reviews" aria-busy={!data && !error}>
      {error ? <ErrorState message={error} onRetry={() => setRetry((value) => value + 1)} /> : !data ? <Loading message="Loading past decisions…" /> : <>
        {!data.rows.length ? <p role="status" className="rounded-[10px] border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">{start ? "No decisions were made between these dates." : page > 1 ? "No decisions on this page." : "No attendance reviews have been resolved in the last 12 months."}</p> : <>
          <div className="space-y-3 min-[1200px]:hidden">{data.rows.map((row) => <article key={row.id} className="surface-card p-4 text-sm"><h2 className="break-words font-display font-semibold tracking-[-0.02em] text-ink">{row.subject}</h2><p className="mt-1 break-words text-stone-700">{row.student || "Student unavailable"} · {row.faculty || "Faculty unavailable"}</p><p className="mt-1 text-stone-600">Decided {formatManilaDateTime(row.decidedAt)}</p><p className="mt-2"><StatusBadge status={row.outcome || "Outcome not recorded"} compact allowWrap /></p>{row.recordId && <div className="mt-3">{view(row)}</div>}</article>)}</div>
          <ResponsiveTable label="Resolved attendance reviews" className="hidden overflow-x-auto rounded-[10px] border border-line bg-white min-[1200px]:block"><table className="w-full min-w-[780px] bg-white text-left text-sm"><caption className="sr-only">Resolved attendance reviews</caption><thead className="border-b border-line bg-cream text-xs uppercase tracking-[0.1em] text-stone-600"><tr>{["Student", "Faculty", "Subject/course", "Outcome", "Decided", "Action"].map((label) => <th scope="col" className="px-3 py-2.5 font-semibold" key={label}>{label}</th>)}</tr></thead><tbody>{data.rows.map((row) => <tr className="border-t border-line align-middle text-stone-700 transition-colors hover:bg-cream/70" key={row.id}><td className="min-w-[9rem] max-w-[12rem] px-3 py-3 font-medium text-ink">{row.student || "Unavailable"}</td><td className="min-w-[9rem] max-w-[12rem] px-3 py-3">{row.faculty || "Unavailable"}</td><td className="min-w-[12rem] max-w-[20rem] break-words px-3 py-3">{row.subject}</td><td className="px-3 py-3"><StatusBadge status={row.outcome || "Outcome not recorded"} compact /></td><td className="whitespace-nowrap px-3 py-3">{formatManilaDateTime(row.decidedAt)}</td><td className="px-3 py-3">{view(row) || "—"}</td></tr>)}</tbody></table></ResponsiveTable>
        </>}
        {data.total > 0 && <div className="mt-4"><Pagination card currentPage={page} totalItems={data.total} itemsPerPage={PER_PAGE} itemLabel="decisions" onPageChange={(next) => setParams((current) => { const updated = new URLSearchParams(current); updated.set("page", String(next)); return updated; })} /></div>}
      </>}
    </section>
  </>;
}
