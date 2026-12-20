import { formatManilaDisplay } from "../../utils/formatDateTime";
import ResponsiveTable from "../../components/ResponsiveTable";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import Pagination from "../../components/Pagination";
import { Loading } from "../../components/UI";
import useAddressFilters, { dateFromAddress, pageFromAddress, pageInAddress } from "../../hooks/useAddressFilters";
import { actionOptions, actionTitle, auditDetails, recordTypeLabels } from "../../utils/auditDetails";

const roleLabels = { dean: "Dean", student: "Student", faculty: "Faculty", system: "SOCConsult system" };
export default function ManagementAuditFeed() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({
    startDate: dateFromAddress(params, "recordsFrom"), endDate: dateFromAddress(params, "recordsTo"),
    action: params.get("action") || "", actorRole: params.get("actor") || "", targetId: params.get("target") || "",
  });
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useState(pageFromAddress(params, "records"));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    setLoading(true); setError("");
    const query = new URLSearchParams({ page, limit: 20 });
    Object.entries(filters).forEach(([key, value]) => { if (value) query.set(key, value); });
    api("/dean/audit-logs?" + query).then(result => { if (current) setData(result); })
      .catch(() => { if (current) { setData(null); setError("Unable to load audit records. Check the filters and try again."); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [filters, page, retry]);
  useAddressFilters({ recordsFrom: filters.startDate, recordsTo: filters.endDate, action: filters.action, actor: filters.actorRole,
    target: filters.targetId, records: pageInAddress(page) });
  const field = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  return <section className="surface-card space-y-4 p-4 sm:p-5" aria-label="Management audit records">
    <h2 className="section-title">Management Audit Records</h2>
    <p className="text-sm text-stone-600">Account, authentication, consultation and report events. Defaults to the past year; each date range may span at most 366 days.</p>
    <form aria-describedby={error ? "audit-feed-filter-error" : undefined} className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...draft, targetId: draft.targetId.trim() }); }}>
      <label className="text-sm font-semibold text-ink">From<input className="field mt-1.5 block h-11 py-2" type="date" value={draft.startDate} onChange={e => field("startDate", e.target.value)} /></label>
      <label className="text-sm font-semibold text-ink">Through<input className="field mt-1.5 block h-11 py-2" type="date" value={draft.endDate} onChange={e => field("endDate", e.target.value)} /></label>
      <label className="min-w-0 max-w-full text-sm font-semibold text-ink">Action<select className="field mt-1.5 block h-11 max-w-full py-2 sm:w-64" value={draft.action} onChange={e => field("action", e.target.value)}><option value="">All actions</option>
        {draft.action && !actionOptions.some(action => action.value === draft.action) && <option value={draft.action}>Selected action</option>}
        {actionOptions.map(action => <option key={action.value} value={action.value}>{action.label}</option>)}</select></label>
      <label className="text-sm font-semibold text-ink">Done by<select className="field mt-1.5 block h-11 py-2" value={draft.actorRole} onChange={e => field("actorRole", e.target.value)}><option value="">All roles</option>{Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label>
      <label className="text-sm font-semibold text-ink">Record reference<input className="field mt-1.5 block h-11 py-2" maxLength={24} value={draft.targetId} onChange={e => field("targetId", e.target.value)} /></label>
      <button className="btn-primary" type="submit">Apply filters</button>
    </form>
    {loading ? <Loading message="Loading audit records…" /> : error ? <p id="audit-feed-filter-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" className="inline-flex min-h-11 min-w-11 items-center font-semibold underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p> : <>
      <ResponsiveTable label="Management audit records" className="overflow-x-auto rounded-md border border-line"><table className="w-full text-left text-sm"><thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.1em] text-stone-600"><tr>{["Date and time", "Done by", "Action", "Record", "Details"].map(label => <th scope="col" className="px-3 py-2.5" key={label}>{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-line align-top text-stone-700">{data?.logs.map(log => <tr key={log.id}><td className="px-3 py-2.5">{formatManilaDisplay(log.createdAt, undefined, "timestamp")}</td><td className="px-3 py-2.5">{roleLabels[log.actor.role] || "SOCConsult system"}<Reference id={log.actor.id} /></td><td className="px-3 py-2.5 font-medium text-ink">{actionTitle(log)}</td><td className="px-3 py-2.5">{log.relatedRecord ? recordTypeLabels[log.relatedRecord.type] || "Record" : "Not recorded"}<Reference id={log.relatedRecord?.id} /></td><td className="min-w-[14rem] px-3 py-2.5"><Details log={log} /></td></tr>)}</tbody></table></ResponsiveTable>
      {!data?.logs.length && <p role="status" className="rounded-md border border-dashed border-stone-300 bg-cream/60 px-4 py-4 text-center text-sm text-stone-500">{Object.values(filters).some(Boolean) ? "No audit records match these filters." : "No audit records in the default date range."}</p>}
      {data?.pagination.total > 0 && <Pagination card currentPage={page} totalItems={data.pagination.total} itemsPerPage={data.pagination.limit || 20} itemLabel="audit records" onPageChange={setPage} />}
    </>}
  </section>;
}

function Reference({ id }) {
  return id ? <span className="mt-0.5 block break-all text-xs text-stone-500">Ref. {id}</span> : null;
}

function Details({ log }) {
  const rows = auditDetails(log);
  if (!rows.length) return <span className="text-stone-500">No other details</span>;
  return <dl className="space-y-1">{rows.map(([label, value]) => <div key={label} className="flex flex-wrap gap-x-1.5"><dt className="text-stone-500">{label}:</dt><dd className="min-w-0 break-words text-ink">{value}</dd></div>)}</dl>;
}
