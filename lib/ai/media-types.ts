export type MediaPurpose =
  | "hero"
  | "background"
  | "team"
  | "event"
  | "general"
  | "logo"
  | "ministry";

export type MediaSourceType = "upload" | "youtube" | "vimeo" | "external";

export type MediaType = "image" | "video";

export interface MediaItem {
  id: string;
  mediaType: MediaType;
  sourceType: MediaSourceType;
  // Upload URLs (for images)
  originalUrl?: string;
  heroUrl?: string; // 1920x1080 webp
  generalUrl?: string; // 800x600 webp
  thumbnailUrl?: string; // 400x300 webp
  // External URL (for videos)
  externalUrl?: string;
  // Metadata
  purpose: MediaPurpose;
  description: string;
  altText?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
}

export interface UploadResponse {
  id: string;
  originalUrl: string;
  heroUrl: string;
  generalUrl: string;
  thumbnailUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface VideoUrlResponse {
  id: string;
  externalUrl: string;
  sourceType: "youtube" | "vimeo" | "external";
  thumbnailUrl?: string;
  videoId?: string; // YouTube/Vimeo ID
}

// Constraints. This module has no imports of its own, so the browser can share
// these with the upload route rather than keeping its own copy in step by hand.
export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_UPLOAD_SIZE_MB = MAX_UPLOAD_SIZE_BYTES / 1024 / 1024;
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

/** The same allow-list, shaped for an <input type="file"> accept attribute. */
export const ALLOWED_IMAGE_ACCEPT = ALLOWED_IMAGE_TYPES.join(",");
