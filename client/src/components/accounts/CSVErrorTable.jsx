import ResponsiveTable from "../ResponsiveTable";

const cell = "py-1 sm:px-3 sm:py-3";
const mobileLabel = "block text-xs font-medium text-stone-500 sm:hidden";

export default function CSVErrorTable({ rows }) {
  return (
    <ResponsiveTable label="CSV row validation results" className="max-h-[28rem] overflow-y-auto rounded-md border border-line bg-white">
      <table role="table" className="w-full text-left text-sm max-sm:!min-w-0 sm:table-fixed">
        <colgroup className="max-sm:hidden">
          <col className="w-[20%]" /><col className="w-[16%]" /><col className="w-[34%]" /><col className="w-[16%]" /><col className="w-[14%]" />
        </colgroup>
        <thead role="rowgroup" className="border-b border-line bg-cream text-xs uppercase tracking-[0.1em] text-stone-600 max-sm:sr-only sm:sticky sm:top-0">
          <tr role="row">
            {["Full name", "Institutional ID", "Official email", "Account type", "Status"].map((label) => (
              <th role="columnheader" scope="col" className="px-3 py-2.5 font-semibold" key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr role="row" className="border-line max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-3 max-sm:px-3 max-sm:py-2 [&+tr]:border-t" key={row.dataRowNumber}>
              <td role="cell" className={`${cell} col-span-2 break-words font-semibold text-ink`}>
                {[row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" ") || row.fullName || "—"}
              </td>
              <td role="cell" className={`${cell} break-words`}>
                <span aria-hidden="true" className={mobileLabel}>Institutional ID</span>{row.institutional_id || "—"}
              </td>
              <td role="cell" className={`${cell} order-last col-span-2 break-all sm:break-words`}>
                <span aria-hidden="true" className={mobileLabel}>Official email</span>{row.official_email || "—"}
              </td>
              <td role="cell" className={cell}>
                <span aria-hidden="true" className={mobileLabel}>Account type</span>
                {row.role === "student" ? "Student" : row.role === "faculty" ? "Faculty" : "—"}
              </td>
              <td role="cell" className={`${cell} order-last col-span-2`}>
                <span className={`font-semibold ${row.valid ? "text-emerald-800" : "text-red-700"}`}>{row.valid ? "Ready" : "Needs attention"}</span>
                <p className="text-xs text-stone-500">Line {row.rowNumber}{row.endLineNumber > row.rowNumber ? `–${row.endLineNumber}` : ""}</p>
                {row.errors.length > 0 && <ul className="mt-1 space-y-1 text-red-700">{row.errors.map((error, index) => (
                  <li key={index}>{error.message}</li>
                ))}</ul>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ResponsiveTable>
  );
}
