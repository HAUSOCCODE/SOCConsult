// Run with node server/test/flexibleCsvImport.browser.mjs.
// Vite serves the real UI. The loopback API uses synthetic data and the real CSV services.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "../../client/node_modules/vite/dist/node/index.js";
import { inspectCsv } from "../src/services/csvInspectionService.js";
import { validateMappedCsv } from "../src/services/csvMappingService.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const output = resolve(process.env.CSV_BROWSER_OUTPUT || resolve(root, "artifacts/smart-csv-import"));
const profile = await mkdtemp(resolve(tmpdir(), "socconsult-csv-ui-"));
const requests = [], previews = new Map();
const users = [{ _id: "fixture-user", name: "Alex Example", role: "student", email: "alex@student.example.test",
  institutionalId: "FIX-001", accountStatus: "Active", registrationStatus: "Approved", accountSource: "manual" }];
const findUsers = async (ids, emails) => users.filter((user) => ids.includes(user.institutionalId) || emails.includes(user.email));
let sequence = 0;
const fixture = createHttpServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const path = url.pathname;
  const method = req.method;
  const reply = (body, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  try {
    requests.push({ path, method });
    if (path === "/api/auth/me") return reply({ user: { id: "fixture-dean", name: "Fixture Dean", role: "dean", accountStatus: "Active" } });
    if (path === "/api/dean/users") return reply({ users, pagination: { page: 1, total: users.length, totalPages: 1 } });
    const prefix = "/api/dean/account-imports";
    if (!path.startsWith(prefix)) return reply({ notifications: [], unreadCount: 0 });
    const endpoint = path.slice(prefix.length);
    if (endpoint.endsWith("/invalidate")) {
      previews.get(endpoint.split("/")[1]).status = "invalidated";
      return reply({ invalidated: true });
    }
    if (endpoint.endsWith("/confirm")) {
      const preview = previews.get(endpoint.split("/")[1]);
      if (!preview?.canConfirm || preview.status !== "validated") return reply({ code: "PREVIEW_INVALID" }, 409);
      preview.status = "completed";
      for (const row of preview.rows)
        users.push({ _id: String(users.length + 1), name: row.fullName, email: row.official_email,
          institutionalId: row.institutional_id, role: row.role, registrationStatus: "Approved", accountStatus: "Active", accountSource: "csv" });
      const students = preview.rows.filter(({ role }) => role === "student").length;
      return reply({ importId: preview.previewId, status: "completed", totalRows: preview.rows.length,
        successfulRows: preview.rows.length, failedRows: 0, studentCount: students, facultyCount: preview.rows.length - students,
        importedAt: new Date().toISOString() }, 201);
    }
    if (method === "GET") return reply(previews.get(endpoint.slice(1)) ?? { code: "PREVIEW_UNAVAILABLE" });
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = new Response(Buffer.concat(chunks), { headers: { "Content-Type": req.headers["content-type"] } });
    const form = await body.formData();
    const file = form.get("file");
    const buffer = Buffer.from(await file.arrayBuffer());
    const input = JSON.parse(form.get("mapping"));
    if (endpoint === "/inspect") return reply(inspectCsv(buffer).inspection);
    if (endpoint === "/validate") {
      const result = await validateMappedCsv(buffer, input, { studentDomain: "student.example.test", facultyDomain: "faculty.example.test", findUsers });
      const previewId = "preview-" + ++sequence;
      const preview = { ...result, previewId, status: "validated", displayFilename: file.name, expiresAt: new Date(Date.now() + 300000).toISOString() };
      previews.set(previewId, preview);
      return reply(preview);
    }
    return reply({ code: "PREVIEW_UNAVAILABLE" }, 404);
  } catch (error) {
    return reply({ code: error.code || "CSV_INVALID" }, 400);
  }
});

