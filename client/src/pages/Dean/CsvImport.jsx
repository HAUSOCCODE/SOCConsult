import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/apiClient";
import CSVUploadPanel from "../../components/accounts/CSVUploadPanel";
import CSVMappingPanel, { initialMapping, missingFields, mappingPayload, mappingReady } from "../../components/accounts/CSVMappingPanel";
import CSVValidationPreview from "../../components/accounts/CSVValidationPreview";
import CSVImportResult from "../../components/accounts/CSVImportResult";

export default function CsvImport({ onImported, onClose } = {}) {
  const [search, setSearch] = useSearchParams();
  const previewId = search.get("preview");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [checkRequired, setCheckRequired] = useState(false);
  const [previewRetry, setPreviewRetry] = useState(0);
  const [mapping, setMapping] = useState(null);
  const [inspection, setInspection] = useState(null);
  const [correction, setCorrection] = useState(null);
  const [activity, setActivity] = useState("");
  const localPreviewId = useRef(null);
  const currentPreview = useRef(previewId);
  currentPreview.current = previewId;
  const inFlight = useRef(false);
  const validationFlight = useRef(false);
  const uploadRequest = useRef(0);
  const mounted = useRef(true);
  const reportedImport = useRef(null);
  const confirmedImport = useRef(null);
  const heading = useRef(null);
  const activeRequest = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; ++uploadRequest.current; activeRequest.current?.abort(); };
  }, []);
  useEffect(() => {
    // An import opened from a link is only being viewed, so its result stays on screen.
    if (preview?.status !== "completed" || confirmedImport.current !== preview.importId || reportedImport.current === preview.importId) return;
    reportedImport.current = preview.importId;
    onImported?.(preview);
  }, [preview, onImported]);
  useEffect(() => {
    if (previewId && localPreviewId.current === previewId) {
      localPreviewId.current = null;
      return;
    }
    if (!previewId) return;
    ++uploadRequest.current;
    activeRequest.current?.abort();
    const controller = new AbortController();
    setPreview(null);
    setDialogOpen(false);
    setFile(null);
    setInspection(null);
    setCorrection(null);
    setBusy(true);
    setActivity("Loading the preview…");
    setError("");
    api(`/dean/account-imports/${encodeURIComponent(previewId)}`, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) { setPreview(value); setCheckRequired(false); }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(deanUiError(err, "csv"));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [previewId, previewRetry]);
  useEffect(() => {
    if (!preview?.expiresAt || preview.status === "processing" || confirming) return;
    const timeout = setTimeout(
      () => {
        setPreview(null);
        setDialogOpen(false);
        setError("Preview has expired. Validate the mapping again to get a new preview.");
      },
      Math.max(0, new Date(preview.expiresAt).getTime() - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [preview, confirming]);
  useEffect(() => {
    if (preview?.status !== "processing" || !previewId || confirming) return;
    const controller = new AbortController();
    let timeout;
    const check = async () => {
      try {
        const value = await api(`/dean/account-imports/${encodeURIComponent(previewId)}`, { signal: controller.signal });
        if (!controller.signal.aborted) { setPreview(value); setError(""); }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(deanUiError(err, "csv"));
          if (err.status === 404) setPreview(null);
        }
      } finally {
        if (!controller.signal.aborted) timeout = setTimeout(check, 3000);
      }
    };
    timeout = setTimeout(check, 3000);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [preview, previewId, confirming]);
  const clearPreview = () => {
    setPreview(null);
    setDialogOpen(false);
    if (!previewId) return;
    setSearch((current) => {
      const next = new URLSearchParams(current);
      next.delete("preview");
      if (onClose) next.set("import", "1");
      return next;
    }, { replace: true });
  };
  const discardBeforeChange = async () => {
    if (!previewId || !preview || preview.status !== "validated") return true;
    const discarded = await run("Updating the preview…", signal =>
      api(`/dean/account-imports/${encodeURIComponent(previewId)}/invalidate`, { method: "POST", signal }));
    return mounted.current && discarded?.invalidated && currentPreview.current === previewId;
  };
  const selectFile = async (value) => {
    if (inFlight.current || validationFlight.current || busy) return;
    if (preview && !(await discardBeforeChange())) return;
    ++uploadRequest.current;
    reportedImport.current = null;
    setCheckRequired(false);
    setBusy(false);
    setFile(value);
    setMapping(null);
    setInspection(null);
    setError("");
    setCorrection(null);
    clearPreview();
    if (value) return inspect(value);
  };
  const uploadBody = (value, upload = file) => {
    const body = new FormData();
    body.append("file", upload);
    if (value !== undefined) body.append("mapping", JSON.stringify(value));
    return body;
  };
  const run = async (label, work, context = "csv") => {
    if (busy || inFlight.current || validationFlight.current) return;
    validationFlight.current = true;
    const request = ++uploadRequest.current;
    const controller = new AbortController();
    activeRequest.current = controller;
    setBusy(true);
    setActivity(label);
    setError("");
    try {
      return await work(controller.signal);
    } catch (err) {
      if (request === uploadRequest.current && !controller.signal.aborted) {
        setError(deanUiError(err, context));
      }
    } finally {
      validationFlight.current = false;
      if (activeRequest.current === controller) activeRequest.current = null;
      if (request === uploadRequest.current) setBusy(false);
    }
  };
  const validateMapping = async (upload, inspected, selectedMapping, signal) => {
    setActivity("Checking the accounts…");
    const body = uploadBody(mappingPayload(inspected, selectedMapping), upload);
    const result = await api("/dean/account-imports/validate", { method: "POST", body, signal });
    if (signal.aborted) return;
    setCorrection(null);
    localPreviewId.current = result.previewId;
    setPreview(result);
    setSearch((current) => {
      const next = new URLSearchParams(current);
      next.set("preview", result.previewId);
      return next;
    }, { replace: true });
  };
  const inspect = (upload) => {
    if (!upload?.name.toLowerCase().endsWith(".csv")) { setError("Select a CSV file."); return; }
    if (!upload.size) { setError("CSV file is empty."); return; }
    if (upload.size > 1024 * 1024) { setError("CSV file must be 1 MB or smaller."); return; }
    return run("Reading your CSV…", async signal => {
      const result = await api("/dean/account-imports/inspect", { method: "POST", body: uploadBody(undefined, upload), signal });
      if (signal.aborted) return;
      const next = initialMapping(result);
      setInspection(result);
      setMapping(next);
      if (mappingReady(result, next)) await validateMapping(upload, result, next, signal);
      else setCorrection({ fields: missingFields(result, next) });
    });
  };
  const validate = () => {
    if (inspection && mappingReady(inspection, mapping))
      return run("Checking the accounts…", signal => validateMapping(file, inspection, mapping, signal));
  };
  const correct = async () => {
    if (!(await discardBeforeChange())) return;
    const errors = preview?.rows?.flatMap(row => row.errors ?? []) ?? [];
    const field = errors.some(e => e.code === "UNMAPPED_ROLE") ? "role" :
      errors.some(e => e.code === "NAME_TRANSFORM") ? "full_name" : "institutional_id";
    clearPreview();
    setCorrection({ field });
  };
  const confirm = async () => {
    if (!dialogOpen || checkRequired || inFlight.current || busy || !preview?.canConfirm || preview.status !== "validated" ||
      preview.previewId !== previewId || preview.summary.invalidRows !== 0 || new Date(preview.expiresAt).getTime() <= Date.now()) return;
    inFlight.current = true;
    confirmedImport.current = preview.previewId;
    setConfirming(true);
    setError("");
    try {
      const result = await api(`/dean/account-imports/${encodeURIComponent(preview.previewId)}/confirm`, { method: "POST" });
      if (mounted.current && currentPreview.current === previewId) setPreview(result);
    } catch (err) {
      if (!mounted.current || currentPreview.current !== previewId) return;
      setCheckRequired(true);
      setError(deanUiError(err, "import"));
      if (err.data?.preview) setPreview(err.data.preview);
      // The server may have committed even when the response was lost. GET never creates accounts.
      try {
        const recovered = await api(`/dean/account-imports/${encodeURIComponent(preview.previewId)}`);
        if (!mounted.current || currentPreview.current !== previewId) return;
        setPreview(recovered);
        if (recovered.status === "completed") { setError(""); setCheckRequired(false); }
        else if (recovered.status === "processing" || recovered.status === "validated") setError("Import could not be confirmed. Refresh to check its status before trying again.");
      } catch (recoveryError) {
        if (!mounted.current) return;
        if (recoveryError.status === 404) { setPreview(null); setError("This preview is missing or expired. Refresh to check import status before uploading again."); }
        else setError("Unable to check the import status. Refresh this page before trying again.");
      }
    } finally {
      if (mounted.current) { setDialogOpen(false); setConfirming(false); }
      inFlight.current = false;
    }
  };
  const studentCount = preview?.rows?.filter((row) => row.role === "student").length || 0;
  const facultyCount = preview?.rows?.filter((row) => row.role === "faculty").length || 0;
  const accountCount = preview?.summary?.totalRows || 0;
  // Wait for the matching URL before exposing actions for a freshly created preview.
  const attachingPreview = Boolean(preview?.previewId && localPreviewId.current === preview.previewId && previewId !== preview.previewId);
  const working = busy || attachingPreview;
  const finalStage = dialogOpen || confirming || ["processing", "completed", "failed"].includes(preview?.status);
  const step = finalStage ? 2 : preview || inspection ? 1 : 0;
  const eligible = !working && !checkRequired && preview?.canConfirm && preview.previewId === previewId &&
    preview.status === "validated" && preview.summary.invalidRows === 0 && new Date(preview.expiresAt).getTime() > Date.now();
  const finished = ["completed", "failed"].includes(preview?.status);
  const stageTitles = ["Upload your CSV", "Review accounts", finished ? "Import finished" : "Confirm import"];
  useEffect(() => { heading.current?.focus(); }, [step]);

  return (
    <section id="csv-import" aria-labelledby="csv-import-title" className="mx-auto w-full min-w-0 max-w-5xl space-y-6 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="eyebrow">Dean · Accounts</p><h1 id="csv-import-title" className="page-title mt-2">Import Accounts</h1></div>
        {onClose && <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700"
          disabled={confirming || preview?.status === "processing"} onClick={() => { if (!inFlight.current) onClose(); }}>
          {finished ? "Back to accounts" : "Cancel import"}
        </button>}
      </header>
      <ol aria-label="Account import steps" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-4 text-sm sm:gap-x-6">
        {["Upload", "Review", "Confirm"].map((label, index) => (
          <li key={label} aria-current={index === step ? "step" : undefined}
            className={`flex items-center gap-2 ${index === step ? "font-display font-semibold tracking-[-0.02em] text-ink" : "text-stone-600"}`}>
            <span aria-hidden="true" className={`grid h-7 w-7 place-items-center rounded-full ${index === step ? "bg-maroon-800 font-display text-gold-300" : "bg-line text-stone-600"}`}>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className={`surface-card space-y-5 p-4 sm:p-7 ${step !== 1 ? "max-w-2xl" : ""}`}>
        <div>
          <h2 ref={heading} tabIndex={-1} className="section-title scroll-mt-40 text-xl">{stageTitles[step]}</h2>
          <p className="mt-1 text-sm text-stone-600">{[
            "Upload a CSV file containing up to 200 accounts.",
            "Check the names, email addresses, and account types before continuing.",
            finished ? "Here is what happened with this import." : "Check the totals before creating accounts.",
          ][step]}</p>
          <p className="mt-3 rounded-md border border-line bg-cream/60 p-3 text-sm leading-6 text-stone-600">
            New users sign in with their official email. Their first password is their institutional ID, which they can change later in Account Settings.
          </p>
        </div>
        {working && <p className="flex items-center gap-2.5 text-sm text-stone-600" role="status"><span aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-maroon-800" />{activity}</p>}
        {error && <p id="csv-upload-error" role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {error && previewId && !confirming && <button type="button" className="btn-secondary" disabled={working}
          onClick={() => { if (!inFlight.current && !validationFlight.current) setPreviewRetry((value) => value + 1); }}>Refresh import status</button>}
        {!preview && previewId && error && !busy && !checkRequired && (
          <button type="button" className="btn-secondary" onClick={clearPreview}>Return to CSV import</button>
        )}

        {step === 0 && !previewId && <CSVUploadPanel error={error} busy={working} onSelect={selectFile} onError={setError} />}

        {step === 1 && <>
          {(file || preview?.displayFilename) && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="min-w-0 break-all font-semibold text-ink">{file?.name || preview.displayFilename}</p>
            <button type="button" className="inline-flex min-h-11 items-center font-semibold text-maroon-800 underline hover:text-maroon-700" disabled={working || checkRequired}
              onClick={() => selectFile(null)}>Replace file</button>
          </div>}
          {preview && !attachingPreview && <CSVValidationPreview preview={preview} />}
          {correction && inspection && <CSVMappingPanel inspection={inspection} mapping={mapping} correction={correction}
            onMapping={value => { clearPreview(); setMapping(value); setError(""); }} onField={field => setCorrection({ field })}
            onValidate={validate} busy={working} />}
          {file && inspection && !correction && !working && !checkRequired &&
            <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700" onClick={correct}>Correct account mapping</button>}
          {preview?.summary?.invalidRows > 0 && <a className="flex min-h-11 w-fit items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700"
            href="/templates/socconsult-account-import-template.csv" download>Download CSV template</a>}
          {!file && preview && !preview.canConfirm && <p className="text-sm text-stone-600">Replace the file to review a new preview.</p>}
          {preview && !attachingPreview && <div className="flex justify-end border-t border-line pt-4">
            <button type="button" className="btn-primary w-full sm:w-auto" disabled={!eligible}
              onClick={() => setDialogOpen(true)}>Continue to confirmation</button>
          </div>}
        </>}

        {step === 2 && preview && (finished ?
          <CSVImportResult result={preview} onNewImport={() => selectFile(null)} /> :
          <>
            <div className="rounded-md border border-maroon-100 bg-maroon-50 px-4 py-4 text-maroon-900">
              <p className="font-display text-lg font-semibold tracking-[-0.02em]">{accountCount} {accountCount === 1 ? "account" : "accounts"} to import</p>
              <p className="mt-1 text-sm">{studentCount} {studentCount === 1 ? "Student" : "Students"} · {facultyCount} Faculty</p>
            </div>
            {preview.summary?.invalidRows > 0 && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">Resolve the validation errors in Review before importing.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-maroon-800 underline hover:text-maroon-700"
                disabled={confirming || preview.status === "processing"} onClick={() => setDialogOpen(false)}>Back to review</button>
              <button type="button" className="btn-primary w-full sm:w-auto" disabled={!eligible} onClick={confirm}>
                {confirming || preview.status === "processing" ? "Importing accounts…" : `Import ${accountCount} ${accountCount === 1 ? "Account" : "Accounts"}`}
              </button>
            </div>
            {preview.status === "processing" && <p role="status" className="text-sm text-stone-600">Import in progress. Checking for the result…</p>}
          </>)}
      </div>
    </section>
  );
}
