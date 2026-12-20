import {
  CalendarDays,
  Info,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/apiClient";
import { EmptyState, ErrorState, Loading, StaleNotice } from "../../components/UI";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useToast } from "../../context/ToastContext";
import ProfileImagePreview from "../../components/profile/ProfileImagePreview";
import FacultyCard from "../../components/student/FacultyCard";
import ConsultationRequestForm from "../../components/student/ConsultationRequestForm";
import AlternativeScheduleRequestForm from "../../components/student/AlternativeScheduleRequestForm";
import { useNavigate, useSearchParams } from "react-router-dom";
import { formatPersonName } from "../../utils/formatPersonName";
import { getAppointmentStatusLabel } from "../../utils/appointmentStatus";
import { isRecoverableStudentError, safeStudentError } from "../../utils/studentUiErrors";
import useDialogFocus from "../../hooks/useDialogFocus";
import useAddressFilters from "../../hooks/useAddressFilters";

const time = (value) =>
  new Date(value).toLocaleTimeString("en-PH", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function FindFaculty() {
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const availabilityRequest = useRef(0);
  const availabilityDialog = useRef(null);
  const requestDialog = useRef(null);
  const requestDraft = useRef(null);
  const scheduleCache = useRef(new Map());
  const [faculty, setFaculty] = useState(null);
  const [selected, setSelected] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [facultyRetryable, setFacultyRetryable] = useState(true);
  const [scheduleRetryable, setScheduleRetryable] = useState(true);
  const [hasActiveStudentAvailability, setHasActiveStudentAvailability] =
    useState(null);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [chosenSchedule, setChosenSchedule] = useState(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [alternativeOpen, setAlternativeOpen] = useState(false);
  const [search, setSearch] = useState(params.get("search") || "");
  const [addressSearch, setAddressSearch] = useState(search);
  const [error, setError] = useState("");

  const loadFaculty = ({ background = false } = {}) => {
    if (!background) setError("");
    scheduleCache.current.clear();
    return api("/availability/faculty")
      .then((data) => {
        setFaculty(Array.isArray(data?.faculty) ? data.faculty : []);
        setError("");
      })
      .catch((requestError) => {
        setFacultyRetryable(isRecoverableStudentError(requestError));
        setError(safeStudentError(requestError, "Unable to load consultation information. Please try again."));
      });
  };
  useEffect(() => {
    void loadFaculty();
    const refresh = () => void loadFaculty({ background: true });
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  // The list filters while typing; the address follows once the typing stops.
  useEffect(() => {
    const timer = setTimeout(() => setAddressSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);
  useAddressFilters({ search: addressSearch });

  useDialogFocus(availabilityDialog, {
    open: availabilityOpen,
    onClose: () => setAvailabilityOpen(false),
  });
  const closeRequest = () => {
    const { subject, concern, documents, submitting } = requestDraft.current || {};
    if (submitting) return;
    if (subject?.trim() || concern?.trim() || documents?.length) setDiscardOpen(true);
    else setChosenSchedule(null);
  };
  useDialogFocus(requestDialog, {
    open: Boolean(chosenSchedule),
    onClose: closeRequest,
  });

  const viewAvailability = async (member) => {
    const requestId = ++availabilityRequest.current;
    // A kept draft belongs to the Faculty member it was written for.
    if (member._id !== selected?._id) requestDraft.current = null;
    setSelected(member);
    setAvailabilityOpen(true);
    setScheduleError("");
    setScheduleRetryable(true);
    const cached = scheduleCache.current.get(String(member._id));
    if (cached) {
      setSchedules(cached.schedules);
      setHasActiveStudentAvailability(cached.hasActiveStudentAvailability);
      setScheduleLoading(false);
      return;
    }
    setSchedules([]);
    setHasActiveStudentAvailability(null);
    setScheduleLoading(true);
    try {
      const data = await api(`/availability/faculty/${member._id}`);
      if (requestId === availabilityRequest.current) {
        const loaded = Array.isArray(data?.schedules) ? data.schedules : [];
        const cacheEntry = {
          schedules: loaded,
          hasActiveStudentAvailability: Boolean(
            data?.hasActiveStudentAvailability,
          ),
        };
        scheduleCache.current.set(String(member._id), cacheEntry);
        setSchedules(loaded);
        setHasActiveStudentAvailability(
          cacheEntry.hasActiveStudentAvailability,
        );
      }
    } catch (requestError) {
      if (requestId === availabilityRequest.current) {
        setScheduleRetryable(isRecoverableStudentError(requestError));
        setScheduleError(safeStudentError(requestError, "Unable to load available schedules. Please try again."));
      }
    } finally {
      if (requestId === availabilityRequest.current) setScheduleLoading(false);
    }
  };

  const visibleFaculty = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (faculty || []).filter((member) =>
      [member.name, member.position, member.specialization].some((value) =>
        value?.toLowerCase().includes(term),
      ),
    );
  }, [faculty, search]);

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 pb-16 sm:space-y-5 md:pb-0">
      {error && faculty && <StaleNotice />}
      <header className="flex min-w-0 items-start justify-between gap-4 sm:gap-6">
        <div className="min-w-0">
          <p className="eyebrow">
            Student Consultation
          </p>
          <h1 className="page-title mt-2">
            Find Faculty
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-[15px]">
            Browse consultation providers and review their available schedules.
          </p>
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-maroon-800 text-gold-300 sm:h-12 sm:w-12">
          <CalendarDays size={21} aria-hidden="true" />
        </span>
      </header>

      <label className="relative block w-full min-w-0 max-w-full">
        <span className="sr-only">
          Search faculty name, position, or specialization
        </span>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
          size={19}
          aria-hidden="true"
        />
        <input
          className="field h-11 py-2 pl-11 sm:h-12"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search faculty name, position, or specialization..."
        />
      </label>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h2 className="section-title">
            Consultation Providers
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Select a provider to review published schedules.
          </p>
        </div>
        {faculty !== null && (
          <p className="max-w-28 break-words text-right text-xs font-semibold leading-4 text-stone-500 sm:max-w-none">
            {visibleFaculty.length}{" "}
            {visibleFaculty.length === 1 ? "Provider" : "Providers"}
          </p>
        )}
      </div>
      {faculty === null ? error ? (
        <ErrorState message={error} onRetry={() => void loadFaculty()} retryable={facultyRetryable} />
      ) : (
        <Loading message="Loading faculty members..." />
      ) : visibleFaculty.length === 0 ? (
        <EmptyState
          title={
            search.trim()
              ? "No Faculty found."
              : "No approved Faculty Members are currently available."
          }
          text={
            search.trim()
              ? "Try another Faculty name, position, or specialization."
              : "Faculty Members will appear here when available."
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleFaculty.map((member) => (
            <FacultyCard
              key={member._id}
              provider={member}
              selected={selected?._id === member._id}
              onViewAvailability={(provider) => void viewAvailability(provider)}
            />
          ))}
          <div className="flex min-w-0 items-start gap-2.5 rounded-[10px] border border-line bg-white px-4 py-3 text-xs leading-5 text-stone-600">
            <Info
              size={16}
              className="mt-0.5 shrink-0 text-maroon-800"
              aria-hidden="true"
            />
            <p className="min-w-0 break-words">
              Can&apos;t find the right Faculty Member? Try adjusting your
              search.
            </p>
          </div>
        </div>
      )}
      {selected &&
        availabilityOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex h-[100dvh] w-full min-w-0 items-center justify-center bg-ink/55 p-3 sm:p-4"
            onMouseDown={(event) =>
              event.target === event.currentTarget && setAvailabilityOpen(false)
            }
          >
            <section
              ref={availabilityDialog}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="faculty-availability-title"
              onMouseDown={(event) => event.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
            >
              <div aria-hidden="true" className="pixel-divider" />
              <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white px-4 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  <ProfileImagePreview
                    user={selected}
                    className="h-12 w-12 shrink-0 rounded-full bg-maroon-800 font-display text-lg font-bold text-gold-300 ring-1 ring-gold-200 sm:h-14 sm:w-14"
                    buttonClassName="shrink-0 rounded-full"
                  />
                  <div className="min-w-0">
                    <h2
                      id="faculty-availability-title"
                      className="font-display text-xl font-semibold tracking-[-0.03em] text-ink"
                    >
                      Available Schedules
                    </h2>
                    <p className="mt-1 break-words font-semibold text-ink">
                      {formatPersonName(selected.name)}
                    </p>
                    <p className="break-words text-sm text-stone-600">
                      {selected.position || "Position not provided"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close faculty availability"
                  onClick={() => setAvailabilityOpen(false)}
                  autoFocus
                  className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"
                >
                  <X />
                </button>
              </header>
              <div className="px-4 py-5 sm:px-6">
                <p className="mb-5 text-sm text-stone-600">
                  Select an available consultation schedule.
                </p>
                {(selected.specialization ||
                  selected.office ||
                  selected.consultationModes?.length > 0) && (
                  <dl className="mb-6 grid gap-3 rounded-md border border-line bg-cream/60 p-4 text-sm sm:grid-cols-2">
                    {selected.specialization && (
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                          Specialization
                        </dt>
                        <dd className="mt-1 text-ink">
                          {selected.specialization}
                        </dd>
                      </div>
                    )}
                    {selected.office && (
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">Office</dt>
                        <dd className="mt-1 text-ink">
                          {selected.office}
                        </dd>
                      </div>
                    )}
                    {selected.consultationModes?.length > 0 && (
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">
                          Consultation Mode
                        </dt>
                        <dd className="mt-1 text-ink">
                          {selected.consultationModes.join(", ")}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
                {!scheduleLoading &&
                  hasActiveStudentAvailability === false && (
                    <div className="mb-5 rounded-md border border-gold-200 bg-gold-50 p-3 text-sm text-stone-700">
                      <p>
                        No active availability added. These schedules are based
                        on Faculty availability only.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate("/student/availability")}
                        className="mt-1 inline-flex min-h-11 items-center font-semibold text-maroon-800 hover:underline"
                      >
                        Manage My Availability
                      </button>
                    </div>
                  )}
                {scheduleLoading ? (
                  <Loading message="Loading consultation schedules..." />
                ) : scheduleError ? (
                  <ErrorState message={scheduleError} onRetry={() => void viewAvailability(selected)} retryable={scheduleRetryable} />
                ) : schedules.length === 0 ? (
                  <EmptyState
                    title="No Matching Consultation Schedules"
                    text="Your availability does not overlap with this Faculty member's currently bookable times."
                    action={<button type="button" className="btn-primary" onClick={() => { setAvailabilityOpen(false); setAlternativeOpen(true); }}>Request Another Schedule</button>}
                  />
                ) : (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {schedules.map((schedule) => (
                      <article
                        key={schedule._id}
                        className="rounded-[10px] border border-line bg-white p-4"
                      >
                        <p className="font-display font-semibold tracking-[-0.02em] text-ink">
                          {new Date(schedule.startAt).toLocaleDateString(
                            "en-PH",
                            {
                              timeZone: "Asia/Manila",
                              weekday: "long",
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            },
                          )}
                        </p>
                        <p className="mt-1 text-sm text-ink">
                          {time(schedule.startAt)} – {time(schedule.endAt)}
                        </p>
                        <p className="mt-2 text-sm text-stone-600">
                          {schedule.mode} ·{" "}
                          {schedule.mode === "Online"
                            ? schedule.meetingPlatform ||
                              "Meeting platform not provided"
                            : schedule.location || "Location not provided"}
                        </p>
                        <p className="mt-3 inline-flex max-w-full rounded-full border border-maroon-100 bg-maroon-50 px-2.5 py-1 text-xs font-semibold text-maroon-800">
                          {schedule.matchingType}
                        </p>
                        {schedule.hasActiveRequest ? (
                          <div className="mt-4 rounded-md border border-maroon-100 bg-maroon-50 p-3 text-center">
                            <p className="font-semibold text-maroon-800">
                              {schedule.requestStatus === "Confirmed"
                                ? "✓ Consultation Confirmed"
                                : schedule.requestStatus === "Reschedule Proposed"
                                  ? "✓ Reschedule Proposed"
                                  : "✓ Request Already Sent"}
                            </p>
                            <p className="mt-1 text-sm text-maroon-700">
                              Status: {getAppointmentStatusLabel(schedule.requestStatus)}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!schedule.bookable}
                            onClick={() => {
                              setAvailabilityOpen(false);
                              setChosenSchedule(schedule);
                            }}
                            className="btn-primary mt-4 w-full disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Select Schedule
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                )}
                {!scheduleLoading && !scheduleError && schedules.length > 0 && (
                  <div className="mt-5 flex flex-col gap-3 rounded-md border border-line bg-cream/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="min-w-0 text-sm text-stone-600">None of these times suit you? Ask for a different one.</p>
                    <button type="button" className="btn-secondary shrink-0" onClick={() => { setAvailabilityOpen(false); setAlternativeOpen(true); }}>Request Another Schedule</button>
                  </div>
                )}
              </div>
            </section>
          </div>,
          document.body,
        )}
      {chosenSchedule &&
        createPortal(
          <div
            ref={requestDialog}
            className="fixed inset-0 z-[9999] flex h-[100dvh] w-full min-w-0 items-center justify-center overflow-hidden bg-ink/55 p-3 sm:p-4"
            onMouseDown={(event) =>
              event.target === event.currentTarget && closeRequest()
            }
          >
            <ConsultationRequestForm
              provider={selected}
              slot={chosenSchedule}
              initialDraft={requestDraft.current}
              onDraftChange={(draft) => { requestDraft.current = draft; }}
              onCancel={closeRequest}
              onChooseAnotherTime={() => {
                setChosenSchedule(null);
                scheduleCache.current.delete(String(selected._id));
                setAvailabilityOpen(true);
                void viewAvailability(selected);
              }}
              onSuccess={(data) => {
                setChosenSchedule(null);
                requestDraft.current = null;
                scheduleCache.current.delete(String(selected._id));
                toast.success(
                  data.message || "Consultation request submitted successfully.",
                );
                navigate("/student/consultations", {
                  replace: true,
                  state: {},
                });
              }}
            />
          </div>,
          document.body,
        )}
      <ConfirmDialog
        open={discardOpen}
        title="Discard this request?"
        message="What you typed and any files you attached will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          requestDraft.current = null;
          setDiscardOpen(false);
          setChosenSchedule(null);
        }}
      />
      {selected && alternativeOpen &&
        <AlternativeScheduleRequestForm
          provider={selected}
          onClose={() => setAlternativeOpen(false)}
          onSuccess={(data) => {
            setAlternativeOpen(false);
            toast.success(data.message || "Alternative schedule request sent.");
            navigate("/student/consultations");
          }}
        />}
    </div>
  );
}
