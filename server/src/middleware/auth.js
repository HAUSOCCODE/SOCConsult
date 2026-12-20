import { eligibleRegistrationState } from "../services/accountEligibility.js";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import RevokedSession from "../models/RevokedSession.js";
import { env } from "../config/env.js";

async function verifySession(req, res, next, allowPendingPassword) {
  try {
    const value = req.headers.authorization || "";
    const token = value.startsWith("Bearer ") ? value.slice(7) : null;
    if (!token)
      return res.status(401).json({ message: "Authentication required." });
    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      return res.status(401).json({ message: "Invalid or expired session." });
    }
    const [user, loggedOut] = await Promise.all([
      User.findById(payload.sub),
      payload.jti ? RevokedSession.exists({ _id: payload.jti }) : null,
    ]);
    if (loggedOut)
      return res.status(401).json({ message: "Invalid or expired session." });
    if (!user)
      return res.status(401).json({ message: "Account no longer exists." });
    const revision = Object.hasOwn(payload, "authRevision") ? payload.authRevision : 0;
    if (!Number.isSafeInteger(revision) || revision < 0 || revision !== (user.authRevision ?? 0))
      return res.status(401).json({ message: "Invalid or expired session." });
    if (user.accountStatus !== "Active")
      return res.status(403).json({ message: "This account is inactive." });
    if (!["student", "faculty", "dean"].includes(user.role) || !eligibleRegistrationState(user))
      return res.status(403).json({ message: "Account access is unavailable. Please contact the Dean for assistance." });
    req.user = user;
    req.session = { id: payload.jti, expiresAt: new Date(payload.exp * 1000) };
    req.passwordChangeRequired = payload.passwordChangeRequired === true;
    if (req.passwordChangeRequired && !allowPendingPassword)
      return res.status(403).json({ code: "PASSWORD_CHANGE_REQUIRED", message: "Change your password to continue." });
    next();
  } catch {
    // The token itself was fine, so this is a database problem and not an expired session.
    res.status(503).json({ message: "SOCConsult is temporarily unavailable. Please try again." });
  }
}

export const authenticate = (req, res, next) => verifySession(req, res, next, false);
// Only for what someone needs while they still have to replace their first password:
// loading their own account, changing the password and logging out.
export const authenticatePendingPassword = (req, res, next) => verifySession(req, res, next, true);

export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role))
      return res.status(403).json({ message: "Unauthorized for this role." });
    next();
  };
