import { Link } from "react-router-dom";
import { Navbar } from "../../components/public/PublicLayout";

export default function NotFoundPage({ dashboard = "/" }) {
  // Inside a portal the page already has its own navigation.
  if (dashboard !== "/") return <NotFoundCard to={dashboard} label="Back to Dashboard" />;
  return (
    <>
      <Navbar />
      <main className="min-h-[calc(100vh-4.25rem)] bg-cream py-12 text-ink sm:py-20">
        <div className="container-page">
          <NotFoundCard to="/" label="Back to Home" />
        </div>
      </main>
    </>
  );
}

function NotFoundCard({ to, label }) {
  return (
    <section className="relative grid min-h-[55vh] min-w-0 place-items-center overflow-hidden rounded-[10px] border border-line bg-white p-4 text-center shadow-[0_1px_2px_rgba(26,7,9,0.04)] sm:p-8">
      <span
        aria-hidden="true"
        className="pixel-divider absolute inset-x-0 top-0"
      />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700">
          404
        </p>
        <h1 className="mt-3 font-display text-[clamp(2rem,5vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
          Page not found
        </h1>
        <p className="mt-3 text-[15px] text-stone-600">
          The requested SOCConsult page does not exist.
        </p>
        <Link to={to} className="btn-brand mt-6 h-11 px-5">
          {label}
        </Link>
      </div>
    </section>
  );
}
