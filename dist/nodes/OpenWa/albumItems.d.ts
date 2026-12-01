/**
 * Parses and validates the "Photos (JSON)" input for the Send Album operation.
 *
 * Accepts a JSON string or an already-parsed array and enforces OpenWA's
 * SendAlbumMessageDto / AlbumItemDto contract (2 to 30 photo objects, each
 * supplying an http(s) url or base64 with an image/* mimetype, and optional
 * filename/caption within server caps). Throws a plain Error with a user-facing
 * message on any violation; the caller wraps it in a NodeOperationError with
 * the item index.
 */
export declare function parseAlbumItems(raw: unknown): unknown[];
