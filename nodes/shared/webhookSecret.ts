import { isTemplateExpression, textLength } from '../OpenWa/handlers/params';

/**
 * Bounds the server places on an HMAC secret when registering a webhook.
 * Mirrors `@MinLength(16) @MaxCodePoints(255)` on the core server's webhook-create
 * DTO (server >= 0.20.0). The floor exists because a short key is brute-forcible
 * from one observed signature; the ceiling is the column width. The node enforces
 * both on rotation too, so an update cannot slip outside the range the server set
 * at creation.
 */
export const MIN_WEBHOOK_SECRET_LENGTH = 16;
export const MAX_WEBHOOK_SECRET_LENGTH = 255;

/**
 * Normalizes an accepted webhook secret value (string or finite number) to its
 * wire string form, or returns undefined when absent/empty.
 */
export function normalizeWebhookSecret(value: unknown): string | undefined {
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
export const WEBHOOK_SECRET_MISSING =
  'Webhook secret resolved to nothing. For unsigned deliveries, leave the field empty.';

/**
 * Whether a secret was asked for and did not arrive: an expression that found nothing,
 * such as a misspelled variable or an environment variable this process does not have,
 * or one that yields no text. Read as "no secret", it would turn signing off on a webhook
 * whose owner relies on it. An empty field means none, and so does a single expression
 * that yields ''. `stored` is the raw parameter.
 */
export function isWebhookSecretMissing(value: unknown, stored: unknown): boolean {
  return (
    normalizeWebhookSecret(value) === undefined && (value !== '' || isTemplateExpression(stored))
  );
}

/**
 * The reason the server would refuse this secret at registration, or null when it
 * would accept it. Empty (or missing) means "no signing", which every server
 * version allows.
 */
export function webhookSecretProblem(value: unknown): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  // An expression can hand over a finite number, which the gateway reads as its digits.
  // Any other non-string (object, array, boolean, Date, NaN, Infinity) is refused before
  // reaching the wire or silently skipping secret rotation.
  let secret: string;
  if (typeof value === 'string') {
    secret = value;
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    secret = String(value);
  } else {
    return 'Webhook secret must be a string';
  }
  if (secret.includes('\0')) {
    return 'Webhook secret cannot contain null characters';
  }
  // The server counts the floor as @MinLength does (a surrogate pair is one character)
  // and the ceiling in code points (@MaxCodePoints), so the two are not the same unit.
  // String.length refused an emoji secret the server takes and passed one it refuses.
  if (textLength(secret) < MIN_WEBHOOK_SECRET_LENGTH) {
    return `Webhook secret must be at least ${MIN_WEBHOOK_SECRET_LENGTH} characters`;
  }
  if ([...secret].length > MAX_WEBHOOK_SECRET_LENGTH) {
    return `Webhook secret cannot exceed ${MAX_WEBHOOK_SECRET_LENGTH} characters`;
  }
  return null;
}
