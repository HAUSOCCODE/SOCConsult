import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { isRecoverableUiError, safeUiError } from "../../client/src/utils/safeUiErrors.js";
const require = createRequire(new URL("../../client/package.json", import.meta.url));
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server"), { transform } = require("esbuild");
const settle = () => new Promise(resolve => setImmediate(resolve));
const elements = tree => !tree || typeof tree !== "object" ? [] : Array.isArray(tree) ? tree.flatMap(elements) : [tree, ...elements(tree.props?.children)];
const button = (tree, text) => elements(tree).find(el => el.type === "button" && el.props.children === text);
async function harness(role = "faculty") {
  const raw = await readFile(new URL("../../client/src/components/appointments/FacultyConsultationsView.jsx", import.meta.url), "utf8");
  const compiled = await transform(raw.replace(/^import.*$/gm, "").replace("export default function", "function"), { loader: "jsx" });
  const state = [], refs = [], effects = [], pending = []; let slot = 0, refSlot = 0;
  const imports = {
    safeUiError, isRecoverableUiError,
    useState: initial => { const i = slot++; if (!(i in state)) state[i] = initial; return [state[i], value => state[i] = typeof value === "function" ? value(state[i]) : value]; },
    useRef: initial => { const i = refSlot++; return refs[i] ||= { current: initial }; }, useEffect: fn => effects.push(fn),
    useAuth: () => ({ user: { role } }), api: (path, options) => new Promise((resolve, reject) => pending.push({ path, options, resolve, reject })),
    window: { addEventListener() {}, removeEventListener() {} }, setInterval: () => 1, clearInterval() {},
    Link: ({ to, children }) => React.createElement("a", { href: to }, children),
    Loading: () => React.createElement("p", null, "Loading"), ErrorState: ({ message, onRetry }) => React.createElement("button", { onClick: onRetry }, message), EmptyState: ({ title }) => React.createElement("p", null, title),
    StatusBadge: ({ status }) => React.createElement("span", null, status), consultationTime: v => v || "Not scheduled",
    DetailLoadingDialog: ({ children }) => React.createElement("section", null, children),
    FacultyAppointmentDetailsModal: ({ children }) => React.createElement("section", null, children), FacultyRescheduleModal: () => null,
    FacultyConsultationRequestModal: () => null, AppointmentRequests: () => null, ConfirmDialog: () => null,
  };
  const Component = new Function("React", ...Object.keys(imports), `${compiled.code};return FacultyConsultationsView;`)(React, ...Object.values(imports));
  return { state, effects, pending, render: (props) => { slot = 0; refSlot = 0; effects.length = 0; return Component(props); }, html: renderToStaticMarkup };
}
const result = { appointments: [{ _id: "first", student: { name: "Student <script>" }, subject: "<img>" }], pagination: { totalPages: 2 } };
test("personal list escapes text, paginates, exposes required sections and loads fresh abortable details", async () => {
  const h = await harness(); assert.match(h.html(h.render()), /Loading/);
  const cleanup = h.effects[0](); h.effects[1]();
  assert.equal(h.pending[0].path, "/appointments/consultations?section=All&page=1");
  h.pending[0].resolve(result); await settle(); let tree = h.render();
  assert.match(h.html(tree), /Student &lt;script&gt;/); assert.match(h.html(tree), /&lt;img&gt;/);
  for (const section of ["All", "Incoming Requests", "Sent Requests", "Upcoming Consultations", "Reschedule Proposals"]) assert.ok(button(tree, section));
  button(tree, "View Details").props.onClick({ currentTarget: { focus() {} } });
  assert.equal(h.pending[1].path, "/appointments/consultations/first"); assert.equal(h.pending[1].options.cache, "no-store");
  tree = h.render(); assert.match(h.html(tree), /Loading consultation details/);
  button(tree, "Close details").props.onClick(); assert.equal(h.pending[1].options.signal.aborted, true);
  h.pending[1].resolve({ appointment: { _id: "stale" } }); await settle(); assert.equal(h.state[4], null);
  tree = h.render(); button(tree, "Next").props.onClick(); assert.equal(h.state[1], 2);
  cleanup(); assert.equal(h.pending[0].options.signal.aborted, true);
});
test("bounded sections link to the correct Faculty and Dean history and expose no inert attendance action", async () => {
  for (const role of ["faculty", "dean"]) {
    const h = await harness(role); h.render(); h.state[0] = "Recently Finalized"; h.state[3] = { data: result };
    let tree = h.render(), html = h.html(tree);
    assert.match(html, /Latest 20 finalized records/); assert.match(html, new RegExp(role === "dean" ? '/dean/faculty/history' : '/faculty/history'));
    assert.equal(button(tree, "Next"), undefined);
    h.state[0] = "Awaiting Attendance Update"; html = h.html(h.render()); assert.match(html, /Submit your attendance response/);
    h.state[0] = "Compatibility"; html = h.html(h.render()); assert.match(html, /Read-only/);
  }
});
test("details use opt-in personal mode, owner eligibility and safe errors; shared defaults remain", async () => {
  const h = await harness(); h.render(); h.state[4] = { appointment: { _id: "a", status: "Confirmed", actions: { propose: false, cancel: false } } }; h.state[5] = "a";
  let tree = h.render(); assert.equal(button(tree, "Propose reschedule"), undefined); assert.equal(button(tree, "Cancel consultation"), undefined);
  h.state[4].appointment.actions = { propose: true, cancel: true }; tree = h.render(); assert.ok(button(tree, "Propose reschedule")); assert.ok(button(tree, "Cancel consultation"));
  assert.ok(elements(tree).find(el => el.props?.personal === true));
  const modal = await readFile(new URL("../../client/src/components/appointments/FacultyAppointmentDetailsModal.jsx", import.meta.url), "utf8"); assert.match(modal, /personal = false/);
  const detail = await readFile(new URL("../../client/src/components/appointments/PersonalConsultationDetails.jsx", import.meta.url), "utf8");
  assert.match(detail, /role="dialog"/); assert.match(detail, /aria-modal="true"/); assert.match(detail, /useDialogFocus/); assert.match(detail, /personalConsultation/);
  assert.doesNotMatch(detail, /student\?\.(email|studentId|program|yearLevel)|\.notes|attendanceSummary|StudentAttendanceResponseForm/);
});

