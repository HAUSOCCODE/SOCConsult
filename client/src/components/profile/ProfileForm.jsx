import { deanUiError } from "../../utils/deanUiErrors";
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  CalendarDays,
  Eye,
  EyeOff,
  GraduationCap,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/apiClient";
import { useToast } from "../../context/ToastContext";
import ProfilePictureEditor from "./ProfilePictureEditor";
import {
  formatPersonName,
  validatePersonNameFields,
} from "../../utils/formatPersonName";
import {
  FACULTY_POSITIONS,
  OTHER_POSITION,
} from "../../config/facultyPositions";
export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    firstName: user.firstName || "",
    middleName: user.middleName || "",
    lastName: user.lastName || "",
    program: user.program || "",
    position: FACULTY_POSITIONS.includes(user.position)
      ? user.position
      : user.position
        ? OTHER_POSITION
        : "",
    customPosition:
      user.position &&
      user.position !== OTHER_POSITION &&
      !FACULTY_POSITIONS.includes(user.position)
        ? user.position
        : "",
    yearLevel: user.yearLevel || "",
    office: user.office || "",
    specialization: user.specialization || "",
    contactNumber: user.contactNumber || "",
  });
  const [nameErrors, setNameErrors] = useState({});
  const save = async (e) => {
    e.preventDefault();
    try {
      const nameValidation = validatePersonNameFields(form);
      if (!nameValidation.valid) {
        setNameErrors(nameValidation.errors);
        toast.error("Please complete the required name fields.");
        return;
      }
      if (["faculty", "dean"].includes(user.role) && !form.position) {
        toast.error("Position / Designation is required.");
        return;
      }
      if (
        ["faculty", "dean"].includes(user.role) &&
        form.position === OTHER_POSITION &&
        !form.customPosition.trim()
      ) {
        toast.error("Position / Designation is required.");
        return;
      }
      const { customPosition, ...profileForm } = form;
      const data = await api("/auth/me", {
        method: "PUT",
        body: JSON.stringify({
          ...profileForm,
          ...nameValidation.values,
          position:
            ["faculty", "dean"].includes(user.role)
              ? form.position === OTHER_POSITION
                ? customPosition.trim()
                : form.position
              : undefined,
        }),
      });
      updateUser(data.user);
      setNameErrors({});
      toast.success("Profile updated successfully.");
    } catch (error) {
      if (error.errors) setNameErrors(error.errors);
      toast.error(deanUiError(error, "profile"));
    }
  };
  return (
    <div className={`space-y-4 sm:space-y-6 ${user.role === "student" ? "pb-16 md:pb-0" : ""}`}>
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="page-title mt-1">My Profile</h1>
        <p className="mt-2 text-sm text-stone-500">
          Manage your SOCConsult account information.
        </p>
      </div>
      <form onSubmit={save} className="panel rounded-xl p-4 sm:rounded-2xl sm:p-6">
        <div className="mb-6 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <ProfilePictureEditor />
          <div className={`min-w-0 ${user.role === "student" ? "hidden md:block" : ""}`}>
            <h2 className="font-display font-bold tracking-[-0.02em]">{formatPersonName(user)}</h2>
            <p className="[overflow-wrap:anywhere] text-sm text-stone-500">
              {user.email || user.username}
            </p>
          </div>
        </div>
        <div className={`grid gap-4 ${user.role === "student" ? "md:grid-cols-2 md:gap-5" : "sm:grid-cols-2 sm:gap-5"}`}>
          {[
            ["firstName", "First Name"],
            ["lastName", "Last Name"],
            ["middleName", "Middle Name (Optional)"],
            ["program", "Program"],
            ["yearLevel", "Year Level"],
            ["office", "Office"],
            ["specialization", "Specialization"],
            ["contactNumber", "Contact Number"],
          ]
            .filter(([key]) => {
              if (
                ["firstName", "middleName", "lastName", "contactNumber"].includes(
                  key,
                )
              )
                return true;
              return user.role === "student"
                ? ["program", "yearLevel"].includes(key)
                : ["office", "specialization"].includes(key);
            })
            .map(([key, label]) => {
              const StudentIcon = {
                firstName: UserRound,
                middleName: UserRound,
                lastName: UserRound,
                program: GraduationCap,
                yearLevel: CalendarDays,
                contactNumber: Phone,
              }[key];
              return (
              <label key={key} className="min-w-0 text-sm font-semibold">
                <span className="flex items-center gap-2">
                  {user.role === "student" && StudentIcon && (
                    <StudentIcon size={16} className="text-stone-500 md:hidden" aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </span>
                {user.role === "student" && key === "program" ? (
                  <>
                    <textarea aria-label={label}
                      rows={2}
                      className="field mt-2 min-h-11 resize-none py-2.5 md:hidden"
                      value={form[key]}
                      onChange={(e) =>
                        setForm({ ...form, [key]: e.target.value })
                      }
                    />
                    <input aria-label={label}
                      className="field mt-2 hidden min-h-11 py-2.5 md:block"
                      value={form[key]}
                      onChange={(e) =>
                        setForm({ ...form, [key]: e.target.value })
                      }
                    />
                  </>
                ) : (
                  <input
                    className="field mt-2 min-h-11 py-2.5"
                    required={["firstName", "lastName"].includes(key)}
                    maxLength={
                      ["firstName", "middleName", "lastName"].includes(key)
                        ? 80
                        : undefined
                    }
                    placeholder={
                      key === "firstName"
                        ? "Enter your first name"
                        : key === "middleName"
                          ? "Enter your middle name"
                          : key === "lastName"
                            ? "Enter your last name"
                            : undefined
                    }
                    aria-invalid={Boolean(nameErrors[key])}
                    aria-describedby={nameErrors[key] ? `profile-${key}-error` : undefined}
                    value={form[key]}
                    onChange={(e) => {
                      setForm({ ...form, [key]: e.target.value });
                      setNameErrors((current) => ({ ...current, [key]: "" }));
                    }}
                  />
                )}
                {nameErrors[key] && (
                  <span id={`profile-${key}-error`} className="mt-1.5 block text-xs font-medium text-red-700">
                    {nameErrors[key]}
                  </span>
                )}
              </label>
              );
            })}
          {["faculty", "dean"].includes(user.role) && (
            <label className="text-sm font-semibold">
              Position / Designation
              {form.position === OTHER_POSITION ? (
                <span className="mt-2 block">
                  <input
                    className="field"
                    required
                    placeholder="Enter your position or designation"
                    value={form.customPosition}
                    onInvalid={(event) =>
                      event.currentTarget.setCustomValidity(
                        "Position / Designation is required.",
                      )
                    }
                    onChange={(event) => {
                      event.currentTarget.setCustomValidity("");
                      setForm({
                        ...form,
                        customPosition: event.target.value,
                      });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        position: "",
                        customPosition: "",
                      })
                    }
                    className="mt-1.5 text-xs font-semibold text-maroon-800 hover:underline"
                  >
                    Choose from list
                  </button>
                </span>
              ) : (
                <select
                  className="field mt-2"
                  required
                  value={form.position}
                  onInvalid={(event) =>
                    event.currentTarget.setCustomValidity(
                      "Position / Designation is required.",
                    )
                  }
                  onChange={(event) => {
                    event.currentTarget.setCustomValidity("");
                    setForm({
                      ...form,
                      position: event.target.value,
                      customPosition: "",
                    });
                  }}
                >
                  <option value="">Select position / designation</option>
                  {FACULTY_POSITIONS.map((position) => (
                    <option key={position} value={position}>
                      {position}
                    </option>
                  ))}
                  <option value={OTHER_POSITION}>{OTHER_POSITION}</option>
                </select>
              )}
            </label>
          )}
          <label className="min-w-0 text-sm font-semibold">
            <span className="flex items-center gap-2">
              {user.role === "student" && <Mail size={16} className="text-stone-500 md:hidden" aria-hidden="true" />}
              <span>Official HAU Email</span>
            </span>
            <input
              className="field mt-2 min-h-11 py-2.5 bg-stone-100"
              value={user.email || ""}
              disabled
            />
          </label>
          <label className="min-w-0 text-sm font-semibold">
            <span className="flex items-center gap-2">
              {user.role === "student" && <Badge size={16} className="text-stone-500 md:hidden" aria-hidden="true" />}
              <span>{user.role === "student" ? "Student ID" : "Employee ID"}</span>
            </span>
            <input
              className="field mt-2 min-h-11 py-2.5 bg-stone-100"
              value={user.studentId || user.employeeId || ""}
              disabled
            />
          </label>
        </div>
        <button className={`btn-primary mt-6 ${user.role === "student" ? "h-11 w-full md:w-auto" : ""}`}>
          Save Profile
        </button>
      </form>
    </div>
  );
}

