import { assertAttendanceIndexes } from "../models/AttendanceResponse.js";
import { assertNotificationIndex } from "../models/Notification.js";
import { previewAppointmentExpiration, runAppointmentExpiration } from "./availabilityExpirationService.js";
import { previewAppointmentAttendance, runAppointmentAttendance } from "./attendanceProcessingService.js";
import { previewConsultationReminders, processConsultationReminders } from "./consultationReminderService.js";

// The host stops a run after 300 seconds. Stop starting new work well before that; whatever
// is left is picked up by the next run.
const RUN_BUDGET_MS = 200_000;
const BATCH = 10;

// Reminders go first: they are the only ones that are useless when late.
const JOBS = {
  reminders: { check: assertNotificationIndex, preview: previewConsultationReminders,
    run: ({ now, stopAt }) => processConsultationReminders({ now, stopAt, limit: BATCH }) },
  expiredRequests: { preview: previewAppointmentExpiration,
    run: ({ now, stopAt }) => runAppointmentExpiration({ now, stopAt, batchSize: BATCH }) },
  attendance: { check: assertAttendanceIndexes, preview: previewAppointmentAttendance,
    run: ({ now, stopAt }) => runAppointmentAttendance({ now, stopAt, batchSize: BATCH }) },
};

const report = (changes) => ({
  count: changes.length,
  emailsAtMost: changes.reduce((total, change) => total + change.emails, 0),
  changes: Object.fromEntries([...new Set(changes.map((change) => change.to))].map((to) => {
    const ids = changes.filter((change) => change.to === to).map((change) => change.id);
    return [to, { count: ids.length, ids }];
  })),
});

// One job's problem never stops the others. Error details stay out of the answer and the
// log, because they can contain connection details or consultation content.
export async function runScheduledJobs({ dryRun, now = new Date(), budgetMs = RUN_BUDGET_MS } = {}) {
  const stopAt = Date.now() + budgetMs, jobs = {};
  let ok = true;
  for (const [name, { check, preview, run }] of Object.entries(JOBS)) {
    let step = "database indexes";
    try {
      await check?.();
      step = dryRun ? "reading" : "running";
      jobs[name] = dryRun ? report(await preview({ now })) : await run({ now, stopAt });
      if (jobs[name].failed || jobs[name].errors) ok = false;
    } catch {
      jobs[name] = { problem: `Stopped at: ${step}. Nothing was changed by this job.` };
      ok = false;
    }
  }
  return { ok, jobs };
}
