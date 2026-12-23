"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.API_KEY_CAPABILITIES = void 0;
exports.buildApiKeyRequest = buildApiKeyRequest;
const n8n_workflow_1 = require("n8n-workflow");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const params_1 = require("./params");
exports.API_KEY_CAPABILITIES = [
    'messages:read',
    'messages:send',
    'messages:edit',
    'messages:delete',
    'messages:moderate',
    'chats:read',
    'chats:manage',
    'contacts:read',
    'contacts:write',
    'groups:read',
    'groups:manage',
    'groups:invite',
    'sessions:read',
    'sessions:create',
    'sessions:lifecycle',
    'sessions:pair',
    'sessions:config',
    'sessions:proxy',
    'labels:read',
    'labels:write',
    'profile:write',
    'catalog:read',
    'catalog:send',
    'templates:read',
    'templates:write',
    'webhooks:read',
    'webhooks:write',
    'automation:read',
    'automation:write',
    'channels:read',
    'channels:write',
    'status:read',
    'status:send',
    'status:delete',
    'media:convert',
    'calls:manage',
    'search:read',
    'events:read',
    'audit:read',
    'stats:read',
    'settings:read',
    'infra:read',
    'infra:write',
    'plugins:read',
    'plugins:write',
    'integrations:manage',
    'apikeys:manage',
];
/**
 * API-key administration.
 *
 * The credential used to call these must itself be an admin key. Create returns
 * the new key's plaintext exactly once — capture it in the same execution,
 * because it cannot be read back afterwards.
 */
async function buildApiKeyRequest(operation, itemIndex) {
    const base = '/api/auth/api-keys';
    if (operation === 'validate') {
        // Validates the credential this node is already authenticating with.
        return { endpoint: '/api/auth/validate', method: 'POST', body: {} };
    }
    if (operation === 'list') {
        return { endpoint: base, method: 'GET', body: {} };
    }
    if (operation === 'create') {
        // Fields > Name is the Update rename. Read here it silently replaced the required
        // Name, so a copied Update node created its key under the old name.
        const fields = { ...this.getNodeParameter('keyFields', itemIndex, {}) };
        delete fields.name;
        delete fields.clearDeniedPermissions;
        const body = {
            name: checkedKeyName(this, (0, params_1.requireText)(this, 'keyName', 'API key name', itemIndex), itemIndex),
            ...collectApiKeyFields.call(this, fields, 'Give it a value, or remove it from the fields to create the key without it.', itemIndex),
        };
        return { endpoint: base, method: 'POST', body };
    }
    const apiKeyId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('keyId', itemIndex), 'API key ID');
    switch (operation) {
        case 'get':
            return { endpoint: `${base}/${apiKeyId}`, method: 'GET', body: {} };
        case 'delete':
            return { endpoint: `${base}/${apiKeyId}`, method: 'DELETE', body: {} };
        case 'revoke':
            return { endpoint: `${base}/${apiKeyId}/revoke`, method: 'POST', body: {} };
        case 'update': {
            const body = collectApiKeyFields.call(this, this.getNodeParameter('keyFields', itemIndex, {}), params_1.LEAVE_UNCHANGED, itemIndex);
            if (Object.keys(body).length === 0) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one field must be provided to update', { itemIndex });
            }
            return { endpoint: `${base}/${apiKeyId}`, method: 'PUT', body };
        }
        default:
            return null;
    }
}
/** The gateway takes a key name of 3 to 100 characters, and in production its 400 does not say so. */
function checkedKeyName(ctx, name, itemIndex) {
    const length = [...name].length;
    if (length < 3 || length > 100) {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), length < 3
            ? 'API key name must have at least 3 characters'
            : 'API key name cannot exceed 100 characters', { itemIndex });
    }
    return name;
}
/**
 * Maps the shared optional-fields collection onto the DTO. The three list fields
 * arrive as plain strings (comma-separated or a JSON array) or as an expression's
 * array, and are normalised here; an empty list is dropped rather than sent, so it
 * never silently clears a whitelist.
 */
