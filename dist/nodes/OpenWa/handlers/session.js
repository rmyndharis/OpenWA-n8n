"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSessionRequest = buildSessionRequest;
const n8n_workflow_1 = require("n8n-workflow");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const jsonParam_1 = require("../../shared/jsonParam");
const params_1 = require("./params");
/** Ceiling both proxy DTOs place on the URL (`@MaxLength(255)` on create and on PATCH). */
const MAX_PROXY_URL_LENGTH = 255;
/** Ceiling `IsRecognisedSessionConfig` places on `Buffer.byteLength(JSON.stringify(config))`. */
const MAX_SESSION_CONFIG_BYTES = 16 * 1024;
/**
 * The `quietHours` session key the Quiet Hours group describes: a window, `false` for none, or
 * `null` for the server's own `SEND_QUIET_HOURS`. The server takes the hours as numbers only.
 */
function quietHoursSetting(settings, itemIndex) {
    const fail = (message) => {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), message, { itemIndex });
    };
    const mode = (0, params_1.asText)(settings.mode, 'Quiet Hours Mode');
    if (mode === 'server')
        return null;
    if (mode === 'none')
        return false;
    if (mode !== 'window') {
        fail('Quiet Hours Mode must be Follow the Server, None or Set Hours');
    }
    const hour = (value, label) => {
        const text = (0, params_1.asText)(value, label);
        const parsed = text === '' ? Number.NaN : Number(text);
        return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23
            ? parsed
            : fail(`${label} must be a whole hour from 0 to 23`);
    };
    const start = hour(settings.start, 'Start Hour');
    const end = hour(settings.end, 'End Hour');
    if (start === end) {
        fail('Start Hour and End Hour must differ');
    }
    (0, params_1.assertFieldsResolved)(this, { timeZone: settings.timeZone }, { timeZone: 'Time Zone' }, "Leave it empty to use the server's time zone.", itemIndex);
    const timeZone = (0, params_1.asText)(settings.timeZone, 'Time Zone');
    return timeZone ? { start, end, timeZone } : { start, end };
}
/**
 * The session settings of the Config Fields collection as the config route takes them:
 * null resets a key to its default. `remedy` says what to do about a field that was
 * added and holds no value.
 */