test("cancellation validates reasons, guards synchronous duplicates and refreshes list/details on conflict", async () => {
  for (const role of ["faculty", "dean"]) {
    const h = await harness(role); h.render();
    h.state[4] = { appointment: { _id: "a", status: "Confirmed", __v: 2, actions: { cancel: true } } }; h.state[5] = "a";
    let tree = h.render(); button(tree, "Cancel consultation").props.onClick();
    const dialog = () => elements(h.render()).find(el => el.props?.title === "Cancel consultation");
    for (const reason of ["   ", "x".repeat(501)]) {
      dialog().props.onInputChange(reason); await dialog().props.onConfirm();
      assert.match(dialog().props.inputError, /between 1 and 500/); assert.equal(h.pending.length, 0);
    }
    dialog().props.onInputChange("  Unavailable  ");
    const confirm = dialog().props.onConfirm;
    const work = confirm(); void confirm();
    assert.equal(h.pending.length, 1);
    assert.deepEqual(JSON.parse(h.pending[0].options.body), { status: "Cancelled", reason: "Unavailable", expectedVersion: 2 });
    h.pending[0].reject(new Error("private server error")); await settle();
    assert.equal(h.state[2], 1); assert.equal(h.pending[1].path, "/appointments/consultations/a");
    h.pending[1].resolve({ appointment: { _id: "a", status: "Cancelled", actions: { cancel: false } } }); await work;
    tree = h.render(); assert.equal(button(tree, "Cancel consultation"), undefined);
    assert.match(h.html(tree), /Review the latest/); assert.doesNotMatch(h.html(tree), /private server error/);
    assert.equal(h.pending.length, 2);
  }
});

