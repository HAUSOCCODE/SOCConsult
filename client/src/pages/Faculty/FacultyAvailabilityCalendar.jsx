import ManageAvailability from "./ManageAvailability";

export default function FacultyAvailabilityCalendar({ routeBase = "/faculty", consultationsPath = "/faculty/consultations" } = {}) {
  return <div className="min-w-0 space-y-6">
    <header className="min-w-0">
      <p className="eyebrow">Faculty · Availability</p>
      <h1 className="page-title mt-2">Availability</h1>
      <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">Manage the consultation schedules students can book.</p>
    </header>
    <ManageAvailability routeBase={routeBase} consultationsPath={consultationsPath} showCalendarLink />
  </div>;
}