function sessionConfigBody(itemIndex, remedy) {
    const fields = this.getNodeParameter('sessionConfigFields', itemIndex, {});
    // A PATCH merges: an absent key leaves the stored value alone, and an explicit
    // null resets it to the default. A field that resolved to nothing is neither, so
    // it is refused rather than dropped (undefined) or sent as a reset (null).
    (0, params_1.assertFieldsResolved)(this, fields, {
        autoRejectCalls: 'Auto Reject Calls',
        linkPreview: 'Link Preview',
        maxPerHour: 'Max Sends per Hour',
        maxReconnectAttempts: 'Max Reconnect Attempts',
        minGapMs: 'Minimum Gap',
        quietHours: 'Quiet Hours',
        reconnectBaseDelay: 'Reconnect Base Delay',
    }, remedy, itemIndex);
    const body = {};
    // -1 is the node's word for the null that resets a key: unlimited reconnects, or the server's own
    // limit of sends. No in-range number expresses it, and 0 is a real value of each.
    // Coerced first because the server's own DTO takes a numeric string, and because
    // comparing a raw string against 0 below would read Number('') and Number(null)
    // as the real value 0 rather than as missing input.
    const resettable = (value, label, max) => {
        const text = (0, params_1.asText)(value, label);
        const parsed = text === '' ? Number.NaN : Number(text);
        if (!Number.isInteger(parsed) || parsed < -1 || parsed > max) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${label} must be an integer between -1 and ${max}`, { itemIndex });
        }
        return parsed === -1 ? null : parsed;
    };
    if (fields.autoRejectCalls !== undefined) {
        body.autoRejectCalls = fields.autoRejectCalls;
    }
    if (fields.linkPreview !== undefined) {
        body.linkPreview = (0, params_1.readLinkPreview)(this, fields.linkPreview, itemIndex);
    }
    if (fields.maxPerHour !== undefined) {
        body.maxPerHour = resettable(fields.maxPerHour, 'Max Sends per Hour', 10000);
    }
    if (fields.maxReconnectAttempts !== undefined) {
        body.maxReconnectAttempts = resettable(fields.maxReconnectAttempts, 'Max Reconnect Attempts', 20);
    }
    if (fields.minGapMs !== undefined) {
        body.minGapMs = resettable(fields.minGapMs, 'Minimum Gap', 3600000);
    }
    if (fields.quietHours !== undefined) {
        body.quietHours = quietHoursSetting.call(this, fields.quietHours.settings ?? {}, itemIndex);
    }
    if (fields.reconnectBaseDelay !== undefined) {
        const text = (0, params_1.asText)(fields.reconnectBaseDelay, 'Reconnect Base Delay');
        const delay = text === '' ? Number.NaN : Number(text);
        if (!Number.isInteger(delay) || delay < 1000 || delay > 300000) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Reconnect Base Delay must be an integer between 1000 and 300000 milliseconds', { itemIndex });
        }
        body.reconnectBaseDelay = delay;
    }
    return body;
}
/**
 * Refuses a proxy URL the server's `@IsUrl` would reject, so a typo fails in the
 * editor rather than as a 504 half a minute into a Start that never produces a QR.
 * Deliberately looser than the server on the host itself: `require_tld: false` and
 * `allow_underscores: true` there admit single-label container names and IP
 * literals, so only the scheme, the presence of a host, and the length are checked.
 */
function assertProxyUrl(proxyUrl, itemIndex) {
    const scheme = /^(https?|socks[45]):\/\/(.*)$/i.exec(proxyUrl);
    if (!scheme) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Proxy URL must start with http://, https://, socks4:// or socks5://', { itemIndex });
    }
    // `socks5://` on its own clears the scheme test but is not a URL; so is a
    // credentials-only form. Take the authority and strip any `user:pass@`.
    const authority = scheme[2].split(/[/?#]/)[0];
    // The port is stripped too: `socks5://:1080` names a port and no host.
    const host = authority.slice(authority.lastIndexOf('@') + 1).replace(/:\d*$/, '');
    if (!host) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Proxy URL must include a host', { itemIndex });
    }
    if (proxyUrl.length > MAX_PROXY_URL_LENGTH) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Proxy URL cannot exceed ${MAX_PROXY_URL_LENGTH} characters`, { itemIndex });
    }
}
async function buildSessionRequest(operation, itemIndex) {
    if (operation === 'create') {
        const body = {};
        const sessionName = (0, params_1.asText)(this.getNodeParameter('sessionName', itemIndex), 'Session name');
        if (!sessionName) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Session name cannot be empty', {
                itemIndex,
            });
        }
        body.name = sessionName;
        if ((0, params_1.groupsOptionalFields)(this)) {
            // The typed fields of Update Config. There null resets a key to its default,
            // which a new session has anyway, so such a key is left out.
            const config = Object.fromEntries(Object.entries(sessionConfigBody.call(this, itemIndex, params_1.LEAVE_UNSET)).filter(([, value]) => value !== null));
            if (Object.keys(config).length > 0) {
                body.config = config;
            }
        }
        else {
            const rawConfig = this.getNodeParameter('sessionConfig', itemIndex, '');
            (0, params_1.assertResolved)(this, rawConfig, this.getNode().parameters.sessionConfig, 'Session config', 'For a session without one, leave the field empty.', itemIndex);
            let parsedConfig;
            try {
                parsedConfig = (0, jsonParam_1.parseJsonParam)(rawConfig);
            }
            catch {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Session config must be valid JSON', {
                    itemIndex,
                });
            }
            if (parsedConfig !== undefined) {
                if (typeof parsedConfig !== 'object' ||
                    parsedConfig === null ||
                    Array.isArray(parsedConfig)) {
                    throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Session config must be a JSON object (e.g. {"autoRejectCalls":true})', { itemIndex });
                }
                const configBytes = Buffer.byteLength(JSON.stringify(parsedConfig));
                if (configBytes > MAX_SESSION_CONFIG_BYTES) {
                    throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Session config cannot exceed ${MAX_SESSION_CONFIG_BYTES} bytes when serialized as JSON (got ${configBytes} bytes)`, { itemIndex });
                }
                body.config = parsedConfig;
            }
        }
        // Omit rather than send '': the DTO validates it as a URL, so a blank value is
        // a 400 while an absent key is the documented "no proxy". A proxy that was asked for
        // and did not arrive would connect the session from the server's own address.
        const rawProxyUrl = (0, params_1.optionalParam)(this, 'proxyUrl', itemIndex);
        (0, params_1.assertResolved)(this, rawProxyUrl, (0, params_1.storedOptionalParam)(this, 'proxyUrl'), 'Proxy URL', 'For a direct connection, leave the field empty.', itemIndex);
        const proxyUrl = (0, params_1.asText)(rawProxyUrl, 'Proxy URL');
        if (proxyUrl) {
            assertProxyUrl.call(this, proxyUrl, itemIndex);
            body.proxyUrl = proxyUrl;
        }
        return { endpoint: '/api/sessions', method: 'POST', body };
    }
    if (operation === 'listAll') {
        let options = this.getNodeParameter('sessionListOptions', itemIndex, {});
        if ('name' in options) {
            // Trimmed as Create trims it: the server matches the name exactly. A blank one
            // is refused, as the server refuses ?name=, because dropping it lists every
            // session, and a downstream Stop or Delete then acts on all of them.
            const name = (0, params_1.asText)(options.name, 'Name');
            if (!name) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Name filter is empty. Remove the option to list every session.', { itemIndex });
            }
            options = { ...options, name };
        }
        return { endpoint: '/api/sessions', method: 'GET', body: {}, qs: (0, params_1.toQueryParams)(options) };
    }
    if (operation === 'getStatsOverview') {
        return { endpoint: '/api/sessions/stats/overview', method: 'GET', body: {} };
    }
    // Everything below addresses a single session by its UUID id.
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    switch (operation) {
        case 'getStatus':
            return { endpoint: `/api/sessions/${sessionId}`, method: 'GET', body: {} };
        case 'start': {
            // Compared against true rather than read for truthiness: relink=true clears
            // paired-node affinity once initialized and starts fresh QR pairing, so an
            // expression yielding 'false' must never trigger it. Omit qs when false so
            // OpenWA servers older than 0.39.0 see the unchanged request.
            const relink = this.getNodeParameter('relink', itemIndex, false) === true;
            return relink
                ? {
                    endpoint: `/api/sessions/${sessionId}/start`,
                    method: 'POST',
                    body: {},
                    qs: { relink: true },
                }
                : { endpoint: `/api/sessions/${sessionId}/start`, method: 'POST', body: {} };
        }
        case 'stop':
            return { endpoint: `/api/sessions/${sessionId}/stop`, method: 'POST', body: {} };
        case 'forceKill':
            return { endpoint: `/api/sessions/${sessionId}/force-kill`, method: 'POST', body: {} };
        case 'delete':
            return { endpoint: `/api/sessions/${sessionId}`, method: 'DELETE', body: {} };
        case 'getQr':
            return { endpoint: `/api/sessions/${sessionId}/qr`, method: 'GET', body: {} };
        case 'logout':
            // Unlike Stop, this needs a live engine: it asks WhatsApp to remove this
            // companion device before tearing down locally.
            return { endpoint: `/api/sessions/${sessionId}/logout`, method: 'POST', body: {} };
        case 'getConfig':
            return { endpoint: `/api/sessions/${sessionId}/config`, method: 'GET', body: {} };
        case 'getProxy':
            // Credentials are never returned: the response reports the scheme, the
            // host:port and whether a username/password is embedded, nothing more.
            return { endpoint: `/api/sessions/${sessionId}/proxy`, method: 'GET', body: {} };
        case 'updateProxy': {
            // Three states on the wire, and only one of them is a string. An absent key
            // re-reads the stored proxy unchanged, an explicit null clears it, and a URL
            // sets it. A text field cannot express null, so clearing gets its own toggle.
            // Compared against true rather than read for truthiness: this one toggle
            // DELETES stored configuration, and an expression resolving to the string
            // 'false' is truthy, which would wipe a working proxy on a value that reads
            // as a refusal. Version 3 also takes the text 'true' and refuses what is
            // neither, as its other clearing switches do.
            const clearProxy = (0, params_1.groupsOptionalFields)(this)
                ? (0, params_1.clearingAsked)(this, 'proxyClear', 'Clear Proxy', itemIndex)
                : this.getNodeParameter('proxyClear', itemIndex, false) === true;
            if (clearProxy) {
                return {
                    endpoint: `/api/sessions/${sessionId}/proxy`,
                    method: 'PATCH',
                    body: { proxyUrl: null },
                };
            }
            const proxyUrl = (0, params_1.asText)(this.getNodeParameter('proxyUrl', itemIndex, ''), 'Proxy URL');
            if (!proxyUrl) {
                // An empty body would be dropped before the request is sent, turning the
                // PATCH into a no-op read that reports the old proxy as if it were written.
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Proxy URL cannot be empty. Turn on Clear Proxy to remove the stored proxy instead.', { itemIndex });
            }
            assertProxyUrl.call(this, proxyUrl, itemIndex);
            return {
                endpoint: `/api/sessions/${sessionId}/proxy`,
                method: 'PATCH',
                body: { proxyUrl },
            };
        }
        case 'updateConfig': {
            const body = sessionConfigBody.call(this, itemIndex, params_1.LEAVE_UNCHANGED);
            if (Object.keys(body).length === 0) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'At least one field must be provided to update', { itemIndex });
            }
            return { endpoint: `/api/sessions/${sessionId}/config`, method: 'PATCH', body };
        }
        case 'requestPairingCode': {
            const phoneNumber = (0, params_1.asText)(this.getNodeParameter('pairingPhoneNumber', itemIndex), 'Phone number').replace(/[\s+\-()]/g, '');
            if (!/^\d{6,15}$/.test(phoneNumber)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Phone number must be 6–15 digits in international format (e.g. 628123456789)', { itemIndex });
            }
            return {
                endpoint: `/api/sessions/${sessionId}/pairing-code`,
                method: 'POST',
                body: { phoneNumber },
            };
        }
        default:
            return null;
    }
}
