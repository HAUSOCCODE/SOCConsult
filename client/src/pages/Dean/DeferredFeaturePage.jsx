import { Link } from "react-router-dom";

export default function DeferredFeaturePage({ title, personal = false, dashboard, dashboardLabel }) {
  return (
    <section className="surface-card p-4 sm:p-6">
      <h2 className="section-title text-xl">{title}</h2>
      <p className="mt-3 text-sm text-stone-600">
        This feature is scheduled for a later development task.
      </p>
      <Link
        className="btn-secondary mt-5 inline-flex"
        to={dashboard || (personal ? "/dean/faculty/dashboard" : "/dean/dashboard")}
      >
        Back to {dashboardLabel || (personal ? "My Faculty Workspace" : "Dean Management")}
      </Link>
    </section>
  );
}