for (const decision of ["accept", "reject"]) test(`${decision} Student proposal sends the proposal reference and never fails silently`, async () => {
  const label = decision === "accept" ? "Accept" : "Reject";
  const h = await harness(); h.render();
  const appointment = { _id: "a", status: "Reschedule Proposed", __v: 4, proposedAt: "2099-01-01T00:00:00.000Z", actions: { accept_proposal: true, reject_proposal: true } };
  h.state[4] = { appointment }; h.state[5] = "a";
  const choose = () => {
    button(h.render(), `${label} Student Proposal`).props.onClick();
    return elements(h.render()).find(el => el.props?.title === `${label} Student proposal`);
  };
  const work = choose().props.onConfirm();
  assert.equal(h.pending.length, 1); assert.equal(h.pending[0].path, "/appointments/a/proposal-response");
  assert.deepEqual(JSON.parse(h.pending[0].options.body), { decision, proposedAt: appointment.proposedAt, expectedVersion: 4 });
  h.pending[0].resolve({}); await settle();
  h.pending[1].resolve({ appointment: { ...appointment, proposedAt: undefined } }); await work;

  await choose().props.onConfirm();
  assert.equal(h.pending.length, 2, "nothing is sent without the proposal reference");
  const tree = h.render();
  assert.equal(elements(tree).find(el => /Student proposal$/.test(el.props?.title || "")).props.open, false);
  const alert = elements(tree).find(el => el.props?.role === "alert");
  assert.match(String(alert?.props.children), /Your response was not sent/);
});

for (const role of ["faculty", "dean"]) test(role + " calendar reuses fresh details and actions, refreshing calendar and details after success", async () => {
  const h = await harness(role); let changed = 0, closed = 0;
  const selection = { id: "calendar-appointment", opener: { focus() {} } };
  const props = { detailOnly: true, selection, onChanged: () => changed++, onDetailClose: () => closed++ };
  h.render(props); assert.equal(h.effects[0](), undefined); h.effects[2]();
  assert.equal(h.pending.length, 1); assert.equal(h.pending[0].path, "/appointments/consultations/calendar-appointment");
  assert.equal(h.pending[0].options.cache, "no-store");
  h.pending[0].resolve({ appointment: { _id: selection.id, status: "Confirmed", __v: 3, actions: { propose: true, cancel: true } } }); await settle();
  let tree = h.render(props); assert.doesNotMatch(h.html(tree), /My Consultations|Consultation sections/);
  button(tree, "Propose reschedule").props.onClick(); tree = h.render(props);
  const proposal = elements(tree).find(el => el.props?.onSuccess && el.props?.onConflict);
  const proposing = proposal.props.onSuccess(); assert.equal(h.pending[1].path, "/appointments/consultations/calendar-appointment");
  h.pending[1].resolve({ appointment: { _id: selection.id, status: "Confirmed", __v: 4, actions: { cancel: true } } }); await proposing;
  assert.equal(changed, 1);
  tree = h.render(props); button(tree, "Cancel consultation").props.onClick();
  let dialog = elements(h.render(props)).find(el => el.props?.title === "Cancel consultation"); dialog.props.onInputChange("Unavailable");
  dialog = elements(h.render(props)).find(el => el.props?.title === "Cancel consultation"); const cancelling = dialog.props.onConfirm();
  assert.equal(JSON.parse(h.pending[2].options.body).expectedVersion, 4);
  h.pending[2].resolve({}); await settle(); assert.equal(changed, 2);
  h.pending[3].resolve({ appointment: { _id: selection.id, status: "Cancelled", actions: {} } }); await cancelling;
  tree = h.render(props); assert.equal(button(tree, "Cancel consultation"), undefined);
  elements(tree).find(el => el.props?.personal).props.onClose(); assert.equal(closed, 1);
});
