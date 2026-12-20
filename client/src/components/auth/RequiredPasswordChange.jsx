import { LogOut } from "lucide-react";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import Brand from "../Brand";
import { SecuritySettings } from "../profile/ProfileForm";

// Shown in place of every signed-in page until the school ID is no longer the password.
// The server refuses everything else in the meantime.
export default function RequiredPasswordChange() {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const pageTitle = document.title;
    document.title = "Choose a New Password | SOCConsult";
    return () => { document.title = pageTitle; };
  }, [pathname]);
  const signOut = () => {
    void logout();
    navigate("/", { replace: true });
  };
  return (
    <main className="flex min-h-screen min-w-0 flex-col bg-cream text-ink">
      <div aria-hidden="true" className="pixel-divider" />
      <div className="container-page flex h-16 items-center lg:max-w-[75rem]">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] bg-maroon-800 font-display text-xs font-bold text-gold-300"
          >
            S
          </span>
          <Brand />
        </span>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-center px-4 pb-12 pt-4 sm:px-6 sm:pb-16">
        <div className="w-full min-w-0 max-w-[30rem]">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700">
              Account security
            </p>
            <h1 className="mt-3 break-words font-display text-[clamp(2rem,6vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
              Choose your own password.
            </h1>
            <p className="mx-auto mt-3 max-w-sm text-[15px] leading-7 text-stone-600">
              Your password is still your school ID, which other people may
              know. Choose a new one to continue.
            </p>
          </div>
          <div className="mt-8">
            <SecuritySettings
              compact
              required
              onPasswordChanged={() => updateUser({ ...user, passwordChangeRequired: false })}
            />
          </div>
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={signOut}
              className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-stone-600 transition-colors hover:text-maroon-800 focus-visible:ring-2 focus-visible:ring-maroon-200"
            >
              <LogOut size={16} aria-hidden="true" />
              Log out instead
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
