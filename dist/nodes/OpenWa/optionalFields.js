"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.legacy = exports.COLLECTION_VERSIONS = void 0;
exports.asOption = asOption;
/**
 * The node's optional fields, declared once.
 *
 * Node versions 1 and 2 show them at the top level, which is what `legacy` holds.
 * Version 3 keeps them in collections, built with `asOption`, and gives the few that
 * are the subject of their operation a declaration of its own in the node file.
 *
 * A node saved in a workflow keeps its version, and n8n drops every parameter that the
 * description does not declare for that version. The top-level form therefore has to
 * stay declared for as long as such nodes exist: without it a saved caption, proxy or
 * mute date is lost without an error.
 */
const fields = {
    sessionConfig: {
        displayName: 'Session Config (JSON)',
        name: 'sessionConfig',
        type: 'json',
        default: '',
        displayOptions: {
            show: { resource: ['session'], operation: ['create'] },
        },
        description: 'Optional session config as a JSON object (at most 16384 bytes when serialized as JSON). The server reads exactly seven keys and silently ignores anything else: autoRejectCalls (boolean, default false, Baileys only), maxReconnectAttempts (0-20, default unlimited), reconnectBaseDelay (1000-300000 ms, default 5000), linkPreview (boolean, default unset: the preview of a Send Text or Send Template that sets none; needs OpenWA 0.30.3 or later), quietHours (such as {"start":22,"end":7,"timeZone":"Asia/Jakarta"} in whole hours, or false for none, default unset: the server\'s own; needs OpenWA 0.41.3 or later), minGapMs (0-3600000 ms between two sends) and maxPerHour (0-10000 sends in any 60 minutes; for both, 0 is none, default unset: the server\'s own, and they need OpenWA 0.43.0 or later). A server older than a key stores it and ignores it. The two reconnect keys bound only the gateway\'s own reconnect: on Baileys the engine retries a transient drop itself, with its own backoff and no cap. On OpenWA 0.24.0 or later, invalid values for these keys are rejected at creation. Reconnect changes apply from the next Start; autoRejectCalls applies to the next incoming call, linkPreview, quietHours, minGapMs and maxPerHour to the next send. A proxy belongs in the Proxy URL field and requires ADMIN, not in config. Example: {"autoRejectCalls":true,"maxReconnectAttempts":5}',
    },
    proxyUrl: {
        displayName: 'Proxy URL',
        name: 'proxyUrl',
        type: 'string',
        default: '',
        placeholder: 'socks5://127.0.0.1:1080',
        displayOptions: {
            show: { resource: ['session'], operation: ['create', 'updateProxy'] },
        },
        description: 'Egress proxy for this session, as a full URL with its scheme (http, https, socks4 or socks5), at most 255 characters. Credentials in the URL work on Baileys with http, https and socks5 (socks4 has no way to send a password); whatsapp-web.js cannot authenticate a SOCKS proxy. A password containing a bare % must be percent-encoded as %25, or OpenWA >= 0.23.6 refuses it. Read the stored value back with Get Proxy, which reports the scheme, host and whether credentials are embedded but never the credentials themselves (server >= 0.23.4; requires an unscoped ADMIN key on OpenWA 0.32.0 or later). Update Proxy writes it without restarting anything, so a change takes effect on the next Start. Setting a proxy at creation or through Update Proxy requires an unscoped ADMIN key; session-scoped keys cannot create sessions or update proxies. An unreachable proxy prevents the QR: whatsapp-web.js Start times out after about 30 seconds, while Baileys Start may succeed and keep retrying.',
    },
    messageIdempotencyKey: {
        displayName: 'Idempotency Key',
        name: 'idempotencyKey',
        type: 'string',
        default: '',
        displayOptions: {
            show: {
                resource: ['message'],
                operation: [
                    'sendText',
                    'sendTemplate',
                    'sendImage',
                    'sendAlbum',
                    'sendVideo',
                    'sendAudio',
                    'sendDocument',
                    'sendSticker',
                    'sendLocation',
                    'sendContact',
                    'sendPoll',
                    'reply',
                    'clickButton',
                    'forward',
                ],
            },
        },
        description: 'Optional key of 1-255 visible ASCII characters without spaces. On OpenWA 0.25.0 or later (0.32.0 or later for Click Button; 0.34.0 or later for Send Album), retrying the same request with the same key within 24 hours returns the first result without sending again. Keys are unique per session and API key on OpenWA 0.41.0 or later (per session on older servers): use an expression with a distinct key for each intended message, and reuse it with the same API key only for retries of that message. A different body or route with the same key returns 422; an in-progress or uncertain send returns 409. Older servers ignore the header. Retry On Fail runs every input item again, also those already sent: before turning it on, set one key per item (the README has an expression for it).',
    },
    caption: {
        displayName: 'Caption',
        name: 'caption',
        type: 'string',
        default: '',
        displayOptions: {
            show: { resource: ['message'], operation: ['sendImage', 'sendDocument', 'sendVideo'] },
        },
        description: 'Optional caption for the media',
    },
    filename: {
        displayName: 'Filename',
        name: 'filename',
        type: 'string',
        default: 'document.pdf',
        placeholder: 'invoice-123.pdf',
        displayOptions: {
            show: { resource: ['message'], operation: ['sendDocument'] },
        },
        description: "File name the recipient sees. Clear the field to use the binary file's own name, or the file name at the end of the URL, when that looks like a real file name; otherwise the document is named document.pdf.",
    },
    locationName: {
        displayName: 'Location Name',
        name: 'locationName',
        type: 'string',
        default: '',
        displayOptions: {
            show: { resource: ['message'], operation: ['sendLocation'] },
        },
        description: 'Name of the location',
    },
    locationAddress: {
        displayName: 'Address',
        name: 'locationAddress',
        type: 'string',
        default: '',
        placeholder: 'Jl. Sudirman No. 1, Jakarta',
        displayOptions: { show: { resource: ['message'], operation: ['sendLocation'] } },
        description: 'Optional street address, rendered on the line under the location name. Both engines carry it.',
    },
    sendQuotedMessageId: {
        displayName: 'Quoted Message ID',
        name: 'sendQuotedMessageId',
        type: 'string',
        default: '',
        placeholder: 'true_628123456789@c.us_3EB0...',
        displayOptions: {
            show: {
                resource: ['message'],
                operation: [
                    'sendText',
                    'sendImage',
                    'sendVideo',
                    'sendAudio',
                    'sendDocument',
                    'sendSticker',
                    'sendLocation',
                    'sendContact',
                    'sendPoll',
                ],
            },
        },
        description: 'Optionally quote an earlier message, so a reply can carry media, a location, a contact or a poll rather than only text. Leave empty to send without a quote. An ID the engine cannot resolve fails the send outright rather than delivering it unquoted, and Baileys can only quote a message it has already stored.',
    },
    mentions: {
        displayName: 'Mentions',
        name: 'mentions',
        type: 'string',
        default: '',
        placeholder: '628123456789@c.us, 628987654321@c.us',
        displayOptions: {
            show: {
                resource: ['message'],
                operation: [
                    'sendText',
                    'sendImage',
                    'sendDocument',
                    'sendVideo',
                    'sendAudio',
                    'sendSticker',
                    'sendTemplate',
                    'reply',
                    'edit',
                ],
            },
        },
        description: 'WhatsApp IDs to @mention: @c.us with the country code, or @lid. Accepts a comma-separated list, a JSON array, or an expression resolving to an array. The message text or caption must also contain a matching @-mention token (e.g. @628123456789) for it to render. On Edit the tags are re-applied rather than preserved, because an edit replaces the message content: list every ID the edited message should still tag, or leave empty to drop the tags the original carried.',
    },
    buttonText: {
        displayName: 'Button Text',
        name: 'buttonText',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['clickButton'] } },
        description: 'Visible label of the choice. Leave empty to have OpenWA read it from the stored prompt.',
    },
    pollVoteOptions: {
        displayName: 'Selected Options',
        name: 'pollVoteOptions',
        type: 'string',
        default: '',
        placeholder: 'Pizza, Sushi',
        displayOptions: { show: { resource: ['message'], operation: ['votePoll'] } },
        description: "The option texts to select, at most 12. Accepts a comma-separated list, a JSON array, or an expression resolving to an array. These are matched by text against the poll's own options, so they must match exactly. On OpenWA 0.25.0 or later, a list in which nothing matches is refused with 400 POLL_OPTION_NOT_FOUND (the response names the valid options) and the earlier vote stays; older servers clear the vote and still report success. When only some options match, the others are dropped without notice. An option whose own text contains a comma must be supplied as a JSON array, since a comma-separated list would split it. The vote replaces any previous selection, and an empty list clears it. whatsapp-web.js only: Baileys answers 501.",
    },
    productBody: {
        displayName: 'Message',
        name: 'productBody',
        type: 'string',
        typeOptions: { rows: 2 },
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['sendProduct'] } },
        description: 'Optional text to send alongside the product card',
    },
    emoji: {
        displayName: 'Emoji',
        name: 'emoji',
        type: 'string',
        default: '',
        placeholder: '👍',
        displayOptions: {
            show: { resource: ['message'], operation: ['react'] },
        },
        description: 'The emoji to react with. Leave empty to remove your existing reaction.',
    },
    batchId: {
        displayName: 'Batch ID',
        name: 'batchId',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['sendBulk'] } },
        description: 'Optional custom batch ID (must be unique per session). Leave empty to let the server generate one. Set one before turning on Retry On Fail: the server refuses a batch ID it already has, so a retry cannot send the batch twice.',
    },
    sendTemplateId: {
        displayName: 'Template Name or ID',
        name: 'sendTemplateId',
        type: 'options',
        typeOptions: {
            loadOptionsMethod: 'getTemplates',
            loadOptionsDependsOn: ['sessionId'],
        },
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['sendTemplate'] } },
        description: 'ID of the template to render. Provide either this or Template Name: the ID wins if both are set. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
    },
    sendTemplateName: {
        displayName: 'Template Name',
        name: 'sendTemplateName',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['sendTemplate'] } },
        description: 'Name of the template to render. Used only when Template ID is empty. On OpenWA 0.41.0 or later, capability-restricted keys need both messages:send and templates:read to send a template.',
    },
    templateVars: {
        displayName: 'Variables (JSON)',
        name: 'templateVars',
        type: 'json',
        default: '',
        displayOptions: { show: { resource: ['message'], operation: ['sendTemplate'] } },
        description: 'Values substituted into the template\'s {{placeholder}} tokens, as a JSON object, e.g. {"name":"Alice"}. A placeholder without a value here is sent as it is written.',
    },
    contactLastName: {
        displayName: 'Last Name',
        name: 'contactLastName',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['contact'], operation: ['save'] } },
        description: 'Family name for the addressbook entry (max 100 characters)',
    },
    groupIdempotencyKey: {
        displayName: 'Idempotency Key',
        name: 'idempotencyKey',
        type: 'string',
        default: '',
        displayOptions: {
            show: { resource: ['group'], operation: ['create'] },
        },
        description: 'Optional key of 1-255 visible ASCII characters without spaces. On OpenWA 0.40.0 or later, retrying the same group creation with the same key within 24 hours returns the first result without creating the group again. Keys are unique per session and API key on OpenWA 0.41.0 or later (per session on 0.40.0): use a distinct key for each intended group, and reuse it with the same API key only for retries of that request. A different body or route with the same key returns 422; an in-progress or uncertain creation returns 409. Older servers ignore the header. Retry On Fail runs every input item again, also those already created: before turning it on, set one key per item (the README has an expression for it).',
    },
    groupDescription: {
        displayName: 'Description',
        name: 'groupDescription',
        type: 'string',
        typeOptions: {
            rows: 3,
        },
        default: '',
        displayOptions: {
            show: { resource: ['group'], operation: ['updateDescription'] },
        },
        description: 'The new group description. Leave empty to clear the existing description.',
    },
    groupMemberLabel: {
        displayName: 'Member Label',
        name: 'groupMemberLabel',
        type: 'string',
        default: '',
        placeholder: 'Site A Management',
        displayOptions: {
            show: { resource: ['group'], operation: ['setMemberLabel'] },
        },
        description: "This account's label in the group, shown beside its name (at most 30 UTF-16 code units, so an emoji outside the Basic Multilingual Plane takes two). Leave empty to clear the existing label. Baileys only: whatsapp-web.js answers 501. Requires OpenWA 0.27.0 or later.",
    },
    groupRequestParticipants: {
        displayName: 'Requesters',
        name: 'groupRequestParticipants',
        type: 'string',
        default: '',
        placeholder: '628123456789@c.us, 628987654321@c.us',
        displayOptions: {
            show: {
                resource: ['group'],
                operation: ['approveMembershipRequests', 'rejectMembershipRequests'],
            },
        },
        description: 'Which pending requests to act on, at most 256: phone numbers with their country code, @c.us or @lid. Accepts a comma-separated list, a JSON array, or an expression resolving to an array. Leave empty to act on every pending request; an expression that resolves to an empty list is refused rather than read that way.',
    },
    webhookSecret: {
        displayName: 'Webhook Secret',
        name: 'webhookSecret',
        type: 'string',
        typeOptions: {
            password: true,
        },
        default: '',
        displayOptions: {
            show: { resource: ['webhook'], operation: ['create'] },
        },
        description: 'Optional shared secret, at least 16 characters (the server rejects a shorter one at registration). If set, OpenWA signs each delivery to this webhook with an X-OpenWA-Signature (HMAC-SHA256) header.',
    },
    readMessageIds: {
        displayName: 'Message IDs',
        name: 'readMessageIds',
        type: 'string',
        default: '',
        placeholder: '3EB0C767D26B8A3F1A2B, 3EB0C767D26B8A3F1A2C',
        displayOptions: { show: { resource: ['chat'], operation: ['markRead'] } },
        description: 'Specific message IDs to acknowledge (max 100). Accepts a comma-separated list, a JSON array, or an expression resolving to an array. Baileys acknowledges individual messages, so without this only the newest received message gets a receipt: a burst leaves its earlier messages unread. After a restart that is the newest one the server stored (OpenWA 0.27.0 or later). Ignored by whatsapp-web.js, whose own read receipt is chat-level.',
    },
    muteUntil: {
        displayName: 'Mute Until',
        name: 'muteUntil',
        type: 'dateTime',
        default: '',
        displayOptions: { show: { resource: ['chat'], operation: ['mute'] } },
        description: 'When the mute expires, sent as epoch milliseconds. Leave empty to unmute now. There is no duration form, so a fixed mute is expressed as a moment in the future, and a date already past is accepted but expires immediately. Chat > List reports a still-muted chat as muteExpiration 0 when the mute is indefinite; 0 is not a value this field accepts, so re-apply an indefinite mute with a far-future moment instead.',
    },
    profileStatus: {
        displayName: 'Status',
        name: 'profileStatus',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['profile'], operation: ['setStatus'] } },
        description: 'The new about text (max 139 characters). Leave empty to clear it.',
    },
    statusBackgroundColor: {
        displayName: 'Background Color',
        name: 'statusBackgroundColor',
        type: 'color',
        default: '',
        displayOptions: {
            show: { resource: ['status'], operation: ['sendText', 'sendVoice'] },
        },
        description: 'Background color for the status. Leave empty for the server default. On Send Voice it is Baileys only: whatsapp-web.js posts no styling with a media status and drops it.',
    },
    statusCaption: {
        displayName: 'Caption',
        name: 'statusCaption',
        type: 'string',
        default: '',
        displayOptions: {
            show: { resource: ['status'], operation: ['sendImage', 'sendVideo'] },
        },
        description: 'Optional caption for the status media (max 1024 characters)',
    },
    statusRecipients: {
        displayName: 'Recipients',
        name: 'statusRecipients',
        type: 'string',
        default: '',
        placeholder: '628123456789@c.us, 628987654321@c.us',
        displayOptions: {
            show: {
                resource: ['status'],
                operation: ['sendText', 'sendImage', 'sendVideo', 'sendVoice'],
            },
        },
        description: "Who may see this status (max 256, @c.us with the country code or @lid, never a group). Accepts a comma-separated list, a JSON array, or an expression resolving to an array. Required on the Baileys engine, which is the only engine that takes it. On whatsapp-web.js leave it empty: OpenWA 0.42.0 or later refuses a status with recipients (501, nothing is posted), and an older server ignores the list and posts to that account's usual status audience.",
    },
    statusIdempotencyKey: {
        displayName: 'Idempotency Key',
        name: 'idempotencyKey',
        type: 'string',
        default: '',
        displayOptions: {
            show: {
                resource: ['status'],
                operation: ['sendText', 'sendImage', 'sendVideo', 'sendVoice'],
            },
        },
        description: 'Optional key of 1-255 visible ASCII characters without spaces. On OpenWA 0.40.0 or later, retrying the same status post with the same key within 24 hours returns the first result without posting again. Keys are unique per session and API key on OpenWA 0.41.0 or later (per session on 0.40.0): use a distinct key for each intended status post, and reuse it with the same API key only for retries of that request. A different body or route with the same key returns 422; an in-progress or uncertain post returns 409. Older servers ignore the header. Retry On Fail runs every input item again, also those already posted: before turning it on, set one key per item (the README has an expression for it).',
    },
    templateHeader: {
        displayName: 'Header',
        name: 'templateHeader',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['template'], operation: ['create'] } },
        description: 'Optional header text, prepended to the rendered body',
    },
    templateFooter: {
        displayName: 'Footer',
        name: 'templateFooter',
        type: 'string',
        default: '',
        displayOptions: { show: { resource: ['template'], operation: ['create'] } },
        description: 'Optional footer text, appended to the rendered body',
    },
    channelDescription: {
        displayName: 'Description',
        name: 'channelDescription',
        type: 'string',
        typeOptions: { rows: 3 },
        default: '',
        displayOptions: { show: { resource: ['channel'], operation: ['create'] } },
        description: 'Optional description for the new channel, up to 2048 characters',
    },
    ruleConditions: {
        displayName: 'Conditions',
        name: 'ruleConditions',
        type: 'json',
        default: '',
        displayOptions: { show: { resource: ['automationRule'], operation: ['create'] } },
        description: 'Which messages the rule answers, as JSON in the same shape as webhook filters: <code>{"conditions":[{"field":"isGroup","operator":"is","value":false}]}</code>. All conditions must match. Leave empty and the rule answers regular individual and group messages (on OpenWA 0.32.0 or later, channel, broadcast, and status chats are skipped unless opted in explicitly with a positive <code>kind</code> <code>is</code> condition).',
    },
    callLinkStartTime: {
        displayName: 'Start Time',
        name: 'callLinkStartTime',
        type: 'dateTime',
        default: '',
        displayOptions: { show: { resource: ['call'], operation: ['createLink'] } },
        description: 'When the call is due to start. Leave empty for now. The response carries only the link, with no expiry, so the node cannot report how long it stays valid.',
    },
};
/** The node versions that show the optional fields at the top level. */
const TOP_LEVEL_VERSIONS = [1, 2];
/** The node versions that keep them in collections. A new version joins this list. */
exports.COLLECTION_VERSIONS = [3];
/** The fields as node versions 1 and 2 show them. */
exports.legacy = {};
for (const key of Object.keys(fields)) {
    const field = fields[key];
    exports.legacy[key] = {
        ...field,
        displayOptions: { show: { ...field.displayOptions?.show, '@version': TOP_LEVEL_VERSIONS } },
    };
}
/**
 * A field as an entry of a version 3 collection, offered for the operations the field
 * applies to, so one collection can serve every operation of a resource.
 */
function asOption(key, overrides = {}) {
    const { displayOptions, ...field } = fields[key];
    return {
        ...field,
        displayOptions: { show: { '/operation': displayOptions?.show?.operation } },
        ...overrides,
    };
}
