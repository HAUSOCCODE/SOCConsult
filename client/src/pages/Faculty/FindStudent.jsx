import { GraduationCap, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api/apiClient";
import FacultyConsultationRequestModal from "../../components/appointments/FacultyConsultationRequestModal";
import { EmptyState, ErrorState, Loading } from "../../components/UI";
import Pagination from "../../components/Pagination";
import useAddressFilters, { pageFromAddress, pageInAddress } from "../../hooks/useAddressFilters";
import { safeUiError } from "../../utils/safeUiErrors";
import StudentDirectoryCard from "../../components/faculty/StudentDirectoryCard";

export default function FindStudent() {
  const address = new URLSearchParams(window.location?.search || "");
  const [query, setQuery] = useState((address.get("search") || "").slice(0, 80)), [appliedQuery, setAppliedQuery] = useState(query.trim().length > 1 ? query.trim() : "");
  const [page, setPage] = useState(pageFromAddress(address)), [result, setResult] = useState({ loading: true });
  const [selected, setSelected] = useState(null), request = useRef(null);
  const load = useCallback(async (searchValue = appliedQuery, requestedPage = page) => {
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    setResult({ loading: true });
    const params = new URLSearchParams({ page: String(requestedPage) }); if (searchValue) params.set("q", searchValue);
    try { const data = await api(`/appointments/faculty-request/students?${params}`, { signal: controller.signal, cache: "no-store" });
      if (!controller.signal.aborted) setResult({ students: data.students || [], pagination: data.pagination });
    } catch (error) { if (!controller.signal.aborted) setResult({ error: safeUiError(error, "Unable to load Students. Please try again.") }); }
  }, [appliedQuery, page]);
  useAddressFilters({ search: appliedQuery, page: pageInAddress(page) });
  useEffect(() => { void load(); return () => request.current?.abort(); }, [load]);
  useEffect(() => {
    const value = query.trim(); if (value.length === 1 || value === appliedQuery) return undefined;
    const timer = setTimeout(() => { setPage(1); setAppliedQuery(value); }, 350);
    return () => clearTimeout(timer);
  }, [query, appliedQuery]);
  return <div className="w-full min-w-0 max-w-full space-y-4 pb-16 sm:space-y-5 md:pb-0">
    <header className="flex min-w-0 items-start justify-between gap-4 sm:gap-6"><div className="min-w-0"><p className="eyebrow">Faculty Consultation</p><h1 className="page-title mt-2">Find Student</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 sm:text-[15px]">Browse eligible Students and request consultations.</p></div><span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-maroon-800 text-gold-300 sm:h-12 sm:w-12"><GraduationCap size={21} aria-hidden="true" /></span></header>
    <label className="relative block w-full min-w-0 max-w-full"><span className="sr-only">Search Student name, ID, program, or year level</span><Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={19} aria-hidden="true" /><input className="field h-11 py-2 pl-11 sm:h-12" maxLength={80} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search Student name, ID, program, or year level..." /></label>
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-3"><div className="min-w-0"><h2 className="section-title">Students</h2><p className="mt-1 text-xs text-stone-500">Select a Student to request a consultation.</p></div>{!result.loading && !result.error && <p className="max-w-28 break-words text-right text-xs font-semibold leading-4 text-stone-500 sm:max-w-none">{result.pagination?.total ?? result.students?.length ?? 0} {(result.pagination?.total ?? result.students?.length) === 1 ? "Student" : "Students"}</p>}</div>
    {result.loading ? <Loading message="Loading Students..." /> : result.error ? <ErrorState message={result.error} onRetry={() => load()} /> : !result.students.length ? <EmptyState title={appliedQuery ? "No Students match your search." : "No eligible Students are currently available."} text={appliedQuery ? "Try another Student name, ID, program, or year level." : "Eligible Students will appear here when available."} /> : <><div className="space-y-3">{result.students.map(student => <StudentDirectoryCard key={student.id} student={student} selected={selected?.id === student.id} onRequestConsultation={setSelected} />)}</div>{result.pagination && <Pagination card currentPage={page} totalItems={result.pagination.total} itemsPerPage={result.pagination.limit} itemLabel="Students" onPageChange={setPage} />}</>}
    <FacultyConsultationRequestModal open={Boolean(selected)} initialStudent={selected} onClose={() => setSelected(null)} onSuccess={() => setSelected(null)} />
  </div>;
}
