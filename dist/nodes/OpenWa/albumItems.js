"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAlbumItems = parseAlbumItems;
const params_1 = require("./handlers/params");
const ALBUM_MIN_ITEMS = 2;
const ALBUM_MAX_ITEMS = 30;
const MAX_FILENAME_LENGTH = 255;
const MAX_CAPTION_LENGTH = 1024;
const ALLOWED_FIELDS = new Set(['url', 'base64', 'mimetype', 'filename', 'caption']);
function isHttpUrl(value) {
    if (!/^https?:\/\//i.test(value)) {
        return false;
    }
    try {
        return new URL(value).hostname !== '';
    }
    catch {
        return false;
    }
}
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
function parseAlbumItems(raw) {
    let parsed;
    let readable = true;
    try {
        parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
    catch {
        readable = false;
    }
    // Thrown outside the catch: the portal scan refuses a plain Error raised inside one.
    if (!readable) {
        throw new Error('Photos must be valid JSON');
    }
    if (!Array.isArray(parsed)) {
        throw new Error('Photos must be a JSON array');
    }
    if (parsed.length < ALBUM_MIN_ITEMS || parsed.length > ALBUM_MAX_ITEMS) {
        throw new Error(`Photos must contain between ${ALBUM_MIN_ITEMS} and ${ALBUM_MAX_ITEMS} photos (got ${parsed.length})`);
    }
    for (let i = 0; i < parsed.length; i++) {
        const label = `Album photo ${i + 1}`;
        const item = parsed[i];
        if (typeof item !== 'object' ||
            item === null ||
            Array.isArray(item) ||
            typeof item.toJSON === 'function') {
            throw new Error(`${label} must be a JSON object`);
        }
        const record = item;
        let base64Raw = '';
        let url = '';
        let mimetype = '';
        let filename;
        let caption;
        // Read own enumerable entries only, matching what JSON.stringify actually puts on the wire.
        for (const [key, value] of Object.entries(record)) {
            if (!ALLOWED_FIELDS.has(key)) {
                throw new Error(`${label} has unsupported field "${key}"`);
            }
            // OpenWA's @IsOptional() accepts null and undefined on optional item fields.
            if (value === undefined || value === null) {
                continue;
            }
            const numericText = (key === 'filename' || key === 'caption') &&
                typeof value === 'number' &&
                Number.isFinite(value);
            if (typeof value !== 'string' && !numericText) {
                throw new Error(`${label} ${key} must be a string`);
            }
            const text = numericText ? String(value) : value;
            if (key === 'base64')
                base64Raw = text;
            else if (key === 'url')
                url = text;
            else if (key === 'mimetype')
                mimetype = text;
            else if (key === 'filename')
                filename = text;
            else if (key === 'caption')
                caption = text;
        }
        const strippedBase64 = base64Raw ? base64Raw.replace(/^data:[^,]*;base64,/i, '') : '';
        if (strippedBase64 && !strippedBase64.trim()) {
            throw new Error(`${label} base64 cannot be blank`);
        }
        if (!strippedBase64 && !url) {
            throw new Error(`${label} must provide either url or base64`);
        }
        if (strippedBase64) {
            if (!mimetype.trim()) {
                throw new Error(`${label} mimetype is required when using base64`);
            }
            // Checked untrimmed because the gateway checks mimetype.toLowerCase().startsWith('image/').
            if (!/^image\//i.test(mimetype)) {
                throw new Error(`${label} mimetype must be an image/* type`);
            }
        }
        else {
            if (!isHttpUrl(url)) {
                throw new Error(`${label} url must be a valid http:// or https:// URL`);
            }
            // On URL fetches the gateway ignores 'application/octet-stream' as a generic placeholder
            // and uses the fetched Content-Type header instead.
            if (mimetype && mimetype !== 'application/octet-stream' && !/^image\//i.test(mimetype)) {
                throw new Error(`${label} mimetype must be an image/* type`);
            }
        }
        if (filename !== undefined && (0, params_1.textLength)(filename) > MAX_FILENAME_LENGTH) {
            throw new Error(`${label} filename cannot exceed ${MAX_FILENAME_LENGTH} characters`);
        }
        if (caption !== undefined && (0, params_1.textLength)(caption) > MAX_CAPTION_LENGTH) {
            throw new Error(`${label} caption cannot exceed ${MAX_CAPTION_LENGTH} characters`);
        }
    }
    return parsed;
}
