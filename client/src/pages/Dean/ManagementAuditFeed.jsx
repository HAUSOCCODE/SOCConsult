import { formatManilaDisplay } from "../../utils/formatDateTime";
import ResponsiveTable from "../../components/ResponsiveTable";
import { useEffect, useState } from "react";
import { api } from "../../api/apiClient";
const initial = { startDate: "", endDate: "", action: "", actorRole: "", targetId: "" };
export default function ManagementAuditFeed() {
  const [draft, setDraft] = useState(initial);
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1);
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
  const field = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  return <section className="surface-card space-y-4 p-4 sm:p-5" aria-label="Management audit records">
    <h2 className="section-title">Management Audit Records</h2>
    <p className="text-sm text-stone-600">Account, authentication, consultation and report events. Defaults to the past year; each date range may span at most 366 days.</p>
    <form aria-describedby={error ? "audit-feed-filter-error" : undefined} className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...draft }); }}>
      <label className="text-sm font-semibold text-ink">From<input className="field mt-1.5 block h-11 py-2" type="date" value={draft.startDate} onChange={e => field("startDate", e.target.value)} /></label>
      <label className="text-sm font-semibold text-ink">Through<input className="field mt-1.5 block h-11 py-2" type="date" value={draft.endDate} onChange={e => field("endDate", e.target.value)} /></label>
      <label className="text-sm font-semibold text-ink">Action<input className="field mt-1.5 block h-11 py-2" maxLength={100} value={draft.action} placeholder="e.g. accounts_imported" onChange={e => field("action", e.target.value)} /></label>
      <label className="text-sm font-semibold text-ink">Actor role<select className="field mt-1.5 block h-11 py-2" value={draft.actorRole} onChange={e => field("actorRole", e.target.value)}><option value="">All roles</option>{["dean", "student", "faculty", "system"].map(role => <option key={role}>{role}</option>)}</select></label>
      <label className="text-sm font-semibold text-ink">Target reference<input className="field mt-1.5 block h-11 py-2" maxLength={24} value={draft.targetId} onChange={e => field("targetId", e.target.value)} /></label>
      <button className="btn-primary" type="submit">Apply filters</button>
    </form>
    {loading ? <p role="status" className="text-sm text-stone-600">Loading audit records?</p> : error ? <p id="audit-feed-filter-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error} <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p> : <>
      <ResponsiveTable label="Management audit records" className="overflow-x-auto rounded-md border border-line"><table className="w-full text-left text-sm"><thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.1em] text-stone-600"><tr>{["Timestamp", "Actor / role", "Action", "Target", "Details"].map(label => <th scope="col" className="px-3 py-2.5" key={label}>{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-line align-top text-stone-700">{data?.logs.map(log => <tr key={log.id}><td className="px-3 py-2.5">{formatManilaDisplay(log.createdAt, undefined, "timestamp")}</td><td className="px-3 py-2.5">{log.actor.id || log.actor.name}<br />{log.actor.role}</td><td className="px-3 py-2.5 font-medium text-ink">{log.action}</td><td className="px-3 py-2.5">{log.relatedRecord ? log.relatedRecord.type + " " + log.relatedRecord.id : "Not recorded"}</td><td className="px-3 py-2.5"><pre className="whitespace-pre-wrap rounded-md bg-cream/60 p-2 text-xs text-stone-700">{JSON.stringify({ ...log.metadata, ...log.changes }, null, 2)}</pre></td></tr>)}</tbody></table></ResponsiveTable>
      {!data?.logs.length && <p role="status" className="rounded-md border border-dashed border-stone-300 bg-cream/60 px-4 py-4 text-center text-sm text-stone-500">{Object.values(filters).some(Boolean) ? "No audit records match these filters." : "No audit records in the default date range."}</p>}
      <div className="flex flex-wrap items-center justify-center gap-3"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm text-stone-600">Page {page} of {data?.pagination.pages || 1}</span><button className="btn-secondary" disabled={page >= (data?.pagination.pages || 1)} onClick={() => setPage(page + 1)}>Next</button></div>
    </>}
  </section>;
}
