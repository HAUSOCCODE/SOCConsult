import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { inspectCsv } from "../src/services/csvInspectionService.js";
import { validateMappedCsv } from "../src/services/csvMappingService.js";

const options = { studentDomain: "student.hau.edu.ph", facultyDomain: "hau.edu.ph", findUsers: async () => [] };
const header = "Email Address,Family Name,Student Number,Given Name,Account Type";
const row = "sam@student.hau.edu.ph,Santos,00017,Sam,Student";
function mapping(buffer) {
  const { inspection } = inspectCsv(buffer);
  return { version: 2, fingerprint: inspection.fingerprint, columns: Object.entries(inspection.suggestedColumns),
    name: { mode: "separate" }, role: { mode: "mapped" } };
}
test("template, reordered aliases, UTF-8 BOM and three separators preserve account identity", async () => {
  const template = readFileSync(new URL("../../client/public/templates/socconsult-account-import-template.csv", import.meta.url));
  const mixed = await validateMappedCsv(template, mapping(template), options);
  assert.equal(mixed.canConfirm, true);
  assert.deepEqual(mixed.rows.map(r => r.role), ["student", "faculty"]);
  for (const delimiter of [",", ";", "\t"]) {
    const file = Buffer.from("\uFEFF" + [header, row].join("\r\n").replaceAll(",", delimiter));
    const result = await validateMappedCsv(file, mapping(file), options);
    assert.equal(result.canConfirm, true);
    assert.equal(result.rows[0].institutional_id, "00017");
  }
});
test("unsupported files fail and a nonempty trailer always reaches validation", async () => {
  for (const source of [row, "Cover\n" + header + "\n" + row, "A,B\n1,2", header, header + "\n" + Array(201).fill(row).join("\n")])
    assert.throws(() => inspectCsv(Buffer.from(source)));
  assert.throws(() => inspectCsv(Buffer.from([0xff])), { code: "CSV_INVALID_ENCODING" });
  const file = Buffer.from([header, row, "Total,1"].join("\n"));
  const result = await validateMappedCsv(file, mapping(file), options);
  assert.equal(result.canConfirm, false);
  assert.equal(result.rows[1].rowNumber, 3);
});
test("mapped files reject stale bytes, custom roles, duplicate assignments and unresolved middle names", async () => {
  const file = Buffer.from(header + ",Middle Name,Middle Initial\n" + row + ",River,R.");
  const original = mapping(file);
  const validate = value => validateMappedCsv(file, value, options);
  await assert.rejects(validate(original), { code: "CSV_MISSING_MAPPING" });
  assert.equal((await validate({ ...original, omitMiddle: true })).rows[0].middle_name, "");
  assert.equal((await validate({ ...original, columns: [...original.columns, ["middle_name", 5]] })).rows[0].middle_name, "River");
  await assert.rejects(validate({ ...original, fingerprint: "0".repeat(64) }), { code: "CSV_STRUCTURE_MISMATCH" });
  await assert.rejects(validate({ ...original, role: { mode: "mapped", aliases: [] } }), { code: "CSV_INVALID_BATCH_ROLE" });
  await assert.rejects(validate({ ...original, columns: [...original.columns, ["middle_name", 0]] }), { code: "CSV_DUPLICATE_MAPPING" });
  await assert.rejects(validate({ ...original, structure: { footerRows: 1 } }), { code: "CSV_INVALID_MAPPING" });
});
test("combined names and built-in roles validate conservatively", async () => {
  for (const [name, role, valid] of [['"Reyes, Ari A."', "Instructor", true], ['"Reyes, Ari Bea"', "Faculty", false],
    ['"Reyes, Ari"', "Dean", false], ['"Reyes, Ari"', "Other", false]]) {
    const file = Buffer.from("Employee ID;Complete Name;Official Email;User Type\n0001;" + name + ";ari@hau.edu.ph;" + role);
    const result = await validateMappedCsv(file, { ...mapping(file), name: { mode: "combined", format: "last_first" } }, options);
    assert.equal(result.canConfirm, valid);
  }
});
