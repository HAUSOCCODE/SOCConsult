import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import { Loading, ErrorState, EmptyState, StaleNotice, StatusBadge } from "../../components/UI";
import NeedsResponse from "../../components/dashboard/NeedsResponse";
import { useAuth } from "../../context/AuthContext";
import { formatPersonName } from "../../utils/formatPersonName";
import { formatManilaDateTime } from "../../utils/formatDateTime";

export default function FacultyDashboard({ routeBase = "/faculty", consultationsPath = `${routeBase}/consultations` }) {
  const { user } = useAuth();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const identity = `${user?.id || user?._id || ""}:${routeBase}`;
  useEffect(() => {
    let active = true;
    let sequence = 0;
    let controller;
    const load = () => {
      const request = ++sequence;
      controller?.abort();
      controller = new AbortController();
      api("/dashboard/faculty", { signal: controller.signal, cache: "no-store" })
        .then(data => { if (active && request === sequence) { setResult({ identity, data }); setError(false); } })
        .catch(() => { if (active && request === sequence) setError(true); });
    };
    load();
    const interval = setInterval(load, 30000);
    window.addEventListener("notifications:updated", load);
    return () => { active = false; controller?.abort(); clearInterval(interval); window.removeEventListener("notifications:updated", load); };
  }, [identity, retry]);
  // Automatic refreshes keep the last dashboard on screen instead of replacing the page.
  const loaded = result?.identity === identity;
  if (error && !loaded) return <div className="min-w-0 space-y-5"><header><p className="eyebrow">Faculty</p><h1 className="page-title mt-2">Dashboard</h1></header>
    <ErrorState message="Unable to load the dashboard. Please try again." onRetry={() => { setError(false); setRetry(value => value + 1); }} /></div>;
  if (!loaded) return <Loading message="Loading your dashboard..." />;
  const data = result.data;
  const notificationsPath = routeBase === "/dean/faculty" ? "/dean/notifications?workspace=faculty" : "/faculty/notifications";
  const rows = (items, empty) => items.length ? <ul className="space-y-3">{items.map(item => {
    const inProgress = item.status === "Confirmed" && new Date(item.startAt) <= new Date(data.asOf) && new Date(data.asOf) < new Date(item.endAt);
    return <li key={item._id}><Link to={`${consultationsPath}?appointment=${item._id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-cream/60 p-4 transition-colors hover:border-maroon-200 hover:bg-cream focus-visible:ring-2 focus-visible:ring-maroon-200">
      <div className="min-w-0 break-words"><p className="font-semibold text-ink">{item.subject}</p><p className="text-sm text-stone-600">{item.studentName || "Student unavailable"}</p><p className="text-sm text-stone-500">{item.startAt ? formatManilaDateTime(item.startAt) : "Not yet scheduled"}</p>{inProgress && <p className="text-sm font-semibold text-maroon-800">In progress</p>}</div>
      <StatusBadge status={item.status} compact allowWrap />
    </Link></li>;
  })}</ul> : <EmptyState title={empty} text="Your consultations and requests will appear here." />;
  return <div className="w-full min-w-0 space-y-5 sm:space-y-6">
    {error && <StaleNotice />}
    {/* Ink summary strip, like the landing's dark section; the counts sit inside it. */}
    <section className="ink-panel px-5 py-7 sm:px-8 sm:py-9">
      <p className="eyebrow !text-gold-300">Welcome back</p><h1 className="mt-3 break-words font-display text-[clamp(1.75rem,4.5vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-white">Hello, {formatPersonName(user)}</h1>
      <p className="mt-3 text-sm leading-6 text-white/75 sm:text-[15px]">Your personal consultation dashboard.</p>
      <nav aria-label="Dashboard shortcuts" className="mt-5 flex flex-wrap gap-3"><Link className="btn-secondary border-white bg-white hover:border-gold-200 hover:bg-gold-50" to={`${routeBase}/availability`}>Availability &amp; Calendar</Link><Link className="btn-secondary border-white/25 bg-transparent text-white hover:border-gold-300 hover:text-gold-300" to={`${consultationsPath}?tab=incoming`}>Consultation Requests</Link></nav>
    <div role="group" aria-label="Consultation counts" className="mt-8 grid gap-x-6 gap-y-3 border-t border-white/10 pt-6 sm:grid-cols-3">{[
      ["Pending requests", data.pendingCount, `${consultationsPath}?tab=incoming`],
      ["Upcoming Confirmed consultations", data.upcomingCount, `${consultationsPath}?tab=upcoming`],
      ["Attendance responses required", data.attendanceRequiredCount, `${consultationsPath}?tab=attendance`],
    ].map(([label, count, to]) => <Link key={label} to={to} className="-mx-2 flex min-h-11 min-w-0 flex-col rounded-md px-2 py-2 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300"><strong className={`block font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] ${label === "Pending requests" ? "text-gold-300" : "text-white"}`}>{count}</strong><span className="mt-3 text-sm font-semibold text-white/80">{label}</span></Link>)}</div>
    </section>
    <NeedsResponse role="faculty" dashboard={data} consultationsPath={consultationsPath} />
    <section className="surface-card p-4 sm:p-6"><h2 className="section-title mb-4">Next Confirmed consultation</h2>{rows(data.nextConsultation ? [data.nextConsultation] : [], "No upcoming Confirmed consultation")}<Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700" to={consultationsPath}>View consultations</Link></section>
    <section className="surface-card p-4 sm:p-6"><h2 className="section-title mb-4">Today’s consultations ({data.todayTotal})</h2><p className="mb-4 text-sm text-stone-500">Asia/Manila · Scheduled to start today</p>{rows(data.todayConsultations, "No consultations today")}{data.todayTotal > data.todayConsultations.length && <p className="mt-3 text-sm text-stone-600">Showing {data.todayConsultations.length} of {data.todayTotal}. View consultations for more.</p>}</section>
    <section className="surface-card p-4 sm:p-6"><h2 className="section-title mb-4">Recent Pending requests</h2>{rows(data.recentRequests, "No Pending requests")}</section>
    <section className="surface-card p-4 sm:p-6"><h2 className="section-title mb-4">Recent personal notifications</h2>{data.recentNotifications.length ? <ul className="space-y-3">{data.recentNotifications.map(notice => <li key={notice._id} className="rounded-md border border-line px-4 pb-4 pt-2"><Link className="inline-flex min-h-11 items-center font-semibold text-maroon-800 underline hover:text-maroon-700" to={notice.actionUrl}>{notice.title}</Link>{!notice.isRead && <span className="ml-2 inline-block align-middle"><StatusBadge status="Unread" compact /></span>}<p className="break-words text-sm text-stone-600">{notice.message}</p><p className="text-xs text-stone-500">{formatManilaDateTime(notice.createdAt)}</p></li>)}</ul> : <EmptyState title="No personal notifications" text="Consultation updates will appear here." />}<Link className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700" to={notificationsPath}>View notifications</Link></section>
    <p className="text-xs text-stone-500">Updated {formatManilaDateTime(data.asOf)} · Asia/Manila</p>
  </div>;
}
