"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCallRequest = buildCallRequest;
const n8n_workflow_1 = require("n8n-workflow");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const params_1 = require("./params");
/**
 * Calls. Reject declines a ringing call, which pairs with the Trigger's
 * `call.received` event to auto-decline; Create Link produces a shareable
 * WhatsApp call link that anyone can join.
 */
async function buildCallRequest(operation, itemIndex) {
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    const base = `/api/sessions/${sessionId}/calls`;
    switch (operation) {
        case 'reject': {
            const callId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('callId', itemIndex), 'Call ID');
            return { endpoint: `${base}/${callId}/reject`, method: 'POST', body: {} };
        }
        case 'createLink': {
            const raw = (0, params_1.optionalParam)(this, 'callLinkStartTime', itemIndex);
            (0, params_1.assertResolved)(this, raw, (0, params_1.storedOptionalParam)(this, 'callLinkStartTime'), 'Start time', 'To start now, leave the field empty.', itemIndex);
            // Both fields are required by the DTO. "Now" is the ordinary case, so a blank
            // picker means now rather than an omitted key, which would be a 400.
            const startTime = raw === '' || raw === null ? Date.now() : (0, params_1.toEpochMs)(this, raw, 'Start time', itemIndex);
            if (!Number.isSafeInteger(startTime) || startTime < 1 || startTime > 8_640_000_000_000_000) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Start time must be a whole epoch-millisecond timestamp in the valid range', { itemIndex });
            }
            return {
                endpoint: `${base}/link`,
                method: 'POST',
                body: {
                    type: this.getNodeParameter('callLinkType', itemIndex, 'video'),
                    startTime,
                },
            };
        }
        default:
            return null;
    }
}
