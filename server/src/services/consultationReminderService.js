import Appointment from "../models/Appointment.js";
import Notification from "../models/Notification.js";
import { createFacultyConsultationNotification, createStudentConsultationNotification,
  sendFacultyConsultationEmail, sendStudentConsultationEmail } from "./consultationNotificationService.js";

export const CONSULTATION_REMINDER_LEAD_MS = 24 * 60 * 60 * 1000;
const upcoming = ({ now, afterId }) => ({ status: "Confirmed",
  startAt: { $gt: now, $lte: new Date(+now + CONSULTATION_REMINDER_LEAD_MS) },
  ...(afterId && { _id: { $gt: afterId } }) });
const alreadyReminded = row => row.reminderSentFor != null && +new Date(row.reminderSentFor) === +new Date(row.startAt);

// Who a run would remind, without sending anything.
export async function previewConsultationReminders({ now = new Date() } = {}) {
  const rows = (await Appointment.find(upcoming({ now })).select("student faculty startAt +reminderSentFor").sort({ _id: 1 }).lean())
    .filter(row => !alreadyReminded(row));
  const sent = new Set((await Notification.find({ relatedEntityId: { $in: rows.map(row => row._id) },
    type: { $in: ["upcoming_reminder", "faculty_upcoming_reminder"] } }).select("recipient type relatedEntityId").lean())
    .map(notice => `${notice.type}:${notice.relatedEntityId}:${notice.recipient}`));
  return rows.flatMap(row => {
    const emails = [["upcoming_reminder", row.student], ["faculty_upcoming_reminder", row.faculty]]
      .filter(([type, recipient]) => recipient && !sent.has(`${type}:${row._id}:${recipient}`)).length;
    return emails ? [{ id: String(row._id), to: "Reminder sent", emails }] : [];
  });
}

export async function processConsultationReminders({ now = new Date(), limit = 100, maxBatches = 1000, stopAt = Infinity } = {}) {
  const counts = { scanned: 0, created: 0, skipped: 0, errors: 0, incomplete: 0 };
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000 ||
    !Number.isInteger(maxBatches) || maxBatches < 1 || maxBatches > 10000 || !Number.isFinite(+now))
    return { ...counts, errors: 1, incomplete: 1 };
  let cursor;
  const read = size => Appointment.find(upcoming({ now, afterId: cursor }))
    .select("student faculty initiatedByRole subject reason startAt endAt consultationMode location meetingPlatform status +reminderSentFor")
    .populate("student", "name").populate("faculty", "name").sort({ _id: 1 }).limit(size).lean();
  for (let batch = 0; batch < maxBatches && Date.now() < stopAt; batch++) {
    let rows;
    try { rows = await read(limit); }
    catch { return { ...counts, errors: counts.errors + 1, incomplete: 1 }; }
    if (!rows.length) return counts;
    counts.scanned += rows.length;
    for (const row of rows) {
      if (alreadyReminded(row)) { counts.skipped++; continue; }
      let created = false, duplicate = false, failed = false, unsaved = false;
      for (const delivery of [
        { create: () => createStudentConsultationNotification({ student: row.student, appointmentId: row._id, event: "upcoming_reminder" }),
          email: () => sendStudentConsultationEmail({ student: row.student, appointmentId: row._id, event: "upcoming_reminder", appointment: row }) },
        ...(row.faculty ? [{ create: () => createFacultyConsultationNotification({ faculty: row.faculty, appointmentId: row._id, event: "faculty_upcoming_reminder" }),
          email: () => sendFacultyConsultationEmail({ faculty: row.faculty, appointmentId: row._id, event: "faculty_upcoming_reminder", appointment: row }) }] : []),
      ]) {
        try { await delivery.create(); }
        catch (error) {
          if (error?.code === 11000) duplicate = true;
          else failed = unsaved = true;
          continue;
        }
        created = true;
        // External delivery follows persistence, never a duplicate or failed write.
        try {
          const result = await delivery.email();
          if (result && !result.delivered && result.reason !== "unavailable") failed = true;
        }
        catch { failed = true; }
      }
      // Keeps the last-changed time, which other actions use to notice a real change.
      if (!unsaved) try {
        await Appointment.updateOne({ _id: row._id, startAt: row.startAt }, { $set: { reminderSentFor: row.startAt } }, { timestamps: false });
      } catch { failed = true; }
      if (created) counts.created++;
      if (failed) counts.errors++;
      else if (!created && duplicate) counts.skipped++;
    }
    const next = rows.at(-1)._id;
    if (!next || cursor && String(next) <= String(cursor)) return { ...counts, errors: counts.errors + 1, incomplete: 1 };
    cursor = next;
    if (rows.length < limit) return counts;
  }
  // Probe without delivering to distinguish an exact final batch from a capped sweep.
  try { counts.incomplete = (await read(1)).length ? 1 : 0; }
  catch { counts.errors++; counts.incomplete = 1; }
  return counts;
}
