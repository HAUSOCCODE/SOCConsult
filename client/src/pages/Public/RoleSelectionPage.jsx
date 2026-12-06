import {
  ArrowRight,
  GraduationCap,
  UserRoundCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Navbar } from "../../components/public/PublicLayout";
const roles = [
  {
    name: "Student",
    icon: GraduationCap,
    text: "Book consultations, view faculty availability, manage appointments, and track consultation activities.",
    base: "/student",
    button: "Continue as Student",
  },
  {
    name: "Faculty Member",
    icon: UserRoundCheck,
    text: "Manage consultation availability, review appointment requests, and handle consultation records.",
    base: "/faculty",
    button: "Continue as Faculty",
  },
];
export default function GetStartedPage() {
  return (
    <>
      <Navbar />
      <main className="min-h-[calc(100vh-4.25rem)] bg-cream py-12 text-ink sm:py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700">
              Get started
            </p>
            <h1 className="mt-3 font-display text-[clamp(2rem,5vw,3rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
              Choose your role
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-[15px] leading-7 text-stone-600">
              Select the portal that matches your role in the HAU School of
              Computing.
            </p>
          </div>
          <div className="mx-auto mt-10 grid max-w-4xl items-stretch gap-5 sm:mt-12 md:grid-cols-2">
            {roles.map(({ name, icon: Icon, text, base, button }) => (
              <article
                key={name}
                className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-[10px] border border-line bg-white p-6 shadow-[0_1px_2px_rgba(26,7,9,0.04)] transition-[border-color,box-shadow] duration-200 hover:border-maroon-200 hover:shadow-[0_24px_60px_-30px_rgba(26,7,9,0.35)] sm:p-8"
              >
                <span
                  aria-hidden="true"
                  className="pixel-divider absolute inset-x-0 top-0 !h-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                />
                <span className="grid h-12 w-12 place-items-center rounded-md bg-maroon-50 text-maroon-800 transition-colors duration-200 group-hover:bg-maroon-800 group-hover:text-gold-300">
                  <Icon size={24} aria-hidden="true" />
                </span>
                <h2 className="mt-6 font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                  {name}
                </h2>
                <div className="flex-1">
                  <p className="mt-2 text-sm leading-6 text-stone-600">
                    {text}
                  </p>
                </div>
                <div className="mt-8">
                  <Link
                    to={`${base}/login`}
                    className="btn-brand h-auto min-h-11 w-full gap-2 px-4"
                  >
                    {button}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="mt-8 text-center text-xs text-stone-500">
            Your access permissions are securely verified from your account—not
            from this selection.
          </p>
        </div>
      </main>
    </>
  );
}
