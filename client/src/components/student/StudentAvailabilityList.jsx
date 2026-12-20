import { useEffect, useMemo, useState } from "react";
import { Pencil, Power, Trash2 } from "lucide-react";
import ConfirmDialog from "../ConfirmDialog";
import { EmptyState, StatusBadge } from "../UI";

const formatDateTime = (value) => {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return date.toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
};
const effectiveStatus = (item, now) => new Date(item.endAt).getTime() <= now
  ? "expired"
  : item.status === "expired" ? "expired" : item.isActive ? "active" : "inactive";

export default function StudentAvailabilityList({ availability, busyId, onEdit, onToggle, onDelete }) {
  const [filter, setFilter] = useState("all");
  const [removeTarget, setRemoveTarget] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const visible = useMemo(
    () => availability.filter((item) => filter === "all" || effectiveStatus(item, now) === filter),
    [availability, filter, now],
  );

  return (
    <section className="surface-card p-4 sm:p-6">
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Delete Availability"
        message="Delete this preferred availability period?"
        supportingText="This action cannot be undone."
        confirmLabel="Delete"
        loadingLabel="Deleting..."
        loading={Boolean(removeTarget && busyId === removeTarget._id)}
        onConfirm={async () => { await onDelete(removeTarget); setRemoveTarget(null); }}
        onCancel={() => !busyId && setRemoveTarget(null)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Preferred Periods</h2>
          <p className="mt-1 text-xs text-stone-500">Active and inactive periods remain private to you.</p>
        </div>
        <div className="flex max-w-full flex-wrap rounded-md border border-line bg-cream/60 p-1" aria-label="Availability filter">
          {["all", "active", "inactive", "expired"].map((value) => (
            <button key={value} type="button" onClick={() => setFilter(value)} className={`min-h-8 rounded-[4px] px-2.5 py-1.5 text-xs font-semibold capitalize transition-colors max-md:min-h-11 max-md:min-w-11 ${filter === value ? "bg-maroon-800 text-white" : "text-stone-600 hover:bg-white hover:text-ink"}`}>{value}</button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <div className="mt-5">
          <EmptyState title={availability.length ? `No ${filter} availability periods.` : "No private availability entered."} text="Adding availability is optional and is not required to book a Faculty slot." />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {visible.map((item) => {
            const status = effectiveStatus(item, now);
            const expired = status === "expired";
            return (
            <article key={item._id} className="min-w-0 rounded-md border border-line p-3.5">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-ink">{formatDateTime(item.startAt)}</p>
                  <p className="mt-1 break-words text-xs text-stone-500">Until {formatDateTime(item.endAt)}</p>
                </div>
                <StatusBadge variant="availability" status={status[0].toUpperCase() + status.slice(1)} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {!expired && <><button className="btn-action" type="button" onClick={() => onEdit(item)} disabled={Boolean(busyId)}><Pencil size={14} /> Edit</button>
                <button className="btn-action" type="button" onClick={() => onToggle(item)} disabled={Boolean(busyId)}><Power size={14} /> {item.isActive ? "Deactivate" : "Activate"}</button></>}
                <button className="btn-danger-action" type="button" onClick={() => setRemoveTarget(item)} disabled={Boolean(busyId)}><Trash2 size={14} /> Delete</button>
              </div>
            </article>
          );})}
        </div>
      )}
    </section>
  );
}
