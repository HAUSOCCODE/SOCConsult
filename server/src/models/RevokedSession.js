import mongoose from "mongoose";

// Sign-ins ended by a logout before their token expires. Kept apart from User so that
// signing out never writes to an account. MongoDB removes each entry once the token
// would have expired anyway.
const schema = new mongoose.Schema({
  _id: String,
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model("RevokedSession", schema);
