import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import RequiredPasswordChange from "./auth/RequiredPasswordChange";
import { ErrorState } from "./UI";
export default function ProtectedRoute({ role }) {
  const { user, loading, sessionUnchecked, retrySession } = useAuth();
  const location = useLocation();
  const allowedRoles = Array.isArray(role) ? role : [role];
  if (loading)
    return (
      <div className="grid min-h-screen place-items-center text-maroon-800">
        Loading SOCConsult…
      </div>
    );
  if (!user && sessionUnchecked)
    return (
      <main className="grid min-h-screen place-items-center bg-cream px-4 py-8">
        <div className="w-full max-w-lg">
          <ErrorState message="We couldn't reach SOCConsult, so this page can't open yet. You're still signed in. Check your connection and try again." onRetry={retrySession} />
        </div>
      </main>
    );
  if (!user) return <Navigate to={`/${allowedRoles[0]}/login`} replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
  if (user.passwordChangeRequired) return <RequiredPasswordChange />;
  if (!allowedRoles.includes(user.role))
    return <Navigate to={`/${user.role}/dashboard`} replace />;
  return <Outlet />;
}
