import { internal } from "./_generated/api";
import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { v } from "convex/values";

// --- MUTATIONS ---

/**
 * Generates a short-lived upload URL for the client to upload a file to Convex storage.
 * This is used to upload the original image before processing.
 */
export const generateUploadUrl = mutation(async ({ storage }) => {
  return await storage.generateUploadUrl();
});

/**
 * Creates a new record in the 'images' table after a file has been uploaded.
 * This is called by the client right after the upload is complete.
 */
export const createImageRecord = mutation({
  args: {
    storageId: v.id("_storage"),
    originalName: v.string(),
    service: v.string(),
  },
  handler: async (ctx, args) => {
    const imageId = await ctx.db.insert("images", {
      originalStorageId: args.storageId,
      originalName: args.originalName,
      service: args.service,
      status: "pending",
    });
    return imageId;
  },
});

// --- ACTIONS ---

/**
 * Kicks off the AI processing for a given image.
 * This action is called by the client and schedules an internal action to do the work.
 */
export const processImage = action({
  args: {
    imageId: v.id("images"),
  },
  handler: async (ctx, args) => {
    // Schedule the internal action to perform the AI processing.
    // This allows the client to get a quick response while the work happens in the background.
    await ctx.scheduler.runAfter(0, internal.images.performProcessing, {
      imageId: args.imageId,
    });
  },
});

/**
 * [INTERNAL] The core AI processing logic.
 * This internal action fetches the image, simulates processing, saves the result,
 * and updates the database record with the final status and URL.
 */
export const performProcessing = internalAction({
  args: {
    imageId: v.id("images"),
  },
  handler: async (ctx, args) => {
    // Update the status to 'processing'
    await ctx.runMutation(internal.images.updateImageStatus, {
      imageId: args.imageId,
      status: "processing",
    });

    // Fetch the image record from the database.
    const record = await ctx.runQuery(internal.images.getImageRecord, { imageId: args.imageId });
    if (!record) {
      await ctx.runMutation(internal.images.updateImageStatus, { imageId: args.imageId, status: "failed" });
      return;
    }

    // Get the original image from storage.
    const originalImageBlob = await ctx.storage.get(record.originalStorageId);
    if (!originalImageBlob) {
      await ctx.runMutation(internal.images.updateImageStatus, { imageId: args.imageId, status: "failed" });
      return;
    }

    // --- MOCK AI PROCESSING ---
    // In a real app, you would call the Nano Banana API here.
    // For now, we simulate a delay and a simple transformation.
    await new Promise(resolve => setTimeout(resolve, 3000)); // Simulate network latency and processing time
    const processedImageBuffer = await mockImageProcessing(originalImageBlob, record.service);
    // --- END MOCK ---

    // Store the processed image in Convex storage.
    const processedStorageId = await ctx.storage.store(new Blob([processedImageBuffer], { type: "image/png" }));

    // Update the database record with the processed image details.
    await ctx.runMutation(internal.images.updateImageWithResult, {
      imageId: args.imageId,
      processedStorageId: processedStorageId,
    });
  },
});

// --- QUERIES ---

/**
 * Retrieves the final download URL for a processed image.
 * The client can poll this query to know when the processing is complete.
 */
export const getImageUrl = query({
  args: {
    imageId: v.id("images"),
  },
  handler: async (ctx, args) => {
    const record = await ctx.db.get(args.imageId);
    return record?.downloadUrl;
  },
});

// --- INTERNAL HELPERS ---

/**
 * [INTERNAL] A query to fetch an image record. For use within actions.
 */
/**
 * [INTERNAL] A query to fetch an image record. For use within actions.
 */
export const getImageRecord = internalQuery({
    args: { imageId: v.id("images") },
    handler: async (ctx, args) => {
        return await ctx.db.get(args.imageId);
    }
});

/**
 * [INTERNAL] A mutation to update the status of an image record.
 */
export const updateImageStatus = internalMutation({
  args: {
    imageId: v.id("images"),
    status: v.union(v.literal("pending"), v.literal("processing"), v.literal("failed"), v.literal("completed")),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.imageId, { status: args.status });
  },
});

/**
 * [INTERNAL] A mutation to update an image record with the processing result.
 * It also generates and stores the final public URL for the processed image.
 */
export const updateImageWithResult = internalMutation({
  args: {
    imageId: v.id("images"),
    processedStorageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const downloadUrl = await ctx.storage.getUrl(args.processedStorageId);
    await ctx.db.patch(args.imageId, {
      processedStorageId: args.processedStorageId,
      status: "completed",
      downloadUrl: downloadUrl,
    });
  },
});

// --- MOCK PROCESSING IMPLEMENTATION ---

// This is a placeholder for the actual AI service call.
// It simulates a simple transformation on the image.
async function mockImageProcessing(imageBlob: Blob, service: string): Promise<ArrayBuffer> {
    // Convex actions run in a V8 isolate, not a full Node.js environment.
    // We must use web-standard APIs like Blob and ArrayBuffer instead of Node's Buffer.
    // For actual image manipulation, you'd typically use an external API service.

    console.log(`Simulating AI processing for service: ${service}`);
    
    // For this demo, we'll just return the original image's ArrayBuffer.
    // This simulates downloading the file, processing it, and preparing it for re-upload.
    return await imageBlob.arrayBuffer();
}
