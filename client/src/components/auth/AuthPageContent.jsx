import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import Brand from "../Brand";
import { useAuth } from "../../context/AuthContext";
import { formatPersonName } from "../../utils/formatPersonName";
import { uiErrorMessages } from "../../utils/safeUiErrors";
const labels = {
  student: "Student",
  faculty: "Faculty Member",
  dean: "Dean",
};
const errorTitle = (message) => {
  if (message === uiErrorMessages.inactive) return "Account Inactive";
  if (message === uiErrorMessages.session) return "Session Expired";
  return "Unable to Continue";
};
export default function AuthPageContent({ role: fixedRole }) {
  const { role: routeRole } = useParams();
  const role = fixedRole || routeRole;
  const navigate = useNavigate();
  const location = useLocation();
  const { login, logout, loading, user } = useAuth();
  const pending = useRef(false);
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Why the last session ended, if it was not a logout ("session" or "inactive").
    setError(uiErrorMessages[sessionStorage.getItem("socconsult_session_ended")] || "");
    sessionStorage.removeItem("socconsult_session_ended");
  }, [role]);
  if (!labels[role])
    return <Navigate to="/get-started" replace />;
  const domain = role === "student" ? "student.hau.edu.ph" : "hau.edu.ph";
  const submit = async (e) => {
    e.preventDefault();
    if (pending.current || (role === "faculty" && loading)) return;
    pending.current = true;
    setError("");
    setBusy(true);
    try {
      const logged = await login(role, {
        identifier: form.identifier.trim().toLowerCase(),
        password: form.password,
      });
      const from = typeof location.state?.from === "string" ? location.state.from : "";
      const allowedDestination = logged.role === "dean" ? /^\/dean(?:\/|$)/.test(from)
        : new RegExp(`^/${logged.role}(?:/|$)`).test(from);
      navigate(allowedDestination ? from : `/${logged.role}/dashboard`, { replace: true });
    } catch (e) {
      setError(role === "student" && e.status === 401 ? "Invalid email or password." : e.status ? e.message : uiErrorMessages.network);
      setBusy(false);
    } finally {
      pending.current = false;
    }
  };
  return (
    <main className="flex min-h-screen min-w-0 flex-col bg-cream text-ink">
      <div aria-hidden="true" className="pixel-divider" />
      <div className="container-page flex h-16 items-center lg:max-w-[75rem]">
        <Link to="/" aria-label="SOCConsult home" className="flex min-h-11 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] bg-maroon-800 font-display text-xs font-bold text-gold-300"
          >
            S
          </span>
          <Brand />
        </Link>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center px-4 pb-12 pt-4 sm:px-6 sm:pb-16">
        <div className="w-full min-w-0 max-w-[30rem]">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700">
              School of Computing
            </p>
            <h1 className="mt-3 break-words font-display text-[clamp(2rem,6vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
              Consultations made simpler.
            </h1>
            <p className="mx-auto mt-3 max-w-sm text-[15px] leading-7 text-stone-600">
              Secure scheduling and organized academic support for the HAU
              community.
            </p>
          </div>
          {/* Visual-only overrides for the shared .field and .btn-primary
              classes inside this card; the form markup itself is unchanged. */}
          <section className="mt-8 min-w-0 rounded-[10px] border border-line bg-white p-5 shadow-[0_24px_60px_-30px_rgba(26,7,9,0.35)] sm:p-8 [&_.btn-primary:hover]:translate-y-0 [&_.btn-primary:hover]:bg-maroon-700 [&_.btn-primary:hover]:shadow-sm [&_.btn-primary]:rounded-md [&_.btn-primary]:text-sm [&_.btn-primary]:font-semibold [&_.field:hover]:border-stone-300 [&_.field:focus]:border-maroon-700 [&_.field::placeholder]:text-stone-500 [&_.field]:rounded-md [&_.field]:border-line [&_.field]:font-normal [&_.field]:shadow-none [&_form>p]:text-stone-500">
          <Link
            to="/get-started"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-stone-500 transition-colors hover:text-maroon-800"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to role selection
          </Link>
          <h2 className="mt-3 break-words font-display text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-[1.75rem]">
            {labels[role]} Sign In
          </h2>
          {/* Signed in already; "busy" keeps the form in place while a sign-in is opening its page. */}
          {user && !busy ? (
            <div className="mt-1.5 text-sm text-stone-600">
              <p className="break-words">
                You are already signed in as{" "}
                <span className="font-semibold text-ink">{formatPersonName(user)}</span>{" "}
                ({labels[user.role]}).
              </p>
              <Link to={`/${user.role}/dashboard`} className="btn-primary mt-6 w-full">
                Go to Dashboard
              </Link>
              <button type="button" onClick={() => void logout()} className="btn-secondary mt-3 w-full">
                Sign out and use another account
              </button>
            </div>
          ) : (
          <>
          <p className="mt-1.5 text-sm text-stone-600">
            Welcome back. Enter your account details.
          </p>
          {error && (
            <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p className="font-bold">{errorTitle(error)}</p>
              <p className="mt-1">{error}</p>
            </div>
          )}
            <form onSubmit={submit} className="mt-7">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label={
                    role === "dean"
                      ? "Username"
                      : `Official HAU ${role === "student" ? "Student" : "Faculty"} Email`
                  }
                  wide
                >
                  <input
                    className="field"
                    required
                    type={role === "dean" ? "text" : "email"}
                    autoComplete="username"
                    value={form.identifier}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        identifier: e.target.value,
                      })
                    }
                    placeholder={
                      role === "dean"
                        ? "Dean username"
                        : `name@${domain}`
                    }
                  />
                </Field>
                <Field
                  label="Password"
                  wide
                >
                  <div className="relative">
                    <input
                      className="field pr-12"
                      required
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      value={form.password}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          password: e.target.value,
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setShow(!show)}
                      aria-label={show ? "Hide password" : "Show password"}
                      className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-md text-stone-500 transition-colors hover:text-maroon-800 focus-visible:ring-2 focus-visible:ring-maroon-200"
                    >
                      {show ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </Field>
              </div>
              <button
                disabled={busy || (role === "faculty" && loading)}
                className="btn-primary mt-6 w-full disabled:opacity-50"
              >
                {busy ? "Please wait..." : "Sign In"}
              </button>
              {role !== "dean" && (
                <p className="mt-5 text-center text-sm text-stone-600">
                  <span className="font-semibold text-ink">Forgot your password?</span> Contact the Dean&apos;s office.
                </p>
              )}
              <p className={`${role === "dean" ? "mt-5" : "mt-2"} text-center text-sm text-slate-500`}>
                Accounts are provided by the School of Computing.
              </p>
            </form>
          </>
          )}
          </section>
          <p className="mt-6 text-center text-xs text-stone-500">
            Holy Angel University · SOCConsult
          </p>
        </div>
      </div>
    </main>
  );
}
function Field({ label, children, wide = false, error = "" }) {
  return (
    <label
      className={`block text-sm font-semibold ${wide ? "sm:col-span-2" : ""}`}
    >
      <span className="mb-2 block">{label}</span>
      {children}
      {error && (
        <span className="mt-1.5 block text-xs font-medium text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}
