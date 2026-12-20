import { useRef } from "react";

export default function CSVUploadPanel({ busy, onSelect, onError, error }) {
  const input = useRef(null);
  const select = (files) => {
    if (busy) return;
    if (files.length === 1) onSelect(files[0]);
    else if (files.length > 1) onError("Choose one CSV file at a time.");
  };
  return (
    <div className="space-y-4">
      <div className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-[10px] border-2 border-dashed border-stone-300 bg-cream/60 px-4 py-8 text-center"
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
        onDrop={(event) => { event.preventDefault(); select(event.dataTransfer.files); }}>
        <div>
          <p className="font-display text-lg font-semibold tracking-[-0.02em] text-ink">Drop your CSV file here</p>
          <p id="csv-upload-limits" className="mt-1 text-sm text-stone-600">CSV files up to 1 MB.</p>
        </div>
        <input id="csv-file" ref={input} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1}
          aria-label="Select CSV file" disabled={busy}
          onChange={(event) => { select(event.target.files); event.target.value = ""; }} />
        <button type="button" className="btn-primary" disabled={busy}
          aria-describedby={error ? "csv-upload-limits csv-upload-error" : "csv-upload-limits"}
          onClick={() => input.current?.click()}>Choose CSV file</button>
      </div>
      <a className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline underline-offset-2 hover:text-maroon-700"
        href="/templates/socconsult-account-import-template.csv" download>Download CSV template</a>
    </div>
  );
}
