import { formatManilaDisplay } from "../../utils/formatDateTime";
import ResponsiveTable from "../../components/ResponsiveTable";
import useAddressFilters, { pageFromAddress, pageInAddress } from "../../hooks/useAddressFilters";
import useDialogFocus from "../../hooks/useDialogFocus";
import { Link, useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../api/apiClient";
import {
  EmptyState,
  ErrorState,
  Loading,
  StatusBadge,
} from "../../components/UI";
import { useToast } from "../../context/ToastContext";
import Pagination from "../../components/Pagination";
import ConfirmDialog from "../../components/ConfirmDialog";
import ManualAccountForm from "../../components/accounts/ManualAccountForm";
import CsvImport from "./CsvImport";

const LIMIT = 20;
const sourceLabel = (source) =>
  source === "csv"
    ? "CSV-created"
    : source === "manual"
      ? "Manually created"
      : "Legacy";
const dateLabel = (value) =>
  value && Number.isFinite(new Date(value).getTime())
    ? formatManilaDisplay(new Date(value), {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "short",
        day: "numeric",
      }, "date")
    : "Not recorded";

const fromAddress = (params, name, values) =>
  values.find((value) => value.toLowerCase() === (params.get(name) || "").toLowerCase()) || "all";
const personLabel = (user) =>
  `${user?.name || "this user"}${user?.institutionalId ? ` (ID ${user.institutionalId})` : ""}`;

export default function UserManagement() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const importOpen = params.get("import") === "1" || params.has("preview") || globalThis.window?.location?.hash === "#csv-import";
  const linkedUserId = params.getAll("userId").length === 1 && /^[a-f\d]{24}$/i.test(params.get("userId") || "") ? params.get("userId") : null;
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0 });
  const [search, setSearch] = useState(params.get("search") || "");
  const [filters, setFilters] = useState({
    search: params.get("search") || "",
    role: fromAddress(params, "role", ["student", "faculty"]),
    status: fromAddress(params, "status", ["Active", "Inactive"]),
    source: fromAddress(params, "source", ["csv", "manual"]),
  });
  const [page, setPage] = useState(pageFromAddress(params));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [reasonError, setReasonError] = useState("");
  const inFlight = useRef(false);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const mounted = useRef(true);
  const searchId = useId();
  const returnToImportButton = useRef(false);
  const importButton = useCallback((node) => {
    if (node && returnToImportButton.current) {
      returnToImportButton.current = false;
      node.focus();
    }
  }, []);
  const chosen = (value) => (value === "all" ? "" : value);
  useAddressFilters({
    search: filters.search,
    role: chosen(filters.role),
    status: chosen(filters.status),
    source: chosen(filters.source),
    page: pageInAddress(page),
  });
  const toggleImport = (open) => {
    returnToImportButton.current = !open;
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (open) next.set("import", "1");
      else { next.delete("import"); next.delete("preview"); }
      return next;
    }, { replace: true });
  };

  const load = useCallback(async () => {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        ...filters,
        page: String(page),
        limit: String(LIMIT),
      });
      const data = await api(`/dean/users?${query}`);
      if (request !== listRequest.current) return;
      setUsers(data.users);
      setPagination(data.pagination);
      if (data.pagination.page !== page) setPage(data.pagination.page);
    } catch {
      if (request === listRequest.current)
        setError("Unable to load users. Please try again.");
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [filters, page]);
  const latestLoad = useRef(load);
  latestLoad.current = load;
  useEffect(() => {
    void load();
    return () => {
      ++listRequest.current;
    };
  }, [load]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const normalized = search.normalize("NFC").trim().replace(/\s+/g, " ");
      if (normalized === filters.search) return;
      ++listRequest.current;
      setFilters((current) => ({ ...current, search: normalized }));
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, filters.search]);
  useEffect(
    () => () => {
      ++detailRequest.current;
    },
    [],
  );
  const changeFilter = (key, value) => {
    ++listRequest.current;
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const view = async (user) => {
    const request = ++detailRequest.current;
    setSelected(user);
    setDetailLoading(true);
    try {
      const data = await api(`/dean/users/${user._id}`);
      if (request === detailRequest.current) setSelected(data.user);
    } catch {
      if (request === detailRequest.current) {
        toast.error("Unable to load user details. Please try again.");
        setSelected(null);
      }
    } finally {
      if (request === detailRequest.current) setDetailLoading(false);
    }
  };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (linkedUserId) void view({ _id: linkedUserId });
    return () => { ++detailRequest.current; };
  }, [linkedUserId]);
  const confirmStatus = async () => {
    if (inFlight.current || !target) return;
    const accountStatus =
      target.accountStatus === "Active" ? "Inactive" : "Active";
    if (accountStatus === "Inactive" && !reason.trim()) {
      setReasonError("A deactivation reason is required.");
      toast.error("A deactivation reason is required.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const data = await api(`/dean/users/${target._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          accountStatus,
          expectedStatus: target.accountStatus,
          version: target.version,
          ...(accountStatus === "Inactive" && { reason: reason.trim() }),
        }),
      });
      if (!mounted.current) return;
      setTarget(null);
      setReason(""); setReasonError("");
      setSelected(current => current?._id === data.user?._id ? data.user : current);
      ++detailRequest.current;
      toast.success("Account status updated successfully.");
      await latestLoad.current();
    } catch (requestError) {
      if (!mounted.current) return;
      const messages = {
        SERVICE_UNAVAILABLE: "User management is temporarily unavailable. Please try again later.",
        STATUS_CONFLICT:
          "This account has changed. Refresh the user list before trying again.",
        REGISTRATION_CONFLICT:
          "This account cannot be activated because its legacy access state is incompatible with sign-in.",
        STATUS_CHANGE_UNCERTAIN:
          "Unable to confirm the status change. Refresh the user list before trying again.",
      };
      toast.error(
        messages[requestError.code] ||
          "Unable to update the account. Check the reason and try again.",
      );
      if (
        requestError.status === 409 ||
        requestError.code === "STATUS_CHANGE_UNCERTAIN" ||
        requestError.status === 404
      ) {
        setTarget(null);
        setReason("");
        setSelected(null);
        ++detailRequest.current;
        await latestLoad.current();
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const confirmReset = async () => {
    if (inFlight.current || !resetTarget) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await api(`/dean/users/${resetTarget._id}/reset-password`, {
        method: "POST", headers: { "If-Match": JSON.stringify(resetTarget.version ?? "null") },
      });
      if (!mounted.current) return;
      toast.success("Password reset successfully.");
    } catch (error) {
      if (!mounted.current) return;
      const messages = {
        SERVICE_UNAVAILABLE: "Password reset is temporarily unavailable. Please try again later.",
        PASSWORD_RESET_CONFLICT: "This account has changed. Refresh the user list before trying again.",
        PASSWORD_RESET_INELIGIBLE: "This account is not eligible for password reset.",
        INVALID_INSTITUTIONAL_ID: "This account does not have a valid institutional ID.",
        PASSWORD_RESET_UNCERTAIN: "Unable to confirm the password reset. Refresh the user list before trying again.",
      };
      toast.error(messages[error.code] || "Unable to reset the password. Refresh the user list before trying again.");
    } finally {
      if (mounted.current) {
        setResetTarget(null);
        setSelected(null);
        ++detailRequest.current;
        await latestLoad.current();
      }
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const requestStatus = (user) => {
    setReason("");
    setTarget(user);
  };
  const actions = (user) => (
    <button type="button" className="btn-action-sm" disabled={busy} onClick={() => void view(user)}>
      View Details
    </button>
  );

  if (importOpen) {
    return <CsvImport onClose={() => toggleImport(false)} onImported={({ successfulRows }) => {
      toggleImport(false);
      toast.success(`${successfulRows} ${successfulRows === 1 ? "account" : "accounts"} imported successfully.`);
      void latestLoad.current();
    }} />;
  }

  return (
    <div className="w-full min-w-0 space-y-5 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Dean · Accounts</p>
          <h1 className="page-title mt-2">Account Management</h1>
          <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-[15px]">Create and manage Student and Faculty accounts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" ref={importButton} onClick={() => toggleImport(true)}>
            Import Accounts
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => setManualOpen(true)}>
            Create Account
          </button>
        </div>
      </header>
      <section aria-labelledby="user-accounts-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="user-accounts-title" className="section-title text-xl">User Accounts</h2>
        </div>
      <div role="group" aria-label="Account filters" className="surface-card grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <label
          htmlFor={searchId}
          className="text-sm font-semibold text-ink"
        >
          Search accounts
          <input
            id={searchId}
            className="field mt-2"
            value={search}
            maxLength={200}
            disabled={busy}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, institutional ID, or official email"
            type="search"
          />
        </label>
        <Filter
          label="Role"
          value={filters.role}
          disabled={busy}
          onChange={(value) => changeFilter("role", value)}
          options={[
            ["all", "All users"],
            ["student", "Students"],
            ["faculty", "Faculty"],
          ]}
        />
        <Filter
          label="Account status"
          value={filters.status}
          disabled={busy}
          onChange={(value) => changeFilter("status", value)}
          options={[
            ["all", "All statuses"],
            ["Active", "Active"],
            ["Inactive", "Inactive"],
          ]}
        />
        <details className="sm:col-span-2 lg:col-span-3">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold text-maroon-800 hover:text-maroon-700">More filters{filters.source !== "all" ? " · 1 active" : ""}</summary>
          <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <Filter label="Account source" value={filters.source} disabled={busy}
              onChange={(value) => changeFilter("source", value)}
              options={[["all", "All sources (including legacy)"], ["csv", "CSV-created"], ["manual", "Manually created"]]} />
          </div>
        </details>
      </div>
      <div aria-busy={loading}>
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : loading ? (
          <Loading message="Loading accounts…" />
        ) : users.length === 0 ? (
          <EmptyState
            title={filters.search || filters.role !== "all" || filters.status !== "all" || filters.source !== "all" ? "No accounts match these filters." : "No accounts yet."}
            text="Create an account or try a different search or filter."
          />
        ) : (
          <>
            <div className="space-y-3 min-[1200px]:hidden">
              {users.map((user) => (
                <article
                  key={user._id}
                  className="surface-card p-4"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-display font-semibold tracking-[-0.02em] text-ink">{user.name || "Unnamed user"}</h3>
                      <p className="mt-1 break-words text-sm text-stone-600">{user.institutionalId || "ID not recorded"}</p>
                    </div>
                    <StatusBadge allowWrap status={user.accountStatus || "Not recorded"} compact />
                  </div>
                  <p className="mt-2 break-all text-sm text-stone-700">{user.email || "Email not recorded"}</p>
                  <p className="mt-1 text-sm capitalize text-stone-600">{user.role}</p>
                  <div className="mt-4">{actions(user)}</div>
                </article>
              ))}
            </div>
            <ResponsiveTable label="User accounts" className="hidden overflow-x-auto rounded-[10px] border border-line bg-white min-[1200px]:block"><table className="w-full bg-white text-left text-sm">
                <thead className="border-b border-line bg-cream text-xs font-semibold uppercase tracking-[0.1em] text-stone-600">
                  <tr>
                    {[
                      "Full name",
                      "Institutional ID",
                      "Official email",
                      "Role",
                      "Account status",
                      "Details",
                    ].map((label) => (
                      <th scope="col" key={label} className="px-3 py-2.5">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user._id} className="border-t border-line text-stone-700 transition-colors hover:bg-cream/70">
                      <td className="px-3 py-3 font-medium text-ink">
                        {user.name || "Unnamed user"}
                      </td>
                      <td className="px-3 py-3">{user.institutionalId || "Not recorded"}</td>
                      <td className="px-3 py-3 [overflow-wrap:anywhere]">
                        {user.email || "Not recorded"}
                      </td>
                      <td className="px-3 py-3 capitalize">{user.role}</td>
                      <td className="px-3 py-3">
                        <StatusBadge allowWrap
                          status={user.accountStatus || "Not recorded"}
                          compact
                        />
                      </td>
                      <td className="px-3 py-3">{actions(user)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></ResponsiveTable>
            <div className="mt-4"><Pagination
              card
              currentPage={pagination.page}
              totalItems={pagination.total}
              itemsPerPage={LIMIT}
              itemLabel="users"
              onPageChange={(value) => {
                ++listRequest.current;
                setPage(value);
              }}
            /></div>
          </>
        )}
      </div>
      </section>
      {manualOpen && (
        <ManualAccountForm
          onClose={() => setManualOpen(false)}
          onSuccess={() => {
            setManualOpen(false);
            toast.success("User account created successfully.");
            void latestLoad.current();
          }}
        />
      )}
      {selected && (
        <UserDetails
          user={selected}
          loading={detailLoading}
          busy={busy}
          onReset={() => { if (!inFlight.current) setResetTarget(selected); }}
          onStatus={() => requestStatus(selected)}
          onClose={() => {
            ++detailRequest.current;
            setSelected(null);
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset password"
        message={`This will reset the password of ${personLabel(resetTarget)} to their institutional ID. They can change it later in Account Settings.`}
        confirmLabel="Reset Password"
        loadingLabel="Resetting..."
        loading={busy}
        onConfirm={confirmReset}
        onCancel={() => { if (!inFlight.current) setResetTarget(null); }}
      />
      <ConfirmDialog
        open={Boolean(target)}
        title={
          target?.accountStatus === "Active"
            ? "Deactivate account"
            : "Activate account"
        }
        message={
          target?.accountStatus === "Active"
            ? `Deactivate the account of ${personLabel(target)}? They will lose access to SOCConsult.`
            : `Activate the account of ${personLabel(target)}? They will regain access if the account is eligible.`
        }
        supportingText={<>
          {target?.accountStatus === "Active" && (
            <span className="mb-2 block rounded-md border border-gold-200 bg-gold-50 p-3 text-ink">
              Deactivating does not cancel consultations that are still open. Check for them first, and ask the other people involved to cancel or reschedule.{" "}
              <Link className="inline-flex min-h-11 items-center font-semibold text-maroon-800 underline hover:text-maroon-700 sm:min-h-0" to={`/dean/consultations?${target.role === "student" ? "studentId" : "facultyId"}=${target._id}`}>See their consultations</Link>
            </span>
          )}
          The account and its consultation records will be preserved.
        </>}
        confirmLabel={
          target?.accountStatus === "Active" ? "Deactivate" : "Activate"
        }
        loadingLabel="Saving..."
        loading={busy}
        variant={target?.accountStatus === "Active" ? "danger" : "primary"}
        inputLabel={
          target?.accountStatus === "Active"
            ? "Deactivation reason (required)"
            : undefined
        }
        inputRequired={target?.accountStatus === "Active"}
        inputError={reasonError}
        inputValue={reason}
        onInputChange={value => { setReason(value); setReasonError(""); }}
        inputMaxLength={500}
        onConfirm={confirmStatus}
        onCancel={() => {
          if (!inFlight.current) {
            setTarget(null);
            setReason("");
          }
        }}
      />
    </div>
  );
}
function Filter({ label, value, onChange, options, disabled }) {
  return (
    <label className="text-sm font-semibold text-ink">
      {label}
      <select
        className="field mt-2"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
function AccountDetails({ user }) {
  return (
    <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
      {[
        ["Institutional ID", user.institutionalId || "Not recorded"],
        ["Full name", user.name || "Unnamed user"],
        ["Official email", user.email || "Not recorded"],
        ["Role", user.role],
        ["Account source", sourceLabel(user.accountSource)],
        ["Account status", user.accountStatus || "Not recorded"],
        ["Date created", dateLabel(user.createdAt)],
      ].map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-[0.12em] text-stone-500">{label}</dt>
          <dd className="mt-1 break-words text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function UserDetails({ user, loading, busy, onReset, onStatus, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, { onClose });
  return createPortal(
    <div
      className="fixed inset-0 z-[10000] grid place-items-center bg-ink/55 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef} tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={loading}
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[10px] border border-line bg-white shadow-[0_30px_70px_-30px_rgba(26,7,9,0.45)]"
      >
        <div aria-hidden="true" className="pixel-divider" />
        <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id={titleId} className="font-display text-xl font-semibold tracking-[-0.03em] text-ink">
            Account details
          </h2>
          <button
            type="button"
            aria-label="Close account details"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-cream hover:text-ink"
            onClick={onClose}
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        {loading ? <Loading /> : <>
          <AccountDetails user={user} />
          <div className="-mx-5 -mb-5 mt-6 flex flex-wrap gap-2 border-t border-line bg-cream px-5 py-4 sm:-mx-6 sm:-mb-6 sm:gap-3 sm:px-6">
            {["student", "faculty"].includes(user.role) && ["Active", "Inactive"].includes(user.accountStatus) &&
              <button type="button" className="btn-secondary" disabled={busy} onClick={onReset}>Reset Password</button>}
            {["Active", "Inactive"].includes(user.accountStatus) &&
              <button type="button" className={user.accountStatus === "Active" ? "btn-secondary border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700" : "btn-secondary"} disabled={busy} onClick={onStatus}>
                {user.accountStatus === "Active" ? "Deactivate Account" : "Activate Account"}
              </button>}
          </div>
        </>}
        </div>
      </section>
    </div>,
    document.body,
  );
}
