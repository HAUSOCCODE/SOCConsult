import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  changeDeanUsername,
  changePassword,
  login,
  logout,
  me,
  removeProfilePicture,
  updateProfile,
  updateProfilePicture,
} from "../controllers/authController.js";
import { authenticate, authenticatePendingPassword, authorize } from "../middleware/auth.js";
import { profilePictureUpload } from "../middleware/profilePictureUpload.js";

import { accountLimit, accountMutation } from "../middleware/accountSecurity.js";
import { normalizeUsername } from "../services/deanUsername.js";

const router = Router();
const profileLimit = accountLimit(20);
const avatarLimit = accountLimit(10);
const passwordLimit = accountLimit(5);
const usernameLimit = accountLimit(5);
// The whole campus can share one address, so only refused sign-ins count. One account is
// blocked after a few of them, and an address only after many, across different accounts.
const loginLimit = (limit, keyGenerator) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  ...(keyGenerator && { keyGenerator }),
  skipSuccessfulRequests: true,
  // Tries that were already blocked and server problems do not count either.
  requestWasSuccessful: (_req, res) => ![400, 401, 403].includes(res.statusCode),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again later." },
});
const addressLimit = loginLimit(100);
const loginAccountLimit = loginLimit(10, (req) => {
  const identifier = req.body?.identifier ?? req.body?.email ?? req.body?.username;
  return `${req.ip} ${typeof identifier === "string" ? normalizeUsername(identifier).slice(0, 254) : ""}`;
});
router.post("/login/:role", addressLimit, loginAccountLimit, login);
router.post("/logout", authenticatePendingPassword, logout);
router.get("/me", authenticatePendingPassword, me);
router.put("/me", authenticate, authorize("student", "faculty", "dean"), profileLimit, accountMutation("profile"), updateProfile);
router.patch(
  "/me/profile-picture",
  authenticate,
  authorize("student", "faculty", "dean"),
  avatarLimit,
  accountMutation("avatar"),
  profilePictureUpload,
  updateProfilePicture,
);
router.delete(
  "/me/profile-picture",
  authenticate,
  authorize("student", "faculty", "dean"),
  avatarLimit,
  accountMutation("avatar"),
  removeProfilePicture,
);
router.put("/change-password", authenticatePendingPassword, authorize("student", "faculty", "dean"), passwordLimit, accountMutation("password"), changePassword);
router.put("/me/username", authenticate, authorize("dean"), usernameLimit, accountMutation("password"), changeDeanUsername);
export default router;
