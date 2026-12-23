"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_WEBHOOK_EVENTS = exports.WEBHOOK_EVENT_VALUES = exports.WEBHOOK_EVENT_OPTIONS = void 0;
exports.normalizeWebhookEvents = normalizeWebhookEvents;
const params_1 = require("../OpenWa/handlers/params");
exports.WEBHOOK_EVENT_OPTIONS = [
    {
        name: 'Call Accepted',
        value: 'call.accepted',
        description: 'Triggers when an incoming call is answered. Baileys only — whatsapp-web.js sees the ring but never its outcome.',
    },
    {
        name: 'Call Missed',
        value: 'call.missed',
        description: 'Triggers when an incoming call rings until WhatsApp gives up. A caller who hangs up first produces no outcome event: start from Call Received and wait for one of the three outcomes. Baileys only: whatsapp-web.js sees the ring but never its outcome.',
    },
    {
        name: 'Call Received',
        value: 'call.received',
        description: 'Triggers when an incoming WhatsApp call is detected. Not reliable on whatsapp-web.js, where a WhatsApp Web build can drop the call hook while messages keep working.',
    },
    {
        name: 'Call Rejected',
        value: 'call.rejected',
        description: 'Triggers when an incoming call is declined, including by auto-reject. Baileys only — whatsapp-web.js sees the ring but never its outcome.',
    },
    {
        name: 'Chat Update',
        value: 'chat.update',
        description: "Triggers when a chat is muted, unmuted, archived or unarchived, on the phone, another device or through the API, with the chat's whole mute and archive state and a changedAt time. Pin and unread changes are not reported. Requires OpenWA 0.37.0 or later. Server-side filters do not apply to it, and a key blocked from chats:read cannot subscribe to it.",
    },
    {
        name: 'Event Response',
        value: 'event.response',
        description: 'Triggers when someone responds to a WhatsApp event invitation. Baileys only; requires OpenWA 0.25.0 or later.',
    },
    {
        name: 'Group Join',
        value: 'group.join',
        description: 'Triggers when a participant joins a group the session belongs to',
    },
    {
        name: 'Group Join Request',
        value: 'group.join_request',
        description: 'Triggers when someone asks to join a group the session administers (server ≥ 0.15.0; the queue is readable and actionable via the group membership-request routes)',
    },
    {
        name: 'Group Leave',
        value: 'group.leave',
        description: 'Triggers when a participant leaves a group the session belongs to',
    },
    {
        name: 'Group Update',
        value: 'group.update',
        description: "Triggers when a group's subject, description, or its settings for who may send or edit its info change. Joins and leaves arrive as Group Join and Group Leave; a promotion or demotion raises no event.",
    },
    {
        name: 'Message Ack',
        value: 'message.ack',
        description: 'Triggers on a message delivery or read acknowledgement',
    },
    {
        name: 'Message Edited',
        value: 'message.edited',
        description: "Triggers when a message's text or media caption is edited",
    },
    {
        name: 'Message Failed',
        value: 'message.failed',
        description: 'Triggers when WhatsApp reports that a message already sent has failed. A send the server refuses answers with an error instead, and a failed Send Bulk item shows in Get Batch Status.',
    },
    {
        name: 'Message Reaction',
        value: 'message.reaction',
        description: 'Triggers when a reaction is added to or removed from a message',
    },
    {
        name: 'Message Receipt',
        value: 'message.receipt',
        description: 'Triggers once per recipient when a group or Status message you sent is delivered, read or played. Baileys only; requires OpenWA 0.26.0 or later. A subscription to all events does not include it, so select it by name. Of the server-side filter fields only Chat ID and Kind read a value from its payload.',
    },
    {
        name: 'Message Received',
        value: 'message.received',
        description: 'Triggers when a new message is received',
    },
    {
        name: 'Message Revoked',
        value: 'message.revoked',
        description: 'Triggers when a message is deleted for everyone',
    },
    {
        name: 'Message Sent',
        value: 'message.sent',
        description: 'Triggers when a message is sent successfully',
    },
    {
        name: 'Poll Vote',
        value: 'poll.vote',
        description: "Triggers when someone votes on a poll or clears their vote. Requires OpenWA 0.26.0 or later on whatsapp-web.js and 0.30.2 or later on Baileys, where a vote is read only while the poll's creation message is still in the session's message store. Server-side filters do not apply to it.",
    },
    {
        name: 'Presence Update',
        value: 'presence.update',
        description: "Triggers when a subscribed chat's presence changes. Requires POST /presence/subscribe first, and Baileys — whatsapp-web.js cannot observe presence and answers 501.",
    },
    {
        name: 'Session Authenticated',
        value: 'session.authenticated',
        description: 'Triggers when the session is authenticated',
    },
    {
        name: 'Session Disconnected',
        value: 'session.disconnected',
        description: 'Triggers when the session loses connection',
    },
    {
        name: 'Session QR',
        value: 'session.qr',
        description: 'Triggers when a new QR code is generated',
    },
    {
        name: 'Session Reconnect Loop',
        value: 'session.reconnect_loop',
        description: 'Triggers when a session is stuck in a reconnect loop (once per 5 consecutive attempts; OpenWA ≥ 0.10.0)',
    },
    {
        name: 'Session Restriction',
        value: 'session.restriction',
        description: 'Triggers when WhatsApp places or lifts a restriction on the account',
    },
    {
        name: 'Session Status',
        value: 'session.status',
        description: 'Triggers on any session status change',
    },
    {
        name: 'Status Received',
        value: 'status.received',
        description: "Triggers when a contact's Status (Story) is received",
    },
];
/** The event values only, for tests and for configHash seed parity. */
exports.WEBHOOK_EVENT_VALUES = exports.WEBHOOK_EVENT_OPTIONS.map((o) => o.value);
/** Ceiling both webhook DTOs place on `events` (`@ArrayMaxSize(WEBHOOK_EVENTS.length + 1)`). */
exports.MAX_WEBHOOK_EVENTS = exports.WEBHOOK_EVENT_VALUES.length + 1;
/** The events of a registration: the selection itself, or the text an expression built. */
function normalizeWebhookEvents(raw) {
    return raw ? (0, params_1.toStringList)(raw, 'Events') : [];
}