function collectApiKeyFields(fields, remedy, itemIndex) {
    (0, params_1.assertFieldsResolved)(this, fields, {
        allowedChats: 'Allowed Chats',
        allowedIps: 'Allowed IPs',
        allowedSessions: 'Allowed Sessions',
        clearDeniedPermissions: 'Clear Denied Permissions',
        deniedPermissions: 'Denied Permissions',
        expiresAt: 'Expires At',
        name: 'Name',
        role: 'Role',
    }, remedy, itemIndex);
    // A restriction with no value is refused rather than dropped: dropping it would
    // create a key broader than the one asked for, or leave an update unapplied. That
    // includes a list whose expression found no entries, and a role or expiry that
    // resolved to blank, which read the same as a field left out once resolved.
    const raw = (this.getNode().parameters.keyFields ?? {});
    for (const [key, label] of [
        ['allowedIps', 'Allowed IPs'],
        ['allowedSessions', 'Allowed Sessions'],
        ['allowedChats', 'Allowed Chats'],
    ]) {
        (0, params_1.assertListResolved)(this, raw[key], (0, params_1.toStringList)(fields[key], label), label, remedy, itemIndex);
    }
    for (const [key, label] of [
        ['role', 'Role'],
        ['expiresAt', 'Expires At'],
    ]) {
        // A number is never blank; skipping it leaves NaN and Infinity to the date and text
        // checks below, which name the field as they do without this pre-check.
        if ((0, params_1.isExpression)(raw[key]) &&
            typeof fields[key] !== 'number' &&
            (0, params_1.asText)(fields[key], label) === '') {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} has no value. ${remedy}`, {
                itemIndex,
            });
        }
    }
    const body = {};
    // Refused when blank rather than dropped: dropping it reported a rename that
    // never happened as a success.
    const name = (0, params_1.optionalNonBlank)(this, fields.name, 'Name', itemIndex);
    if (name !== undefined) {
        body.name = checkedKeyName(this, name, itemIndex);
    }
    const role = (0, params_1.asText)(fields.role, 'Role');
    if (role) {
        body.role = role;
    }
    // The DTO takes an ISO-8601 string, but a dateTime field driven by an expression
    // resolves to whatever that expression returned, which is routinely a Date or
    // epoch-ms. Requiring a string dropped both without a word, creating a key that
    // never expires when one with an expiry was asked for.
    if (fields.expiresAt !== undefined && fields.expiresAt !== null && fields.expiresAt !== '') {
        const expiresAt = (0, params_1.toEpochMs)(this, fields.expiresAt, 'Expiry date', itemIndex);
        // A century is the ceiling because it is the smallest bound that still catches
        // the mistake this guard exists for. An epoch in MICROseconds is only ~1.79e15,
        // inside the +/-8.64e15 that Date itself accepts, so bounding on Date alone let
        // it through to a year-58648 expiry and an opaque gateway rejection.
        if (!(expiresAt < Date.now() + 100 * 365 * 24 * 60 * 60 * 1000)) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Expiry date is not a valid date', {
                itemIndex,
            });
        }
        // An instant already past would create a key that is dead on arrival while the
        // request answers 200: the server takes any ISO date here and does not check.
        // Seconds-scale input is the way to arrive here by accident, since it resolves
        // to 1970. Revoke is the operation for retiring a key that already exists.
        if (expiresAt <= Date.now()) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Expiry date must be in the future. Epoch values are milliseconds, not seconds.', { itemIndex });
        }
        body.expiresAt = new Date(expiresAt).toISOString();
    }
    const allowedIps = (0, params_1.toStringList)(fields.allowedIps, 'Allowed IPs');
    if (allowedIps.length > 0) {
        body.allowedIps = allowedIps;
    }
    const allowedSessions = (0, params_1.toStringList)(fields.allowedSessions, 'Allowed Sessions');
    if (allowedSessions.length > 0) {
        body.allowedSessions = allowedSessions;
    }
    const allowedChats = (0, params_1.toStringList)(fields.allowedChats, 'Allowed Chats');
    if (allowedChats.length > 0) {
        body.allowedChats = allowedChats;
    }
    if (fields.clearDeniedPermissions !== undefined &&
        typeof fields.clearDeniedPermissions !== 'boolean') {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Clear Denied Permissions must be a boolean', {
            itemIndex,
        });
    }
    if (fields.clearDeniedPermissions === true) {
        if (Object.prototype.hasOwnProperty.call(fields, 'deniedPermissions')) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Remove Denied Permissions before enabling Clear Denied Permissions', { itemIndex });
        }
        body.deniedPermissions = [];
    }
    else if (Object.prototype.hasOwnProperty.call(fields, 'deniedPermissions')) {
        const label = 'Denied Permissions';
        const value = fields.deniedPermissions;
        let entries = value;
        if (typeof value === 'string' && value.trim().startsWith('[')) {
            try {
                entries = JSON.parse(value);
            }
            catch {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} must be a valid JSON array`, {
                    itemIndex,
                });
            }
        }
        if (Array.isArray(entries) && entries.length > exports.API_KEY_CAPABILITIES.length) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} accepts at most ${exports.API_KEY_CAPABILITIES.length} capabilities`, { itemIndex });
        }
        if (Array.isArray(entries) &&
            Array.from(entries).some((entry) => typeof entry !== 'string' || !entry.trim())) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} entries must be non-empty text`, {
                itemIndex,
            });
        }
        const denied = (0, params_1.toStringList)(entries, label);
        (0, params_1.assertListResolved)(this, raw.deniedPermissions, denied, label, remedy, itemIndex);
        if (denied.length === 0) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} must contain at least one capability. Remove the field to leave it unset, or use Clear Denied Permissions on Update.`, { itemIndex });
        }
        if (denied.some((entry) => !exports.API_KEY_CAPABILITIES.includes(entry)) ||
            new Set(denied).size !== denied.length) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} must contain unique, supported capabilities`, { itemIndex });
        }
        body.deniedPermissions = denied;
    }
    return body;
}
