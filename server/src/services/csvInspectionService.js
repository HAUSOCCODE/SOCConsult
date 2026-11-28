import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { accountImportConfig } from "../config/accountImport.js";
import { normalizeCsvAccountHeader } from "../config/csvAccountFields.js";
import { CsvValidationError } from "./csvValidationService.js";

const delimiters = { comma: ",", semicolon: ";", tab: "\t" };

export const csvFail = (code, message) => { throw new CsvValidationError(message, code); };
export const hasOnlyKeys = (value, keys) => value !== null && typeof value === "object" &&
  !Array.isArray(value) && Object.keys(value).every((key) => keys.includes(key));

function decode(buffer, config) {
  if (buffer.length > config.maxBytes) csvFail("CSV_TOO_LARGE", "CSV exceeds the upload size limit.");
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    csvFail("CSV_INVALID_ENCODING", "Save the file as UTF-8 CSV.");
  }
  if (!text.length) csvFail("CSV_EMPTY", "CSV is empty.");
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\p{Bidi_Control}]/u.test(text))
    csvFail("CSV_INVALID", "CSV contains unsupported control characters.");
  return text;
}

function readRecords(text, delimiter, config) {
  let line = 1;
  let count = 0;
  const maxRecords = config.maxRows + 1;
  try {
    return parse(text, {
      delimiter: delimiters[delimiter],
      record_delimiter: ["\r\n", "\n", "\r"],
      raw: true,
      relax_column_count: true,
      max_record_size: config.maxRecordSize,
      on_record({ record, raw }) {
        if (++count > maxRecords) csvFail("CSV_ROW_LIMIT", "CSV exceeds the account limit.");
        if (record.length > 128) csvFail("CSV_COLUMN_LIMIT", "CSV has more than 128 columns.");
        const content = raw.replace(/(?:\r\n|\r|\n)$/, "");
        const start = line;
        line += (content.match(/\r\n|\r|\n/g)?.length ?? 0) + 1;
        return { record, rowNumber: start, endLineNumber: line - 1 };
      },
    });
  } catch (error) {
    if (error instanceof CsvValidationError) throw error;
    csvFail("CSV_INVALID", "CSV contains malformed quotes or exceeds the record size limit.");
  }
}

const targetHeaders = {
  institutional_id: ["institutional_id", "id_number", "student_id", "student_number", "employee_id", "employee_number", "campus_id"],
  first_name: ["first_name", "given_name", "given_names"],
  middle_name: ["middle_name", "middle_initial"],
  last_name: ["last_name", "surname", "family_name"],
  full_name: ["full_name", "complete_name"],
  official_email: ["official_email", "school_email", "institutional_email", "email", "email_address"],
  role: ["role", "account_role", "account_type", "user_type"],
};

function suggestedColumns(headers) {
  const normalized = headers.map(normalizeCsvAccountHeader);
  return Object.fromEntries(Object.entries(targetHeaders).flatMap(([field, aliases]) => {
    const indexes = normalized.flatMap((name, index) => aliases.includes(name) ? [index] : []);
    return indexes.length === 1 ? [[field, indexes[0]]] : [];
  }));
}

export function inspectCsv(buffer, config = accountImportConfig) {
  const text = decode(buffer, config);
  const recognized = new Set(Object.values(targetHeaders).flat());
  const candidates = [];
  let parseError;
  for (const delimiter of Object.keys(delimiters)) {
    try {
      const records = readRecords(text, delimiter, config);
      const headers = records[0]?.record.map(value => value.trim().normalize("NFC")) ?? [];
      const normalized = headers.map(normalizeCsvAccountHeader);
      if (headers.length < 2 || new Set(normalized.filter(label => recognized.has(label))).size < 2) continue;
      if (headers.some(value => /[\p{Cc}\p{Cf}@]/u.test(value))) continue;
      candidates.push({ delimiter, records, headers, normalized });
    } catch (error) {
      parseError ??= error;
    }
  }
  if (candidates.length !== 1) {
    if (candidates.length > 1) csvFail("CSV_AMBIGUOUS_DELIMITER", "Use a consistent separator or the CSV template.");
    if (parseError) throw parseError;
    csvFail("CSV_INVALID_HEADERS", "Use a CSV with recognizable column headings in the first row.");
  }
  const { delimiter, records, headers, normalized } = candidates[0];
  const retained = records.slice(1);
  if (!retained.length) csvFail("CSV_EMPTY", "The file contains no accounts.");
  const suggested = suggestedColumns(headers);
  const columns = headers.map((label, index) => ({
    index, label: label && label.length <= 100 && normalized.indexOf(normalized[index]) === normalized.lastIndexOf(normalized[index])
      ? label : `${label.slice(0, 80)} (column ${index + 1})`.trim(),
  }));
  const commaNames = suggested.full_name !== undefined && retained.every(({ record }) =>
    (record[suggested.full_name] ?? "").split(",").length === 2);
  return { delimiter, retained, inspection: {
    fingerprint: createHash("sha256").update(buffer).digest("hex"), columns,
    suggestedColumns: suggested, nameFormat: commaNames ? "last_first" : null,
    ambiguousMiddleName: normalized.filter(name => targetHeaders.middle_name.includes(name)).length > 1,
  } };
}
