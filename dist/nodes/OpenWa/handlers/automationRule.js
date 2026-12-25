"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAutomationRuleRequest = buildAutomationRuleRequest;
const n8n_workflow_1 = require("n8n-workflow");
const jsonParam_1 = require("../../shared/jsonParam");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const params_1 = require("./params");
// Server-side DTO limits.
const MAX_RULE_NAME_LENGTH = 100;
const MAX_REPLY_TEXT_LENGTH = 4096;
/**
 * Parses the optional match conditions, which reuse the webhook filter shape.
 * Shares the Trigger's reader so the two identically shaped fields agree on
 * whitespace, on an already-resolved object, and on null.
 */
function parseConditions(ctx, raw, itemIndex) {
    try {
        return (0, jsonParam_1.parseJsonParam)(raw);
    }
    catch {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), 'Conditions must be valid JSON', { itemIndex });
    }
}
/**
 * Autoreply rules: the gateway answers matching inbound messages itself, without
 * a round trip through n8n. Useful for an out-of-hours acknowledgement that must
 * go out even when the workflow is not running.
 */
async function buildAutomationRuleRequest(operation, itemIndex) {
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    const base = `/api/sessions/${sessionId}/automation-rules`;
    if (operation === 'list') {
        return { endpoint: base, method: 'GET', body: {} };
    }
    if (operation === 'create') {
        const body = {
            name: (0, params_1.assertStoredName)(this, (0, params_1.requireText)(this, 'ruleName', 'Name', itemIndex, MAX_RULE_NAME_LENGTH), 'Name', MAX_RULE_NAME_LENGTH, itemIndex),
            replyText: (0, params_1.requireText)(this, 'ruleReplyText', 'Reply text', itemIndex, MAX_REPLY_TEXT_LENGTH),
        };
        // A rule without conditions answers everybody, so conditions that were asked for and
        // did not arrive stop here. Null too, as on Update.
        const rawConditions = (0, params_1.optionalParam)(this, 'ruleConditions', itemIndex);
        (0, params_1.assertResolved)(this, rawConditions ?? undefined, (0, params_1.storedOptionalParam)(this, 'ruleConditions'), 'Conditions', 'To answer every regular chat, leave the field empty.', itemIndex);
        const conditions = parseConditions(this, rawConditions, itemIndex);
        if (conditions !== undefined) {
            body.conditions = conditions;
        }
        // Both carry server-side defaults, so they are only sent when the user set them.
        const fields = this.getNodeParameter('ruleFields', itemIndex, {});
        (0, params_1.assertFieldsResolved)(this, fields, { conditions: 'Conditions', cooldownSeconds: 'Cooldown (Seconds)', enabled: 'Enabled' }, params_1.LEAVE_UNSET, itemIndex);
        if (fields.cooldownSeconds !== undefined) {
            body.cooldownSeconds = fields.cooldownSeconds;
        }
        if (fields.enabled !== undefined) {
            body.enabled = fields.enabled;
        }
        return { endpoint: base, method: 'POST', body };
    }
    const ruleId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('ruleId', itemIndex), 'Rule ID');
    switch (operation) {
        case 'get':
            return { endpoint: `${base}/${ruleId}`, method: 'GET', body: {} };
        case 'delete':
            return { endpoint: `${base}/${ruleId}`, method: 'DELETE', body: {} };
        case 'update': {
            // A partial update: anything left out keeps its stored value. `name` and
            // `replyText` are non-empty on the server, so a blank one is refused by name
            // rather than dropped, which would report success while leaving it untouched.
            const fields = this.getNodeParameter('ruleUpdateFields', itemIndex, {});
            // cooldownSeconds and enabled are NOT NULL columns that answer 500 to a null.
            (0, params_1.assertFieldsResolved)(this, fields, {
                conditions: 'Conditions',
                cooldownSeconds: 'Cooldown (Seconds)',
                enabled: 'Enabled',
                name: 'Name',
                replyText: 'Reply Text',
            }, params_1.LEAVE_UNCHANGED, itemIndex, this.getNode().parameters.ruleUpdateFields);
            const body = {};
            const name = (0, params_1.optionalNonBlank)(this, fields.name, 'Name', itemIndex, MAX_RULE_NAME_LENGTH);
            if (name !== undefined) {
                body.name = (0, params_1.assertStoredName)(this, name, 'Name', MAX_RULE_NAME_LENGTH, itemIndex);
            }
            const replyText = (0, params_1.optionalNonBlank)(this, fields.replyText, 'Reply text', itemIndex, MAX_REPLY_TEXT_LENGTH);
            if (replyText !== undefined) {
                body.replyText = replyText;
            }
            const conditions = parseConditions(this, fields.conditions, itemIndex);
            if (conditions !== undefined) {
                body.conditions = conditions;
            }
            if (fields.cooldownSeconds !== undefined) {
                body.cooldownSeconds = fields.cooldownSeconds;
            }
            if (fields.enabled !== undefined) {
                body.enabled = fields.enabled;
            }
            if (Object.keys(body).length === 0) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one field must be provided to update', { itemIndex });
            }
            return { endpoint: `${base}/${ruleId}`, method: 'PUT', body };
        }
        default:
            return null;
    }
}
