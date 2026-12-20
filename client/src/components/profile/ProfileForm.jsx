import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/apiClient";
import { useToast } from "../../context/ToastContext";
export function SecuritySettings({ onPasswordChanged, compact = false } = {}) {
  const { user, clearPasswordRecommendation } = useAuth();
  const toast = useToast();
  const empty = { currentPassword: "", newPassword: "", confirmPassword: "" };
  const [passwords, setPasswords] = useState(empty);
  const [visible, setVisible] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [validationError, setValidationError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const change = (key, value) =>
    setPasswords((current) => ({ ...current, [key]: value }));
  const clear = () => {
    setPasswords(empty);
    setVisible({
      currentPassword: false,
      newPassword: false,
      confirmPassword: false,
    });
  };
  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    setValidationError("");
    if (passwords.newPassword !== passwords.confirmPassword) {
      setValidationError("New passwords do not match.");
      return;
    }
    if (new TextEncoder().encode(passwords.newPassword).length > 72) {
      setValidationError("New password is too long. Use 72 characters or fewer. Accented letters and emoji count as more than one.");
      return;
    }
    if (/\s/.test(passwords.newPassword)) {
      setValidationError("Password cannot contain spaces.");
      return;
    }
    if (!/^(?=.*[A-Z])(?=.*\d).{8,}$/.test(passwords.newPassword)) {
      setValidationError(
        "Password must be at least 8 characters and include one uppercase letter and one number.",
      );
      return;
    }
    if (passwords.currentPassword === passwords.newPassword) {
      setValidationError(
        "New password must be different from your current password.",
      );
      return;
    }
    pending.current = true;
    setSubmitting(true);
    try {
      await api("/auth/change-password", {
        method: "PUT",
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
          confirmNewPassword: passwords.confirmPassword,
        }),
      });
      if (user?.role === "faculty") clearPasswordRecommendation?.();
      if (!mounted.current) return;
      clear();
      onPasswordChanged?.();
      toast.success("Password changed successfully.");
    } catch (error) {
      if (mounted.current) toast.error(deanUiError(error, "password"));
    } finally {
      pending.current = false;
      if (mounted.current) setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby={compact ? "change-password-title" : "security-settings-title"} className={compact ? "surface-card p-4 sm:p-6" : "space-y-4"}>
      {!compact && (
      <div>
        <h2
          id="security-settings-title"
          className="text-xl font-display font-semibold tracking-[-0.02em] text-ink"
        >
          Security Settings
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          Manage your account password and security.
        </p>
      </div>
      )}
      <form aria-busy={submitting} onSubmit={submit} className={compact ? "min-w-0" : "panel"}>
        {compact ? <h2 id="change-password-title" className="text-lg font-display font-semibold tracking-[-0.02em] text-ink">Change Password</h2> : <h3 className="text-lg font-display font-semibold tracking-[-0.02em] text-ink">Change Password</h3>}
        <p id={compact ? "password-requirements" : undefined} className="mt-1 text-sm text-stone-500">
          Use at least 8 characters, one uppercase letter, and one number.
          Spaces are not allowed. Maximum 72 characters.
        </p>
        {submitting && <p role="status">Changing password...</p>}
        {validationError && (
          <p id="password-validation-error"
            role="alert"
            className="mt-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {validationError}
          </p>
        )}
        <div className={compact ? "mt-4 grid min-w-0 gap-4 lg:grid-cols-3" : "mt-6 grid gap-5 lg:grid-cols-3"}>
          {[
            ["currentPassword", "Current Password"],
            ["newPassword", "New Password"],
            ["confirmPassword", "Confirm New Password"],
          ].map(([key, label]) => (
            <label key={key} className="text-sm font-semibold text-ink">
              {label}
              <span className="relative mt-2 block">
                <input
                  required
                  type={visible[key] ? "text" : "password"}
                  autoComplete={
                    key === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  className="field pr-11"
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={compact ? (validationError ? "password-requirements password-validation-error" : "password-requirements") : (validationError ? "password-validation-error" : undefined)}
                  value={passwords[key]}
                  onChange={(event) => change(key, event.target.value)}
                />
                <button
                  type="button"
                  onClick={() =>
                    setVisible((current) => ({
                      ...current,
                      [key]: !current[key],
                    }))
                  }
                  aria-label={`${visible[key] ? "Hide" : "Show"} ${label.toLowerCase()}`}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-stone-500 transition-colors hover:text-maroon-800"
                >
                  {visible[key] ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                </button>
              </span>
            </label>
          ))}
        </div>
        <div className={compact ? "mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end" : "mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"}>
          {!compact && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              clear();
              setValidationError("");
            }}
            className="btn-secondary"
          >
            Cancel
          </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className={compact ? "btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-60" : "btn-primary disabled:cursor-not-allowed disabled:opacity-60"}
          >
            {submitting ? "Changing Password..." : "Change Password"}
          </button>
        </div>
      </form>
    </section>
  );
}