// "required" is the first sign-in version: one column and only what is needed to continue.
export function SecuritySettings({ onPasswordChanged, compact = false, required = false } = {}) {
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
      setValidationError("New password must be at most 72 UTF-8 bytes.");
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
      const data = await api("/auth/change-password", {
        method: "PUT",
        renewsSession: true,
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
          confirmNewPassword: passwords.confirmPassword,
        }),
      });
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
          Spaces are not allowed. Maximum 72 UTF-8 bytes.
        </p>
        {!required && <p className="mt-1 text-sm text-stone-500">
          Changing it keeps you signed in here and signs you out on your other devices.
        </p>}
        {submitting && <p role="status">Changing password...</p>}
        {validationError && (
          <p id="password-validation-error"
            role="alert"
            className="mt-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {validationError}
          </p>
        )}
        <div className={required ? "mt-5 grid min-w-0 gap-5" : compact ? "mt-4 grid min-w-0 gap-4 lg:grid-cols-3" : "mt-6 grid gap-5 lg:grid-cols-3"}>
          {[
            ["currentPassword", required ? "Current Password (your school ID)" : "Current Password"],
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
            className={compact ? `btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-60 ${required ? "w-full" : ""}` : "btn-primary disabled:cursor-not-allowed disabled:opacity-60"}
          >
            {submitting ? "Changing Password..." : "Change Password"}
          </button>
        </div>
      </form>
    </section>
  );
}
