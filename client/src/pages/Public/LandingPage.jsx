import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  Globe2,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  AnnouncementBar,
  Footer,
  Navbar,
} from "../../components/public/PublicLayout";
import { api } from "../../api/apiClient";

const features = [
  [
    CalendarDays,
    "Easy Consultation Scheduling",
    "Book and manage consultation appointments in a few clear steps.",
  ],
  [
    Clock3,
    "Faculty Availability",
    "View current faculty consultation availability in real time.",
  ],
  [
    CheckCircle2,
    "Appointment Monitoring",
    "Track every request, approval, and schedule update.",
  ],
  [
    LockKeyhole,
    "Secure HAU Access",
    "Institutional account rules protect the university community.",
  ],
  [
    Bell,
    "Timely Notifications",
    "Stay informed about decisions and schedule changes.",
  ],
  [
    FileText,
    "Consultation Records",
    "Maintain accessible academic support and consultation records.",
  ],
];
const benefits = [
  [ShieldCheck, "Secure HAU Access"],
  [Zap, "Real-time Updates"],
  [Globe2, "Accessible Anywhere"],
];
// Decorative sidebar labels for the dashboard mockup (not real navigation).
const mockupNav = [
  "Overview",
  "Appointments",
  "Faculty availability",
  "Consultation records",
  "Notifications",
];
// Static, decorative consultation flow shown in the dark section, faded from
// oldest (dim) to latest (gold).
const consultationFlow = [
  ["request submitted.", "text-white/25"],
  ["faculty approved.", "text-white/40"],
  ["schedule updated.", "text-white/60"],
  ["student notified.", "text-white/85"],
  ["consultation recorded.", "text-gold-300"],
];
// Inner content width used by every landing section (matches the design's
// ~1000px column).
// Keeps small links at least 44px tall on phones (below md) and on any touch
// screen (coarse pointer), without changing the desktop mouse layout.
const touchTarget = "max-md:min-h-11 [@media(pointer:coarse)]:min-h-11";
const sectionInner = "mx-auto w-full max-w-5xl min-w-0 sm:px-6";
const sectionHeadingClass =
  "break-words font-display text-[clamp(2rem,4.6vw,3rem)] font-semibold leading-[1.05] tracking-[-0.04em]";
const socialPages = [
  {
    title: "HAU School of Computing Student Council",
    description:
      "Official student council page of the HAU School of Computing.",
    image: "/images/social/hausoccouncillogo.jpg",
    alt: "HAU School of Computing Student Council logo",
    href: "https://www.facebook.com/haucscsoc",
    instagramHref: "https://www.instagram.com/haucscsoc/",
  },
  {
    title: "HAU School of Computing",
    description:
      "Official Facebook page of the Holy Angel University School of Computing.",
    image: "/images/social/schoolofcomputinglogo.png",
    alt: "HAU School of Computing logo",
    href: "https://www.facebook.com/haucictofficial",
  },
];

