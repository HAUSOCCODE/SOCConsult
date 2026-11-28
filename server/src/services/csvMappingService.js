import { CSV_ACCOUNT_ALLOWED_ROLES, CSV_ACCOUNT_COLUMNS } from "../config/csvAccountFields.js";
import { csvFail, hasOnlyKeys, inspectCsv } from "./csvInspectionService.js";
import { validateAccountRows } from "./csvValidationService.js";

const roles = CSV_ACCOUNT_ALLOWED_ROLES;
const layouts = ["last_first", "first_last"];
const rolesByLabel = new Map([["student", "student"], ["learner", "student"], ["faculty", "faculty"], ["instructor", "faculty"]]);

function readMappedCsv(buffer, value, config) {
  if (!hasOnlyKeys(value, ["version", "omitMiddle", "fingerprint", "columns", "name", "role"]) ||
      value.version !== 2 || (value.omitMiddle !== undefined && typeof value.omitMiddle !== "boolean") || !Array.isArray(value.columns) ||
      !/^[a-f0-9]{64}$/.test(typeof value.fingerprint === "string" ? value.fingerprint : ""))
    csvFail("CSV_INVALID_MAPPING", "Inspect the file and provide a supported mapping.");
  const { inspection, retained } = inspectCsv(buffer, config);
  if (inspection.fingerprint !== value.fingerprint)
    csvFail("CSV_STRUCTURE_MISMATCH", "The selected file changed. Upload it again.");
  const { name, role } = value;
  const separate = name?.mode === "separate";
  if (!hasOnlyKeys(name, separate ? ["mode"] : ["mode", "format"]) ||
      (!separate && (name.mode !== "combined" || !layouts.includes(name.format))))
    csvFail("CSV_INVALID_MAPPING", "Choose a supported name format.");
  const batch = role?.mode === "batch";
  if (!hasOnlyKeys(role, batch ? ["mode", "value"] : ["mode"]) ||
      (batch ? !roles.includes(role.value) : role.mode !== "mapped"))
    csvFail("CSV_INVALID_BATCH_ROLE", "Choose Student, Faculty, or account types from the file.");
  const required = ["institutional_id", "official_email", ...(separate ? ["first_name", "last_name"] : ["full_name"]), ...(!batch ? ["role"] : [])];
  const allowed = [...required, "middle_name"];
  if (value.columns.length > allowed.length) csvFail("CSV_INVALID_MAPPING", "There are too many source assignments.");
  const columns = new Map();
  const used = new Set();
  for (const entry of value.columns) {
    if (!Array.isArray(entry) || entry.length !== 2 || !allowed.includes(entry[0]) ||
        !Number.isSafeInteger(entry[1]) || entry[1] < 0 || entry[1] >= inspection.columns.length)
      csvFail("CSV_INVALID_MAPPING", "Choose an available source column for each account field.");
    if (columns.has(entry[0]) || used.has(entry[1]))
      csvFail("CSV_DUPLICATE_MAPPING", "Use each account field and source column only once.");
    columns.set(...entry);
    used.add(entry[1]);
  }
  if (required.some((field) => !columns.has(field)))
    csvFail("CSV_MISSING_MAPPING", "Select a source column for every required account field.");
  if (inspection.ambiguousMiddleName && !columns.has("middle_name") && value.omitMiddle !== true)
    csvFail("CSV_MISSING_MAPPING", "Choose a middle-name column or explicitly leave it blank.");
  return { inspection, retained, name, role, columns };
}

const middleInitial = /^\p{L}\p{M}*\.$/u;
const suffix = /^(?:jr\.?|sr\.?|ii|iii|iv|v)$/iu;
const tokens = (part) => part.trim().split(/ +/u).filter(Boolean);

function splitName(value, { format }) {
  if (/[\p{Cc}\p{Cf}]/u.test(value) || value.length > 255) return null;
  const parts = value.normalize("NFC").split(",");
  if (format === "last_first") {
    if (parts.length !== 2) return null;
    const [last, given] = parts.map((part) => part.trim());
    const words = tokens(given);
    if (!last || !words.length || suffix.test(words.at(-1))) return null;
    const initial = middleInitial.test(words.at(-1)) && words.length > 1 ? words.pop() : "";
    if ((!initial && words.length !== 1) || words.some((word) => middleInitial.test(word) || suffix.test(word))) return null;
    return [words.join(" "), initial, last];
  }
  if (parts.length !== 1) return null;
  const words = tokens(parts[0]);
  if (words.some((word) => suffix.test(word))) return null;
  if (words.length === 2 && !words.some((word) => middleInitial.test(word))) return [words[0], "", words[1]];
  const initials = words.map((word, index) => middleInitial.test(word) ? index : -1).filter((index) => index >= 0);
  if (initials.length !== 1 || initials[0] === 0 || initials[0] === words.length - 1) return null;
  const [index] = initials;
  return [words.slice(0, index).join(" "), words[index], words.slice(index + 1).join(" ")];
}

export async function validateMappedCsv(buffer, value, options) {
  const { inspection, retained, name, role, columns } = readMappedCsv(buffer, value, options.config);
  const rows = retained.map(({ record, ...line }) => {
    const source = (field) => record[columns.get(field)] ?? "";
    const row = { ...line, errors: [] };
    for (const field of CSV_ACCOUNT_COLUMNS) {
      row[field] = source(field);
      if (/[\p{Cc}\p{Bidi_Control}]/u.test(row[field])) row.errors.push({ field, code: "CONTROL_CONTENT" });
    }
    if (record.length !== inspection.columns.length)
      row.errors.push({ code: "COLUMN_COUNT" });
    if (name.mode === "combined") {
      const parts = splitName(source("full_name"), name);
      if (parts) {
        const middle = row.middle_name.trim();
        if (middle && parts[1] && middle !== parts[1]) row.errors.push({ code: "NAME_TRANSFORM" });
        [row.first_name, row.middle_name, row.last_name] = [parts[0], middle || parts[1], parts[2]];
      } else row.errors.push({ code: "NAME_TRANSFORM" });
    }
    const rawRole = source("role");
    row.role = role.mode === "batch" ? role.value : rolesByLabel.get(rawRole.trim().toLowerCase()) ?? "";
    if (!row.role) row.errors.push({ code: "UNMAPPED_ROLE" });
    return row;
  });
  return validateAccountRows(rows, { ...options, describeCsvConflicts: true });
}
