import { formatManilaDisplay } from "./formatDateTime.js";

// Turns a stored audit record into plain labels, so the page never shows codes or JSON.
export const recordTypeLabels = {
  User: "Account",
  Appointment: "Consultation",
  Task: "Follow-up task",
  SupportingDocument: "Supporting document",
  AccountImport: "Account import",
  ReportExport: "PDF report",
  ReportNarrative: "AI report summary",
  AuditAttempt: "Attempt",
};
// Every action the server records. It sends some of them as plain codes, so the names live here.
const actionLabels = {
  logout: "Signed out",
  login_failed: "Failed sign-in attempt",
  dean_privilege_transferred: "Dean role transferred",
  account_created_manually: "Account created by hand",
  accounts_imported: "Accounts imported from CSV",
  accounts_csv_validated: "CSV file checked before import",
  report_generated: "PDF report generated",
  report_narrative_generated: "AI report summary created",
  report_narrative_reviewed: "AI report summary reviewed",
  ai_generation_started: "AI report summary requested",
  ai_generation_attempt: "AI report summary attempt",
  attendance_review_resolved: "Attendance review decided",
  attendance_review_retained: "Attendance review kept open",
  appointment_request: "Consultation requested",
  appointment_confirm: "Consultation confirmed",
  appointment_reject: "Consultation request rejected",
  appointment_propose: "New consultation time proposed",
  appointment_accept_proposal: "Proposed time accepted",
  appointment_reject_proposal: "Proposed time declined",
  appointment_cancel: "Consultation cancelled",
  appointment_expire: "Consultation request timed out",
  attendance_open: "Attendance opened",
  attendance_finalize: "Attendance finalized",
  attendance_review: "Attendance sent to the Dean for review",
  attendance_response_submitted: "Attendance response submitted",
  attendance_outcome_disputed: "Attendance outcome disputed",
  consultation_record_created: "Consultation notes added",
  consultation_record_updated: "Consultation notes updated",
  student_registered: "Student registration submitted",
  faculty_registered: "Faculty registration submitted",
  registration_approved: "Account approved",
  registration_rejected: "Registration rejected",
  account_activated: "Account activated",
  account_deactivated: "Account deactivated",
  admin_password_reset: "Password reset by administrator",
  dean_password_reset: "Password reset by dean",
  password_changed: "Password changed",
  username_changed: "Sign-in username changed",
  login: "Successful sign-in",
  profile_updated: "Profile information updated",
  profile_picture_updated: "Profile picture updated",
  profile_picture_removed: "Profile picture removed",
  appointment_created: "Consultation request submitted",
  published_schedule_selected: "Published schedule selected",
  schedule_requested: "Direct schedule request submitted",
  schedule_request_cancelled: "Schedule request cancelled",
  schedule_request_rejected: "Schedule request rejected",
  schedule_request_approved: "Faculty assigned a consultation schedule",
  appointment_approved: "Appointment approved",
  appointment_rejected: "Appointment rejected",
  appointment_completed: "Consultation marked completed",
  appointment_no_show: "Consultation marked No Show",
  appointment_cancelled: "Appointment cancelled",
  appointment_reschedule_requested: "Reschedule requested",
  appointment_reschedule_approved: "Reschedule approved",
  appointment_reschedule_rejected: "Reschedule rejected",
  appointment_reschedule_required: "Faculty requested a new schedule",
  appointment_rescheduled: "Consultation rescheduled by faculty",
  supporting_document_uploaded: "Supporting document uploaded",
  supporting_document_removed: "Supporting document removed",
  consultation_location_updated: "Consultation location added or changed",
  online_meeting_details_updated: "Online meeting details added or changed",
  task_assigned: "Follow-up task assigned",
  task_completed: "Follow-up task marked completed",
};
export const actionOptions = Object.entries(actionLabels).map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label));
export const actionTitle = (log) => actionLabels[log.action] || log.title;
const labels = {
  role: "Role",
  accountSource: "Created by",
  previousStatus: "Previous status",
  newStatus: "New status",
  status: "Status",
  previousRegistrationStatus: "Previous registration",
  newRegistrationStatus: "New registration",
  outgoingBefore: "Outgoing Dean, before",
  outgoingAfter: "Outgoing Dean, after",
  incomingBefore: "New Dean, before",
  incomingAfter: "New Dean, after",
  outgoingAccountStatus: "Outgoing Dean's account",
  totalRows: "Rows in the file",
  successfulRows: "Accounts created",
  failedRows: "Failed rows",
  studentCount: "Students",
  facultyCount: "Faculty",
  validRows: "Valid rows",
  invalidRows: "Rows with errors",
  duplicateRows: "Duplicate rows",
  importedAt: "Imported",
  importId: "Import reference",
  reportType: "Report",
  total: "Consultations included",
  generatedAt: "Generated",
  timestamp: "Time",
  attemptId: "Attempt reference",
  outcome: "Result",
  stage: "Step",
  code: "Result detail",
  reviewId: "Review reference",
  action: "Decision",
  fieldNames: "Fields changed",
  documentCount: "Documents",
};
const values = {
  csv: "CSV import",
  manual: "Dean, by hand",
  soc_consultations_pdf: "School consultations report",
  faculty_consultation_report: "Faculty consultation report",
  confirm_completed: "Completed",
  confirm_student_no_show: "Student no-show",
  confirm_faculty_no_show: "Faculty no-show",
  leave_under_review: "Keep under review",
  persistence: "Saving",
  provider: "AI service",
  VALIDATED: "File is valid",
  VALIDATION_ERRORS: "File has errors",
  CSV_REJECTED: "File was refused",
  GENERATED: "Summary created",
  PROVIDER_FAILED: "The AI service failed",
  PROVIDER_UNCERTAIN: "The AI service did not answer clearly",
  PERSISTENCE_FAILED: "The summary could not be saved",
  COMMIT_UNCERTAIN: "Saving could not be confirmed",
  firstName: "First name", middleName: "Middle name", lastName: "Last name", yearLevel: "Year level",
  contactNumber: "Contact number", profilePicture: "Profile picture",
};
const dates = ["importedAt", "generatedAt", "timestamp"];
// These repeat what the action or the target column already says.
const repeated = ["source", "context"];

export function readableValue(key, value) {
  if (Array.isArray(value)) return value.map((item) => readableValue("", item)).join(", ") || "None";
  if (dates.includes(key)) return formatManilaDisplay(value, undefined, "timestamp");
  if (typeof value !== "string") return String(value);
  if (Object.hasOwn(values, value)) return values[value];
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function auditDetails(log) {
  const rows = [];
  const before = log?.changes?.before || {}, after = log?.changes?.after || {};
  if (before.status || after.status)
    rows.push(["Status", before.status && after.status ? `${before.status} → ${after.status}` : before.status || after.status]);
  if (after.finalOutcome) rows.push(["Final attendance", after.finalOutcome]);
  for (const [key, value] of Object.entries(log?.metadata || {})) {
    if (repeated.includes(key) || value === undefined || value === null || value === "") continue;
    // A status change is already shown as "before → after".
    if (rows.length && ["previousStatus", "newStatus", "status"].includes(key) && rows[0][0] === "Status") continue;
    rows.push([labels[key] || readableValue("", key), readableValue(key, value)]);
  }
  return rows;
}
