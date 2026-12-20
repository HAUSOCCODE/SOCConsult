import assert from "node:assert/strict";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import app from "../src/app.js";
import User from "../src/models/User.js";
import AuditLog from "../src/models/AuditLog.js";

const chain = value => ({ select: async () => value });
const limited = { message: "Too many authentication attempts. Please try again later." };
async function harness() {
  const originals = [User.findOne, AuditLog.create];
  const id = new mongoose.Types.ObjectId();
  const account = { _id: id, id: String(id), role: "student", accountStatus: "Active", registrationStatus: "Approved",
    email: "ana@student.hau.edu.ph", password: await bcrypt.hash("Correct-1", 4) };
  // An unknown Dean username is refused without a password comparison, so many failures stay quick.
  User.findOne = filter => chain(filter.email === account.email ? account : null);
  AuditLog.create = async event => event;
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  const login = (address, role, identifier, password = "wrong") => fetch(`http://127.0.0.1:${server.address().port}/api/auth/login/${role}`, {
    method: "POST", headers: { "Content-Type": "application/json", Connection: "close", "X-Forwarded-For": address },
    body: JSON.stringify({ identifier, password }) });
  return { account, login, close: async () => { await new Promise(resolve => server.close(resolve)); [User.findOne, AuditLog.create] = originals; } };
}

test("successful sign-ins from one shared address are never limited", async () => {
  const h = await harness();
  try {
    for (let i = 0; i < 120; i++) assert.equal((await h.login("203.0.113.1", "student", h.account.email, "Correct-1")).status, 200, `sign-in ${i + 1}`);
  } finally { await h.close(); }
});

test("ten failures block one account at one address, and nobody else", async () => {
  const h = await harness();
  try {
    for (let i = 0; i < 10; i++) assert.equal((await h.login("203.0.113.2", "dean", "management")).status, 401);
    for (const identifier of ["management", " MANAGEMENT "]) {
      const response = await h.login("203.0.113.2", "dean", identifier);
      assert.equal(response.status, 429); assert.deepEqual(await response.json(), limited);
      assert.ok(Number(response.headers.get("Retry-After")) > 0);
    }
    assert.equal((await h.login("203.0.113.2", "student", h.account.email, "Correct-1")).status, 200);
    assert.equal((await h.login("203.0.113.3", "dean", "management")).status, 401);
  } finally { await h.close(); }
});

test("one address is blocked after a hundred failures, and repeated blocked tries do not add to them", async () => {
  const h = await harness();
  try {
    for (let i = 0; i < 10; i++) await h.login("203.0.113.4", "dean", "blocked");
    for (let i = 0; i < 100; i++) assert.equal((await h.login("203.0.113.4", "dean", "blocked")).status, 429);
    for (let i = 0; i < 90; i++) assert.equal((await h.login("203.0.113.4", "dean", `account-${i}`)).status, 401, `failure ${i + 11}`);
    assert.equal((await h.login("203.0.113.4", "dean", "another")).status, 429);
    assert.equal((await h.login("203.0.113.5", "dean", "another")).status, 401);
  } finally { await h.close(); }
});

test("a database problem does not use up sign-in attempts", async () => {
  const h = await harness(), findOne = User.findOne;
  try {
    User.findOne = () => { throw new Error("Unavailable"); };
    for (let i = 0; i < 12; i++) assert.equal((await h.login("203.0.113.6", "faculty", "ana@hau.edu.ph")).status, 503);
    User.findOne = findOne;
    assert.equal((await h.login("203.0.113.6", "faculty", "ana@hau.edu.ph")).status, 401);
  } finally { await h.close(); }
});
