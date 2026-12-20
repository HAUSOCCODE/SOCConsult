import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

// npm test supplies isolated configuration. Development/production retain normal dotenv loading.
if (process.env.NODE_ENV !== "test")
  dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl:
    process.env.CLIENT_URL ||
    (process.env.NODE_ENV === "production"
      ? undefined
      : "http://localhost:5173"),
  studentDomain: (
    process.env.STUDENT_EMAIL_DOMAIN || "student.hau.edu.ph"
  )
    .trim()
    .toLowerCase(),
  facultyDomain: (
    process.env.FACULTY_EMAIL_DOMAIN || "hau.edu.ph"
  )
    .trim()
    .toLowerCase(),
  deanBootstrapEnabled: process.env.DEAN_BOOTSTRAP_ENABLED === "true",
  deanUsername: process.env.DEAN_USERNAME || process.env.ADMIN_USERNAME,
  deanPassword: process.env.DEAN_PASSWORD || process.env.ADMIN_PASSWORD,
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET,
  smtpHost: process.env.SMTP_HOST,
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: /^(true|1)$/i.test(process.env.SMTP_SECURE || ""),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  emailFrom: process.env.EMAIL_FROM,
  // Scheduled jobs: the shared secret, and the switch that lets them change anything.
  cronSecret: (process.env.CRON_SECRET || "").trim(),
  jobsLive: process.env.JOBS_LIVE?.trim() === "true",
};

export function validateEnv() {
  const missing = [
    "mongoUri",
    "jwtSecret",
    "clientUrl",
    "cloudinaryCloudName",
    "cloudinaryApiKey",
    "cloudinaryApiSecret",
  ].filter((key) => !env[key]);
  if (missing.length)
    throw new Error(`Missing server environment values: ${missing.join(", ")}`);
}
