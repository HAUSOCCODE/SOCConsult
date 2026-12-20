import "temporal-polyfill/global";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import themePlugin from "@fullcalendar/react/themes/monarch";
import { CalendarDays, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { api } from "../../api/apiClient";
import useDialogFocus from "../../hooks/useDialogFocus";
import { fetchPhilippineHolidays, yearsForCalendarRange } from "../../services/philippineHolidayService";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";
import { StaleNotice } from "../UI";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import "./consultation-calendar.css";

const TIMEZONE = "Asia/Manila";
const PLUGINS = [themePlugin, dayGridPlugin, timeGridPlugin, listPlugin];
// A month grid is too narrow to read on a phone, so phones open on List. The other views stay one tap away.
const firstView = () => window.matchMedia?.("(max-width: 639px)").matches ? "listMonth" : "dayGridMonth";
// Hooks for consultation-calendar.css; FullCalendar 7 adds these to its own classes.
const CALENDAR_CLASSES = {
  toolbarClass: "soc-calendar-toolbar", toolbarSectionClass: "soc-calendar-toolbar-section",
  toolbarTitleClass: "soc-calendar-toolbar-title", buttonGroupClass: "soc-calendar-button-group",
  buttonClass: "soc-calendar-button", dayHeaderInnerClass: "soc-calendar-day-header",
  eventClass: "soc-calendar-event", eventInnerClass: "soc-calendar-event-inner", listItemEventBeforeClass: "soc-calendar-event-dot",
  moreLinkInnerClass: "soc-calendar-more",
};
const FINAL_STATUSES = new Set(["Completed", "Rejected", "Cancelled", "Expired", "No Show"]);
const calendarStatusLabel = (event) => event.kind !== "availability" && event.status === "Expired"
  ? getAppointmentStatusLabel(event.status)
  // A calendar entry doesn't say who proposed the new time, so it doesn't name who has to answer.
  : (event.displayStatus || event.status)?.replace("awaiting Student response", "waiting for a response");

const dateKey = (value) => String(value || "").slice(0, 10);
const addDays = (key, amount) => {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};
const validInstant = (value) => Number.isFinite(+new Date(value));
const timeLabel = (value) => new Intl.DateTimeFormat("en-PH", { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit" }).format(new Date(value));
const fullDateLabel = (value) => new Intl.DateTimeFormat("en-PH", { timeZone: TIMEZONE, weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date(value));
const holidayDateLabel = (value) => new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(new Date(`${value}T00:00:00Z`));

export function mapSocConsultEvent(event) {
  if (!event || !validInstant(event.start) || !validInstant(event.end) || +new Date(event.end) <= +new Date(event.start)) return null;
  const isAvailability = event.kind === "availability";
  const isProposal = event.scheduleRole === "proposed" || event.status === "Reschedule Proposed";
  const isFinalized = FINAL_STATUSES.has(event.status);
  const className = isAvailability
    ? event.status === "Available" ? "fc-event-availability" : "fc-event-unavailable"
    : isProposal ? "fc-event-proposal" : isFinalized ? "fc-event-finalized" : "fc-event-consultation";
  const participant = event.participantName || event.facultyName || event.student?.name || "Consultation participant";
  return {
    id: `soc-${event.id || event.appointmentId || event.availabilityId}`,
    title: isAvailability ? event.displayStatus || "Consultation availability" : `${calendarStatusLabel(event)}: ${event.topic || event.title || "Consultation"} · ${participant}`,
    start: event.start, end: event.end, className, editable: false,
    extendedProps: { kind: event.kind || "appointment", socconsultEvent: event },
  };
}

export function calendarEventOrder(first, second) {
  const firstHoliday = first.extendedProps?.kind === "holiday";
  const secondHoliday = second.extendedProps?.kind === "holiday";
  if (firstHoliday !== secondHoliday) return firstHoliday ? -1 : 1;
  return String(first.startStr || first.start || "").localeCompare(String(second.startStr || second.start || ""));
}

function renderEventContent(info) {
  const { event, isShort, timeText, view } = info;
  const details = event.extendedProps;
  const sevenDays = ["dayGridMonth", "timeGridWeek"].includes(view.type) ? " is-seven-day" : "";
  if (details.kind === "holiday") return <span className={`soc-calendar-holiday-label${sevenDays}`}><CalendarDays size={12} aria-hidden="true" /><span>{event.title}</span></span>;

  const source = details.socconsultEvent || {};
  const availability = details.kind === "availability";
  const participant = source.participantName || source.facultyName || source.student?.name || "Consultation participant";
  const subject = source.topic || source.title || (availability ? "Consultation availability" : "Consultation");
  const status = calendarStatusLabel(source) || (availability ? "Available" : "Scheduled");
  const card = view.type === "dayGridMonth" ? "is-month-card" : view.type.startsWith("list") ? "is-list-card" : "is-time-card";
  // A short slot has room for one line only; its details are in the pop-up.
  if (isShort && card === "is-time-card") return <span className="soc-calendar-event-card is-time-card is-short-card">
    <span className="soc-calendar-event-title">{timeText} · {availability ? status : subject}</span>
  </span>;
  return <span className={`soc-calendar-event-card ${card}${sevenDays}`}>
    <span className="soc-calendar-event-meta"><span>{timeText}</span><span>{status}</span></span>
    <span className="soc-calendar-event-title">{subject}</span>
    {!availability && <span className="soc-calendar-event-participant">{participant}</span>}
  </span>;
}

export default function ConsultationCalendar({ apiPath = "/faculty/calendar", includeAvailability = false,
  consultationsPath = "/faculty/appointments", title = "Consultation Calendar",
  description = "View your confirmed and rescheduled faculty-student consultations by date.", onEventClick,
  showUpcoming = true, emptyMessage, personalCalendar = false, revision = 0 }) {
  const [range, setRange] = useState(null);
  const [events, setEvents] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [showHolidays, setShowHolidays] = useState(true);
  const [holidayWarning, setHolidayWarning] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorRetryable, setErrorRetryable] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [stale, setStale] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [includeFinalized, setIncludeFinalized] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [selectedHoliday, setSelectedHoliday] = useState(null);
  const requestSequence = useRef(0);
  const loadedQuery = useRef("");
  const holidaySequence = useRef(0);

  const handleDatesSet = useCallback((info) => {
    const next = { start: dateKey(info.startStr), endExclusive: dateKey(info.endStr) };
    setRange((current) => current?.start === next.start && current?.endExclusive === next.endExclusive ? current : next);
  }, []);

  useEffect(() => {
    if (!range) return undefined;
    const controller = new AbortController();
    const sequence = ++requestSequence.current;
    const end = addDays(range.endExclusive, -1);
    const query = `${apiPath}?start=${range.start}&end=${end}${includeAvailability ? "&includeAvailability=true" : ""}${personalCalendar ? `&includeInactive=${includeInactive}&includeFinalized=${includeFinalized}` : ""}`;
    // Refreshing what is already shown happens quietly and keeps the current events.
    const refreshing = loadedQuery.current === query;
    if (!refreshing) { setLoading(true); setError(""); }
    api(query, { signal: controller.signal, cache: "no-store" }).then((data) => {
      if (controller.signal.aborted || sequence !== requestSequence.current) return;
      loadedQuery.current = query; setStale(false);
      setEvents(Array.isArray(data.events) ? data.events : []);
      setUpcoming(Array.isArray(data.upcoming) ? data.upcoming : []);
    }).catch((requestError) => {
      if (requestError.name === "AbortError" || controller.signal.aborted || sequence !== requestSequence.current) return;
      if (refreshing) { setStale(true); return; }
      loadedQuery.current = ""; setStale(false);
      setEvents([]); setUpcoming([]);
      setErrorRetryable(requestError.status === 422 || isRecoverableStudentError(requestError));
      setError(requestError.status === 422 ? "Too many calendar records. Choose a narrower Week or Day view." : safeStudentError(requestError, "We couldn't load the calendar. Please try again."));
    }).finally(() => { if (!controller.signal.aborted && sequence === requestSequence.current) setLoading(false); });
    return () => controller.abort();
  }, [apiPath, includeAvailability, includeFinalized, includeInactive, personalCalendar, range, retryKey, revision]);

  useEffect(() => {
    if (!range || !showHolidays) return undefined;
    const sequence = ++holidaySequence.current;
    setHolidayWarning("");
    Promise.all(yearsForCalendarRange(range.start, range.endExclusive).map(fetchPhilippineHolidays)).then((results) => {
      if (sequence === holidaySequence.current) setHolidays(results.flat());
    }).catch(() => {
      if (sequence !== holidaySequence.current) return;
      setHolidays([]);
      setHolidayWarning("Philippine public holiday information is temporarily unavailable. Consultation schedules are unaffected.");
    });
    return () => { holidaySequence.current += 1; };
  }, [range, showHolidays]);

  useEffect(() => {
    if (!personalCalendar) return undefined;
    const refresh = () => setRetryKey((value) => value + 1);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => { window.removeEventListener("focus", refresh); window.clearInterval(timer); };
  }, [personalCalendar]);

  const calendarEvents = useMemo(() => [
    ...events.map(mapSocConsultEvent).filter(Boolean),
    ...(showHolidays ? holidays : []).map((holiday) => ({ ...holiday, className: "fc-event-holiday" })),
  ], [events, holidays, showHolidays]);

  const openSocConsultEvent = useCallback((event, opener) => {
    if (onEventClick) onEventClick(event, opener); else setSelectedEvent({ event, opener });
  }, [onEventClick]);

  const openEvent = useCallback((info) => {
    const { extendedProps } = info.event;
    if (extendedProps.kind === "holiday") { setSelectedHoliday({ event: info.event, opener: info.el }); return; }
    openSocConsultEvent(extendedProps.socconsultEvent, info.el);
  }, [openSocConsultEvent]);

  return <div className="consultation-calendar w-full min-w-0 space-y-5 sm:space-y-6">
    <header><h1 className="page-title">{title}</h1><p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">{description}</p></header>
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-stone-700">
      {personalCalendar && <><Filter checked={includeInactive} onChange={setIncludeInactive}>Show inactive / unavailable slots</Filter><Filter checked={includeFinalized} onChange={setIncludeFinalized}>Show past finalized consultations</Filter></>}
      <Filter checked={showHolidays} onChange={setShowHolidays}>Show Philippine public holidays</Filter>
    </div>
    {error && <CalendarError message={error} retryable={errorRetryable} onRetry={() => setRetryKey((value) => value + 1)} />}
    <div className={`${showUpcoming && !error ? "faculty-calendar-layout" : ""} grid min-w-0 gap-4 xl:gap-5`}>
      <section className="surface-card overflow-hidden p-2 sm:p-4" aria-busy={loading}>
        {loading && <div className="mb-3 flex items-center gap-2.5 rounded-md border border-line bg-cream/60 px-3 py-2 text-sm font-medium text-stone-600" role="status"><span aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-maroon-800" />Loading consultation calendar…</div>}
        {stale && <div className="mb-3"><StaleNotice /></div>}
        {holidayWarning && <div className="mb-3 rounded-md border border-gold-200 bg-gold-50 px-3 py-2 text-sm text-gold-700" role="status">{holidayWarning}</div>}
        <div className="socconsult-fullcalendar"><FullCalendar plugins={PLUGINS} {...CALENDAR_CLASSES} initialView={firstView()} timeZone={TIMEZONE} events={calendarEvents} datesSet={handleDatesSet} eventClick={openEvent} eventContent={renderEventContent} eventOrder={calendarEventOrder} eventOrderStrict editable={false} eventStartEditable={false} eventDurationEditable={false} selectable={false} nowIndicator dayMaxEvents={4} height="auto" expandRows headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay,listMonth" }} views={{ timeGridWeek: { dayHeaderFormat: { weekday: "short", month: "numeric", day: "numeric" } }, listMonth: { noEventsContent: error ? "Consultations for this view could not be loaded." : emptyMessage || "No consultations are scheduled in this period." } }} slotMinTime="06:00:00" slotMaxTime="22:00:00" eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }} /></div>
        {!loading && !error && events.length === 0 && <p className="mt-3 rounded-md border border-dashed border-stone-300 bg-cream/60 px-4 py-3 text-center text-sm text-stone-500">{emptyMessage || "No consultations are scheduled in this period."}</p>}
        <CalendarLegend includeAvailability={includeAvailability} showFinalized={includeFinalized} showHolidays={showHolidays} />
      </section>
      {showUpcoming && !error && <UpcomingPanel consultationsPath={consultationsPath} items={upcoming} loading={loading} onOpenEvent={openSocConsultEvent} />}
    </div>
    {selectedEvent && <CalendarEventModal event={selectedEvent.event} opener={selectedEvent.opener} onClose={() => setSelectedEvent(null)} />}
    {selectedHoliday && <HolidayModal selection={selectedHoliday} onClose={() => setSelectedHoliday(null)} />}
  </div>;
}

function Filter({ checked, onChange, children }) { return <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4 accent-maroon-800" />{children}</label>; }

function CalendarLegend({ includeAvailability, showFinalized, showHolidays }) {
  const items = [["bg-maroon-800", "Consultation"], ["bg-gold-deep", "Reschedule proposal"], ...(includeAvailability ? [["bg-emerald-600", "Available slot"], ["bg-stone-400", "Inactive / unavailable"]] : []), ...(showFinalized ? [["bg-stone-300", "Past finalized"]] : []), ...(showHolidays ? [["bg-pink-700", "Philippine public holiday"]] : [])];
  return <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-3 text-xs text-stone-600" aria-label="Calendar legend">{items.map(([color, label]) => <span key={label} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${color}`} />{label}</span>)}</div>;
}

function UpcomingPanel({ consultationsPath, items, loading, onOpenEvent }) {
  return <aside className="surface-card p-4 xl:p-5"><h2 className="section-title">Upcoming consultations</h2>{loading ? <p className="mt-4 text-sm text-stone-500">Loading upcoming consultations…</p> : items.length ? <div className="mt-4 space-y-2">{items.map((event) => <button type="button" key={event.id} onClick={(click) => onOpenEvent(event, click.currentTarget)} className="block w-full rounded-md border border-line p-3 text-left transition-colors hover:border-maroon-200 hover:bg-cream"><p className="truncate font-semibold text-ink">{event.topic}</p><p className="mt-1 text-xs text-stone-500">{fullDateLabel(event.start)} · {timeLabel(event.start)}</p></button>)}</div> : <div className="mt-4 rounded-md border border-line bg-cream/60 p-5 text-center"><span className="mx-auto grid h-10 w-10 place-items-center rounded-md bg-maroon-800 text-gold-300"><CalendarDays size={20} aria-hidden="true" /></span><p className="mt-3 font-display font-semibold tracking-[-0.02em] text-ink">No upcoming consultations</p></div>}<Link to={consultationsPath} className="btn-secondary mt-4 flex h-11 w-full">View all appointments</Link></aside>;
}

function CalendarError({ message, onRetry, retryable }) { return <div role="alert" className="rounded-[10px] border border-red-200 bg-white p-6 text-center"><p className="font-semibold text-red-800">Unable to load the calendar</p><p className="mt-1 text-sm text-red-700">{message}</p>{retryable && <button type="button" onClick={onRetry} className="btn-secondary mt-4">Retry</button>}</div>; }

function CalendarEventModal({ event, opener, onClose }) {
  const availability = event.kind === "availability";
  const mode = event.mode || event.consultationMode;
  return <ModalShell title={availability ? "Availability Details" : "Consultation Details"} labelledBy="calendar-event-details-title" opener={opener} onClose={onClose}><dl className="grid min-h-0 gap-3 overflow-y-auto p-4 sm:grid-cols-2 sm:p-6"><ModalDetail label={availability ? "Availability" : "Subject"} value={event.topic || event.title} wide />{!availability && <ModalDetail label="Participant" value={event.participantName || event.facultyName || event.student?.name} />}<ModalDetail label="Status" value={calendarStatusLabel(event)} /><ModalDetail label="Date" value={fullDateLabel(event.start)} /><ModalDetail label="Time (Asia/Manila)" value={`${timeLabel(event.start)} – ${timeLabel(event.end)}`} /><ModalDetail label="Mode" value={mode} /><ModalDetail label={mode === "Online" ? "Meeting platform" : "Location"} value={mode === "Online" ? event.meetingPlatform : event.location} />{!availability && event.reason && <ModalDetail label="Reason / notes" value={event.reason} wide />}</dl></ModalShell>;
}

function HolidayModal({ selection, onClose }) {
  const holiday = selection.event;
  const details = holiday.extendedProps;
  const classification = details.holidayTypes?.length ? details.holidayTypes.join(", ") : "Classification not supplied";
  const scope = details.nationalHoliday ? "National holiday" : details.subdivisionCodes?.length ? `Regional: ${details.subdivisionCodes.join(", ")}` : "Scope not supplied";
  return <ModalShell title="Philippine Public Holiday" labelledBy="holiday-event-title" opener={selection.opener} onClose={onClose}><dl className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6"><ModalDetail label="Holiday" value={holiday.title} wide /><ModalDetail label="Calendar date" value={holidayDateLabel(holiday.startStr)} /><ModalDetail label="Scope" value={scope} /><ModalDetail label="Source classification" value={classification} /><ModalDetail label="Source" value="Nager.Holidays" /></dl><p className="px-4 pb-5 text-xs leading-5 text-stone-500 sm:px-6">This third-party public-holiday feed does not represent Holy Angel University’s academic calendar and does not automatically block consultation scheduling.</p></ModalShell>;
}

function ModalShell({ title, labelledBy, opener, onClose, children }) {
  const panelRef = useRef(null);
  useDialogFocus(panelRef, { onClose, restoreTarget: opener });
  return createPortal(<div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-ink/55 p-4 sm:p-6" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onMouseDown={(event) => event.stopPropagation()} className="flex max-h-[calc(100dvh-32px)] w-[min(680px,calc(100vw-32px))] min-w-0 flex-col overflow-hidden rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] outline-none"><div aria-hidden="true" className="pixel-divider shrink-0" /><header className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-4 py-4 sm:px-6"><h2 id={labelledBy} className="break-words pt-2 font-display text-xl font-semibold tracking-[-0.03em] text-ink">{title}</h2><button type="button" onClick={onClose} aria-label="Close dialog" className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"><X size={20} aria-hidden="true" /></button></header>{children}<footer className="flex shrink-0 justify-end border-t border-line bg-cream/60 px-4 py-3 sm:px-6"><button type="button" onClick={onClose} className="btn-secondary">Close</button></footer></section></div>, document.body);
}

function ModalDetail({ label, value, wide = false }) { return <div className={`min-w-0 rounded-md border border-line bg-cream/60 p-3 ${wide ? "sm:col-span-2" : ""}`}><dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">{label}</dt><dd className="mt-1 break-words text-sm text-ink">{value || "Not provided"}</dd></div>; }
