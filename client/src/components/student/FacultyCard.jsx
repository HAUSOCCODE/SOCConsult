import { ChevronRight } from "lucide-react";
import ProfileImagePreview from "../profile/ProfileImagePreview";
import { formatPersonName } from "../../utils/formatPersonName";

export default function FacultyCard({
  provider,
  selected,
  onViewAvailability,
}) {
  const count = Number(provider.availableScheduleCount) || 0;
  const details = [provider.specialization, provider.office].filter(Boolean);
  const modes = Array.isArray(provider.consultationModes)
    ? provider.consultationModes
    : [];

  return (
    <article
      className={`w-full min-w-0 overflow-hidden rounded-[10px] border bg-white p-4 shadow-[0_1px_2px_rgba(26,7,9,0.04)] transition-colors hover:border-maroon-200 sm:p-5 ${selected ? "border-maroon-300 ring-1 ring-maroon-100" : "border-line"}`}
    >
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
          <ProfileImagePreview
            user={provider}
            className="h-14 w-14 shrink-0 rounded-full bg-maroon-800 font-display text-lg font-bold text-gold-300 ring-1 ring-gold-200 sm:h-16 sm:w-16"
            buttonClassName="rounded-full"
          />
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-display text-base font-semibold leading-5 tracking-[-0.02em] text-ink sm:text-lg">
              {formatPersonName(provider) || "Consultation Provider"}
            </h3>
            <p className="mt-1 break-words text-sm font-medium text-stone-600">
              {provider.position || "Position not provided"}
            </p>
            {details.length > 0 && (
              <p className="mt-1 break-words text-xs leading-5 text-stone-500">
                {details.join(" · ")}
              </p>
            )}
            {modes.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {modes.map((mode) => (
                  <span
                    key={mode}
                    className="rounded-full border border-line bg-cream px-2 py-0.5 text-xs font-medium text-stone-700"
                  >
                    {mode}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-3 sm:w-52 sm:shrink-0 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
          <p className="flex items-center justify-center gap-2 text-center text-sm font-medium text-ink">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${count > 0 ? "bg-emerald-700" : "bg-stone-300"}`}
            />
            {count > 0
              ? `${count} Matching ${count === 1 ? "Schedule" : "Schedules"}`
              : "No Matching Schedules"}
          </p>
          <button
            type="button"
            onClick={() => onViewAvailability(provider)}
            className="btn-primary w-full gap-1 px-3"
          >
            View Availability
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
