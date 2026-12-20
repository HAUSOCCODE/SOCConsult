import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import handler from "../api/index.js";
import User from "../src/models/User.js";
import AuditLog from "../src/models/AuditLog.js";
import RevokedSession from "../src/models/RevokedSession.js";
import { env } from "../src/config/env.js";
import { provisionedUser } from "../src/services/accountProvisioningService.js";

const SCHOOL_ID = "2023-0417", OWN_PASSWORD = "Their own Passw0rd";
const person = (role, name) => ({ valid: true, role, institutional_id: SCHOOL_ID, first_name: name, last_name: "Reyes", middle_name: "",
  official_email: `${name.toLowerCase()}@${role === "student" ? env.studentDomain : env.facultyDomain}` });

// Existing accounts in memory, served by the deployed entry point (api/index.js) including its
// start-up step. Every way of writing a user is recorded; only the change form may use one.
async function deployed(t) {
  const creator = new mongoose.Types.ObjectId(), accounts = [], writes = [], sessions = new Map();
  for (const [role, name, source] of [["student", "Ana", "csv"], ["faculty", "Ben", "manual"], ["student", "Cris", "csv"]]) {
    const account = (await provisionedUser(person(role, name), { source, creator })).toObject();
    accounts.push({ ...account, id: String(account._id), __v: 0 });
  }
  accounts[2].password = await bcrypt.hash(OWN_PASSWORD, 4);
  accounts.push({ _id: creator, id: String(creator), name: "Dean", role: "dean", username: "dean", accountStatus: "Active",
    registrationStatus: "Approved", approvalMethod: null, password: await bcrypt.hash(OWN_PASSWORD, 4) });
  const copy = () => accounts.map(account => ({ ...account }));
  const chain = read => ({ select() { return this; }, session() { return this; }, then(yes, no) { return Promise.resolve().then(read).then(yes, no); } });
  const find = test => chain(() => { const found = accounts.find(test); return found ? { ...found } : null; });
  t.mock.method(User, "findOne", filter => find(account => Object.entries(filter).every(([key, value]) => account[key] === value)));
  t.mock.method(User, "findById", id => find(account => account.id === String(id)));
  for (const method of ["create", "insertMany", "updateMany", "bulkWrite", "findByIdAndUpdate", "findOneAndUpdate", "findOneAndReplace", "replaceOne", "deleteOne", "deleteMany", "findOneAndDelete", "findByIdAndDelete"])
    t.mock.method(User, method, () => { writes.push(method); throw new Error(`Unexpected write: ${method}`); });
  t.mock.method(User, "updateOne", async (filter, changes) => {
    writes.push({ filter, changes });
    const account = accounts.find(account => account.id === String(filter._id) && account.password === filter.password);
    if (account) Object.assign(account, changes.$set);
    return { matchedCount: Number(Boolean(account)), modifiedCount: Number(Boolean(account)) };
  });
  t.mock.method(AuditLog, "create", async events => events);
  t.mock.method(RevokedSession, "exists", async ({ _id }) => sessions.has(_id) ? { _id } : null);
  t.mock.method(RevokedSession, "updateOne", async ({ _id }, { $setOnInsert }, options) => {
    assert.deepEqual(options, { upsert: true });
    if (!sessions.has(_id)) sessions.set(_id, $setOnInsert.expiresAt);
  });
  // What start-up does on the first request after a deployment.
  const users = User.collection, startup = [];
  t.mock.method(mongoose, "connect", async () => { startup.push("connect"); });
  t.mock.method(mongoose, "startSession", async () => ({ withTransaction: work => work(), async endSession() {}, inTransaction: () => true }));
  t.mock.method(mongoose.connection, "createCollection", async () => {});
  t.mock.method(mongoose.connection, "collection", () => ({ findOne: async () => ({ _id: "dean-initialized" }) }));
  t.mock.method(users, "createIndex", async () => {});
  t.mock.method(users, "find", filter => ({ toArray: async () => accounts.filter(account => filter.role.$in.includes(account.role)) }));
  for (const method of ["insertOne", "updateOne", "replaceOne", "findOneAndUpdate", "bulkWrite"])
    t.mock.method(users, method, async () => { writes.push(`collection.${method}`); });
  t.mock.method(users, "updateMany", async filter => {
    startup.push("updateMany");
    const matched = accounts.filter(account => Object.entries(filter).every(([key, value]) => account[key] === value));
    if (matched.length) writes.push("collection.updateMany");
  });
  delete globalThis.__consultioDatabase.connectionPromise; delete globalThis.__consultioDatabase.initializationPromise;
  const server = createServer((req, res) => {
    res.status = code => { res.statusCode = code; return res; };
    res.json = body => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(body)); };
    return handler(req, res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const request = async (path, { method = "GET", token, body } = {}) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method,
      headers: { "Content-Type": "application/json", Connection: "close", ...(token && { Authorization: `Bearer ${token}` }) },
      ...(body && { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const login = (account, password) => request(`/auth/login/${account.role}`, { method: "POST", body: { identifier: account.email || account.username, password } });
  const change = (token, currentPassword, newPassword) => request("/auth/change-password", { method: "PUT", token, body: { currentPassword, newPassword, confirmNewPassword: newPassword } });
  return { accounts, copy, writes, sessions, startup, request, login, change };
}

test("existing passwords, emails and IDs stay exactly as they are after deploying and signing in, until the change form is submitted", async t => {
  const h = await deployed(t), before = h.copy();
  for (const [index, password] of [[0, SCHOOL_ID], [1, SCHOOL_ID], [2, OWN_PASSWORD], [3, OWN_PASSWORD]]) {
    const account = h.accounts[index], signedIn = await h.login(account, password);
    assert.equal(signedIn.status, 200, "the password they have now still works");
    assert.equal(signedIn.body.user.passwordChangeRequired, password === SCHOOL_ID ? true : undefined);
    const { token } = signedIn.body;
    assert.equal((await h.request("/auth/me", { token })).status, 200);
    if (index === 0) for (const refused of ["short", SCHOOL_ID, "no capital letter 1"]) {
      const answer = await h.change(token, SCHOOL_ID, refused);
      assert.equal(answer.status, 400); assert.equal(answer.body.token, undefined);
    }
    assert.equal((await h.request("/auth/logout", { method: "POST", token })).status, 200);
    assert.equal((await h.login(account, "a wrong guess")).status, 401);
  }
  assert.deepEqual(h.startup, ["connect", "updateMany"], "the real start-up step ran, once");
  assert.deepEqual(h.writes, [], "no request and no start-up step wrote to any account");
  assert.deepEqual(h.accounts, before);

  const { token } = (await h.login(h.accounts[0], SCHOOL_ID)).body;
  assert.equal((await h.change(token, SCHOOL_ID, "MyOwnChoice7")).status, 200);
  assert.equal(h.writes.length, 1);
  const { password, passwordChangedAt, authRevision, ...rest } = h.accounts[0];
  const { password: oldPassword, ...unchanged } = before[0];
  assert.notEqual(password, oldPassword); assert.ok(await bcrypt.compare("MyOwnChoice7", password));
  assert.ok(passwordChangedAt instanceof Date); assert.equal(authRevision, 1);
  assert.deepEqual(rest, unchanged, "email, school ID and everything else are the same");
  assert.deepEqual(h.accounts.slice(1), before.slice(1), "nobody else is affected");
});

test("the server blocks every signed-in route until the first password is replaced, and nobody gets stuck", async t => {
  const h = await deployed(t), student = h.accounts[0];
  const source = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  const files = Object.fromEntries([...source.matchAll(/import (\w+Routes) from "\.\/routes\/(\w+)\.js"/g)].map(([, name, file]) => [name, file]));
  const mounts = [...source.matchAll(/app\.use\("\/api(\/[\w-]+)", (\w+Routes)\)/g)];
  assert.ok(mounts.length >= 13);
  const { token, user } = (await h.login(student, SCHOOL_ID)).body;
  assert.equal(user.passwordChangeRequired, true);
  const routes = [];
  const collect = (router, prefix) => { for (const layer of router.stack) {
    if (layer.route) for (const method of Object.keys(layer.route.methods)) routes.push([method.toUpperCase(), prefix + (layer.route.path === "/" ? "" : layer.route.path)]);
    else if (layer.handle.stack) collect(layer.handle, `${prefix}/account-imports`);
  } };
  for (const [, prefix, name] of mounts) collect((await import(`../src/routes/${files[name]}.js`)).default, prefix);
  assert.ok(routes.length > 60, `checks the real route list (${routes.length})`);
  const open = new Set(["GET /auth/me", "PUT /auth/change-password", "POST /auth/logout"]);
  let blocked = 0;
  for (const [method, path] of routes) {
    if (open.has(`${method} ${path}`) || /^\/(?:public|jobs)\b|^\/auth\/login/.test(path)) continue;
    const answer = await h.request(path.replace(/\{[^}]*\}/g, "").replace(/:\w+/g, student.id), { method, token });
    assert.deepEqual([answer.status, answer.body.code], [403, "PASSWORD_CHANGE_REQUIRED"], `${method} ${path}`);
    blocked++;
  }
  assert.ok(blocked > 55, String(blocked));

  // Their own account, the change itself and logging out all keep working.
  const me = await h.request("/auth/me", { token });
  assert.equal(me.status, 200); assert.equal(me.body.user.passwordChangeRequired, true);
  assert.equal((await h.change(token, "not the current one", "MyOwnChoice7")).status, 400);
  assert.equal((await h.request("/auth/logout", { method: "POST", token })).status, 200);
  const again = (await h.login(student, SCHOOL_ID)).body.token;
  const changed = await h.change(again, SCHOOL_ID, "MyOwnChoice7");
  assert.equal(changed.status, 200);
  // The answer already carries a session that can use everything; the old one is finished.
  assert.equal((await h.request("/auth/me", { token: changed.body.token })).body.user.passwordChangeRequired, undefined);
  assert.notEqual((await h.request("/auth/me", { method: "PUT", token: changed.body.token, body: { role: "dean" } })).status, 403);
  assert.equal((await h.request("/auth/me", { token: again })).status, 401);
  assert.equal((await h.login(student, "MyOwnChoice7")).body.user.passwordChangeRequired, undefined, "they are asked only once");
  assert.equal((await h.login(student, SCHOOL_ID)).status, 401);
});

test("a new password can never be the school ID again, whatever its upper or lower case", async t => {
  const h = await deployed(t), account = h.accounts[2];
  account.institutionalId = "Soc-2023-0417";
  const { token } = (await h.login(account, OWN_PASSWORD)).body;
  for (const refused of ["Soc-2023-0417", "SOC-2023-0417"]) {
    const answer = await h.change(token, OWN_PASSWORD, refused);
    assert.deepEqual([answer.status, answer.body.code], [400, "PASSWORD_IS_SCHOOL_ID"]);
  }
  assert.deepEqual(h.writes, []);
});

test("logging out ends this device's token on the server and leaves the user's other devices signed in", async t => {
  const h = await deployed(t), before = h.copy(), account = h.accounts[2];
  const phone = (await h.login(account, OWN_PASSWORD)).body.token, laptop = (await h.login(account, OWN_PASSWORD)).body.token;
  assert.equal((await h.request("/auth/logout", { method: "POST", token: phone })).status, 200);
  assert.equal((await h.request("/auth/me", { token: phone })).status, 401);
  assert.equal((await h.request("/auth/logout", { method: "POST", token: phone })).status, 401);
  assert.equal((await h.request("/auth/me", { token: laptop })).status, 200);
  const { jti, exp } = jwt.decode(phone);
  assert.deepEqual([...h.sessions], [[jti, new Date(exp * 1000)]], "kept only until the token would expire");
  assert.deepEqual(RevokedSession.schema.indexes().map(([keys, options]) => [keys, options.expireAfterSeconds]), [[{ expiresAt: 1 }, 0]]);
  // Signed in before this version: no ID to cancel, but logging out still answers normally.
  const older = jwt.sign({ sub: account.id, authRevision: 0 }, env.jwtSecret, { expiresIn: "8h" });
  assert.equal((await h.request("/auth/logout", { method: "POST", token: older })).status, 200);
  // Never claim a sign-out the server could not record.
  RevokedSession.updateOne.mock.mockImplementation(async () => { throw new Error("PRIVATE database detail"); });
  const failed = await h.request("/auth/logout", { method: "POST", token: laptop });
  assert.equal(failed.status, 503); assert.doesNotMatch(JSON.stringify(failed.body), /PRIVATE/);
  assert.deepEqual(h.accounts, before); assert.deepEqual(h.writes, []);
});
