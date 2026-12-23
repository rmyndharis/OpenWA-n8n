/**
 * Bounds the server places on an HMAC secret when registering a webhook.
 * Mirrors `@MinLength(16) @MaxCodePoints(255)` on the core server's webhook-create
 * DTO (server >= 0.20.0). The floor exists because a short key is brute-forcible
 * from one observed signature; the ceiling is the column width. The node enforces
 * both on rotation too, so an update cannot slip outside the range the server set
 * at creation.
 */
export declare const MIN_WEBHOOK_SECRET_LENGTH = 16;
export declare const MAX_WEBHOOK_SECRET_LENGTH = 255;
/**
 * Normalizes an accepted webhook secret value (string or finite number) to its
 * wire string form, or returns undefined when absent/empty.
 */
export declare function normalizeWebhookSecret(value: unknown): string | undefined;
/** The activation or request error for a secret `isWebhookSecretMissing` reports. */
export declare const WEBHOOK_SECRET_MISSING = "Webhook secret resolved to nothing. For unsigned deliveries, leave the field empty.";
/**
 * Whether a secret was asked for and did not arrive: an expression that found nothing,
 * such as a misspelled variable or an environment variable this process does not have,
 * or one that yields no text. Read as "no secret", it would turn signing off on a webhook
 * whose owner relies on it. An empty field means none, and so does a single expression
 * that yields ''. `stored` is the raw parameter.
 */
export declare function isWebhookSecretMissing(value: unknown, stored: unknown): boolean;
/**
 * The reason the server would refuse this secret at registration, or null when it
 * would accept it. Empty (or missing) means "no signing", which every server
 * version allows.
 */
export declare function webhookSecretProblem(value: unknown): string | null;
