export const passwordValidationMessage =
  "Password must be at least 8 characters and include one uppercase letter and one number. Spaces are not allowed.";
export const passwordLengthMessage = "New password must be at most 72 UTF-8 bytes.";
export const schoolIdPasswordMessage = "Choose a password that is not your school ID.";

// New accounts and Dean resets use the school ID as the password. The sign-in check and
// the change form share this rule, so an accepted new password is never asked for again.
export function isSchoolIdPassword(user, password) {
  const typed = password.trim().toLowerCase();
  return [user.institutionalId, user.studentId, user.employeeId]
    .some((id) => typeof id === "string" && id.trim() !== "" && id.trim().toLowerCase() === typed);
}

export function passwordValidationError(password) {
  if (Buffer.byteLength(password, "utf8") > 72) return passwordLengthMessage;
  if (password.length < 8 || /\s/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password))
    return passwordValidationMessage;
  return "";
}
