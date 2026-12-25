"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenWaTrigger = void 0;
const node_crypto_1 = require("node:crypto");
const n8n_workflow_1 = require("n8n-workflow");
const verifySignature_1 = require("./verifySignature");
const httpStatus_1 = require("./httpStatus");
const configHash_1 = require("./configHash");
const sanitizePathParam_1 = require("../shared/sanitizePathParam");
const jsonParam_1 = require("../shared/jsonParam");
const webhookSecret_1 = require("../shared/webhookSecret");
const webhookEvents_1 = require("../shared/webhookEvents");
const serverUrl_1 = require("../shared/serverUrl");
const loadOptions_1 = require("../OpenWa/loadOptions");
const params_1 = require("../OpenWa/handlers/params");
/** The two optional fields. Node version 1 shows them at the top level, version 2 under Options. */
const WEBHOOK_SECRET_FIELD = {
    displayName: 'Webhook Secret',
    name: 'webhookSecret',
    type: 'string',
    typeOptions: {
        password: true,
    },
    default: '',
    description: 'Optional shared secret, at least 16 characters (the server rejects a shorter one at registration). If set, it is registered with OpenWA at webhook creation and every delivery is verified against its X-OpenWA-Signature (HMAC-SHA256) header; deliveries that fail verification are dropped. Changing or clearing the secret (or changing the events or session) re-registers the webhook automatically on the next activation.',
};
const FILTERS_FIELD = {
    displayName: 'Filters',
    name: 'filters',
    type: 'json',
    default: '',
    description: 'Server-side filters as JSON: <code>{"conditions":[{"field":"type","operator":"is","value":["text"]}]}</code>. Conditions are ANDed, at most 20. Fields: <code>sender</code>, <code>recipient</code>, <code>body</code>, <code>type</code>, <code>isGroup</code>, <code>kind</code>, <code>chatId</code>, <code>fromMe</code>, <code>hasMedia</code> and <code>mentions</code>. ID, mentions, type and kind values are non-empty arrays; body is text and boolean values are real booleans. <code>chatId</code> scopes a conversation (server 0.23.6 or later); on 0.25.0 or later it also scopes Message Ack and Message Failed when their payload carries the chat. <code>sender</code> still suppresses acks without a sender. An <code>is</code> condition on a missing ID, type or kind suppresses that event; a missing boolean reads as false, and a reaction, deletion, ack or receipt carries no <code>isGroup</code>. <code>kind</code> (server 0.23.4 or later) is individual, group, channel, status, broadcast or unknown; use it, not <code>isGroup</code>, to keep only direct chats. Filters narrow only message events; every other event, such as chat.update, arrives regardless. A filtered-out delivery is silent. Each Trigger registers its own webhook (16 per session by default). Give each filter set its own Trigger and URL: activation removes other registrations using the same URL, and filter changes re-register on activation.',
};
/**
 * A node saved in a workflow keeps its version, and n8n drops a parameter that the
 * description does not declare for that version, so the top-level form stays declared.
 */
