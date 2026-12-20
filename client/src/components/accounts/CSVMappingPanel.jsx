const labels = {
  institutional_id: "Institutional ID", first_name: "First name", middle_name: "Middle name (optional)",
  last_name: "Last name", full_name: "Full name", official_email: "Official email", role: "Account type",
};

export function initialMapping(inspection) {
  const columns = inspection.suggestedColumns;
  const combined = columns.full_name !== undefined && (columns.first_name === undefined || columns.last_name === undefined);
  return { columns, combined, format: inspection.nameFormat || "", accountType: "mapped", omitMiddle: false };
}

function fields(mapping) {
  const names = mapping.combined ? ["full_name", "middle_name"] : ["first_name", "middle_name", "last_name"];
  return ["institutional_id", ...names, "official_email", ...(mapping.accountType === "mapped" ? ["role"] : [])];
}

export function missingFields(inspection, mapping) {
  return fields(mapping).filter(field => {
    const index = mapping.columns[field];
    if (index === undefined) return field === "middle_name" ? inspection.ambiguousMiddleName && !mapping.omitMiddle : true;
    return fields(mapping).some(other => other !== field && mapping.columns[other] === index);
  });
}

export function mappingReady(inspection, mapping) {
  return !missingFields(inspection, mapping).length && (!mapping.combined || Boolean(mapping.format));
}

export function mappingPayload(inspection, mapping) {
  return { version: 2, fingerprint: inspection.fingerprint, omitMiddle: mapping.omitMiddle,
    columns: fields(mapping).filter(field => mapping.columns[field] !== undefined).map(field => [field, mapping.columns[field]]),
    name: mapping.combined ? { mode: "combined", format: mapping.format } : { mode: "separate" },
    role: mapping.accountType === "mapped" ? { mode: "mapped" } : { mode: "batch", value: mapping.accountType },
  };
}

export default function CSVMappingPanel({ inspection, mapping, correction, onMapping, onField, onValidate, busy }) {
  const fieldOptions = [...new Set([...fields(mapping), "role"])];
  const selected = correction.fields ?? [correction.field];
  const set = changes => onMapping({ ...mapping, ...changes });
  const nameChoice = selected.some(field => ["first_name", "last_name", "full_name"].includes(field));
  const visible = new Set([...selected, ...missingFields(inspection, mapping)]);
  return <fieldset disabled={busy} className="max-w-xl space-y-4">
    <legend className="mb-2 text-base font-display font-semibold tracking-[-0.02em] text-ink">Correct account mapping</legend>
    {!correction.fields && <label className="block text-sm font-semibold text-ink">Account detail to correct
      <select className="field mt-1 w-full" value={correction.field} onChange={event => onField(event.target.value)}>
        {fieldOptions.map(key => <option key={key} value={key}>{labels[key]}</option>)}
      </select>
    </label>}
    {nameChoice && <label className="block text-sm font-semibold text-ink">Names in this file
      <select className="field mt-1 w-full" value={mapping.combined ? "combined" : "separate"}
        onChange={event => set({ combined: event.target.value === "combined" })}>
        <option value="separate">Separate name columns</option><option value="combined">One full name column</option>
      </select>
    </label>}
    {visible.has("role") && <label className="block text-sm font-semibold text-ink">Account types
      <select className="field mt-1 w-full" value={mapping.accountType} onChange={event => set({ accountType: event.target.value })}>
        <option value="mapped">Use account types from the file</option><option value="student">Import all as Students</option>
        <option value="faculty">Import all as Faculty</option>
      </select>
    </label>}
    {fields(mapping).filter(field => visible.has(field)).map(field =>
      <label className="block text-sm font-semibold text-ink" key={field}>{field === "role" ? "Account type column" : labels[field]}
        <select className="field mt-1 w-full" value={mapping.columns[field] ?? (field === "middle_name" && mapping.omitMiddle ? "blank" : "")}
          onChange={event => {
            const value = event.target.value;
            set({ columns: { ...mapping.columns, [field]: value === "" || value === "blank" ? undefined : Number(value) },
              ...(field === "middle_name" && { omitMiddle: value === "blank" }) });
          }}>
          <option value="">Choose a column</option>{field === "middle_name" && <option value="blank">Leave blank</option>}
          {inspection.columns.map(({ index, label }) => <option key={index} value={index}>{label}</option>)}
        </select>
      </label>)}
    {mapping.combined && (!inspection.nameFormat || nameChoice) && <label className="block text-sm font-semibold text-ink">Full name format
      <select className="field mt-1 w-full" value={mapping.format} onChange={event => set({ format: event.target.value })}>
        <option value="">Choose the name order</option><option value="last_first">Last, First</option><option value="first_last">First Last</option>
      </select>
    </label>}
    <button type="button" className="btn-primary" disabled={!mappingReady(inspection, mapping)} onClick={onValidate}>Preview accounts</button>
    <a className="flex min-h-11 w-fit items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700" href="/templates/socconsult-account-import-template.csv" download>Download CSV template</a>
  </fieldset>;
}
