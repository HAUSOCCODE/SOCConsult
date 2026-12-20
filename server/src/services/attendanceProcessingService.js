import Appointment from "../models/Appointment.js";
import { ATTENDANCE_POLICY, INITIATOR_ATTENDANCE_POLICY } from "../config/attendance.js";
import AttendanceResponse from "../models/AttendanceResponse.js";
import { attendanceChange, processAttendance } from "./attendanceService.js";
export const emptyAttendanceCounts = () => ({ attempted: 0, changed: 0, skipped: 0, failed: 0, errors: 0, incomplete: 0 });
const dueAttendance = ({ now, afterId }) => ({ "attendance.policyVersion": { $in: [ATTENDANCE_POLICY, INITIATOR_ATTENDANCE_POLICY] },
  $or: [{ status: "Confirmed", endAt: { $lte: now } },
    { status: "Awaiting Attendance Update", "attendance.responseDeadlineAt": { $lte: now } }],
  ...(afterId && { _id: { $gt: afterId } }) });

// What a run would change, without changing anything. Uses the same rules as the real run.
export async function previewAppointmentAttendance({ now = new Date() } = {}) {
  const rows = await Appointment.find(dueAttendance({ now })).select("status startAt endAt initiatedByRole +attendance").sort({ _id: 1 }).lean();
  const responses = await AttendanceResponse.find({ appointment: { $in: rows.map(row => row._id) } }).select("appointment participantRole outcome").lean();
  return rows.flatMap(row => {
    const change = attendanceChange(row, responses.filter(response => String(response.appointment) === String(row._id)), now);
    return change ? [{ id: String(row._id), ...change }] : [];
  });
}
export async function processAttendanceBatch({ now, limit = 100, afterId } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("Invalid batch size.");
  const rows = await Appointment.find(dueAttendance({ now, afterId })).select("_id").sort({ _id: 1 }).limit(limit).lean();
  const counts = { attempted: rows.length, changed: 0, skipped: 0, failed: 0 };
  for (const row of rows) {
    try { counts[await processAttendance({ id: row._id, now }) ? "changed" : "skipped"]++; }
    catch (error) { counts[error.code === "APPOINTMENT_CONCURRENT_CHANGE" ? "skipped" : "failed"]++; }
  }
  return { ...counts, nextCursor: rows.at(-1)?._id || null };
}
export async function runAppointmentAttendance({ now = new Date(), batchSize = 100, maxBatches = 1000, stopAt = Infinity, processBatch = processAttendanceBatch } = {}) {
  const total = emptyAttendanceCounts();
  if (!Number.isInteger(maxBatches) || maxBatches < 1) return { ...total, errors: 1, incomplete: 1 };
  let cursor;
  for (let pass = 0; pass < maxBatches && Date.now() < stopAt; pass++) {
    let batch;
    try { batch = await processBatch({ now, limit: batchSize, afterId: cursor }); }
    catch { return { ...total, errors: total.errors + 1, incomplete: 1 }; }
    for (const key of ["attempted", "changed", "skipped", "failed"]) total[key] += batch[key];
    if (!batch.attempted) return total;
    if (!batch.nextCursor || cursor && String(batch.nextCursor) <= String(cursor)) return { ...total, errors: 1, incomplete: 1 };
    cursor = batch.nextCursor;
    if (batch.attempted < batchSize) return total;
  }
  return { ...total, incomplete: 1 };
}
