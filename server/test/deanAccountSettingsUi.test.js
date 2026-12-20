import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
const source = path => readFile(new URL(`../../client/src/${path}`, import.meta.url), "utf8");

test("Dean account UI has only approved profile and credential edits and accurate session behavior", async () => {
  const [page, app, picture, password] = await Promise.all(["pages/Dean/DeanAccountSettings.jsx", "App.jsx", "components/profile/ProfilePictureEditor.jsx", "components/profile/ProfileForm.jsx"].map(source));
  assert.match(app, /path="account" element=\{<DeanAccountSettings/);
  assert.match(app, /DeanRouteRedirect to="\/dean\/account"/);
  assert.doesNotMatch(app + page, /SystemSettings|System Settings|settings\/password/);
  const keys = JSON.parse(page.match(/const editable = (\[[^;]+\]);/)[1]);
  assert.deepEqual(keys, ["firstName", "middleName", "lastName", "office", "contactNumber"]);
  for (const text of ["Personal Information", "Account Information", "<ProfilePictureEditor compact", "<SecuritySettings compact", "signed out eight hours after signing in"]) assert.ok(page.includes(text), text);
  assert.doesNotMatch(page, /user\.(studentId|yearLevel)|Not recorded|ConsultIO/);
  assert.match(page, /items.filter/);
  assert.match(page, /formatPersonName\(user\)/);
  assert.match(page, /user.accountStatus \|\| "Status unavailable"/);
  const layout = await source("components/RoleLayout.jsx");
  assert.match(layout, /const displayName = formatPersonName\(user\)/);
  assert.doesNotMatch(layout, /ConsultIO Administrator|SOCConsult Dean/);
  for (const key of ["username", "email", "institutionalId", "employeeId", "position", "specialization", "accountSource", "accountStatus", "passwordChangedAt"]) assert.ok(page.includes(`user.${key}`));
  assert.match(page, /if \(pending.current\) return/); assert.match(page, /disabled=\{saving\}/);
  assert.match(picture, /if \(!selection \|\| pending.current\) return/);
  assert.match(password, /if \(pending.current\) return/);
  assert.match(password, /confirmNewPassword: passwords.confirmPassword/);
  assert.match(password, /api\("\/auth\/change-password"/);
  assert.match(password, /renewsSession: true/);
  assert.match(password, /signs you out on your other devices/);
  assert.doesNotMatch(page, /sessionStorage|login\(|logout\(/);
});

test("a password change stores its new token before a refused older request can end the session", async () => {
  const raw = await source("api/apiClient.js");
  const body = raw.replace(/^const API_URL.*$/m, 'const API_URL = "";').replace("export async function api", "async function api");
  const setup = () => {
    const stored = new Map([["consultio_token", "old"], ["consultio_user", "{}"]]), waiting = new Map(), events = [], sent = [];
    const storage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key) };
    const request = (path, options) => { sent.push([path, options]); return new Promise(resolve => waiting.set(path, (status, data) =>
      resolve({ ok: status < 400, status, json: async () => data, headers: new Headers() }))); };
    const api = new Function("sessionStorage", "window", "fetch", "FormData", "Event", `${body}\nreturn api;`)(
      storage, { dispatchEvent: event => events.push(event.type) }, request, FormData, Event);
    return { api, stored, events, sent, answer: (path, ...reply) => waiting.get(path)(...reply) };
  };
  const settle = () => new Promise(resolve => setTimeout(resolve, 5));

  const h = setup();
  const poll = h.api("/notifications").catch(error => error), change = h.api("/auth/change-password", { method: "PUT", renewsSession: true });
  h.answer("/notifications", 401, {}); assert.equal((await poll).status, 401); await settle();
  assert.deepEqual([h.stored.get("consultio_token"), h.events.length], ["old", 0]);
  h.answer("/auth/change-password", 200, { token: "new" }); await change; await settle();
  assert.deepEqual([h.stored.get("consultio_token"), h.events.length], ["new", 0]);
  assert.equal(Object.hasOwn(h.sent[1][1], "renewsSession"), false);
  const later = h.api("/notifications"); assert.equal(h.sent.at(-1)[1].headers.Authorization, "Bearer new");
  h.answer("/notifications", 401, {}); await assert.rejects(later); assert.deepEqual([h.stored.has("consultio_token"), h.events.length], [false, 1]);

  const refused = setup(), ended = refused.api("/auth/change-password", { method: "PUT", renewsSession: true }).catch(error => error);
  refused.answer("/auth/change-password", 401, {}); await ended; await settle();
  assert.deepEqual([refused.stored.has("consultio_token"), refused.events.length], [false, 1]);

  const signedOut = setup(), late = signedOut.api("/auth/change-password", { method: "PUT", renewsSession: true });
  signedOut.stored.clear(); signedOut.answer("/auth/change-password", 200, { token: "new" }); await late;
  assert.equal(signedOut.stored.has("consultio_token"), false);
});

test("Dean username settings use password verification, safe feedback and persisted setup state", async () => {
  const [page, messages] = await Promise.all(["pages/Dean/DeanAccountSettings.jsx", "utils/deanUiErrors.js"].map(source));
  assert.match(page, /aria-labelledby="sign-in-username-title"/);
  assert.match(page, /name="currentPassword" type="password" autoComplete="current-password"/);
  assert.match(page, /if \(pending.current\) return/);
  assert.match(page, /api\("\/auth\/me\/username"/);
  assert.match(page, /JSON.stringify\(\{ username, currentPassword \}\)/);
  assert.match(page, /setCurrentPassword\(""\)/);
  assert.match(page, /updateUser\(data.user\)/);
  assert.match(page, /deanUiError\(error, "username"\)/);
  assert.match(page, /user.initialCredentials \?\? \{\}/);
  assert.match(page, /\(usernamePending \|\| passwordPending\) &&/);
  assert.match(messages, /USERNAME_TAKEN: 'That username is already in use.'/);
  assert.match(messages, /USERNAME_PASSWORD_INVALID: 'The current password is incorrect.'/);
});

test("password form's actual submission handler suppresses same-tick repeats and clears secrets", async () => {
  const code = await source("components/profile/ProfileForm.jsx");
  const begin = code.indexOf("  const submit = async (event) => {");
  const end = code.indexOf("\n  };", begin);
  const body = code.slice(begin + "  const submit = async (event) => {".length, end);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction("event", "pending", "passwords", "setValidationError", "setSubmitting", "api", "clear", "toast", "onPasswordChanged", "mounted", "user", body);
  let release; const wait = new Promise(resolve => { release = resolve; }); let calls = 0, cleared = 0;
  const pending = { current: false }, passwords = { currentPassword: "OldPassword1", newPassword: "NewPassword2", confirmPassword: "NewPassword2" };
  const args = [{ preventDefault() {} }, pending, passwords, () => {}, () => {}, async () => { calls++; await wait; return {}; }, () => { cleared++; }, { success() {}, error() {} }, undefined, { current: true }, { role: "dean" }];
  const first = run(...args); await run(...args); assert.equal(calls, 1); release(); await first;
  assert.equal(cleared, 1); assert.equal(pending.current, false);
});

test("shared password form checks UTF-8 bytes before sending and accepts the exact boundary", async () => {
  const code = await source("components/profile/ProfileForm.jsx");
  const begin = code.indexOf("  const submit = async (event) => {");
  const end = code.indexOf("\n  };", begin);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const run = new AsyncFunction("event", "pending", "passwords", "setValidationError", "setSubmitting", "api", "clear", "toast", "onPasswordChanged", "mounted", "user", "clearPasswordRecommendation", code.slice(begin + "  const submit = async (event) => {".length, end));
  for (const role of ["student", "faculty", "dean"]) for (const newPassword of ["A1" + "a".repeat(70), "A1" + "é".repeat(35), "A1" + "a".repeat(71), "A1" + "é".repeat(36), "A1" + "😀".repeat(18)]) {
    let calls = 0, error = "";
    await run({ preventDefault() {} }, { current: false }, { currentPassword: " exact historical password ", newPassword, confirmPassword: newPassword },
      value => error = value, () => {}, async (_path, options) => { calls++; assert.equal(JSON.parse(options.body).newPassword, newPassword); },
      () => {}, { success() {}, error() {} }, undefined, { current: true }, { role }, () => {});
    const tooLong = Buffer.byteLength(newPassword, "utf8") > 72;
    assert.equal(calls, tooLong ? 0 : 1);
    assert.equal(error, tooLong ? "New password must be at most 72 UTF-8 bytes." : "");
    assert.ok(!error.includes(newPassword));
  }
  assert.match(code, /Maximum 72 UTF-8 bytes/);
});
