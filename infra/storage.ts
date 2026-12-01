import * as Cloudflare from "@alchemy.run/cloudflare";

/**
 * Zero-egress R2 bucket for weekly bulletin PDFs, homily audio, and parish media.
 */
export const MediaBucket = Cloudflare.R2.Bucket("ParvisMedia");

/**
 * Edge KV namespace for route caching and session state.
 */
export const Cache = Cloudflare.KV.Namespace("ParvisCache");
