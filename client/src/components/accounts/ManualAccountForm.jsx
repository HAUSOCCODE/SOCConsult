import useDialogFocus from "../../hooks/useDialogFocus";
import useUnsavedChanges, { leaveForm } from "../../hooks/useUnsavedChanges";
import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { api } from "../../api/apiClient";
import ConfirmDialog from "../ConfirmDialog";

const emptyForm = { institutional_id: "", first_name: "", middle_name: "", last_name: "", official_email: "", role: "student" };
const fields = [
  ["institutional_id", "Institutional ID"], ["first_name", "First name"],
  ["middle_name", "Middle name (optional)"], ["last_name", "Last name"],
  ["official_email", "Official email"],
];
export default function ManualAccountForm({ onClose, onSuccess }) {
  const [form, setForm] = useState({ ...emptyForm });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const dialogRef = useRef(null);
  const titleId = useId();
  const saved = useUnsavedChanges(fields.some(([field]) => form[field].trim()), {
    title: "Discard this account?", message: "What you typed will be lost and no account will be created.", confirmLabel: "Discard",
  });
  const close = () => { if (!inFlight.current) leaveForm(onClose); };
  useDialogFocus(dialogRef, { onClose: close, busy: busy || confirming, initialFocus: "input" });
  const review = (event) => {
    event.preventDefault();
    if (inFlight.current) return;
    const nextErrors = {};
    for (const [field] of fields) {
      if (field !== "middle_name" && !form[field].trim()) nextErrors[field] = "This field is required.";
    }
    if (new TextEncoder().encode(form.institutional_id.trim()).length > 72)
      nextErrors.institutional_id = "Institutional ID is too long. Use 72 characters or fewer.";
    setErrors(nextErrors);
    setError("");
    if (!Object.keys(nextErrors).length) setConfirming(true);
  };
  const create = async () => {
    if (inFlight.current || !confirming) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/dean/users", { method: "POST", body: JSON.stringify(form) });
      if (!mounted.current) return;
      saved();
      setForm({ ...emptyForm });
      setConfirming(false);
      onSuccess();
    } catch (requestError) {
      if (!mounted.current) return;
      setErrors(requestError.errors || {});
      if (requestError.code === "PROVISIONING_SETUP_UNAVAILABLE")
        setError("Account creation is temporarily unavailable until account provisioning setup is completed.");
      else if (requestError.code === "ACCOUNT_CREATION_UNCERTAIN")
        setError("Unable to confirm account creation. Refresh the user list before trying again.");
      else
        setError(deanUiError(requestError, "create"));
      setConfirming(false);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return createPortal(
    <>
      <div inert={confirming} aria-hidden={confirming || undefined} className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/55 p-3 sm:p-4"
        onMouseDown={(event) => event.target === event.currentTarget && !confirming && close()}>
        <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
          className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[10px] border border-line bg-white p-4 shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)] sm:p-6">
          <div aria-hidden="true" className="pixel-divider -mx-4 -mt-4 mb-4 sm:-mx-6 sm:-mt-6 sm:mb-5" />
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="pt-2 font-display text-xl font-semibold tracking-[-0.03em] text-ink">Create Account</h2>
            <button type="button" disabled={busy || confirming} onClick={close} aria-label="Close account form"
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"><X aria-hidden="true" size={20} /></button>
          </div>
          <p className="mt-3 rounded-md border border-line bg-cream/60 p-3 text-sm leading-6 text-stone-600">
            The official email will be the username. The institutional ID will be the initial password.
            The account will be active immediately. The user can change the password later.
          </p>
          {error && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {errors.name && <p role="alert" className="mt-3 text-sm text-red-700">{errors.name}</p>}
          <form onSubmit={review}>
            <fieldset disabled={busy || confirming} className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
              {fields.map(([field, label]) => (
                <label key={field} className="min-w-0 text-sm font-semibold text-ink">
                  <span className={field === "middle_name" ? undefined : "required-label"}>{label}</span>
                  <input className="field mt-2 w-full" type={field === "official_email" ? "email" : "text"}
                    required={field !== "middle_name"} value={form[field]}
                    maxLength={field.includes("name") ? 80 : field === "official_email" ? 254 : undefined}
                    aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${titleId}-${field}-error` : undefined}
                    onChange={(event) => { setForm({ ...form, [field]: event.target.value }); setErrors({ ...errors, [field]: undefined }); }} />
                  {errors[field] && <span id={`${titleId}-${field}-error`} className="mt-1 block text-xs text-red-700">{errors[field]}</span>}
                </label>
              ))}
              <label className="min-w-0 text-sm font-semibold text-ink"><span className="required-label">Role</span>
                <select className="field mt-2 w-full" value={form.role}
                  aria-invalid={Boolean(errors.role)} aria-describedby={errors.role ? `${titleId}-role-error` : undefined}
                  onChange={(event) => { setForm({ ...form, role: event.target.value }); setErrors({ ...errors, role: undefined }); }}>
                  <option value="student">Student</option><option value="faculty">Faculty</option>
                </select>
                {errors.role && <span id={`${titleId}-role-error`} className="mt-1 block text-xs text-red-700">{errors.role}</span>}
              </label>
            </fieldset>
            <div className="-mx-4 -mb-4 mt-6 flex flex-col-reverse gap-3 border-t border-line bg-cream px-4 py-4 sm:-mx-6 sm:-mb-6 sm:flex-row sm:justify-end sm:px-6">
              <button type="button" disabled={busy || confirming} className="btn-secondary" onClick={close}>Cancel</button>
              <button type="submit" disabled={busy || confirming} className="btn-primary">Review and Create</button>
            </div>
          </form>
        </section>
      </div>
      <ConfirmDialog open={confirming} title="Create this account?" variant="primary" confirmLabel="Create Account"
        message="Create one active account with the entered information?"
        supportingText="The official email is the username. The institutional ID is the initial password. The account is activated immediately and the user can change the password later."
        loading={busy} loadingLabel="Creating..." onConfirm={create} onCancel={() => { if (!inFlight.current) setConfirming(false); }} />
    </>, document.body,
  );
}
