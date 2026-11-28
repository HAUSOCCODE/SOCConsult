import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { csvUpload } from "../middleware/csvUpload.js";
import { accountImportConfig as config } from "../config/accountImport.js";
import { accountLimit } from "../middleware/accountSecurity.js";
import {
  inspectAccountImport,
  validateAccountImport,
  getAccountImport,
  confirmImport,
  invalidatePreview,
} from "../controllers/accountImportController.js";

const router = Router();
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const limiter = rateLimit({
  windowMs: config.uploadWindowMs,
  limit: config.uploadLimit,
  keyGenerator: (req) => String(req.user.id),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req, res) => {
    const retryAfter = Math.max(
      1,
      Math.ceil(
        ((req.rateLimit?.resetTime?.getTime() ||
          Date.now() + config.uploadWindowMs) -
          Date.now()) /
          1000,
      ),
    );
    res.set("Retry-After", String(retryAfter));
    res
      .status(429)
      .json({
        message: "Too many CSV uploads. Please try again later.",
        retryAfter,
      });
  },
});
router.post("/inspect", accountLimit(config.uploadLimit * 3), csvUpload, inspectAccountImport);
router.post("/validate", limiter, csvUpload, validateAccountImport);
router.get("/:previewId", getAccountImport);
router.post("/:previewId/invalidate", invalidatePreview);
router.post("/:previewId/confirm", confirmImport);
export default router;
