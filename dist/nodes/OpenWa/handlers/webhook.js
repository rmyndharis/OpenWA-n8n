"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildWebhookRequest = buildWebhookRequest;
const n8n_workflow_1 = require("n8n-workflow");
const jsonParam_1 = require("../../shared/jsonParam");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const webhookEvents_1 = require("../../shared/webhookEvents");
const webhookSecret_1 = require("../../shared/webhookSecret");
const params_1 = require("./params");
/**
 * Parses a JSON object field (headers, filters) supplied as text or already as an
 * object, so Create and Update read them the same way. Returns undefined when
 * nothing (or only whitespace) was supplied.
 */
function parseJsonObject(node, raw, label, itemIndex) {
    try {
        return (0, jsonParam_1.parseJsonParam)(raw);
    }
    catch {
        throw new n8n_workflow_1.NodeOperationError(node, `${label} must be valid JSON`, { itemIndex });
    }
}
/**
 * The fields that must hold a value once added. Filters and Headers keep 1.0.1's reading
 * of a real null as none, like typed "null"; only undefined, an expression that found
 * nothing, counts as missing for them.
 */
function fieldsNeedingValue(fields) {
    return Object.fromEntries(Object.entries(fields).filter(([key, value]) => !(value === null && (key === 'filters' || key === 'headers'))));
}
/** The events of a registration: the selection itself, or the text an expression built. */
function readEvents(node, raw, itemIndex) {
    const events = (0, webhookEvents_1.normalizeWebhookEvents)(raw);
    if (events.length > webhookEvents_1.MAX_WEBHOOK_EVENTS) {
        throw new n8n_workflow_1.NodeOperationError(node, `Events cannot exceed ${webhookEvents_1.MAX_WEBHOOK_EVENTS} entries (got ${events.length})`, { itemIndex });
    }
    return events;
}
function assertSecretLength(node, secret, itemIndex) {
    const problem = (0, webhookSecret_1.webhookSecretProblem)(secret);
    if (problem) {
        throw new n8n_workflow_1.NodeOperationError(node, problem, { itemIndex });
    }
}
async function buildWebhookRequest(operation, itemIndex) {
    // These operations span sessions, so they are resolved before the Session ID
    // field is read — it is not shown for them.
    if (operation === 'listAll') {
        const options = this.getNodeParameter('webhookListOptions', itemIndex, {});
        return { endpoint: '/api/webhooks', method: 'GET', body: {}, qs: (0, params_1.toQueryParams)(options) };
    }
    if (operation === 'getDeliveryFailures') {
        // Its own collection, not the List All one: this route is the only of the
        // two that accepts a sessionId filter.
        const options = this.getNodeParameter('deliveryFailureOptions', itemIndex, {});
        return {
            endpoint: '/api/webhooks/delivery-failures',
            method: 'GET',
            body: {},
            qs: (0, params_1.toQueryParams)(options),
        };
    }
    if (operation === 'redriveDeliveryFailures') {
        const fields = this.getNodeParameter('redriveOptions', itemIndex, {});
        (0, params_1.assertFieldsResolved)(this, fields, { sessionId: 'Session ID', webhookId: 'Webhook ID', ids: 'Failure IDs', limit: 'Limit' }, 'Remove the option to leave the selection unrestricted.', itemIndex);
        const body = {};
        for (const [key, label] of [
            ['sessionId', 'Session ID'],
            ['webhookId', 'Webhook ID'],
        ]) {
            const value = (0, params_1.optionalNonBlank)(this, fields[key], label, itemIndex, 128, 'Remove the option to leave the selection unrestricted.');
            if (value !== undefined)
                body[key] = value;
        }
        if (fields.ids !== undefined) {
            const ids = (0, params_1.toStringList)(fields.ids, 'Failure IDs');
            if (ids.length > 500 || ids.some((id) => [...id].length > 128)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Failure IDs accepts at most 500 IDs of at most 128 characters each', { itemIndex });
            }
            body.ids = ids;
        }
        if (fields.limit !== undefined) {
            const limit = Number(fields.limit);
            if (!['number', 'string'].includes(typeof fields.limit) ||
                !Number.isInteger(limit) ||
                limit < 1 ||
                limit > 500) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Limit must be an integer between 1 and 500', {
                    itemIndex,
                });
            }
            body.limit = limit;
        }
        return { endpoint: '/api/webhooks/delivery-failures/redrive', method: 'POST', body };
    }
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    if (operation === 'list') {
        return { endpoint: `/api/sessions/${sessionId}/webhooks`, method: 'GET', body: {} };
    }
    if (operation === 'get') {
        const webhookId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('webhookId', itemIndex), 'Webhook ID');
        return {
            endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
            method: 'GET',
            body: {},
        };
    }
    if (operation === 'create') {
        // Read as the Update operation reads them: an expression can resolve to a comma
        // separated text, which the gateway refuses as "events must be an array", and a URL
        // pasted with a trailing newline, which it refuses as not a URL.
        const events = readEvents(this.getNode(), this.getNodeParameter('events', itemIndex), itemIndex);
        if (events.length === 0) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one event must be selected', {
                itemIndex,
            });
        }
        const url = (0, params_1.asText)(this.getNodeParameter('webhookUrl', itemIndex), 'URL');
        if (!url) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'URL cannot be empty', { itemIndex });
        }
        const body = { url, events };
        const rawWebhookSecret = (0, params_1.optionalParam)(this, 'webhookSecret', itemIndex);
        assertSecretLength(this.getNode(), rawWebhookSecret, itemIndex);
        if ((0, webhookSecret_1.isWebhookSecretMissing)(rawWebhookSecret, (0, params_1.storedOptionalParam)(this, 'webhookSecret'))) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), webhookSecret_1.WEBHOOK_SECRET_MISSING, { itemIndex });
        }
        const webhookSecret = (0, webhookSecret_1.normalizeWebhookSecret)(rawWebhookSecret);
        if (webhookSecret !== undefined) {
            body.secret = webhookSecret;
        }
        // The same three optional fields the Update operation already exposes. Filters
        // are what let the gateway drop uninteresting events before they ever reach n8n.
        const createFields = this.getNodeParameter('webhookCreateFields', itemIndex, {});
        (0, params_1.assertFieldsResolved)(this, fieldsNeedingValue(createFields), {
            filters: 'Filters',
            headers: 'Headers',
            retryCount: 'Retry Count',
            secret: 'Webhook Secret',
        }, params_1.LEAVE_UNSET, itemIndex, this.getNode().parameters.webhookCreateFields);
        if (createFields.retryCount !== undefined) {
            body.retryCount = createFields.retryCount;
        }
        for (const [key, label] of [
            ['headers', 'Headers'],
            ['filters', 'Filters'],
        ]) {
            const parsed = parseJsonObject(this.getNode(), createFields[key], label, itemIndex);
            if (parsed !== undefined) {
                body[key] = parsed;
            }
        }
        return { endpoint: `/api/sessions/${sessionId}/webhooks`, method: 'POST', body };
    }
    if (operation === 'delete') {
        const webhookId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('webhookId', itemIndex), 'Webhook ID');
        return {
            endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
            method: 'DELETE',
            body: {},
        };
    }
    if (operation === 'update') {
        const webhookId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('webhookId', itemIndex), 'Webhook ID');
        const body = {};
        const updateFields = this.getNodeParameter('updateFields', itemIndex, {});
        // Only forward the fields the user set — the server treats the PUT as a partial
        // update, so unspecified fields keep their current value.
        // A field with no value is refused before anything is read: the four scalar
        // fields are NOT NULL columns that answer 500 to a null.
        (0, params_1.assertFieldsResolved)(this, fieldsNeedingValue(updateFields), {
            active: 'Active',
            clearSecret: 'Clear Secret',
            events: 'Events',
            filters: 'Filters (JSON)',
            headers: 'Headers (JSON)',
            retryCount: 'Retry Count',
            secret: 'Secret',
            url: 'URL',
        }, params_1.LEAVE_UNCHANGED, itemIndex, this.getNode().parameters.updateFields);
        for (const key of ['url', 'events', 'active', 'retryCount']) {
            const value = updateFields[key];
            if (value === undefined)
                continue;
            if (key === 'url') {
                const url = (0, params_1.asText)(value, 'URL');
                if (!url) {
                    throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'URL cannot be empty', { itemIndex });
                }
                body.url = url;
                continue;
            }
            body[key] = key === 'events' ? readEvents(this.getNode(), value, itemIndex) : value;
        }
        // The server reads an empty secret as "stop signing" (`@ValidateIf(o => o.secret
        // !== '')` skips the 16-character floor for exactly that value). A blank field
        // cannot carry that instruction, because an n8n collection yields the empty
        // default as soon as the field is added, so a blank is dropped and the clear is
        // spelled with its own toggle instead.
        if (updateFields.clearSecret === true) {
            body.secret = '';
        }
        else if (updateFields.secret !== undefined && updateFields.secret !== '') {
            // Validate every non-empty value (including non-strings and whitespace) rather
            // than silently dropping it and returning 200 without rotating the secret.
            assertSecretLength(this.getNode(), updateFields.secret, itemIndex);
            const secret = (0, webhookSecret_1.normalizeWebhookSecret)(updateFields.secret);
            if (secret !== undefined) {
                body.secret = secret;
            }
        }
        // Mirror the create-webhook guard so an empty Events selection fails with a clear
        // message here instead of a raw server 400 (the DTO requires at least one event).
        if (Array.isArray(body.events) && body.events.length === 0) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one event must be selected when updating events', { itemIndex });
        }
        // Headers are non-nullable server-side (clear them by sending {}); filters are
        // nullable and can only be cleared by sending null (the validator rejects {}).
        for (const key of ['headers', 'filters']) {
            const raw = updateFields[key];
            if (raw === undefined)
                continue; // field not added — nothing to send
            // A real null, or typed "null" with any padding: ' null' parses to null all the
            // same.
            const isNull = raw === null || (typeof raw === 'string' && raw.trim() === 'null');
            if (key === 'filters' && isNull) {
                body.filters = null; // explicit null clears existing filters
                continue;
            }
            // Headers are NOT NULL server-side and clear with an empty object, so null
            // would be written straight into the column and fail the constraint. Accept
            // the same gesture the sibling field documents and send what the column takes.
            if (key === 'headers' && isNull) {
                body.headers = {};
                continue;
            }
            const parsed = parseJsonObject(this.getNode(), raw, key === 'headers' ? 'Headers' : 'Filters', itemIndex);
            if (parsed !== undefined) {
                body[key] = parsed;
            }
        }
        // Every field on this route is optional server-side, so an empty body is a 200
        // that changed nothing. Refuse it here, the way every other update operation in
        // this node does, rather than reporting success for a request that did nothing.
        if (Object.keys(body).length === 0) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one field must be provided to update', { itemIndex });
        }
        return {
            endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
            method: 'PUT',
            body,
        };
    }
    if (operation === 'test') {
        const webhookId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('webhookId', itemIndex), 'Webhook ID');
        return {
            endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}/test`,
            method: 'POST',
            body: {},
        };
    }
    return null;
}
