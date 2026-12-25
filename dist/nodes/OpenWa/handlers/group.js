"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildGroupRequest = buildGroupRequest;
const n8n_workflow_1 = require("n8n-workflow");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const params_1 = require("./params");
const media_1 = require("../media");
/**
 * Reads a WhatsApp group JID (e.g. 120363021234567890@g.us) from the node
 * parameters. Kept separate from sanitizePathParam because a JID legitimately
 * contains an `@` and a `.`, and the caller needs a NodeOperationError carrying
 * the item index rather than a bare Error.
 */
function getGroupId(itemIndex) {
    const groupId = (0, params_1.asText)(this.getNodeParameter('groupId', itemIndex), 'Group ID');
    if (!groupId) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Group ID cannot be empty', { itemIndex });
    }
    if (!/^[^\s@]+@g\.us$/i.test(groupId)) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Group ID must be a WhatsApp group ID ending in @g.us (e.g. 120363021234567890@g.us)', { itemIndex });
    }
    return encodeURIComponent(groupId.replace(/@g\.us$/i, '@g.us'));
}
// Server-side DTO limits, enforced here so an oversized input fails with a
// pointed message instead of a generic 400 from the API.
const MAX_PARTICIPANTS = 256;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_MEMBER_LABEL_LENGTH = 30;
const MAX_INVITE_CODE_LENGTH = 128;
/**
 * Reads the participant JID list and normalises it. The API rejects an empty
 * array (`@ArrayNotEmpty`), so catch that here with a message that names the
 * offending field instead of surfacing a generic 400.
 */
