const labels = { verifiedCompleted: "Verified completed attendance", studentNoShow: "Finalized: Student No-show",
  facultyNoShow: "Finalized: Faculty No-show", historicalUnverifiedCompleted: "Historical Completed (unverified)", attendanceReview: "Attendance Review" };
export default function AttendanceSummary({ counts }) {
  if (!counts) return null;
  return <section className="surface-card p-4 sm:p-5"><h2 className="section-title">Attendance outcomes</h2>
    {/* Overview stat cards from the landing mockup; "Attendance Review" (needs action) is the gold one. Value is shown above its label. */}
    <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 min-[380px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">{Object.entries(labels).map(([key, label]) => <div key={key} className={`stat-card flex flex-col-reverse justify-end ${key === "attendanceReview" ? "stat-card-gold" : ""}`}><dt className="stat-label">{label}</dt><dd className="stat-value">{counts[key] ?? 0}</dd></div>)}</dl>
    <p className="mt-3 text-xs leading-5 text-stone-500">Completed status means the workflow was finalized. Historical records do not verify attendance.</p>
  </section>;
}
