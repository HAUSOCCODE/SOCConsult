import mongoose from "mongoose";
import AuditLog from "../models/AuditLog.js";
import { safeMetadata } from "../services/auditPolicy.js";
import { bestEffortNotification } from "../services/notificationService.js";
import { randomUUID } from "node:crypto";
import AccountImport from "../models/AccountImport.js";
import { env } from "../config/env.js";
import { accountImportConfig as config } from "../config/accountImport.js";
import {
  validateCsv,
  CsvValidationError,
} from "../services/csvValidationService.js";
import { publicAccountImport, validPreviewId, sanitizeFilename, findAccountConflicts, confirmAccountImport } from "../services/accountImportService.js";
import { csvFail, inspectCsv } from "../services/csvInspectionService.js";
import { validateMappedCsv } from "../services/csvMappingService.js";

function parseMapping(value) {
  if (value === undefined) return undefined;
  try {
    if (typeof value === "string") return JSON.parse(value);
  } catch { /* Report the same error for invalid JSON and invalid field shapes. */ }
  throw new CsvValidationError("Provide a valid column mapping.", "CSV_INVALID_MAPPING");
}

export async function inspectAccountImport(req, res) {
  try {
    if (req.body?.mapping !== undefined) csvFail("CSV_INVALID_MAPPING", "Upload the file without import settings.");
    const { inspection: result } = inspectCsv(req.file.buffer, config);
    return res.json({ ...result, displayFilename: sanitizeFilename(req.file.originalname) });
  } catch (error) {
    if (error instanceof CsvValidationError) {
      return res.status(400).json({ code: error.code, message: error.message });
    }
    return res.status(503).json({ code: "SERVICE_UNAVAILABLE", message: "Unable to inspect this CSV." });
  } finally {
    delete req.file;
  }
}

export async function validateAccountImport(req, res) {
  let session;
  const attemptId = new mongoose.Types.ObjectId();
  try {
    const mapping = parseMapping(req.body?.mapping);
    const flexible = mapping != null && Object.hasOwn(mapping, "version");
    if (!flexible && Buffer.byteLength(req.body?.mapping ?? "") > 1024)
      csvFail("CSV_INVALID_MAPPING", "Legacy column mapping exceeds the size limit.");
    // Older API clients send comma-based column assignments. Enforce the same
    // heading and optional identity checks before accepting their assignments.
    if (!flexible) {
      const { delimiter, inspection } = inspectCsv(req.file.buffer, config);
      if (delimiter !== "comma") csvFail("CSV_INVALID_MAPPING", "Inspect this file to match its columns.");
      if (inspection.ambiguousMiddleName && !(Array.isArray(mapping?.columns) &&
          mapping.columns.some(entry => Array.isArray(entry) && entry[0] === "middle_name")))
        csvFail("CSV_MISSING_MAPPING", "Choose a middle-name column or explicitly leave it blank.");
    }
    const options = {
      studentDomain: env.studentDomain,
      facultyDomain: env.facultyDomain,
      findUsers: findAccountConflicts,
    };
    const result = await (flexible ? validateMappedCsv(req.file.buffer, mapping, options) :
      validateCsv(req.file.buffer, { ...options, mapping }));
    if (result.mappingRequired) return res.json(result);
    session = await mongoose.startSession();
    let preview;
    await session.withTransaction(async () => {
      [preview] = await AccountImport.create([{
        _id: attemptId,
        previewId: randomUUID(),
        owner: req.user._id,
        rows: result.rows,
        summary: result.summary,
        displayFilename: sanitizeFilename(req.file.originalname),
        schemaVersion: 2,
        status: "validated",
        expiresAt: new Date(Date.now() + config.lifetimeMs),
        purgeAt: new Date(Date.now() + config.lifetimeMs + config.temporaryRetentionMs),
      }], { session });
      await AuditLog.create([{ subjectUser: req.user._id, subjectRole: "dean", actorUser: req.user._id, actorRole: "dean",
        action: "accounts_csv_validated", category: "Account", relatedEntityType: "AccountImport", relatedEntityId: attemptId,
        metadata: safeMetadata("accounts_csv_validated", { ...result.summary, outcome: result.canConfirm ? "valid" : "invalid", code: result.canConfirm ? "VALIDATED" : "VALIDATION_ERRORS" }) }], { session });
    });
    return res.json(publicAccountImport(preview));
  } catch (error) {
    if (error instanceof CsvValidationError) {
      try { await AuditLog.create({ subjectUser: req.user._id, subjectRole: "dean", actorUser: req.user._id, actorRole: "dean",
        action: "accounts_csv_validated", category: "Account", relatedEntityType: "AuditAttempt", relatedEntityId: attemptId,
        metadata: { outcome: "rejected", code: "CSV_REJECTED" } }); } catch { return res.status(503).json({ code: "SERVICE_UNAVAILABLE", message: "Unable to record CSV validation." }); }
    }
    if (error instanceof CsvValidationError) await bestEffortNotification({ recipient: req.user.id, event: "import_failed", actionUrl: "/dean/import" });
    return res
      .status(error instanceof CsvValidationError ? 400 : 500)
      .json({
        code: error instanceof CsvValidationError ? error.code : "SERVICE_UNAVAILABLE",
        message:
          error instanceof CsvValidationError
            ? error.message
            : "Unable to validate CSV. Please try again.",
      });
  } finally {
    if (session) await session.endSession().catch(() => {});
    delete req.file;
  }
}
export async function getAccountImport(req, res) {
  const missing = () =>
    res.status(404).json({ code: "PREVIEW_UNAVAILABLE", message: "Preview is unavailable." });
  if (!validPreviewId(req.params.previewId))
    return missing();
  try {
    const preview = await AccountImport.findOne({
      previewId: req.params.previewId,
      owner: req.user._id,
      $or: [{ status: "completed" }, { expiresAt: { $gt: new Date() } }],
    })
      .lean();
    return preview ? res.json(publicAccountImport(preview)) : missing();
  } catch {
    return res
      .status(500)
      .json({ code: "SERVICE_UNAVAILABLE", message: "Unable to retrieve preview. Please try again." });
  }
}

export async function invalidatePreview(req, res) {
  const { previewId } = req.params;
  if (!validPreviewId(previewId)) return res.status(404).json({ code: "PREVIEW_UNAVAILABLE" });
  try {
    const owner = req.user._id;
    const result = await AccountImport.updateOne({ owner, previewId, status: "validated" }, { $set: { status: "invalidated" } });
    if (!result.matchedCount) {
      const current = await AccountImport.findOne({ owner, previewId }).select("status").lean();
      if (current && current.status !== "invalidated")
        return res.status(409).json({ code: "PREVIEW_INVALID" });
    }
    return res.json({ invalidated: true });
  } catch {
    return res.status(503).json({ code: "SERVICE_UNAVAILABLE" });
  }
}

export async function confirmImport(req, res) {
  const body = req.body;
  if ((body !== undefined && (body === null || Array.isArray(body) || typeof body !== "object" || Object.keys(body).length)) ||
    (body === undefined && (Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"])))
    return res.status(400).json({ code: "EMPTY_BODY_REQUIRED", message: "Confirmation accepts no account data." });
  const result = await confirmAccountImport(req.params.previewId, req.user._id);
  return res.status(result.statusCode).json(result.body);
}
