import CSVErrorTable from "./CSVErrorTable";

export default function CSVValidationPreview({ preview }) {
  const { validRows, invalidRows, duplicateRows, totalRows } = preview.summary;
  const students = preview.rows.filter((row) => row.role === "student").length;
  const faculty = preview.rows.filter((row) => row.role === "faculty").length;
  const ready = preview.canConfirm && invalidRows === 0 && preview.status === "validated" &&
    new Date(preview.expiresAt).getTime() > Date.now();
  return (
    <section aria-label="CSV validation preview" className="space-y-3">
      <div className={`rounded-md border px-4 py-3 ${ready ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-gold-200 bg-gold-50 text-gold-700"}`}>
        <p role="status" className="font-semibold">{ready ? `${validRows} ${validRows === 1 ? "account" : "accounts"} ready to import` :
          `${validRows} of ${totalRows} accounts passed validation`}</p>
        <p className="mt-1 text-sm">{students} {students === 1 ? "Student" : "Students"} · {faculty} Faculty</p>
        {!ready && <p className="mt-1 text-sm">
          {invalidRows > 0 ? `${invalidRows} ${invalidRows === 1 ? "row needs" : "rows need"} attention${duplicateRows ? `, including ${duplicateRows} with duplicate or conflicting accounts` : ""}.` :
          "A current, valid preview is required to continue."}
        </p>}
      </div>
      <CSVErrorTable rows={preview.rows} />
    </section>
  );
}
