import { ChevronRight } from "lucide-react";
import UserAvatar from "../profile/UserAvatar";

export default function StudentDirectoryCard({ student, selected, onRequestConsultation }) {
  const details = [student.program, student.yearLevel && `Year level: ${student.yearLevel}`].filter(Boolean);
  return <article className={`w-full min-w-0 overflow-hidden rounded-[10px] border bg-white p-4 shadow-[0_1px_2px_rgba(26,7,9,0.04)] transition-colors hover:border-maroon-200 sm:p-5 ${selected ? "border-maroon-300 ring-1 ring-maroon-100" : "border-line"}`}>
    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
        <UserAvatar user={student} className="h-14 w-14 shrink-0 rounded-full bg-maroon-800 font-display text-lg font-bold text-gold-300 ring-1 ring-gold-200 sm:h-16 sm:w-16" />
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-display text-base font-semibold leading-5 tracking-[-0.02em] text-ink sm:text-lg">{student.name || "Student"}</h3>
          <p className="mt-1 break-words text-sm font-medium text-stone-600">{details.length ? details.join(" · ") : "Program and year level not provided"}</p>
          {student.institutionalId && <p className="mt-1 break-words text-sm text-stone-600">Student ID: {student.institutionalId}</p>}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-3 sm:w-52 sm:shrink-0 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.12em] text-stone-500">Student</p>
        <button type="button" onClick={() => onRequestConsultation(student)} className="btn-primary w-full gap-1 px-3">
          Request Consultation <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  </article>;
}
