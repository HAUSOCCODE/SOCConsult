import { formatDateOnly } from "../../utils/formatDateTime";
import { formatManilaDisplay } from "../../utils/formatDateTime";
import ResponsiveTable from "../../components/ResponsiveTable";
import AttendanceSummary from "../../components/appointments/AttendanceSummary";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import { Loading, ErrorState, StaleNotice, StatusBadge } from "../../components/UI";

const dateLabel = (value) =>
  value
    ? formatManilaDisplay(new Date(value), {
        timeZone: "Asia/Manila",
        dateStyle: "medium",
        timeStyle: "short",
      }, "timestamp")
    : "Not yet scheduled";
export default function DeanDashboard() {
  const [selection, setSelection] = useState(null);
  const [draft, setDraft] = useState({ start: "", end: "" });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [rangeError, setRangeError] = useState("");
  const changeDraft = (key) => (event) => {
    setRangeError("");
    setDraft({ ...draft, [key]: event.target.value });
  };
  const applyRange = (event) => {
    event.preventDefault();
    const days = (Date.parse(`${draft.end}T00:00:00Z`) - Date.parse(`${draft.start}T00:00:00Z`)) / 86400000;
    if (!(days >= 0 && days < 366)) {
      setRangeError(days < 0 ? "Choose an end date on or after the start date." : "Choose a range of up to 366 days.");
      return;
    }
    setSelection({ ...draft });
  };
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const query = selection ? `?${new URLSearchParams(selection)}` : "";
    api(`/dashboard/dean${query}`, { signal: controller.signal })
      .then((response) => {
        if (!active) return;
        setData(response);
        if (!selection)
          setDraft({ start: response.range.start, end: response.range.end });
      })
      .catch(() => {
        if (active) setError("Unable to load the dashboard. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [selection, retry]);
  return (
    <div className="min-w-0 space-y-6 pb-16">
      <header className="min-w-0">
        <p className="eyebrow">Dean · Dashboard</p>
        <h1 className="page-title mt-2">
          Dean Management Dashboard
        </h1>
        <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">
          School of Computing account and consultation summaries.
        </p>
      </header>
      <form aria-describedby={rangeError ? "dashboard-range-error" : undefined}
        className="surface-card flex flex-wrap items-end gap-3 p-4 sm:p-5"
        noValidate
        onSubmit={applyRange}
      >
        <label className="text-sm font-semibold text-ink">
          Start date
          <input aria-describedby={rangeError ? "dashboard-range-error" : undefined}
            aria-label="Start date"
            type="date"
            required
            value={draft.start}
            onChange={changeDraft("start")}
            className="field mt-1.5 block h-11 py-2"
          />
        </label>
        <label className="text-sm font-semibold text-ink">
          End date
          <input aria-describedby={rangeError ? "dashboard-range-error" : undefined}
            aria-label="End date"
            type="date"
            required
            min={draft.start}
            value={draft.end}
            onChange={changeDraft("end")}
            className="field mt-1.5 block h-11 py-2"
          />
        </label>
        <button className="btn-primary" disabled={!draft.start || !draft.end}>
          Apply range
        </button>
        {rangeError && <p id="dashboard-range-error" role="alert" className="w-full text-sm font-semibold text-red-700">{rangeError}</p>}
        <p className="w-full text-xs text-stone-500">
          Asia/Manila · Maximum 366 inclusive days. Account totals are current
          totals.
        </p>
      </form>
      {loading && !data ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState
          message={error}
          onRetry={() => setRetry((value) => value + 1)}
        />
      ) : (
        data && (
          <>
            {loading && <p role="status" className="text-sm text-stone-600">Updating…</p>}
            {error && <div className="flex flex-wrap items-center gap-3"><StaleNotice /><button type="button" className="btn-secondary" onClick={() => setRetry((value) => value + 1)}>Try again</button></div>}
            <p role="status" className="sr-only">Dashboard updated for {formatDateOnly(data.range.start)} to {formatDateOnly(data.range.end)}.</p>
            {/* Ink summary strip, like the landing's dark section; "Pending requests" is the gold stat the Dean acts on. */}
            <section aria-label="Consultation statistics" className="ink-panel px-5 py-6 sm:px-8 sm:py-8">
              <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-white sm:text-xl">
                Appointments requested during this period
              </h2>
              <p className="mt-1 text-sm text-white/60">
                {formatDateOnly(data.range.start)} to {formatDateOnly(data.range.end)} · Asia/Manila
              </p>
              <div className="mt-6 grid gap-x-6 gap-y-5 border-t border-white/10 pt-6 sm:grid-cols-3">
                <InkStat
                  label="Total appointments"
                  value={data.consultations.total}
                  to={monitoringPath(data.range)}
                />
                <InkStat
                  label="Pending requests"
                  value={data.consultations.byStatus.pending}
                  to={monitoringPath(data.range, "Pending")}
                  highlight
                />
                <InkStat
                  label="Finalized records (all outcomes)"
                  value={data.consultations.byStatus.completed}
                  to={monitoringPath(data.range, "Completed")}
                />
              </div>
              {data.consultations.total === 0 && (
                <p className="mt-5 text-sm text-white/75">
                  No appointments were requested during this period.
                </p>
              )}
              <p className="mt-5 text-xs text-white/60">
                Statistics reflect the consultation statuses currently recorded
                by SOCConsult.
              </p>
            </section>
            <section aria-label="Current account totals" className="surface-card p-4 sm:p-5">
              <h2 className="section-title">
                Current account totals
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                As of {dateLabel(data.accounts.asOf)} · Asia/Manila
              </p>
              <div className="mt-4 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                <Card
                  label="Active Student accounts"
                  value={data.accounts.activeStudents}
                  to="/dean/users?role=student&status=active"
                />
                <Card
                  label="Active Faculty accounts"
                  value={data.accounts.activeFaculty}
                  to="/dean/users?role=faculty&status=active"
                />
              </div>
            </section>
            <section className="surface-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">
                  Latest completed imports
                </h2>
                <Link
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700"
                  to="/dean/users#csv-import"
                >
                  Import accounts
                </Link>
              </div>
              <p className="mt-1 text-xs text-stone-500">
                Latest {data.limits.recentImports} completed batches across all
                dates.
              </p>
              {data.recentImports.length === 0 ? (
                <p role="status" className="mt-3 rounded-md border border-dashed border-stone-300 bg-cream/60 px-4 py-4 text-center text-sm text-stone-500">
                  No completed imports yet.
                </p>
              ) : (
                <ResponsiveTable label="Recent imports" className="mt-3 overflow-x-auto rounded-md border border-line"><table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.1em] text-stone-600">
                      <tr>
                        <th scope="col" className="px-3 py-2.5">Reference</th>
                        <th scope="col" className="px-3 py-2.5">Completed (Manila)</th>
                        <th scope="col" className="px-3 py-2.5">Successful rows</th>
                        <th scope="col" className="px-3 py-2.5">Failed rows</th>
                        <th scope="col" className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-stone-700">
                      {data.recentImports.map((batch) => (
                        <tr key={batch.importId}>
                          <td className="px-3 py-2.5 break-all font-medium text-ink">{batch.importId}</td>
                          <td className="px-3 py-2.5">
                            {dateLabel(batch.completedAt)}
                          </td>
                          <td className="px-3 py-2.5">{batch.successfulRows}</td>
                          <td className="px-3 py-2.5">{batch.failedRows}</td>
                          <td className="px-3 py-2.5"><StatusBadge status={batch.status === "completed" ? "Completed" : batch.status} compact /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table></ResponsiveTable>
              )}
            </section>
            <section className="surface-card p-4 sm:p-5">
              <h2 className="section-title">
                Recent consultation activity
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Latest {data.limits.recentConsultations} updated records
                requested {formatDateOnly(data.range.start)} to {formatDateOnly(data.range.end)} · Asia/Manila.
              </p>
              {data.recentConsultations.length === 0 ? (
                <p className="mt-3 rounded-md border border-dashed border-stone-300 bg-cream/60 px-4 py-4 text-center text-sm text-stone-500">
                  No consultation activity for this period.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {data.recentConsultations.map((record) => (
                    <li key={record.reference} className="py-3 text-sm">
                      <p className="font-semibold text-ink">
                        {record.subject} · {getAppointmentStatusLabel(record.status)}
                      </p>
                      <p className="mt-1 text-stone-600">
                        {record.studentName || "Student unavailable"} ·{" "}
                        {record.facultyName || "Faculty unavailable"}
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        Scheduled: {dateLabel(record.scheduledAt)} · Updated:{" "}
                        {dateLabel(record.updatedAt)} · Asia/Manila
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <Link
                className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700"
                to="/dean/consultations"
              >
                Consultation Monitoring
              </Link>
            </section>
          </>
        )
      )}
      <nav
        aria-label="Management shortcuts"
        className="surface-card p-4 sm:p-5"
      >
        <h2 className="section-title">Management shortcuts</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {[
            ["User Accounts", "/dean/users"],
            ["Consultation Monitoring", "/dean/consultations"],
            ["Attendance Review", "/dean/attendance-review"],
            ["Reports", "/dean/reports"],
          ].map(([label, path]) => (
            <Link key={path} className="btn-secondary" to={path}>
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
// Overview stat card from the landing mockup (value shown above its label).
function Card({ label, value, to }) {
  return (
    <Link to={to} className="stat-card flex flex-col-reverse justify-end transition-colors hover:border-maroon-200 focus-visible:ring-2 focus-visible:ring-maroon-200">
      <p className="stat-label">{label}</p>
      <p className="stat-value text-[2rem]">{value}</p>
    </Link>
  );
}
// The same records in Consultation Monitoring (it filters by request date too).
const monitoringPath = ({ start, end }, status) =>
  `/dean/consultations?${new URLSearchParams({ ...(status && { status }), start, end })}`;
// Number on the ink summary strip; the highlighted one is gold-300.
function InkStat({ label, value, to, highlight = false }) {
  return (
    <Link to={to} className="-mx-2 flex min-h-11 min-w-0 flex-col-reverse justify-end rounded-md px-2 py-2 transition-colors hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-gold-300">
      <p className="mt-3 flex items-center gap-1 break-words text-sm font-semibold text-white/80">{label}<ChevronRight size={15} aria-hidden="true" className="shrink-0 text-gold-300" /></p>
      <p className={`break-words font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] ${highlight ? "text-gold-300" : "text-white"}`}>{value}</p>
    </Link>
  );
}
