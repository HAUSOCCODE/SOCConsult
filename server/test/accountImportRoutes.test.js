import AuditLog from "../src/models/AuditLog.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import app from "../src/app.js";
import { env } from "../src/config/env.js";
import User from "../src/models/User.js";
import Notification from "../src/models/Notification.js";
import AccountImport from "../src/models/AccountImport.js";
const csv =
  "institutional_id,first_name,last_name,official_email,role\n0001,Juan,Santos,j@student.hau.edu.ph,student";
test("authenticated upload, ownership, expiration, limits and no User writes", async () => {
  const originals = [];
  const patch = (object, key, value) => {
    originals.push([object, key, object[key]]);
    object[key] = value;
  };
  const owner = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId();
  let role = "dean",
    activeId = owner;
  const previews = [];
  let protectedReads = 0;
  const audits = [];
  const session = { async withTransaction(work) { return work(); }, async endSession() {} };
  patch(mongoose, "startSession", async () => session);
  patch(AuditLog, "create", async (values, options) => {
    const records = Array.isArray(values) ? values : [values];
    for (const record of records) {
      if (record.relatedEntityType === "AccountImport") assert.equal(options.session, session);
      await new AuditLog(record).validate(); audits.push(record);
    }
    return values;
  });
  const notifications = [];
  patch(Notification, "create", async records => { notifications.push(...records); return records; });
  patch(User, "findById", async () => ({
    _id: activeId,
    id: String(activeId),
    role,
    accountStatus: "Active",
    registrationStatus: "Approved",
  }));
  patch(User, "find", (query) => {
    protectedReads++;
    assert.deepEqual(Object.keys(query.$or[0]), ["studentId"]);
    assert.deepEqual(Object.keys(query.$or[1]), ["employeeId"]);
    return {
      select(fields) {
        assert.equal(fields, "institutionalId studentId employeeId email username -_id");
        return this;
      },
      lean: async () => [],
    };
  });
  for (const method of [
    "create",
    "insertMany",
    "updateOne",
    "updateMany",
    "findOneAndUpdate",
    "deleteOne",
    "deleteMany",
    "bulkWrite",
  ])
    patch(User, method, () => assert.fail(`User write: ${method}`));
  patch(User.prototype, "save", () => assert.fail("User save"));
  patch(AccountImport, "create", async ([data], options) => {
    assert.equal(options.session, session);
    const model = new AccountImport(data);
    assert.equal(model.validateSync(), undefined);
    assert.doesNotMatch(
      JSON.stringify(data),
      /password|token|originalname|buffer/i,
    );
    previews.push(data);
    return [model];
  });
  patch(AccountImport, "findOne", (query) => {
    protectedReads++;
    return {
      select() { return this; },
      lean: async () => previews.find(
        (p) => p.previewId === query.previewId &&
          String(p.owner) === String(query.owner) &&
          p.expiresAt > query.$or[1].expiresAt.$gt,
      ) || null,
    };
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/dean/account-imports`;
  const call = async (path, body, authenticated = true) => {
    const encoded = body
      ? new Request(base + path, { method: "POST", body })
      : null;
    const bytes = encoded ? await encoded.arrayBuffer() : null;
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(encoded
          ? { "Content-Type": encoded.headers.get("Content-Type") }
          : {}),
        ...(authenticated
          ? {
              Authorization: `Bearer ${jwt.sign({ sub: String(activeId) }, env.jwtSecret)}`,
            }
          : {}),
      },
      ...(bytes ? { body: bytes } : {}),
    });
    return {
      status: response.status,
      data: await response.json(),
      headers: response.headers,
    };
  };
  const form = (content = csv, name = "test.csv", mime = "text/csv") => {
    const data = new FormData();
    data.append("file", new Blob([content], { type: mime }), name);
    return data;
  };
  try {
    assert.equal((await call("/validate", form(), false)).status, 401);
    for (role of ["student", "faculty"]) {
      assert.equal((await call("/validate", form())).status, 403);
      const mapped = form();
      mapped.append("mapping", JSON.stringify({ columns: [], batchRole: role }));
      assert.equal((await call("/validate", mapped)).status, 403);
    }
    assert.equal(protectedReads, 0, "denied uploads must not read accounts or import previews");
    role = "dean";
    const valid = await call("/validate", form());
    assert.equal(valid.status, 200);
    assert.equal(valid.data.canConfirm, true);
    assert.equal(valid.headers.get("Cache-Control"), "no-store");
    assert.doesNotMatch(JSON.stringify(valid.data), /password|"owner"|"_id"/i);
    const path = `/${valid.data.previewId}`;
    assert.equal((await call(path)).status, 200);
    activeId = other;
    const unavailable = await call(path);
    assert.equal(unavailable.status, 404);
    activeId = owner;
    previews[0].expiresAt = new Date(0);
    assert.deepEqual((await call(path)).data, unavailable.data);
    assert.deepEqual((await call("/bad-id")).data, unavailable.data);
    assert.deepEqual(
      (await call("/00000000-0000-4000-8000-000000000000")).data,
      unavailable.data,
    );
    for (const data of [
      form(csv, "x.txt"),
      form(csv, "x.csv", "image/png"),
      form("\x00", "x.csv"),
      form(`${csv}\n\"bad`),
      new FormData(),
    ])
      assert.equal((await call("/validate", data)).status, 400);
    const extra = form();
    extra.append("owner", String(other));
    assert.equal((await call("/validate", extra)).status, 400);
    const multiple = form();
    multiple.append("file", new Blob([csv]), "second.csv");
    assert.equal((await call("/validate", multiple)).status, 400);
    assert.equal(
      (await call("/validate", form("a".repeat(1024 * 1024 + 1)))).status,
      413,
    );
    const invalid = await call(
      "/validate",
      form(csv.replace(",student", ",dean")),
    );
    assert.equal(invalid.status, 200);
    assert.equal(invalid.data.canConfirm, false);
    assert.ok(
      invalid.data.rows[0].errors.some(
        (error) => error.code === "INVALID_ROLE",
      ),
    );

    const limited = await call("/validate", form());
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("Retry-After")) > 0);
    assert.equal(previews.length, 2);
    assert.equal(audits.length, 4);
    assert.deepEqual(audits.map(record => record.metadata.outcome), ["valid", "rejected", "rejected", "invalid"]);
    assert.doesNotMatch(JSON.stringify(audits), /Juan|Santos|0001|student.hau|buffer|password/);
    assert.equal(notifications.length, 2);
    assert.ok(notifications.every(n => n.type === "import_failed" && n.recipient === String(owner) && n.actionUrl === "/dean/import"));
    assert.doesNotMatch(JSON.stringify(notifications.map(({ title, message }) => ({ title, message }))), /0001|student.hau|bad|buffer|password/);
    assert.ok(
      AccountImport.schema
        .indexes()
        .some(
          ([fields, settings]) =>
            fields.purgeAt === 1 && settings.expireAfterSeconds === 0,
        ),
    );

    activeId = other; // Separate Dean and upload quota for the mapping flow.
    const source = "Surname,Campus ID,Given Name,Email,Notes\nExample,00045,Mira,mira@student.hau.edu.ph,discard this cell";
    const mapping = { columns: [["institutional_id", 1], ["first_name", 2], ["last_name", 0], ["official_email", 3]], batchRole: "student" };
    const readsBefore = protectedReads;
    const discovery = await call("/validate", form(source));
    assert.equal(discovery.status, 200);
    assert.equal(discovery.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(discovery.data, {
      mappingRequired: true, headers: ["Surname", "Campus ID", "Given Name", "Email", "Notes"], suggestedColumns: {},
    });
    assert.equal(protectedReads, readsBefore);
    assert.equal(previews.length, 2);
    assert.equal(audits.length, 4);
    const mappedForm = (value) => {
      const data = form(source);
      data.append("mapping", typeof value === "string" ? value : JSON.stringify(value));
      return data;
    };
    for (const [value, code] of [
      ["{broken", "CSV_INVALID_MAPPING"],
      [{ ...mapping, valid: true }, "CSV_INVALID_MAPPING"],
      [{ ...mapping, batchRole: "dean" }, "CSV_INVALID_BATCH_ROLE"],
      ["x".repeat(1025), "CSV_INVALID_MAPPING"],
    ]) {
      const rejected = await call("/validate", mappedForm(value));
      assert.equal(rejected.status, 400);
      assert.equal(rejected.data.code, code);
    }
    const duplicatePart = mappedForm(mapping);
    duplicatePart.append("mapping", JSON.stringify(mapping));
    assert.equal((await call("/validate", duplicatePart)).status, 400);
    const mapped = await call("/validate", mappedForm(mapping));
    assert.equal(mapped.status, 200);
    assert.equal(mapped.data.canConfirm, true);
    assert.equal(previews.length, 3);
    assert.equal(String(previews[2].owner), String(other));
    assert.equal(previews[2].schemaVersion, 2);
    assert.equal(previews[2].rows[0].institutional_id, "00045");
    assert.equal(previews[2].rows[0].role, "student");
    assert.doesNotMatch(JSON.stringify(previews[2]), /mapping|discard this cell|Campus ID|Notes/);
    assert.equal(audits.at(-1).action, "accounts_csv_validated");
    assert.equal(audits.at(-1).metadata.outcome, "valid");
    assert.equal((await call(`/${mapped.data.previewId}`)).status, 200);
    const flexibleSource = 'Reference;Full Name;Email;Extra\n00032;"Cruz, Ana E.";ana@student.hau.edu.ph;discard';
    const inspectionForm = form(flexibleSource);
    assert.equal((await call("/inspect", inspectionForm, false)).status, 401);
    role = "faculty";
    assert.equal((await call("/inspect", inspectionForm)).status, 403);
    role = "dean";
    const beforeInspection = [previews.length, protectedReads, audits.length];
    const inspected = await call("/inspect", inspectionForm);
    assert.equal(inspected.status, 200);
    assert.equal(inspected.headers.get("Cache-Control"), "no-store");
    assert.deepEqual([previews.length, protectedReads, audits.length], beforeInspection);
    const flexible = form(flexibleSource);
    flexible.append("mapping", JSON.stringify({
      version: 2, fingerprint: inspected.data.fingerprint,
      columns: [["institutional_id", 0], ["full_name", 1], ["official_email", 2]],
      name: { mode: "combined", format: "last_first" },
      role: { mode: "batch", value: "student" },
    }));
    const transformed = await call("/validate", flexible);
    assert.equal(transformed.status, 200);
    assert.equal(transformed.data.canConfirm, true);
    assert.deepEqual(transformed.data.rows.map(({ rowNumber, institutional_id, first_name, middle_name, last_name }) =>
      [rowNumber, institutional_id, first_name, middle_name, last_name]), [[2, "00032", "Ana", "E.", "Cruz"]]);
    assert.doesNotMatch(JSON.stringify(previews.at(-1)), /Cover page|discard|Full Name|fingerprint/);
    assert.doesNotMatch(JSON.stringify(audits.at(-1)), /Cruz|00032|ana@student/);
    activeId = owner;
    assert.equal((await call(`/${mapped.data.previewId}`)).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const [object, key, value] of originals.reverse()) object[key] = value;
  }
});