function getParticipants(itemIndex) {
    const participants = (0, params_1.toStringList)(this.getNodeParameter('groupParticipants', itemIndex, ''), 'Participants');
    if (participants.length === 0) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one participant is required', {
            itemIndex,
        });
    }
    if (participants.length > MAX_PARTICIPANTS) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Participants cannot exceed ${MAX_PARTICIPANTS} entries (got ${participants.length})`, { itemIndex });
    }
    return participants;
}
const GROUP_PICTURE_MEDIA = {
    source: 'groupPictureSource',
    binaryProperty: 'groupPictureBinaryProperty',
    url: 'groupPictureUrl',
    urlLabel: 'Picture URL',
    base64: 'groupPictureBase64',
    mimeType: 'groupPictureMimeType',
};
async function buildGroupRequest(operation, itemIndex) {
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    const base = `/api/sessions/${sessionId}/groups`;
    // --- Session-level operations (no group id) --------------------------------
    if (operation === 'list') {
        const options = this.getNodeParameter('groupListOptions', itemIndex, {});
        return { endpoint: base, method: 'GET', body: {}, qs: (0, params_1.toQueryParams)(options) };
    }
    if (operation === 'create') {
        const name = (0, params_1.asText)(this.getNodeParameter('groupName', itemIndex), 'Group name');
        if (!name) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Group name cannot be empty', { itemIndex });
        }
        if ((0, params_1.textLength)(name) > MAX_NAME_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Group name cannot exceed ${MAX_NAME_LENGTH} characters`, { itemIndex });
        }
        const participants = getParticipants.call(this, itemIndex);
        const headers = (0, params_1.readIdempotencyKeyHeader)(this, itemIndex);
        return {
            endpoint: base,
            method: 'POST',
            body: { name, participants },
            ...(headers ? { headers } : {}),
        };
    }
    if (operation === 'join') {
        // Accept a full invite link too — the API wants only the code that follows
        // https://chat.whatsapp.com/, and pasting the whole link is the common slip.
        const inviteCode = (0, params_1.inviteCodeFrom)((0, params_1.asText)(this.getNodeParameter('groupInviteCode', itemIndex), 'Invite code'));
        if (!inviteCode) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Invite code cannot be empty', { itemIndex });
        }
        if (inviteCode.length > MAX_INVITE_CODE_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Invite code cannot exceed ${MAX_INVITE_CODE_LENGTH} characters`, { itemIndex });
        }
        return { endpoint: `${base}/join`, method: 'POST', body: { inviteCode } };
    }
    if (operation === 'getJoinInfo') {
        // Same link-tolerance as join: pasting the whole invite URL is the common slip.
        const inviteCode = (0, params_1.inviteCodeFrom)((0, params_1.asText)(this.getNodeParameter('groupInviteCode', itemIndex), 'Invite code'));
        if (!inviteCode) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Invite code cannot be empty', { itemIndex });
        }
        if (inviteCode.length > MAX_INVITE_CODE_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Invite code cannot exceed ${MAX_INVITE_CODE_LENGTH} characters`, { itemIndex });
        }
        return { endpoint: `${base}/join-info`, method: 'GET', body: {}, qs: { code: inviteCode } };
    }
    // --- Group-scoped operations ----------------------------------------------
    const groupId = getGroupId.call(this, itemIndex);
    const groupBase = `${base}/${groupId}`;
    switch (operation) {
        case 'get':
            return { endpoint: groupBase, method: 'GET', body: {} };
        case 'getInviteCode':
            return { endpoint: `${groupBase}/invite-code`, method: 'GET', body: {} };
        case 'getSettings':
            return { endpoint: `${groupBase}/settings`, method: 'GET', body: {} };
        case 'getMembershipRequests':
            return { endpoint: `${groupBase}/membership-requests`, method: 'GET', body: {} };
        case 'approveMembershipRequests':
        case 'rejectMembershipRequests': {
            const action = operation === 'approveMembershipRequests' ? 'approve' : 'reject';
            // Version 3 asks for every pending request with a switch, and the field must
            // then name somebody.
            const everyone = (0, params_1.clearingAsked)(this, 'groupRequestAll', 'All Pending Requests', itemIndex);
            const requesters = everyone
                ? []
                : (0, params_1.toStringList)((0, params_1.subjectParam)(this, 'groupRequestParticipants', 'Requesters', 'All Pending Requests', itemIndex), 'Requesters');
            if (!everyone && requesters.length === 0 && (0, params_1.groupsOptionalFields)(this)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Requesters names nobody. To act on every pending request, turn on All Pending Requests.', { itemIndex });
            }
            // Only a field left empty means "every pending request". An expression that
            // found nobody reads the same after resolution, and acting on everyone then
            // admits or turns away the whole queue, which cannot be undone.
            if (!(0, params_1.groupsOptionalFields)(this)) {
                (0, params_1.assertListResolved)(this, this.getNode().parameters.groupRequestParticipants, requesters, 'Requesters', 'To act on every pending request, leave the field empty instead of using an expression.', itemIndex);
            }
            if (requesters.length > MAX_PARTICIPANTS) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Requesters cannot exceed ${MAX_PARTICIPANTS} entries (got ${requesters.length})`, { itemIndex });
            }
            // An omitted list means "act on every pending request", which is why this
            // does not route through getParticipants: that helper refuses an empty list.
            const body = {};
            if (requesters.length > 0) {
                body.participants = requesters;
            }
            return {
                endpoint: `${groupBase}/membership-requests/${action}`,
                method: 'POST',
                body,
            };
        }
        case 'getPicture':
            return { endpoint: `${groupBase}/picture`, method: 'GET', body: {} };
        case 'setPicture':
            return {
                endpoint: `${groupBase}/picture`,
                method: 'PUT',
                body: (0, media_1.assertImageMedia)(await media_1.resolveMediaSource.call(this, itemIndex, GROUP_PICTURE_MEDIA, 'image/jpeg'), 'Picture'),
            };
        case 'deletePicture':
            return { endpoint: `${groupBase}/picture`, method: 'DELETE', body: {} };
        case 'leave':
            return { endpoint: `${groupBase}/leave`, method: 'POST', body: {} };
        case 'revokeInviteCode':
            return { endpoint: `${groupBase}/invite-code/revoke`, method: 'POST', body: {} };
        case 'addParticipants':
            return {
                endpoint: `${groupBase}/participants`,
                method: 'POST',
                body: { participants: getParticipants.call(this, itemIndex) },
            };
        case 'removeParticipants':
            // This DELETE intentionally carries a JSON body — the API takes the
            // participant list there rather than in the query string.
            return {
                endpoint: `${groupBase}/participants`,
                method: 'DELETE',
                body: { participants: getParticipants.call(this, itemIndex) },
            };
        case 'promoteParticipants':
            return {
                endpoint: `${groupBase}/participants/promote`,
                method: 'POST',
                body: { participants: getParticipants.call(this, itemIndex) },
            };
        case 'demoteParticipants':
            return {
                endpoint: `${groupBase}/participants/demote`,
                method: 'POST',
                body: { participants: getParticipants.call(this, itemIndex) },
            };
        case 'updateSubject': {
            const subject = (0, params_1.asText)(this.getNodeParameter('groupSubject', itemIndex), 'Subject');
            if (!subject) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Subject cannot be empty', { itemIndex });
            }
            if ((0, params_1.textLength)(subject) > MAX_NAME_LENGTH) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Subject cannot exceed ${MAX_NAME_LENGTH} characters`, { itemIndex });
            }
            return { endpoint: `${groupBase}/subject`, method: 'PUT', body: { subject } };
        }
        case 'updateDescription': {
            // An empty string is valid here: it clears the description. Send it as-is
            // rather than dropping the field, which the API would reject as missing.
            // Coerced rather than cast: an expression can resolve to a number or null, and
            // `.length` on one is undefined, so the cap below would pass and a non-string
            // would reach the server's @IsString as a 400 that names no field.
            // An empty field clears the description, so an expression that resolved to
            // nothing (a missing input field) must not read as one, nor a template
            // expression whose missing fields rendered to whitespace alone. A real null,
            // such as an empty database column, still clears it, as it did in 1.0.1.
            const clearing = (0, params_1.clearingAsked)(this, 'groupDescriptionClear', 'Clear Description', itemIndex);
            const rawDescription = clearing
                ? ''
                : (0, params_1.subjectParam)(this, 'groupDescription', 'Description', 'Clear Description', itemIndex);
            if (!clearing) {
                (0, params_1.assertResolved)(this, rawDescription, this.getNode().parameters.groupDescription, 'Description', 'To clear the description, leave the field empty.', itemIndex);
            }
            const description = (0, params_1.asText)(rawDescription, 'Description');
            if ((0, params_1.textLength)(description) > MAX_DESCRIPTION_LENGTH) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters`, { itemIndex });
            }
            return {
                endpoint: `${groupBase}/description`,
                method: 'PUT',
                body: { description },
            };
        }
        case 'setMemberLabel': {
            // Like updateDescription, an empty string is valid and clears the label, so an
            // expression that resolved to nothing or rendered only template whitespace must
            // not silently clear it.
            const clearing = (0, params_1.clearingAsked)(this, 'groupMemberLabelClear', 'Clear Member Label', itemIndex);
            const rawLabel = clearing
                ? ''
                : (0, params_1.subjectParam)(this, 'groupMemberLabel', 'Member label', 'Clear Member Label', itemIndex);
            if (rawLabel === null || Array.isArray(rawLabel)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Member label must be text, not null or a list. To clear the member label, ${(0, params_1.groupsOptionalFields)(this) ? 'turn on Clear Member Label' : 'leave the field empty'}.`, { itemIndex });
            }
            if (!clearing) {
                (0, params_1.assertResolved)(this, rawLabel, this.getNode().parameters.groupMemberLabel, 'Member label', 'To clear the member label, leave the field empty.', itemIndex);
            }
            const label = (0, params_1.asText)(rawLabel, 'Member label');
            // GroupMemberLabelDto caps the label in UTF-16 code units (.length), not Unicode
            // code points, because Baileys slices with .slice(0, 30) and an astral emoji takes two.
            if (label.length > MAX_MEMBER_LABEL_LENGTH) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Member label cannot exceed ${MAX_MEMBER_LABEL_LENGTH} UTF-16 code units`, { itemIndex });
            }
            return {
                endpoint: `${groupBase}/member-label`,
                method: 'PUT',
                body: { label },
            };
        }
        case 'updateSettings': {
            const settings = this.getNodeParameter('groupSettings', itemIndex, {});
            // A setting added but with no value, from an expression that found nothing or a
            // cleared input: undefined was skipped, reporting a setting that was never
            // applied as a success, and null draws a 400 whose detail production strips, so
            // the field is named here instead.
            (0, params_1.assertFieldsResolved)(this, settings, {
                announce: 'Announce',
                ephemeralSeconds: 'Disappearing Messages (Seconds)',
                locked: 'Locked',
                memberAddMode: 'Member Add Mode',
            }, params_1.LEAVE_UNCHANGED, itemIndex);
            const body = {};
            if (settings.announce !== undefined) {
                body.announce = settings.announce;
            }
            if (settings.locked !== undefined) {
                body.locked = settings.locked;
            }
            if (settings.ephemeralSeconds !== undefined) {
                body.ephemeralSeconds = settings.ephemeralSeconds;
            }
            if (settings.memberAddMode !== undefined) {
                body.memberAddMode = settings.memberAddMode;
            }
            if (Object.keys(body).length === 0) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one setting must be provided to update', { itemIndex });
            }
            return { endpoint: `${groupBase}/settings`, method: 'PUT', body };
        }
        default:
            return null;
    }
}
