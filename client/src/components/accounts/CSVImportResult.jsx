import { formatManilaDisplay } from "../../utils/formatDateTime";

export default function CSVImportResult({ result, onNewImport }) {
  return (
    <section className="mt-6 rounded-[10px] border border-line bg-white p-4 sm:p-5" aria-label="CSV import result">
      <h3 className="section-title">Import result</h3>
      <p role="status" className="mt-2 text-sm text-stone-700">{result.status === "completed" ? "Accounts created successfully." : "No accounts were created. Review the errors and upload a corrected CSV."}</p>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {[
          ["Total rows", result.totalRows], ["Successful rows", result.successfulRows],
          ["Failed rows", result.failedRows], ["Students", result.studentCount],
          ["Faculty", result.facultyCount],
        ].map(([label, value]) => (
          <div key={label} className="stat-card flex flex-col-reverse justify-end"><dt className="stat-label">{label}</dt><dd className="stat-value">{value}</dd></div>
        ))}
      </dl>
      <p className="mt-3 break-words text-sm text-stone-600">Import timestamp (Asia/Manila): {result.importedAt ? formatManilaDisplay(new Date(result.importedAt), undefined, "timestamp") : "Not completed"}</p>
      <p className="mt-1 break-all text-sm text-stone-600">Import ID: {result.importId}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="btn-secondary" onClick={onNewImport}>Start New Import</button>
      </div>
    </section>
  );
}
