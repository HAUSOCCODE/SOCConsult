import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import app from "../src/app.js";
import Notification from "../src/models/Notification.js";
import { env } from "../src/config/env.js";
import { attendanceEnrollment } from "../src/config/attendance.js";
import { runScheduledJobs } from "../src/services/scheduledJobsService.js";
import { resetEmailTransportFactoryForTests, setEmailTransportFactoryForTests } from "../src/services/emailService.js";
import { addSlot, appointmentHarness, clone, fixture } from "./helpers/appointmentHarness.js";

const HOUR = 3600000, SECRET = "only-for-this-test-0123456789";
const notificationIndex = { key: { recipient: 1, deduplicationKey: 1 }, unique: true };

// One consultation for every case a run has to tell apart, with real email addresses behind them.
async function setup(t, { live = true, secret = SECRET, indexes = [notificationIndex] } = {}) {
  const h = appointmentHarness(), emails = [], logs = [], previous = { ...env }, names = {};
  Object.assign(env, { cronSecret: secret, jobsLive: live, smtpHost: "smtp.example.test", smtpUser: "mock", smtpPass: "mock",
    emailFrom: "sender@example.test", clientUrl: "https://socconsult.example.test" });
  setEmailTransportFactoryForTests(() => ({ async sendMail(message) { emails.push(`${message.to} ${message.subject}`); } }));
  for (const method of ["info", "warn", "error"]) t.mock.method(console, method, (...args) => logs.push(args.join(" ")));
  t.mock.method(Notification.collection, "indexes", async () => indexes);
  t.mock.method(Notification, "find", filter => ({ select() { return this; }, async lean() {
    return clone(h.state.notifications.filter(row => filter.type.$in.includes(row.type) && filter.relatedEntityId.$in.map(String).includes(String(row.relatedEntityId)))); } }));
  const add = (name, status, startsIn, { enrolled = status !== "Pending" } = {}) => {
    const startAt = new Date(Date.now() + startsIn * HOUR), endAt = new Date(+startAt + HOUR / 2);
    const record = fixture({ status, startAt, endAt, initiatedByRole: "student",
      ...(enrolled && { attendance: attendanceEnrollment(endAt, { initiatedByRole: "student" }) }) });
    h.state.appointments.push(record); addSlot(h, record); names[record._id] = name;
    for (const role of ["student", "faculty"])
      h.state.users.push({ _id: record[role], role, accountStatus: "Active", email: `${role}-${name.replaceAll(" ", "-")}@example.test`, password: "unchanged", schedulingRevision: 4 });
    return record;
  };
  add("overdue request", "Pending", -1); add("future request", "Pending", 48);
  add("just ended", "Confirmed", -2); add("ended long ago", "Confirmed", -72);
  add("no report in time", "Awaiting Attendance Update", -60); add("still open", "Awaiting Attendance Update", -3);
  add("tomorrow", "Confirmed", 5); add("next week", "Confirmed", 150); add("before attendance existed", "Confirmed", -500, { enrolled: false });
  const server = await new Promise(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); Object.assign(env, previous); resetEmailTransportFactoryForTests(); h.restore(); });
  const run = async (query = "", { method = "POST", authorization = `Bearer ${SECRET}` } = {}) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/jobs/run${query}`, { method, headers: { Connection: "close", ...(authorization && { Authorization: authorization }) } });
    return { status: res.status, cache: res.headers.get("cache-control"), body: await res.json() };
  };
  const statuses = () => Object.fromEntries(h.state.appointments.map(row => [names[row._id], row.status]));
  // Readable version of a dry-run answer: { job: { "new status": [names] } }
  const planned = jobs => Object.fromEntries(Object.entries(jobs).map(([job, { changes }]) =>
    [job, Object.fromEntries(Object.entries(changes).map(([to, { ids }]) => [to, ids.map(id => names[id]).sort()]))]));
  return { ...h, emails, logs, run, statuses, planned, add };
}
const changed = { "overdue request": "Expired", "just ended": "Awaiting Attendance Update", "ended long ago": "Attendance Review", "no report in time": "Attendance Review" };

test("only a caller with the secret can start a run, and it must be set up first", async t => {
  const h = await setup(t), before = clone(h.state);
  for (const authorization of ["", "Bearer wrong", SECRET, `Bearer ${SECRET}x`, `bearer ${SECRET}`])
    for (const method of ["GET", "POST"]) assert.equal((await h.run("", { method, authorization })).status, 401, authorization);
  for (const secret of ["", "too-short"]) {
    env.cronSecret = secret;
    for (const authorization of ["", "Bearer ", `Bearer ${secret}`]) assert.equal((await h.run("", { authorization })).status, 503);
  }
  env.cronSecret = SECRET;
  // A misspelled dry run must never turn into a real one.
  for (const query of ["?dryrun=true", "?dryRun=false", "?dryRun=1", "?dryRun", "?dry-run=true", "?dryRun=true&dryRun=true"]) assert.equal((await h.run(query)).status, 400, query);
  assert.deepEqual(h.state, before); assert.deepEqual(h.emails, []);
});

test("a dry run lists exactly what the next real run changes, and touches nothing", async t => {
  const h = await setup(t), before = clone(h.state), statusesBefore = h.statuses();
  for (const method of ["GET", "POST"]) {
    const { status, cache, body } = await h.run("?dryRun=true", { method });
    assert.deepEqual([status, cache, body.dryRun, body.live], [200, "no-store", true, true]);
    assert.deepEqual(h.planned(body.jobs), { reminders: { "Reminder sent": ["tomorrow"] }, expiredRequests: { Expired: ["overdue request"] },
      attendance: { "Awaiting Attendance Update": ["just ended"], "Attendance Review": ["ended long ago", "no report in time"] } });
    assert.deepEqual(Object.values(body.jobs).map(job => [job.count, job.emailsAtMost]), [[1, 2], [1, 2], [3, 5]]);
  }
  assert.deepEqual(h.state, before, "no status, notification, audit entry or account changed");
  assert.deepEqual(h.emails, []);
  assert.doesNotMatch(h.logs.join(), new RegExp(before.appointments.map(row => row._id).join("|")), "IDs stay out of the server log");

  assert.equal((await h.run()).status, 200);
  assert.deepEqual(h.statuses(), { ...statusesBefore, ...changed });
  assert.equal(h.emails.length, 9, "the dry run counted the emails correctly");
});

test("every run stays dry until JOBS_LIVE is turned on, also the scheduled ones", async t => {
  const h = await setup(t, { live: false }), before = clone(h.state);
  for (const method of ["GET", "POST"]) {
    const { status, body } = await h.run("", { method });
    assert.equal(status, 200); assert.equal(body.dryRun, true); assert.equal(body.live, false); assert.match(body.message, /JOBS_LIVE/);
  }
  assert.deepEqual(h.state, before); assert.deepEqual(h.emails, []);
});

test("running twice in a row, or twice at the same moment, changes and emails everything once", async t => {
  for (const together of [false, true]) await t.test(together ? "same moment" : "in a row", async t => {
    const h = await setup(t), statusesBefore = h.statuses(), accounts = clone(h.state.users);
    const answers = together ? await Promise.all([h.run(), h.run("", { method: "GET" })]) : [await h.run(), await h.run()];
    assert.deepEqual(answers.map(answer => answer.status), [200, 200]);
    const total = (job, key) => answers.reduce((sum, { body }) => sum + body.jobs[job][key], 0);
    assert.deepEqual([total("expiredRequests", "changed"), total("attendance", "changed"), total("reminders", "errors")], [1, 3, 0]);
    assert.deepEqual(h.statuses(), { ...statusesBefore, ...changed });
    assert.equal(h.emails.length, 9); assert.equal(new Set(h.emails).size, 9, "nobody gets the same email twice");
    const notices = h.state.notifications.map(row => `${row.recipient} ${row.type}`);
    assert.equal(new Set(notices).size, notices.length);
    for (const row of h.state.appointments) assert.equal(new Set(row.statusHistory.map(entry => entry.newStatus)).size, row.statusHistory.length);
    // Clearing notifications does not bring the reminder back.
    h.state.notifications.length = 0; await h.run();
    assert.equal(h.emails.length, 9);
    assert.deepEqual(h.state.users, accounts, "the jobs never write to an account"); assert.deepEqual(h.lockCalls, []);
  });
});

test("a missing index or a database problem stops only that job and is reported without details", async t => {
  const h = await setup(t, { indexes: [] });
  for (const query of ["?dryRun=true", ""]) {
    const { status, body } = await h.run(query);
    assert.equal(status, 500); assert.match(body.jobs.reminders.problem, /database indexes/);
  }
  assert.deepEqual(h.emails.filter(email => email.includes("tomorrow")), [], "no reminders without protection against doubles");
  assert.equal(h.statuses()["overdue request"], "Expired", "the other jobs still ran");
});

test("a long backlog stops before the host's time limit and continues in the next run", async t => {
  const h = await setup(t);
  for (let i = 0; i < 14; i++) h.add(`backlog ${i}`, "Pending", -10 - i);
  const left = () => Object.values(h.statuses()).filter(status => status === "Pending").length;
  const stopped = await runScheduledJobs({ dryRun: false, budgetMs: 0 });
  assert.deepEqual(Object.values(stopped.jobs).map(job => job.incomplete), [1, 1, 1]); assert.equal(left(), 16);
  const done = await runScheduledJobs({ dryRun: false });
  assert.deepEqual(Object.values(done.jobs).map(job => job.incomplete), [0, 0, 0]); assert.equal(left(), 1);
});

test("the deployment runs the jobs every 15 minutes, with a daily run as the fallback", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.values(config.schedules), [{ schedule: "*/15 * * * *", path: "/api/jobs/run" }]);
  assert.deepEqual(config.crons.map(cron => cron.path), ["/api/jobs/run"]);
  assert.match(config.crons[0].schedule, /^\d+ \d+ \* \* \*$/, "the free plan allows one Cron run a day");
});
