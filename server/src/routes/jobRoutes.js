import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { env } from "../config/env.js";
import { runScheduledJobs } from "../services/scheduledJobsService.js";

const router = Router();
const digest = (value) => createHash("sha256").update(value).digest();

// Only the scheduler, or someone on the team, knows CRON_SECRET. Vercel sends it by itself.
function schedulerOnly(req, res, next) {
  res.set("Cache-Control", "no-store");
  if (env.cronSecret.length < 16) {
    console.error("[Jobs] CRON_SECRET is missing or shorter than 16 characters.");
    return res.status(503).json({ message: "Scheduled jobs are not set up." });
  }
  if (!timingSafeEqual(digest(req.headers.authorization || ""), digest(`Bearer ${env.cronSecret}`)))
    return res.status(401).json({ message: "Unauthorized." });
  next();
}

async function runJobs(req, res) {
  // Refuse anything unexpected, so a misspelled dryRun can never start a real run.
  const { dryRun, ...unknown } = req.query;
  if (Object.keys(unknown).length || ![undefined, "true"].includes(dryRun))
    return res.status(400).json({ message: "Use ?dryRun=true, or no options for a real run." });
  const preview = dryRun === "true" || !env.jobsLive;
  const { ok, jobs } = await runScheduledJobs({ dryRun: preview });
  // Counts only: IDs stay in the answer to whoever holds the secret.
  const counts = Object.fromEntries(Object.entries(jobs).map(([name, { changes, ...rest }]) => [name, rest]));
  console[ok ? "info" : "error"](`[Jobs] ${JSON.stringify({ dryRun: preview, ...counts })}`);
  res.status(ok ? 200 : 500).json({ dryRun: preview, live: env.jobsLive,
    ...(preview && !env.jobsLive && { message: "Nothing was changed or sent. Runs stay dry until JOBS_LIVE is set to true." }), jobs });
}

// Vercel Schedules send POST and Vercel Cron sends GET.
router.route("/run").all(schedulerOnly).get(runJobs).post(runJobs);
export default router;