export default function LandingPage() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    api("/public/stats")
      .then(setStats)
      .catch(() =>
        setStats({
          activeRequests: 0,
          completedConsultations: 0,
          facultyCount: 0,
          nextAvailableSlot: null,
        }),
      );
  }, []);
  const statItems = [
    [Users, stats?.activeRequests, "Active Requests", "Pending faculty action"],
    [
      CheckCircle2,
      stats?.completedConsultations,
      "Completed",
      "Consultations finished",
    ],
    [
      CalendarDays,
      stats?.facultyCount,
      "Participating Faculty",
      "Available in the system",
    ],
    [ShieldCheck, "Secure", "HAU Access", "Protected institutional workspace"],
  ];
  return (
    <div className="min-w-0 bg-cream text-ink">
      <AnnouncementBar />
      <Navbar />
      <main>
        <section
          id="home"
          className="relative overflow-hidden bg-cream pb-10 pt-14 text-ink sm:pb-12 sm:pt-20 lg:pt-24"
        >
          <div className="container-page text-center">
            <h1 className="mx-auto max-w-4xl break-words font-display text-[clamp(2.4rem,8vw,4.25rem)] font-bold leading-[1.02] tracking-[-0.04em] text-ink">
              Smarter consultations.
              <span className="block text-maroon-800">
                Stronger connections.
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl break-words text-sm font-medium text-stone-500 sm:text-[15px]">
              Faculty–Student Consultation and Appointment Scheduling System
            </p>
            <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-stone-600 sm:text-lg sm:leading-8">
              A centralized platform for consultation schedules, appointments,
              records, and notifications — all in one secure workspace.
            </p>
            <div className="mx-auto mt-8 grid w-full max-w-xs gap-3 min-[420px]:flex min-[420px]:max-w-none min-[420px]:justify-center">
              <Link to="/get-started" className="btn-brand h-11 px-5">
                Get Started <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a href="#about" className="btn-brand-secondary h-11 px-5">
                Learn More
              </a>
            </div>
          </div>

          <div className="relative mt-12 sm:mt-16">
            <div
              aria-hidden="true"
              className="pixel-stripe pointer-events-none absolute inset-x-0 top-12 hidden h-40 sm:block lg:h-[200px]"
            />
            <div className="relative mx-auto w-full max-w-[72rem] px-4 sm:px-10 lg:px-16">
              <LiveOverview stats={stats} />
            </div>
          </div>

          <div className="container-page mt-6 sm:mt-8">
            <div className="mx-auto flex max-w-5xl min-w-0 flex-col items-center gap-3 text-center sm:px-6 lg:flex-row lg:justify-between lg:text-left">
              <p className="min-w-0 break-words text-xs text-stone-500 sm:text-[13px]">
                Built for Holy Angel University · School of Computing
              </p>
              <ul className="flex min-w-0 flex-wrap justify-center gap-x-6 gap-y-2">
                {benefits.map(([Icon, label]) => (
                  <li
                    key={label}
                    className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-ink sm:text-[13px]"
                  >
                    <Icon
                      size={14}
                      aria-hidden="true"
                      className="shrink-0 text-maroon-800"
                    />
                    <span className="break-words">{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Dark section: campus-life intro, consultation flow, live stats */}
        <section
          className="bg-ink py-16 text-white sm:py-20"
          aria-labelledby="campus-heading"
        >
          <div className="container-page">
            <div className={sectionInner}>
              <div className="grid min-w-0 gap-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
                <div className="min-w-0">
                  <SectionHeading
                    eyebrow="Built for campus life"
                    id="campus-heading"
                    tone="dark"
                  >
                    Every consultation,
                    <span className="block text-gold-300">in one place.</span>
                  </SectionHeading>
                  <p className="mt-5 max-w-md text-[15px] leading-7 text-white/75">
                    Requests, approvals, schedules, and records stay together,
                    so students and faculty always know where things stand.
                  </p>
                </div>
                <ol className="min-w-0 space-y-1.5 lg:pt-1 lg:text-right">
                  {consultationFlow.map(([step, tone]) => (
                    <li
                      key={step}
                      className={`break-words font-display text-lg font-semibold tracking-[-0.03em] sm:text-xl ${tone}`}
                    >
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="mt-12 grid min-w-0 grid-cols-1 gap-x-6 gap-y-8 border-t border-white/10 min-[480px]:grid-cols-2 pt-10 sm:mt-14 lg:grid-cols-4">
                {statItems.map(([, value, label, supporting], index) => (
                  <div key={label} className="min-w-0">
                    <p
                      className={`break-words font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] ${index === statItems.length - 1 ? "text-gold-300" : "text-white"}`}
                    >
                      {value ?? "—"}
                    </p>
                    <p className="mt-3 break-words text-sm font-semibold text-white">
                      {label}
                    </p>
                    <p className="mt-0.5 break-words text-sm text-white/60">
                      {supporting}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="bg-cream py-16 sm:py-20"
          aria-labelledby="features-heading"
        >
          <div className="container-page">
            <div className={sectionInner}>
              <SectionHeading id="features-heading">
                One place for every
                <br className="hidden sm:block" /> consultation.{" "}
                <span className="text-maroon-800">Built for HAU.</span>
              </SectionHeading>
              <p className="mt-4 max-w-lg text-[15px] leading-7 text-stone-600">
                Everything students and faculty need to book, track, and follow
                up on academic consultations.
              </p>
              <div className="mt-10 grid min-w-0 grid-cols-1 gap-x-5 gap-y-8 md:grid-cols-3">
                {features.slice(0, 3).map(([Icon, title, text], index) => {
                  const [caption, Illustration] = featureIllustrations[index];
                  return (
                    <article key={title} className="min-w-0">
                      <div
                        aria-hidden="true"
                        className="h-[11.5rem] overflow-hidden rounded-[10px] border border-line bg-white p-4 shadow-[0_1px_2px_rgba(26,7,9,0.04)]"
                      >
                        <div className="flex items-start justify-between gap-3 text-xs">
                          <span className="text-stone-500">{caption}</span>
                          <span className="text-stone-400">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                        </div>
                        <Illustration />
                      </div>
                      <h3 className="mt-4 flex min-w-0 items-center gap-2 break-words text-base font-semibold text-ink">
                        <Icon
                          size={17}
                          aria-hidden="true"
                          className="shrink-0 text-maroon-800"
                        />
                        {title}
                      </h3>
                      <p className="mt-1.5 break-words text-sm leading-6 text-stone-600">
                        {text}
                      </p>
                    </article>
                  );
                })}
              </div>
              <div className="mt-8 grid min-w-0 grid-cols-1 divide-y divide-white/10 overflow-hidden rounded-[10px] bg-ink text-white md:grid-cols-3 md:divide-x md:divide-y-0">
                {features.slice(3).map(([Icon, title, text]) => (
                  <article key={title} className="min-w-0 p-6">
                    <Icon
                      size={19}
                      aria-hidden="true"
                      className="text-gold-300"
                    />
                    <h3 className="mt-4 break-words text-base font-semibold">
                      {title}
                    </h3>
                    <p className="mt-1.5 break-words text-sm leading-6 text-white/65">
                      {text}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          id="about"
          className="bg-maroon-800 text-white"
          aria-labelledby="about-heading"
        >
          <div aria-hidden="true" className="pixel-divider" />
          <div className="container-page py-16 sm:py-20">
            <div
              className={`${sectionInner} grid items-center gap-10 lg:grid-cols-2 lg:gap-14`}
            >
              <div className="min-w-0">
                <SectionHeading
                  eyebrow="About SOCConsult"
                  id="about-heading"
                  tone="dark"
                >
                  Better access to meaningful academic support.
                </SectionHeading>
                <p className="mt-5 max-w-xl text-[15px] leading-7 text-white/85">
                  SOCConsult serves the School of Computing of Holy Angel
                  University by bringing consultation scheduling, faculty
                  availability, appointment monitoring, notifications,
                  consultation records, and follow-up activities into one
                  secure workspace.
                </p>
                <a
                  href="#features"
                  className="btn-brand-secondary mt-7 h-11 border-white px-5 text-maroon-800 hover:border-gold-200 hover:bg-gold-50"
                >
                  Explore features <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
              <figure className="mx-auto w-full min-w-0 max-w-[560px] rounded-[10px] bg-white p-3 shadow-[0_30px_60px_-25px_rgba(26,7,9,0.6)] lg:max-w-none">
                <div className="aspect-[16/10] overflow-hidden rounded-md bg-stone-200">
                  <img
                    src="/images/social/hau-building.jpg"
                    alt="Holy Angel University building"
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="px-1.5 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.14em] text-maroon-800">
                  Holy Angel University · School of Computing
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section
          className="bg-cream py-16 sm:py-20"
          aria-labelledby="social-heading"
        >
          <div className="container-page">
            <div className={sectionInner}>
              <SectionHeading eyebrow="Official school pages" id="social-heading">
                Connect with the School of Computing
              </SectionHeading>
              <p className="mt-3 max-w-2xl text-[15px] leading-7 text-stone-600">
                Stay connected with the official School of Computing and
                Student Council pages.
              </p>
              <div className="mt-8 grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
                {socialPages.map((page, index) => (
                  <SocialCard key={page.href} page={page} dark={index === 1} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          className="bg-gold-300 py-16 text-center text-ink sm:py-20"
          aria-labelledby="cta-heading"
        >
          <div className="container-page">
            <h2
              id="cta-heading"
              className={`${sectionHeadingClass} mx-auto max-w-2xl font-bold`}
            >
              Book your next consultation
              <span className="block">in a few clear steps.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-[15px] leading-7 text-ink/80">
              Faculty–student consultation made organized, accessible, and
              secure.
            </p>
            <div className="mx-auto mt-8 grid w-full max-w-xs gap-3 min-[420px]:flex min-[420px]:max-w-none min-[420px]:justify-center">
              <Link
                to="/get-started"
                className="btn-brand h-11 bg-ink px-5 hover:bg-maroon-900"
              >
                Get Started <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <a
                href="#about"
                className="btn-brand-secondary h-11 border-transparent bg-gold-50 px-5 hover:border-transparent hover:bg-white"
              >
                Learn More
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function LiveOverview({ stats }) {
  const nextSlot = stats
    ? stats.nextAvailableSlot
      ? `${stats.nextAvailableSlot.day} · ${stats.nextAvailableSlot.time}`
      : "No schedule currently published"
    : "Loading current availability...";
  return (
    <aside className="relative mx-auto w-full max-w-5xl min-w-0 overflow-hidden rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.35)]">
      <div
        aria-hidden="true"
        className="flex h-9 items-center gap-3 border-b border-line bg-cream px-4"
      >
        <span className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
          <span className="h-2.5 w-2.5 rounded-full bg-line" />
        </span>
        <span className="truncate text-xs text-stone-500">
          SOCConsult · Dashboard
        </span>
      </div>
      <div className="grid min-w-0 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div
          aria-hidden="true"
          className="hidden space-y-1 border-r border-line p-3 md:block"
        >
          {mockupNav.map((label, index) => (
            <span
              key={label}
              className={`block rounded-md px-3 py-2 text-[13px] ${index === 0 ? "bg-maroon-50 font-semibold text-maroon-800" : "text-stone-600"}`}
            >
              {label}
            </span>
          ))}
        </div>
        <div className="min-w-0 p-4 sm:p-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <h2 className="min-w-0 break-words">
              <span className="block text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                Live
              </span>{" "}
              <span className="mt-0.5 block font-display text-lg font-semibold tracking-[-0.02em] text-ink sm:text-xl">
                Consultation Overview
              </span>
            </h2>
            <Link
              to="/get-started"
              className={`btn-brand min-h-8 gap-1.5 px-3 text-xs ${touchTarget}`}
            >
              <Plus size={14} aria-hidden="true" /> Book consultation
            </Link>
          </div>
          <div className="mt-4 flex min-w-0 flex-col gap-1 rounded-md border border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="text-[13px] text-stone-500">
              Next available consultation
            </p>
            <p className="min-w-0 break-words text-[13px] font-semibold text-ink sm:text-right">
              {nextSlot}
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            <OverviewStat
              value={stats?.activeRequests}
              label="Active Requests"
              tone="maroon"
            />
            <OverviewStat
              value={stats?.completedConsultations}
              label="Completed"
              tone="gold"
            />
            <OverviewStat
              value={stats?.facultyCount}
              label="Participating Faculty"
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
const overviewStatTones = {
  default: { card: "border-line bg-white", value: "text-ink" },
  maroon: { card: "border-line bg-white", value: "text-maroon-800" },
  gold: { card: "border-gold-200 bg-gold-100/60", value: "text-gold-600" },
};
function OverviewStat({ value, label, tone = "default" }) {
  const styles = overviewStatTones[tone] || overviewStatTones.default;
  return (
    <div className={`min-w-0 rounded-md border p-4 ${styles.card}`}>
      <p
        className={`break-words font-display text-2xl font-semibold leading-none tracking-[-0.03em] ${styles.value}`}
      >
        {value ?? "—"}
      </p>
      <p className="mt-2 break-words text-xs text-stone-600">{label}</p>
    </div>
  );
}
function SectionHeading({ eyebrow, id, tone = "light", children }) {
  const dark = tone === "dark";
  return (
    <div className="min-w-0">
      {eyebrow && (
        <p
          className={`text-xs font-semibold uppercase tracking-[0.16em] ${dark ? "text-gold-300" : "text-gold-700"}`}
        >
          {eyebrow}
        </p>
      )}
      <h2
        id={id}
        className={`${eyebrow ? "mt-3" : ""} max-w-4xl ${sectionHeadingClass} ${dark ? "text-white" : "text-ink"}`}
      >
        {children}
      </h2>
    </div>
  );
}

// Decorative, CSS-only illustrations for the first three feature cards.
const featureIllustrations = [
  ["Choose a schedule", ScheduleIllustration],
  ["Faculty availability", AvailabilityIllustration],
  ["Request status", StatusIllustration],
];
function ScheduleIllustration() {
  return (
    <>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {Array.from({ length: 10 }, (_, index) => (
          <span
            key={index}
            className={`h-7 rounded-[4px] ${index === 1 ? "bg-maroon-800" : index === 4 || index === 6 ? "bg-gold-100" : "bg-line/50"}`}
          />
        ))}
      </div>
      <span className="mt-3 inline-flex rounded-[4px] bg-maroon-800 px-2.5 py-1 text-[11px] font-medium text-white">
        Request consultation
      </span>
    </>
  );
}
function AvailabilityIllustration() {
  const rows = [
    ["bg-emerald-700", "w-full", "Available"],
    ["bg-gold-deep", "w-11/12", "In class"],
    ["bg-emerald-700", "w-full", "Available"],
  ];
  return (
    <div className="mt-3 space-y-2">
      {rows.map(([dot, width, label], index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-md border border-line px-3 py-2"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
          <span className="h-1.5 min-w-0 flex-1">
            <span className={`block h-full rounded-full bg-line/70 ${width}`} />
          </span>
          <span className="shrink-0 text-xs text-ink">{label}</span>
        </div>
      ))}
    </div>
  );
}
function StatusIllustration() {
  return (
    <ul className="mt-3 space-y-2.5 text-xs">
      {["Submitted", "Approved by faculty"].map((label) => (
        <li key={label} className="flex items-center gap-2.5 text-ink">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-maroon-800 text-white">
            <Check size={12} strokeWidth={3} />
          </span>
          {label}
        </li>
      ))}
      <li className="flex items-center gap-2.5 text-stone-500">
        <span className="h-5 w-5 shrink-0 rounded-full border border-dashed border-stone-300" />
        Scheduled
      </li>
    </ul>
  );
}

function SocialCard({ page, dark = false }) {
  const linkClass = dark
    ? `btn-brand-secondary min-h-9 gap-1.5 whitespace-nowrap border-white px-3 text-[13px] hover:border-gold-200 hover:bg-gold-50 ${touchTarget}`
    : `btn-brand-secondary min-h-9 gap-1.5 whitespace-nowrap px-3 text-[13px] ${touchTarget}`;
  return (
    <article
      className={`flex min-w-0 flex-col rounded-[10px] p-5 sm:p-6 ${dark ? "bg-ink text-white" : "border border-line bg-white"}`}
    >
      <div className="flex min-w-0 items-start gap-4">
        <div
          className={`grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-white p-1 ring-1 ${dark ? "ring-gold-300" : "ring-gold-200"}`}
        >
          <img
            src={page.image}
            alt={page.alt}
            className="h-full w-full rounded-full object-contain"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3
            className={`break-words text-base font-semibold leading-5 ${dark ? "text-white" : "text-ink"}`}
          >
            {page.title}
          </h3>
          <p
            className={`mt-1.5 break-words text-sm leading-5 ${dark ? "text-white/70" : "text-stone-600"}`}
          >
            {page.description}
          </p>
        </div>
      </div>
      <div className="mt-5 flex min-w-0 flex-wrap gap-2">
        <a
          href={page.href}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
          aria-label={`Visit ${page.title} on Facebook (opens in a new tab)`}
        >
          {page.instagramHref ? "Facebook" : "Visit Facebook Page"}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
        {page.instagramHref && (
          <a
            href={page.instagramHref}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
            aria-label={`Visit ${page.title} on Instagram (opens in a new tab)`}
          >
            Instagram
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}
