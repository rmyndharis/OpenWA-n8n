"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEBHOOK_SECRET_MISSING = exports.MAX_WEBHOOK_SECRET_LENGTH = exports.MIN_WEBHOOK_SECRET_LENGTH = void 0;
exports.normalizeWebhookSecret = normalizeWebhookSecret;
exports.isWebhookSecretMissing = isWebhookSecretMissing;
exports.webhookSecretProblem = webhookSecretProblem;
const params_1 = require("../OpenWa/handlers/params");
/**
 * Bounds the server places on an HMAC secret when registering a webhook.
 * Mirrors `@MinLength(16) @MaxCodePoints(255)` on the core server's webhook-create
 * DTO (server >= 0.20.0). The floor exists because a short key is brute-forcible
 * from one observed signature; the ceiling is the column width. The node enforces
 * both on rotation too, so an update cannot slip outside the range the server set
 * at creation.
 */
exports.MIN_WEBHOOK_SECRET_LENGTH = 16;
exports.MAX_WEBHOOK_SECRET_LENGTH = 255;
/**
 * Normalizes an accepted webhook secret value (string or finite number) to its
 * wire string form, or returns undefined when absent/empty.
 */
function normalizeWebhookSecret(value) {
    if (value === undefined || value === null || value === '') {
        return undefined;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value);
    }
    if (typeof value === 'string') {
        return value;
    }
    return undefined;
}
/** The activation or request error for a secret `isWebhookSecretMissing` reports. */
exports.WEBHOOK_SECRET_MISSING = 'Webhook secret resolved to nothing. For unsigned deliveries, leave the field empty.';
/**
 * Whether a secret was asked for and did not arrive: an expression that found nothing,
 * such as a misspelled variable or an environment variable this process does not have,
 * or one that yields no text. Read as "no secret", it would turn signing off on a webhook
 * whose owner relies on it. An empty field means none, and so does a single expression
 * that yields ''. `stored` is the raw parameter.
 */
function isWebhookSecretMissing(value, stored) {
    return (normalizeWebhookSecret(value) === undefined && (value !== '' || (0, params_1.isTemplateExpression)(stored)));
}
/**
 * The reason the server would refuse this secret at registration, or null when it
 * would accept it. Empty (or missing) means "no signing", which every server
 * version allows.
 */
function webhookSecretProblem(value) {
    if (value === undefined || value === null || value === '') {
        return null;
    }
    // An expression can hand over a finite number, which the gateway reads as its digits.
    // Any other non-string (object, array, boolean, Date, NaN, Infinity) is refused before
    // reaching the wire or silently skipping secret rotation.
    let secret;
    if (typeof value === 'string') {
        secret = value;
    }
    else if (typeof value === 'number' && Number.isFinite(value)) {
        secret = String(value);
    }
    else {
        return 'Webhook secret must be a string';
    }
    if (secret.includes('\0')) {
        return 'Webhook secret cannot contain null characters';
    }
    // The server counts the floor as @MinLength does (a surrogate pair is one character)
    // and the ceiling in code points (@MaxCodePoints), so the two are not the same unit.
    // String.length refused an emoji secret the server takes and passed one it refuses.
    if ((0, params_1.textLength)(secret) < exports.MIN_WEBHOOK_SECRET_LENGTH) {
        return `Webhook secret must be at least ${exports.MIN_WEBHOOK_SECRET_LENGTH} characters`;
    }
    if ([...secret].length > exports.MAX_WEBHOOK_SECRET_LENGTH) {
        return `Webhook secret cannot exceed ${exports.MAX_WEBHOOK_SECRET_LENGTH} characters`;
    }
    return null;
}
