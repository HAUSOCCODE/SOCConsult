import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api/apiClient";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recommendPasswordChange, setRecommendPasswordChange] = useState(false);
  const clearPasswordRecommendation = () => {
    sessionStorage.removeItem("socconsult_password_recommendation");
    setRecommendPasswordChange(false);
  };
  const [sessionUnchecked, setSessionUnchecked] = useState(false);
  const [sessionAttempt, setSessionAttempt] = useState(0);
  // A chosen logout leads to the landing page and forgets the page it came from.
  const [loggedOut, setLoggedOut] = useState(false);
  useEffect(() => {
    // Remove the legacy persistent ConsultIO token without touching unrelated storage.
    localStorage.removeItem("consultio_token");
    const token = sessionStorage.getItem("consultio_token");
    if (!token) {
      clearPasswordRecommendation();
      setUser(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setSessionUnchecked(false);
    // Someone may have signed in while this was on its way; then it no longer applies.
    const current = () => sessionStorage.getItem("consultio_token") === token;
    api("/auth/me")
      .then(({ user }) => {
        if (!current()) return;
        setUser(user);
        setRecommendPasswordChange(user.role === "faculty" && sessionStorage.getItem("socconsult_password_recommendation") === user.id);
      })
      .catch((error) => {
        // The API client has already ended the session after a 401. A refused account cannot
        // continue either; anything else is temporary, so stay signed in and allow a retry.
        if (!current()) return;
        if (error.status === 403) {
          sessionStorage.setItem("socconsult_session_ended", "inactive");
          clearSession();
        } else setSessionUnchecked(true);
      })
      .finally(() => setLoading(false));
  }, [sessionAttempt]);
  useEffect(() => {
    const expire = () => { clearPasswordRecommendation(); setUser(null); };
    window.addEventListener("auth:session-expired", expire);
    return () => window.removeEventListener("auth:session-expired", expire);
  }, []);
  useEffect(() => {
    // Browsers can keep a page in memory and bring it back, data included, when Back or
    // Forward is pressed. Hide it as it is stored, and show it again only if the same
    // session is still signed in; otherwise reload so nothing of the old page remains.
    const page = document.documentElement;
    let storedToken = null;
    const store = (event) => {
      if (!event.persisted) return;
      storedToken = sessionStorage.getItem("consultio_token");
      page.style.visibility = "hidden";
    };
    const restore = (event) => {
      if (!event.persisted) return;
      if (sessionStorage.getItem("consultio_token") === storedToken) page.style.visibility = "";
      else window.location.reload();
    };
    window.addEventListener("pagehide", store);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", store);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  const login = async (role, credentials) => {
    const data = await api(`/auth/login/${role}`, {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    sessionStorage.setItem("consultio_token", data.token);
    sessionStorage.setItem("consultio_user", JSON.stringify(data.user));
    clearPasswordRecommendation();
    if (data.user.role === "faculty" && data.recommendPasswordChange === true) {
      sessionStorage.setItem("socconsult_password_recommendation", data.user.id);
      setRecommendPasswordChange(true);
    }
    setSessionUnchecked(false);
    setLoggedOut(false);
    setUser(data.user);
    return data.user;
  };
  const clearSession = () => {
    sessionStorage.removeItem("consultio_token");
    sessionStorage.removeItem("consultio_user");
    clearPasswordRecommendation();
    setUser(null);
  };
  const logout = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      // The request takes its token as it starts, so this device is signed out right away
      // instead of staying signed in until the server answers. keepalive lets the request
      // finish even if the tab is closed, so the server still records the logout.
      const request = api("/auth/logout", { method: "POST", signal: controller.signal, keepalive: true });
      setLoggedOut(true);
      clearSession();
      await request;
    } catch {
      // Local sign-out is already complete even when the audit endpoint is unavailable.
    } finally {
      clearTimeout(timeout);
    }
  };
  const updateUser = (nextUser) => {
    if (!sessionStorage.getItem("consultio_token")) return;
    sessionStorage.setItem("consultio_user", JSON.stringify(nextUser));
    setUser(nextUser);
  };
  return (
    <AuthContext.Provider value={{ user, loading, loggedOut, sessionUnchecked, retrySession: () => setSessionAttempt((value) => value + 1), login, logout, clearSession, updateUser, recommendPasswordChange, clearPasswordRecommendation }}>
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
