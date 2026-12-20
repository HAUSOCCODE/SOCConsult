import { useId, useRef } from "react";
import { createPortal } from "react-dom";
import useDialogFocus from "../hooks/useDialogFocus";
import { getAppointmentStatusLabel } from "../utils/appointmentStatus";
// variant="availability" is style-only: availability states (Active/Available)
// use a green tint matching the FacultyCard availability dot; every other
// status keeps the shared colors below.
export const StatusBadge = ({ status, compact = false, allowWrap = false, appointment = false, variant }) => {
  // Pill tints from the landing mockup: waiting = gold, approved/active =
  // maroon, done = gray. Ended/closed states use an outlined gray, and the
  // few statuses that need their own meaning keep a soft distinct hue.
  const gold = "border-gold-200 bg-gold-100 text-gold-700";
  const maroon = "border-maroon-100 bg-maroon-50 text-maroon-800";
  const gray = "border-stone-200 bg-stone-100 text-stone-600";
  const grayOutline = "border-line bg-white text-stone-500";
  const colors = {
    Pending: gold,
    "Reschedule Proposed": "border-purple-200 bg-purple-50 text-purple-800",
    Confirmed: maroon,
    "Awaiting Attendance Update": "border-orange-200 bg-orange-50 text-orange-800",
    "Attendance Review": "border-sky-200 bg-sky-50 text-sky-800",
    Approved: maroon,
    Active: maroon,
    Completed: gray,
    Rejected: "border-red-200 bg-red-50 text-red-700",
    Inactive: grayOutline,
    Expired: grayOutline,
    Cancelled: grayOutline,
    Rescheduled: "border-purple-200 bg-purple-50 text-purple-800",
    "Needs Reschedule": gold,
    "Awaiting Faculty Schedule": gold,
    "Awaiting Faculty Update": "border-orange-200 bg-orange-50 text-orange-800",
    "No Show": "border-rose-200 bg-rose-50 text-rose-800",
    Unread: "border-gold-200 bg-gold-100 text-maroon-900",
    Read: gray,
  };
  const green = "border-emerald-200 bg-emerald-50 text-emerald-800";
  const availabilityColors = { Active: green, Available: green };
  const tint = (variant === "availability" && availabilityColors[status]) || colors[status] || gray;
  return (
    <span
      className={`inline-flex w-auto shrink-0 items-center justify-center rounded-full border text-center text-xs font-semibold leading-none ${allowWrap ? "min-w-0 max-w-full whitespace-normal" : "min-w-max max-w-none whitespace-nowrap"} ${compact ? "px-2 py-[3px]" : "px-2.5 py-1"} ${tint}`}
    >
      {appointment ? getAppointmentStatusLabel(status) : status}
    </span>
  );
};
export const EmptyState = ({
  title = "Nothing here yet",
  text = "New records will appear here.",
  action,
}) => (
  <div role="status" aria-live="polite" className="w-full min-w-0 rounded-[10px] border border-line bg-white px-4 py-10 text-center shadow-[0_1px_2px_rgba(26,7,9,0.04)] sm:px-6 sm:py-12">
    <EmptyIllustration />
    <p className="break-words font-display text-lg font-semibold tracking-[-0.02em] text-ink">{title}</p>
    <p className="mx-auto mt-1.5 max-w-md break-words text-sm leading-6 text-stone-500">{text}</p>
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);
// Decorative mini "empty list" card for EmptyState, built from divs in the
// style of the landing's feature illustrations.
function EmptyIllustration() {
  return (
    <div aria-hidden="true" className="mx-auto mb-5 w-44 rounded-md border border-line bg-cream p-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <span className="h-1.5 w-14 rounded-full bg-line" />
        <span className="h-3.5 w-3.5 rounded-[3px] bg-maroon-800" />
      </div>
      <div className="mt-3 space-y-1.5">
        {["w-full", "w-10/12", "w-8/12"].map((width) => (
          <div key={width} className="flex items-center gap-2 rounded-[4px] border border-dashed border-stone-300 bg-white px-2 py-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full bg-gold-300" />
            <span className="h-1.5 min-w-0 flex-1">
              <span className={`block h-full rounded-full bg-line/70 ${width}`} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
export const Loading = ({ message = "Loading current data..." }) => (
  <div role="status" aria-live="polite" aria-busy="true" className="grid min-h-48 place-items-center">
    <div className="flex items-center gap-3 text-sm font-medium text-stone-600">
      <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-maroon-800" />
      {message}
    </div>
  </div>
);
export const ErrorState = ({
  message = "We couldn't load this content.",
  onRetry,
  retryable = Boolean(onRetry),
}) => (
  <div role="alert" className="rounded-[10px] border border-red-200 bg-white px-4 py-10 text-center shadow-[0_1px_2px_rgba(26,7,9,0.04)] sm:px-6">
    <span aria-hidden="true" className="mx-auto mb-4 grid h-10 w-10 place-items-center rounded-md border border-red-200 bg-red-50 font-display text-lg font-bold text-red-700">!</span>
    <p className="break-words font-semibold text-red-700">{message}</p>
    {retryable && onRetry && (
      <button type="button" onClick={onRetry} className="btn-secondary mt-5">
        Try again
      </button>
    )}
  </div>
);
// Shown with content that stays on screen after an automatic refresh fails.
export const StaleNotice = () => (
  <p role="status" className="rounded-md border border-gold-200 bg-gold-50 px-3 py-2 text-sm text-gold-700">
    We couldn&apos;t refresh this just now. You&apos;re seeing the last loaded information.
  </p>
);
export function Modal({ title, children, onClose, actions, busy = false, maxWidth = "lg" }) {
  const panel = useRef(null);
  const titleId = useId();
  useDialogFocus(panel, { onClose, busy });
  const widths = { lg: "max-w-lg", xl: "max-w-xl", "2xl": "max-w-2xl" };
  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-ink/55 p-3 sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy} className={`content-wrap flex max-h-[calc(100dvh-1.5rem)] w-full min-w-0 flex-col overflow-hidden rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] sm:max-h-[calc(100dvh-2rem)] ${widths[maxWidth] || widths.lg}`}>
        <div aria-hidden="true" className="pixel-divider shrink-0" />
        <h2 id={titleId} className="shrink-0 break-words border-b border-line px-4 py-4 font-display text-xl font-semibold tracking-[-0.03em] text-ink sm:px-6 sm:py-5">
          {title}
        </h2>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 text-sm text-stone-600 sm:px-6 sm:py-5">{children}</div>
        {actions && <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-line bg-cream/60 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}