let vite, chrome, socket;
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
try {
  await mkdir(output, { recursive: true });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  process.chdir(resolve(root, "client"));
  process.env.VITE_API_URL = "/api";
  vite = await createServer({ root: resolve(root, "client"), envFile: false,
    server: { host: "127.0.0.1", port: 0, proxy: { "/api": "http://127.0.0.1:" + fixture.address().port } } });
  await vite.listen();
  const port = vite.httpServer.address().port;
  chrome = spawn(process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
  ], { windowsHide: true, stdio: "ignore" });
  let browser;
  for (let i = 0; i < 100; i++) {
    try {
      const [debugPort] = (await readFile(resolve(profile, "DevToolsActivePort"), "utf8")).split("\n");
      browser = await (await fetch("http://127.0.0.1:" + debugPort + "/json/list")).json();
      break;
    } catch { await delay(100); }
  }
  assert.ok(browser, "Chrome debugging endpoint started");
  socket = new WebSocket(browser.find((page) => page.type === "page").webSocketDebuggerUrl);
  await new Promise((done, reject) => { socket.onopen = done; socket.onerror = reject; });
  let seq = 0;
  const pending = new Map(), exceptions = [], keyWarnings = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.text);
    if (message.method === "Runtime.consoleAPICalled") {
      const note = message.params.args.map(({ value }) => value).join(" ");
      if (/same key|unique.{0,15}key/i.test(note)) keyWarnings.push(note);
    }
    if (message.id) {
      const task = pending.get(message.id); pending.delete(message.id);
      if (message.error) task.reject(new Error(JSON.stringify(message.error))); else task.resolve(message.result);
    }
  };
  const command = (method, params = {}) => new Promise((done, reject) => {
    const id = ++seq; pending.set(id, { resolve: done, reject }); socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = async (expression) => {
    for (let i = 0; i < 300; i++) { if (await evaluate("Boolean(" + expression + ")")) return; await delay(50); }
    throw new Error("Timed out: " + expression + ". " + (await evaluate("location.href + ' ' + (document.querySelector('#csv-upload-error')?.textContent || '')")) +
      ". Last requests: " + JSON.stringify(requests.slice(-6)));
  };
  await command("Page.enable");
  await command("Runtime.enable");
  await command("Page.addScriptToEvaluateOnNewDocument", { source: String.raw`
    sessionStorage.setItem('consultio_token', 'test-only');
    window.button = (text) => [...document.querySelectorAll('button')].find((item) =>
      item.getClientRects().length && !item.matches(':disabled') && item.textContent.trim() === text);
    window.control = (label) => [...document.querySelectorAll('#csv-import label')].find((item) =>
      item.getClientRects().length && [...item.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
        .map(node => node.textContent).join('').trim() === label)?.querySelector('input,select');
    window.choose = (label, value) => {
      const field = control(label);
      const select = field.tagName === 'SELECT';
      const prototype = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(field, value);
      field.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }));
    };
    window.upload = (source, name, drop) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([source], name, { type: 'text/csv' }));
      const input = document.querySelector('#csv-file');
      if (drop) {
        input.parentElement.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
        return;
      }
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
  ` });
  const click = async (label) => {
    const selector = "button(" + JSON.stringify(label) + ")";
    await wait(selector);
    await evaluate(selector + ".click()");
  };
  const choose = (label, value) => evaluate("choose(" + JSON.stringify(label) + "," + JSON.stringify(value) + ")");
  const upload = async (source, name, drop = false) => {
    await wait("document.querySelector('#csv-file:not(:disabled)')?.getClientRects().length");
    return evaluate("upload(" + JSON.stringify(source) + "," + JSON.stringify(name) + "," + drop + ")");
  };
  const preview = "document.querySelector('[aria-label=\"CSV validation preview\"]')";
  const current = (stage) => "document.querySelector('#csv-import [aria-current=step]')?.lastChild.textContent.trim() === " + JSON.stringify(stage);
  const capture = async (stage) => {
    for (const [width, height] of [[375, 812], [768, 1024], [1440, 1000]]) {
      await command("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate("window.scrollTo({ top: 0, behavior: 'instant' })");
      await delay(350);
      const overflow = await evaluate(`document.documentElement.scrollWidth <= innerWidth ? null :
        [...document.querySelectorAll('#csv-import :is(details,section,fieldset,form,summary,button,input,select,label,div)')]
          .filter(el => el.getBoundingClientRect().right > innerWidth).slice(0, 10)
          .map(el => [el.tagName, el.className, Math.round(el.getBoundingClientRect().right)])`);
      assert.equal(overflow, null, stage + " at " + width + " " + JSON.stringify(overflow));
      const screenshot = await command("Page.captureScreenshot", { captureBeyondViewport: true });
      await writeFile(resolve(output, stage + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
    }
  };

  await command("Page.navigate", { url: "http://127.0.0.1:" + port + "/dean/users" });
  await wait("button('Import Accounts') && document.querySelector('#user-accounts-title')");
  assert.equal(await evaluate("!!document.querySelector('#csv-import')"), false);
  assert.equal(await evaluate("document.querySelector('#user-accounts-title').parentElement.textContent.includes('Audit logs')"), false);
  await capture("01-account-management");
  await click("Import Accounts");
  await wait(current("Upload"));
  assert.equal(await evaluate("!!document.querySelector('#user-accounts-title') || !!button('Create Account')"), false);
  assert.equal(await evaluate("!!document.querySelector('#csv-import a[download]')"), true);
  assert.equal(await evaluate("document.querySelector('#csv-import').innerText.includes('Advanced settings')"), false);
  assert.equal(await evaluate(`(async () => {
    const url = document.querySelector('#csv-import a[download]').href;
    const response = await fetch(url);
    return response.ok && (await response.text()).startsWith('institutional_id,first_name');
  })()`), true);
  await capture("02-upload");
  await click("Cancel import");
  await wait("document.querySelector('#user-accounts-title') && !document.querySelector('#csv-import') && document.activeElement?.textContent.trim() === 'Import Accounts'");
  await click("Import Accounts");
  const standard = [
    "institutional_id,first_name,middle_name,last_name,official_email,role",
    "00042,Casey,M.,Example,casey@student.example.test,Student",
    "00043,Robin,,Example,robin@faculty.example.test,Faculty",
  ].join("\n");
  await upload(standard, "standard-fixture.csv", true);
  await wait(preview);
  assert.equal(await evaluate(current("Review")), true);
  assert.equal(await evaluate("!!document.querySelector('#user-accounts-title') || !!button('Create Account')"), false);
  assert.equal(await evaluate("document.querySelectorAll('#csv-import select,#csv-import details').length"), 0);
  assert.equal(await evaluate(preview + ".innerText.includes('00042')"), true);
  assert.equal(await evaluate(preview + ".innerText.includes('Casey M. Example')"), true);
  await capture("03-automatic-review");
  await click("Replace file");
  const middleAmbiguity = "ID Number,Given Name,Surname,Email Address,User Type,Middle Name,Middle Initial\n00050,Kai,Example,kai@student.example.test,Student,River,R.";
  const validations = () => requests.filter(({ path }) => path.endsWith("/validate")).length;
  for (const choice of ["blank", "5"]) {
    const before = validations();
    await upload(middleAmbiguity, "middle-name-fixture.csv");
    await wait("control('Middle name (optional)')");
    assert.equal(await evaluate("!!(" + preview + ") || !!button('Preview accounts')"), false);
    assert.equal(validations(), before);
    await choose("Middle name (optional)", choice);
    await click("Preview accounts");
    await wait(preview + "?.innerText.includes(" + JSON.stringify(choice === "blank" ? "Kai Example" : "Kai River Example") + ")");
    await click("Replace file");
  }
  const unmatched = "ID Number,Given Name,Surname,Delivery,User Type\n00051,Ari,Example,ari@student.example.test,Student";
  await upload(unmatched, "unmatched-fixture.csv");
  await wait("control('Official email')");
  assert.equal(await evaluate("!!control('First name') || !!(" + preview + ")"), false);
  await capture("04-unmatched-column");
  await choose("Official email", "3");
  await click("Preview accounts");
  await wait(preview);
  const superseded = await evaluate("new URL(location.href).searchParams.get('preview')");
  await click("Correct account mapping");
  await wait("control('Account detail to correct')");
  assert.equal(previews.get(superseded).status, "invalidated");
  await choose("Account detail to correct", "role");
  await choose("Account types", "faculty");
  assert.equal(await evaluate("!!(" + preview + ") || !!button('Continue to confirmation')"), false);
  await click("Preview accounts");
  await wait(preview + "?.innerText.includes('official email domain')");
  await click("Replace file");
  await upload('Report summary\nID Number,Given Name,Surname,Email Address,User Type\n00057,Ari,Reyes,ari@faculty.example.test,Instructor', "cover.csv");
  await wait("document.querySelector('#csv-upload-error') && document.querySelector('#csv-file:not(:disabled)')");
  await upload('Employee ID;Full Name;Email Address;User Type\n00057;"Reyes, Ari A.";ari@faculty.example.test;Instructor', "faculty.csv");
  await wait("button('Continue to confirmation')");
  assert.equal(requests.some(({ path }) => path.endsWith("/confirm")), false);
  await click("Continue to confirmation");
  await wait(current("Confirm") + " && document.activeElement?.textContent.trim() === 'Confirm import'");
  assert.equal(await evaluate("!!(" + preview + ") || !!document.querySelector('#user-accounts-title') || !!document.querySelector('[role=dialog]')"), false);
  await click("Back to review");
  await wait(preview);
  await click("Continue to confirmation");
  await wait(current("Confirm") + " && document.activeElement?.textContent.trim() === 'Confirm import'");
  await capture("05-confirmation");
  const loadsBefore = requests.filter(({ path }) => path === "/api/dean/users").length;
  for (let index = 0; index < 2; index++) {
    for (const type of ["keyDown", "keyUp"])
      await command("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  }
  assert.equal(await evaluate("document.activeElement.textContent.trim()"), "Import 1 Account");
  await command("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " });
  await command("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await wait("!document.querySelector('#csv-import') && document.querySelector('#user-accounts-title') && document.querySelector('main').innerText.includes('Ari A. Reyes')");
  assert.equal(await evaluate("document.body.innerText.includes('1 account imported successfully.')"), true);
  assert.ok(requests.filter(({ path }) => path === "/api/dean/users").length > loadsBefore);
  assert.equal(requests.filter(({ path }) => path.endsWith("/confirm")).length, 1);
  await click("Import Accounts");
  await upload("ID Number,Given Name,Surname,Email Address,User Type\n00057,Ari,Reyes,ari@faculty.example.test,Faculty", "duplicate-fixture.csv");
  await wait(preview + "?.innerText.includes('already belong')");
  assert.equal(await evaluate("!!button('Continue to confirmation')"), false);
  await click("Cancel import");
  await wait("!document.querySelector('#csv-import')");
  assert.deepEqual(exceptions, []);
  assert.deepEqual(keyWarnings, []);
  console.log("PASS: automatic review, unmatched columns, middle-name decisions, keyboard confirmation, directory refresh, and all five views at 375, 768, and 1440 px.");
} finally {
  socket?.close();
  if (chrome) { chrome.kill(); await delay(400); }
  await vite?.close();
  await new Promise((done) => fixture.close(done));
  assert.equal(dirname(profile), resolve(tmpdir()));
  assert.ok(basename(profile).startsWith("socconsult-csv-ui-"));
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
