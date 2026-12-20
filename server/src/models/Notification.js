import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, required: true, index: true },
    category: { type: String, enum: ["Management", "Consultation", "Attendance", "Report"] },
    deduplicationKey: { type: String, maxlength: 200, select: false },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    relatedEntityId: mongoose.Schema.Types.ObjectId,
    actionUrl: { type: String, trim: true, maxlength: 200 },
    isRead: { type: Boolean, default: false, index: true },
    readAt: Date,
  },
  { timestamps: true },
);
schema.index({ recipient: 1, createdAt: -1 });
schema.index({ recipient: 1, createdAt: -1, _id: -1 });
schema.index({ recipient: 1, deduplicationKey: 1 }, { unique: true,
  partialFilterExpression: { deduplicationKey: { $type: "string" } } });
export default mongoose.model("Notification", schema);
// Two runs at the same moment rely on this index to send one reminder. Without it, send none.
export async function assertNotificationIndex() {
  const indexes = await mongoose.model("Notification").collection.indexes();
  if (!indexes.some(index => index.unique === true && JSON.stringify(index.key) === JSON.stringify({ recipient: 1, deduplicationKey: 1 })))
    throw new Error("The unique notification index is missing.");
}
