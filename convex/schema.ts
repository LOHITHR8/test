import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Table to store image processing jobs
  images: defineTable({
    // The storage ID of the original uploaded image.
    originalStorageId: v.id("_storage"),
    // The storage ID of the processed (output) image.
    // This can be optional if the processing fails.
    processedStorageId: v.optional(v.id("_storage")),
    // The name of the original file uploaded by the user.
    originalName: v.string(),
    // The AI service that was requested for this image.
    service: v.string(),
    // The status of the processing job.
    status: v.union(
      v.literal("pending"),
      v.literal("processing"),
      v.literal("failed"),
      v.literal("completed")
    ),
    // A URL to the processed image, generated after completion.
    // This is stored for easy access by the client.
    downloadUrl: v.optional(v.string()),
  }).index("by_storageId", ["originalStorageId"]),
});
