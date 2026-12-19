import { isRecoverableUiError, safeUiError } from "./safeUiErrors.js";

export function safeStudentError(error, fallback = "Something went wrong. Please try again.") {
  return safeUiError(error, fallback, {
    network: "Network connection interrupted. Check your connection and try again.",
    notFound: "You don't have permission to access this content.",
    conflict: "This information changed while you were working. Refresh before trying again.",
  });
}

const availabilityConflicts = {
  AVAILABILITY_OVERLAP: "This overlaps another active period in your list. Change the times, or deactivate the other period first.",
  AVAILABILITY_ENDED: "This period has already ended. Add a new one instead.",
};
export const studentAvailabilityError = (error, fallback) =>
  availabilityConflicts[error?.code] || safeStudentError(error, fallback);

export const isRecoverableStudentError = (error) =>
  isRecoverableUiError(error);