const VERSION_1_SECRET = {
    ...WEBHOOK_SECRET_FIELD,
    displayOptions: { show: { '@version': [1] } },
};
const VERSION_1_FILTERS = {
    ...FILTERS_FIELD,
    displayOptions: { show: { '@version': [1] } },
};
/** Whether the node keeps the two under Options, as node version 2 does. */
function hasOptions(ctx) {
    return ctx.getNode().typeVersion >= 2;
}
/** Reads one of the two: from the top level on node version 1, from Options on version 2. */
function optionField(ctx, name) {
    if (!hasOptions(ctx)) {
        return ctx.getNodeParameter(name, '');
    }
    const options = ctx.getNodeParameter('options', {});
    return options && name in options ? options[name] : '';
}
/** The same field as n8n stores it, unresolved: an expression is a string starting with '='. */
function storedOptionField(ctx, name) {
    const { parameters } = ctx.getNode();
    return hasOptions(ctx)
        ? parameters.options?.[name]
        : parameters[name];
}
/** Filters that were asked for and did not arrive would let every selected event through. */
function assertFiltersResolved(ctx) {
    (0, params_1.assertResolved)(ctx, optionField(ctx, 'filters'), storedOptionField(ctx, 'filters'), 'Filters', 'To receive every selected event, leave the field empty.');
}
class OpenWaTrigger {
    constructor() {
        this.description = {
            displayName: 'OpenWA Trigger',
            name: 'openWaTrigger',
            icon: { light: 'file:openwa.svg', dark: 'file:openwa.dark.svg' },
            group: ['trigger'],
            // Version 2 keeps Webhook Secret and Filters under Options; version 1 shows them
            // at the top level. A node saved in a workflow keeps its version.
            version: [1, 2],
            subtitle: '={{Array.isArray($parameter["events"]) ? $parameter["events"].join(", ") : String($parameter["events"] ?? "")}}',
            description: 'Starts workflow when OpenWA events occur',
            defaults: {
                name: 'OpenWA Trigger',
            },
            inputs: [],
            outputs: [n8n_workflow_1.NodeConnectionTypes.Main],
            credentials: [
                {
                    name: 'openWaApi',
                    required: true,
                },
            ],
            webhooks: [
                {
                    name: 'default',
                    httpMethod: 'POST',
                    responseMode: 'onReceived',
                    // n8n already makes the delivery URL unique per node instance: it prefixes
                    // this path with the node's webhookId, or with workflow ID + node name when
                    // the instance has none (NodeHelpers.getNodeWebhookUrl). The session is in
                    // the path only so a registration is recognisable in the gateway's webhook
                    // list. A change here changes the delivery URL; checkExists detects that via
                    // the config hash and re-registers the webhook on the next activation.
                    path: '={{ "openwa-" + encodeURIComponent(String($parameter["sessionId"] ?? "").trim()) }}',
                },
            ],
            properties: [
                {
                    displayName: 'Session Name or ID',
                    name: 'sessionId',
                    type: 'options',
                    typeOptions: {
                        loadOptionsMethod: 'getSessions',
                    },
                    default: '',
                    required: true,
                    description: 'The ID of the session to receive events from. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
                },
                {
                    displayName: 'Events',
                    name: 'events',
                    type: 'multiOptions',
                    options: webhookEvents_1.WEBHOOK_EVENT_OPTIONS,
                    default: ['message.received'],
                    required: true,
                    description: 'The events to listen to',
                },
                VERSION_1_SECRET,
                VERSION_1_FILTERS,
                {
                    displayName: 'Deduplicate Deliveries',
                    name: 'deduplicateDeliveries',
                    type: 'boolean',
                    required: true,
                    default: false,
                    description: "Whether to drop a repeated delivery of the same event, keyed on the envelope's event name and idempotencyKey. OpenWA retries a failed POST and replays a delivery that a gateway crash interrupted, both under the same idempotencyKey, and either can otherwise run this workflow twice. Including the event name preserves both message.sent and message.received deliveries for Note-to-Self messages, which share one idempotencyKey. Best-effort: n8n saves the record of seen events once per delivery, so deliveries that overlap can each miss the other, and a replay of one of them can then still run. From n8n 2.19.2 until n8n fixed it in 2.46 (the fix is in the source of 2.46.4 and later), n8n does not save the record at all, so the option has no effect there; de-duplicate downstream on (event, idempotencyKey) instead.",
                },
                {
                    displayName: 'Options',
                    name: 'options',
                    type: 'collection',
                    placeholder: 'Add Option',
                    default: {},
                    displayOptions: { show: { '@version': [2] } },
                    options: [FILTERS_FIELD, WEBHOOK_SECRET_FIELD],
                },
                {
                    displayName: 'Each event arrives as an envelope: <code>event</code>, <code>timestamp</code>, <code>sessionId</code>, <code>idempotencyKey</code>, <code>deliveryId</code>, and the event payload under <code>data</code>. Read message fields from <code>data</code> (e.g. <code>{{ $json.data }}</code>). To de-duplicate downstream, key on <code>(event, idempotencyKey)</code> (Note-to-Self messages share one <code>idempotencyKey</code> across <code>message.sent</code> and <code>message.received</code>); <code>idempotencyKey</code> is reused across retries and crash replays while <code>deliveryId</code> stays the same on a retry and changes on every replay. Some payloads carry extra fields under <code>data</code>, e.g. <code>isForwarded: true</code> (with <code>forwardingScore</code> when positive) on a forwarded message, <code>type: "masked"</code> for a withheld business message, <code>revokedId</code> on a <code>message.revoked</code> event, <code>album</code> (album header ID and optional index) on a Baileys album photo or video, <code>hdCopyOf</code> on the copy WhatsApp sends beside a photo or video (Baileys from OpenWA 0.34.0, both engines from 0.41.3), and <code>adReferral</code> on a Baileys Click-to-WhatsApp ad message (OpenWA 0.38.0 or later).',
                    name: 'outputShapeNotice',
                    type: 'notice',
                    default: '',
                },
            ],
        };
        // Shares the action node's session loader, so both nodes offer the same list
        // from the same credential rather than drifting apart.
        this.methods = {
            loadOptions: { getSessions: loadOptions_1.getSessions },
        };
        this.webhookMethods = {
            default: {
                async checkExists() {
                    const webhookData = this.getWorkflowStaticData('node');
                    if (webhookData.webhookId === undefined) {
                        return false;
                    }
                    const credentials = await this.getCredentials('openWaApi');
                    const baseUrl = (0, serverUrl_1.serverBaseUrl)(credentials.serverUrl);
                    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId'), 'Session ID');
                    const webhookUrl = this.getNodeWebhookUrl('default') ?? '';
                    const rawEvents = this.getNodeParameter('events');
                    const rawSecret = optionField(this, 'webhookSecret');
                    // Before the hash comparison: a missing secret or filter reads as a changed one
                    // there, and the registration would be deleted for an activation that then fails.
                    if ((0, webhookSecret_1.isWebhookSecretMissing)(rawSecret, storedOptionField(this, 'webhookSecret'))) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), webhookSecret_1.WEBHOOK_SECRET_MISSING);
                    }
                    assertFiltersResolved(this);
                    // Drop the stored registration from the server and forget it locally, so the
                    // caller can report absent and let n8n create a fresh one.
                    const discardRegistration = async () => {
                        // Delete from the STORED session: the current parameter may already
                        // point at a different session than the one the webhook lives on. That
                        // value was sanitized before it was stored, so encoding it a second time
                        // would corrupt any ID percent-encoding actually touches.
                        const staleSessionId = webhookData.sessionId || sessionId;
                        try {
                            await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                                method: 'DELETE',
                                url: `${baseUrl}/api/sessions/${staleSessionId}/webhooks/${encodeURIComponent(webhookData.webhookId)}`,
                                json: true,
                            });
                        }
                        catch (error) {
                            // Already gone remotely is fine. Anything else must fail loud and let
                            // n8n's activation retry complete the cleanup: silently proceeding
                            // would orphan the old registration, which would keep delivering.
                            if ((0, httpStatus_1.httpStatusFromError)(error) !== 404) {
                                throw new n8n_workflow_1.NodeApiError(this.getNode(), error);
                            }
                        }
                        delete webhookData.webhookId;
                        delete webhookData.sessionId;
                        delete webhookData.configHash;
                        return false;
                    };
                    // If the configuration the registration depends on has changed since the
                    // webhook was created (secret, events, session, or this instance's webhook
                    // URL), the stored registration is stale: remove it and report absent so
                    // n8n re-creates it with the current configuration. A missing configHash
                    // means the registration predates this tracking, so re-register it once so
                    // its configuration becomes known (this also picks up a delivery URL that
                    // changed across a package upgrade).
                    const currentHash = (0, configHash_1.webhookConfigHash)({
                        url: webhookUrl,
                        events: rawEvents,
                        secret: (0, webhookSecret_1.normalizeWebhookSecret)(rawSecret) ?? '',
                        sessionId,
                        filters: optionField(this, 'filters'),
                    });
                    if (webhookData.configHash !== currentHash) {
                        return discardRegistration();
                    }
                    let registration;
                    try {
                        registration = (await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                            method: 'GET',
                            url: `${baseUrl}/api/sessions/${sessionId}/webhooks/${encodeURIComponent(webhookData.webhookId)}`,
                            json: true,
                        }));
                    }
                    catch (error) {
                        // A 404 means the webhook is genuinely gone, so report absent and let n8n
                        // recreate it. Any other error is inconclusive: rethrow so activation
                        // fails loudly and n8n's retry restores it, instead of registering a
                        // duplicate webhook (the server does not de-duplicate by URL).
                        if ((0, httpStatus_1.httpStatusFromError)(error) === 404) {
                            return false;
                        }
                        throw new n8n_workflow_1.NodeApiError(this.getNode(), error);
                    }
                    // The registration exists, but existing is not the same as delivering. The
                    // server dispatches only to webhooks matching `active: true`, and both the
                    // URL and the event list can be edited out from under this node (from the
                    // dashboard, the API, or the action node's own Webhook Update). Any of those
                    // leaves the trigger reporting healthy while nothing ever reaches it, so
                    // treat a drifted registration exactly like a stale one and rebuild it.
                    // The secret is the one registered field deliberately not compared: the
                    // server never serializes it back, so there is nothing to compare against,
                    // and the config hash already catches a local change to it. `filters` IS
                    // serialized, and a filter attached out of band suppresses deliveries with
                    // no other trace, so it is compared here. The comparison ignores key order,
                    // because the server round-trips filters through a JSON column and a
                    // reordered but identical filter must not force a re-registration.
                    let wantedEvents;
                    try {
                        wantedEvents = (0, webhookEvents_1.normalizeWebhookEvents)(rawEvents);
                    }
                    catch {
                        wantedEvents = undefined;
                    }
                    const sameEvents = (a, b) => {
                        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
                            return false;
                        }
                        const left = [...a].sort();
                        const right = [...b].sort();
                        return left.every((value, index) => value === right[index]);
                    };
                    let wantedFilters;
                    try {
                        wantedFilters = (0, jsonParam_1.parseJsonParam)(optionField(this, 'filters'));
                    }
                    catch {
                        // Unreachable today: the config hash above fingerprints malformed filter
                        // text verbatim, so a typo never matches the stored hash and is discarded
                        // before this point. Kept as a guard; create() is what reports the typo.
                        wantedFilters = undefined;
                    }
                    const sameFilters = (0, jsonParam_1.stableStringify)(registration.filters ?? null) === (0, jsonParam_1.stableStringify)(wantedFilters ?? null);
                    if (registration.active === false ||
                        (typeof registration.url === 'string' && registration.url !== webhookUrl) ||
                        !sameEvents(registration.events, wantedEvents) ||
                        !sameFilters) {
                        return discardRegistration();
                    }
                    return true;
                },
                async create() {
                    const webhookUrl = this.getNodeWebhookUrl('default');
                    const credentials = await this.getCredentials('openWaApi');
                    const baseUrl = (0, serverUrl_1.serverBaseUrl)(credentials.serverUrl);
                    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId'), 'Session ID');
                    let events;
                    try {
                        events = (0, webhookEvents_1.normalizeWebhookEvents)(this.getNodeParameter('events'));
                    }
                    catch (error) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), error);
                    }
                    if (events.length === 0) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one event must be selected');
                    }
                    if (events.length > webhookEvents_1.MAX_WEBHOOK_EVENTS) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Events cannot exceed ${webhookEvents_1.MAX_WEBHOOK_EVENTS} entries (got ${events.length})`);
                    }
                    // A short secret is rejected by the server's registration floor; failing
                    // here names the field instead of surfacing a raw 400 mid-activation.
                    const rawWebhookSecret = optionField(this, 'webhookSecret');
                    const secretProblem = (0, webhookSecret_1.webhookSecretProblem)(rawWebhookSecret);
                    if (secretProblem) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), secretProblem);
                    }
                    if ((0, webhookSecret_1.isWebhookSecretMissing)(rawWebhookSecret, storedOptionField(this, 'webhookSecret'))) {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), webhookSecret_1.WEBHOOK_SECRET_MISSING);
                    }
                    const normalizedSecret = (0, webhookSecret_1.normalizeWebhookSecret)(rawWebhookSecret) ?? '';
                    const body = {
                        url: webhookUrl,
                        events,
                    };
                    // Register the shared secret so OpenWA signs each delivery (HMAC-SHA256).
                    if (normalizedSecret) {
                        body.secret = normalizedSecret;
                    }
                    // Server-side filters, so a non-matching event is dropped at the gateway
                    // instead of waking a workflow that would only discard it. The field is
                    // `type: 'json'`, so an expression-driven value arrives already resolved as
                    // an object rather than as text; both shapes are accepted.
                    assertFiltersResolved(this);
                    let parsedFilters;
                    try {
                        parsedFilters = (0, jsonParam_1.parseJsonParam)(optionField(this, 'filters'));
                    }
                    catch {
                        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Filters must be valid JSON');
                    }
                    if (parsedFilters !== undefined) {
                        body.filters = parsedFilters;
                    }
                    // n8n saves this node's static data only after every webhook trigger in the
                    // workflow has registered, so an activation that fails at a later one leaves
                    // a registration whose id was never saved: delete() cannot find it, and each
                    // retry used to add another, every one delivering each event again. n8n keeps
                    // this node's URL unique to it, so a registration carrying it belongs to this
                    // Trigger; one made by hand with that URL is removed too, as the Trigger's
                    // description says.
                    const existing = await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                        method: 'GET',
                        url: `${baseUrl}/api/sessions/${sessionId}/webhooks`,
                        json: true,
                    });
                    for (const stale of Array.isArray(existing) ? existing : []) {
                        if (stale.url !== webhookUrl || stale.id === undefined)
                            continue;
                        try {
                            await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                                method: 'DELETE',
                                url: `${baseUrl}/api/sessions/${sessionId}/webhooks/${encodeURIComponent(String(stale.id))}`,
                                json: true,
                            });
                        }
                        catch (error) {
                            if ((0, httpStatus_1.httpStatusFromError)(error) !== 404) {
                                throw new n8n_workflow_1.NodeApiError(this.getNode(), error);
                            }
                        }
                    }
                    const response = await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                        method: 'POST',
                        url: `${baseUrl}/api/sessions/${sessionId}/webhooks`,
                        body,
                        json: true,
                    });
                    const webhookId = response && typeof response === 'object'
                        ? response.id
                        : undefined;
                    if (!webhookId) {
                        throw new n8n_workflow_1.NodeApiError(this.getNode(), {
                            message: 'Webhook created but no ID returned in response',
                        });
                    }
                    const webhookData = this.getWorkflowStaticData('node');
                    // Normalize to string so checkExists/delete comparisons stay consistent.
                    webhookData.webhookId = String(webhookId);
                    // Remember the configuration this registration was made with, so a later
                    // checkExists can detect a stale registration and re-register instead of
                    // silently running with an old secret/events/URL. Only the hash is stored.
                    webhookData.sessionId = sessionId;
                    webhookData.configHash = (0, configHash_1.webhookConfigHash)({
                        url: webhookUrl ?? '',
                        events,
                        secret: normalizedSecret,
                        sessionId,
                        filters: optionField(this, 'filters'),
                    });
                    return true;
                },
                async delete() {
                    const webhookData = this.getWorkflowStaticData('node');
                    if (webhookData.webhookId === undefined) {
                        return true;
                    }
                    const credentials = await this.getCredentials('openWaApi');
                    const baseUrl = (0, serverUrl_1.serverBaseUrl)(credentials.serverUrl);
                    // Delete from the session the webhook was registered on: the parameter may
                    // have been edited without re-activating since then. The stored value is
                    // already sanitized; only the fallback, for registrations that predate
                    // session tracking, still needs sanitizing.
                    const sessionId = webhookData.sessionId ||
                        (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId'), 'Session ID');
                    try {
                        await this.helpers.httpRequestWithAuthentication.call(this, 'openWaApi', {
                            method: 'DELETE',
                            url: `${baseUrl}/api/sessions/${sessionId}/webhooks/${encodeURIComponent(webhookData.webhookId)}`,
                            json: true,
                        });
                    }
                    catch (error) {
                        // An already-deleted webhook (404) is fine to swallow; anything else propagates.
                        if ((0, httpStatus_1.httpStatusFromError)(error) !== 404) {
                            throw new n8n_workflow_1.NodeApiError(this.getNode(), error);
                        }
                    }
                    delete webhookData.webhookId;
                    delete webhookData.sessionId;
                    delete webhookData.configHash;
                    return true;
                },
            },
        };
    }
    async webhook() {
        const req = this.getRequestObject();
        // When the gateway is down or refuses the API key at deactivation, `delete` above
        // fails, and n8n before 1.122 then keeps the route of the inactive workflow and runs
        // it for every delivery. A test URL runs in mode 'manual', where inactive is normal.
        if (this.getMode() === 'webhook' && this.getWorkflow().active === false) {
            this.getResponseObject().status(404).send('The workflow is not active');
            return { noWebhookResponse: true };
        }
        // Verify the HMAC-SHA256 signature when a secret is configured. OpenWA signs
        // the raw request body and sends it as `X-OpenWA-Signature: sha256=<hex>`.
        const rawSecret = optionField(this, 'webhookSecret');
        const webhookSecret = (0, webhookSecret_1.normalizeWebhookSecret)(rawSecret) ?? '';
        if ((0, webhookSecret_1.isWebhookSecretMissing)(rawSecret, storedOptionField(this, 'webhookSecret'))) {
            this.logger.warn('OpenWA Trigger cannot verify the delivery signature: the Webhook Secret expression resolved to no text. Fix the expression, or leave the field empty to receive unsigned deliveries.');
            this.getResponseObject().status(401).send('Unauthorized');
            return { noWebhookResponse: true };
        }
        if (webhookSecret) {
            if (typeof req.readRawBody === 'function' && !req.rawBody) {
                try {
                    await req.readRawBody();
                }
                catch {
                    // n8n consumes a multipart body before this node runs, so the raw bytes can no
                    // longer be read. Refuse it like any other delivery that cannot be verified: an
                    // uncaught throw here is recorded as an error execution, which anyone who knows
                    // the URL could repeat.
                    this.getResponseObject().status(401).send('Unauthorized');
                    return { noWebhookResponse: true };
                }
            }
            // The raw bytes are the only reliable source — OpenWA signs the exact JSON it
            // transmits, and re-serializing a parsed body can reorder keys or change
            // whitespace. Without them the delivery cannot be verified, so reject loudly
            // instead of silently re-serializing (which drops valid deliveries at random).
            if (!req.rawBody) {
                this.logger.warn('OpenWA Trigger cannot verify the delivery signature: the raw request body is unavailable on this n8n version. Upgrade n8n, or clear the Webhook Secret to receive unsigned deliveries.');
                this.getResponseObject().status(401).send('Unauthorized');
                // No `workflowData` at all: n8n skips the run only when the field is absent.
                // An empty `[[]]` is still a run, so every refused delivery would create an
                // execution record, and anyone who learned the delivery URL could mint them.
                return { noWebhookResponse: true };
            }
            const signatureHeader = req.headers['x-openwa-signature'];
            const signature = typeof signatureHeader === 'string' ? signatureHeader : undefined;
            if (!(0, verifySignature_1.verifyOpenWaSignature)(req.rawBody, webhookSecret, signature)) {
                // Reject with 401 so OpenWA sees the delivery was refused. IWebhookResponseData
                // has no status field, so set it on the response and suppress n8n's own response.
                this.getResponseObject().status(401).send('Unauthorized');
                return { noWebhookResponse: true };
            }
        }
        const body = req.body;
        // Validate payload is a non-array JSON object (arrays would skip dedup and mint executions).
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            return {};
        }
        // Optional de-duplication, keyed on `idempotencyKey`: that value identifies the
        // EVENT and is reused verbatim when the gateway replays a delivery stranded by a
        // crash. `deliveryId` is kept by a retry but re-minted on every replay, so keying on
        // it catches an in-process retry but misses exactly the redelivery this option exists
        // to absorb. `deliveryId` remains the fallback for older gateways
        // whose envelope carries no idempotency key.
        // Best-effort: static data is saved per execution, so two deliveries arriving at
        // the same moment can both pass.
        if ((0, params_1.isOn)(this.getNodeParameter('deduplicateDeliveries', false))) {
            const envelope = body;
            // A Webhook > Test delivery is exempt. Before server 0.24.0 its idempotency key
            // was derived from the webhook id alone, so every test of the same webhook
            // carried an identical key; de-duplicating it would silently drop every test
            // after the first, and a manual probe is precisely the thing that must always run.
            if (envelope.event === 'test') {
                return { workflowData: [this.helpers.returnJsonArray(body)] };
            }
            const rawKey = typeof envelope.idempotencyKey === 'string' && envelope.idempotencyKey
                ? envelope.idempotencyKey
                : envelope.deliveryId;
            if (typeof rawKey === 'string' && rawKey) {
                const staticData = this.getWorkflowStaticData('node');
                // Key name kept from when the ring held delivery ids, so an upgrade does not
                // strand the previous array in the workflow's stored static data.
                const seen = staticData.recentDeliveryIds ?? [];
                // A 16-character fingerprint scoped by (event, rawKey) rather than rawKey alone:
                // OpenWA emits the same idempotencyKey for Note-to-Self message.sent and
                // message.received deliveries, so scoping by event keeps both while still dropping
                // retries and crash replays. The raw key is still matched for earlier releases.
                const eventName = typeof envelope.event === 'string' && envelope.event ? envelope.event : '';
                const dedupInput = eventName ? `${eventName}\0${rawKey}` : rawKey;
                const fingerprint = (0, node_crypto_1.createHash)('sha256')
                    .update(dedupInput)
                    .digest('base64url')
                    .slice(0, 16);
                if (seen.includes(fingerprint) || seen.includes(rawKey)) {
                    this.logger.debug(`OpenWA Trigger: dropping duplicate delivery ${rawKey}`);
                    // Dropping means not running. Returning an empty item set instead would
                    // still register an execution for every replay this option exists to absorb.
                    return {};
                }
                // Bound the memory: keep only the most recent 500 keys.
                seen.push(fingerprint);
                if (seen.length > 500) {
                    seen.splice(0, seen.length - 500);
                }
                staticData.recentDeliveryIds = seen;
            }
        }
        return {
            workflowData: [this.helpers.returnJsonArray(body)],
        };
    }
}
exports.OpenWaTrigger = OpenWaTrigger;
