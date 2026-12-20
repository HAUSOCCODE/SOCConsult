const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
// Some refusals reach us as a fixed text without a usable code. Each of these texts has one
// meaning, so the pages can tell people what really happened.
const reasons = {
  "This account is inactive.": "ACCOUNT_INACTIVE",
  "Account access is unavailable. Please contact the Dean for assistance.": "ACCOUNT_INACTIVE",
  "You already have an active consultation request for this faculty schedule.": "DUPLICATE_REQUEST",
  "This schedule conflicts with an active consultation and is no longer available.": "SCHEDULE_CONFLICT",
  "The schedule conflicts with an active consultation.": "SCHEDULE_CONFLICT",
  "The schedule conflicts with a one-time consultation.": "SCHEDULE_CONFLICT",
  "This time is outside your current availability.": "OUTSIDE_STUDENT_AVAILABILITY",
  "This availability overlaps another active preferred period.": "AVAILABILITY_OVERLAP",
  "This availability period has already ended. Please create a new schedule.": "AVAILABILITY_ENDED",
};
const errorCode = ({ code, message }) =>
  (code !== "APPOINTMENT_TRANSITION_BLOCKED" && code) || reasons[message] || code || null;
const expireSession = (token, reason = "session") => {
  if (!token || sessionStorage.getItem("consultio_token") !== token) return;
  // The login page explains this once, whichever role was signed in.
  sessionStorage.setItem("socconsult_session_ended", reason);
  sessionStorage.removeItem("consultio_token");
  sessionStorage.removeItem("consultio_user");
  window.dispatchEvent(new Event("auth:session-expired"));
};
export async function api(path, options = {}) {
  const token = sessionStorage.getItem("consultio_token");
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(!isFormData && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Request failed.");
    error.status = response.status;
    error.errors = data.errors || null;
    error.code = errorCode(data);
    error.data = data;
    const retryAfter = Number(
      data.retryAfter || response.headers.get("Retry-After"),
    );
    if (Number.isFinite(retryAfter) && retryAfter > 0)
      error.retryAfter = Math.ceil(retryAfter);
    if (response.status === 401) expireSession(token);
    if (error.code === "ACCOUNT_INACTIVE") expireSession(token, "inactive");
    throw error;
  }
  return data;
}

api.download = async function download(path, options = {}) {
  const token = sessionStorage.getItem("consultio_token");
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const contentType = response.headers.get("Content-Type") || "";
    const data = contentType.includes("application/json")
      ? await response.json().catch(() => ({}))
      : {};
    const error = new Error(data.message || "Unable to download the file.");
    error.status = response.status;
    error.code = errorCode(data);
    if (response.status === 401) expireSession(token);
    if (error.code === "ACCOUNT_INACTIVE") expireSession(token, "inactive");
    throw error;
  }
  const disposition = response.headers.get("Content-Disposition") || "";
  const filenameMatch = disposition.match(/filename="([^"\r\n]+)"/i);
  return {
    blob: await response.blob(),
    filename: filenameMatch?.[1] || "",
    total: response.headers.has("X-Report-Total") ? Number(response.headers.get("X-Report-Total")) : null,
  };
};
