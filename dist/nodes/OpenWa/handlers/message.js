"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildMessageRequest = buildMessageRequest;
const n8n_workflow_1 = require("n8n-workflow");
const sanitizePathParam_1 = require("../../shared/sanitizePathParam");
const jsonParam_1 = require("../../shared/jsonParam");
const albumItems_1 = require("../albumItems");
const bulkMessages_1 = require("../bulkMessages");
const media_1 = require("../media");
const params_1 = require("./params");
/**
 * Operations that do not read the shared Chat ID field: the bulk/batch routes
 * are not addressed to one chat, Forward names a source and a target chat of
 * its own, and List takes an optional chat filter in its options collection.
 */
const CHATLESS_OPERATIONS = new Set([
    'sendBulk',
    'getBatchStatus',
    'cancelBatch',
    'forward',
    'list',
]);
/**
 * The reads that put the Chat ID in the URL path. Every other chat operation sends it in a
 * body whose DTO requires the domain (server 0.26.0 answers 400; before it, Baileys threw in
 * the engine and nothing was sent), so the field is checked here, where the message can name it.
 */
const CHAT_IN_PATH_OPERATIONS = new Set(['getHistory', 'getReactions', 'getReceipts', 'getMedia']);
// Server-side DTO limits.
const MAX_MESSAGE_LENGTH = 4096;
const MAX_BUTTON_ID_LENGTH = 256;
const MAX_FILENAME_LENGTH = 255;
const MAX_POLL_NAME_LENGTH = 255;
const MAX_POLL_OPTION_LENGTH = 100;
const MAX_CAPTION_LENGTH = 1024;
const MAX_PREVIEW_URL_LENGTH = 2048;
const MAX_PREVIEW_TITLE_LENGTH = 256;
const MAX_PREVIEW_DESCRIPTION_LENGTH = 1024;
// WhatsApp's own bounds on a poll.
const MIN_POLL_OPTIONS = 2;
const MAX_POLL_OPTIONS = 12;
// A vote may select at most this many of the poll's options. Zero is legal and
// clears the caller's vote, so this is an upper bound only.
const MAX_POLL_VOTE_OPTIONS = 12;
/**
 * Sends whose DTO declares `quotedMessageId`. Send Template and Edit do not, and the
 * server rejects any body field its DTO does not declare, so the set is explicit.
 */
const QUOTABLE_SENDS = new Set([
    'sendText',
    'sendImage',
    'sendVideo',
    'sendAudio',
    'sendDocument',
    'sendSticker',
    'sendLocation',
    'sendContact',
    'sendPoll',
]);
const IDEMPOTENT_SENDS = new Set([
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
]);
const IMAGE_MEDIA = {
    source: 'imageSource',
    binaryProperty: 'imageBinaryProperty',
    url: 'imageUrl',
    urlLabel: 'Image URL',
    base64: 'imageBase64',
    mimeType: 'imageMimeType',
};
const DOCUMENT_MEDIA = {
    source: 'documentSource',
    binaryProperty: 'documentBinaryProperty',
    url: 'documentUrl',
    urlLabel: 'Document URL',
    base64: 'documentBase64',
    mimeType: 'documentMimeType',
};
const AUDIO_MEDIA = {
    source: 'audioSource',
    binaryProperty: 'audioBinaryProperty',
    url: 'audioUrl',
    urlLabel: 'Audio URL',
    base64: 'audioBase64',
    mimeType: 'audioMimeType',
};
const VIDEO_MEDIA = {
    source: 'videoSource',
    binaryProperty: 'videoBinaryProperty',
    url: 'videoUrl',
    urlLabel: 'Video URL',
    base64: 'videoBase64',
    mimeType: 'videoMimeType',
};
const STICKER_MEDIA = {
    source: 'stickerSource',
    binaryProperty: 'stickerBinaryProperty',
    url: 'stickerUrl',
    urlLabel: 'Sticker URL',
    base64: 'stickerBase64',
    mimeType: 'stickerMimeType',
};
/**
 * Three states, which a boolean cannot express: leave it to the engine, ask for a
 * preview, or suppress one. The engines disagree about what "leave it" means, so the
 * distinction is real. On whatsapp-web.js a preview is built by default and only an
 * explicit false is forwarded; on Baileys previews are opt-in, and asking for one
 * costs a blocking fetch of the first URL in the message before the send goes out.
 */
function applyLinkPreview(body, itemIndex) {
    const value = this.getNodeParameter('linkPreview', itemIndex, 'default');
    // A blank cell or a missing column keeps the engine's default, as it always has.
    if (value === undefined || value === null || value === '') {
        return;
    }
    const choice = (0, params_1.readLinkPreview)(this, value, itemIndex);
    if (choice !== null) {
        body.linkPreview = choice;
    }
}
/**
 * A caller-supplied preview card, or undefined when the user opened the collection
 * without filling it in. An n8n collection yields `{}` as soon as it is opened, and
 * the server refuses that, so the object is rebuilt from the trimmed values instead
 * of being forwarded as-is.
 */
function readCustomLinkPreview(itemIndex) {
    const fields = this.getNodeParameter('customLinkPreview', itemIndex, {});
    const url = (0, params_1.asText)(fields.previewUrl, 'Custom Link Preview URL');
    const title = (0, params_1.asText)(fields.previewTitle, 'Custom Link Preview Title');
    if (!url || !title) {
        return undefined;
    }
    if (Array.isArray(fields.previewUrl) && fields.previewUrl.length > 1) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Custom Link Preview URL must be a single value, not a list', { itemIndex });
    }
    if ((0, params_1.textLength)(url) > MAX_PREVIEW_URL_LENGTH) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Custom Link Preview URL cannot exceed ${MAX_PREVIEW_URL_LENGTH} characters`, { itemIndex });
    }
    if ((0, params_1.textLength)(title) > MAX_PREVIEW_TITLE_LENGTH) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Custom Link Preview Title cannot exceed ${MAX_PREVIEW_TITLE_LENGTH} characters`, { itemIndex });
    }
    const preview = { url, title };
    const description = (0, params_1.asText)(fields.previewDescription, 'Custom Link Preview Description');
    if (description) {
        if ((0, params_1.textLength)(description) > MAX_PREVIEW_DESCRIPTION_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Custom Link Preview Description cannot exceed ${MAX_PREVIEW_DESCRIPTION_LENGTH} characters`, { itemIndex });
        }
        preview.description = description;
    }
    if (Array.isArray(fields.thumbnailBase64) && fields.thumbnailBase64.length > 1) {
        throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Custom Link Preview Thumbnail Base64 must be a single value, not a list', { itemIndex });
    }
    const thumbnailBase64 = (0, params_1.asText)(fields.thumbnailBase64, 'Custom Link Preview Thumbnail Base64')
        .replace(/^data:[^,]*;base64,/i, '')
        .trim();
    if (thumbnailBase64) {
        preview.thumbnailBase64 = thumbnailBase64;
    }
    else {
        if (Array.isArray(fields.thumbnailUrl) && fields.thumbnailUrl.length > 1) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Custom Link Preview Thumbnail URL must be a single value, not a list', { itemIndex });
        }
        const thumbnailUrl = (0, params_1.asText)(fields.thumbnailUrl, 'Custom Link Preview Thumbnail URL');
        if (thumbnailUrl) {
            let parsed;
            try {
                parsed = new URL(thumbnailUrl);
            }
            catch {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Custom Link Preview Thumbnail URL must be a valid http:// or https:// URL', { itemIndex });
            }
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Custom Link Preview Thumbnail URL must use http:// or https:// (got ${parsed.protocol})`, { itemIndex });
            }
            if (!/^https?:\/\//i.test(thumbnailUrl) || !parsed.hostname) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Custom Link Preview Thumbnail URL must be a valid http:// or https:// URL', { itemIndex });
            }
            preview.thumbnailUrl = thumbnailUrl;
        }
    }
    return preview;
}
/**
 * The template variables of a version 3 node that gives them as rows of name and
 * value. Returns undefined when there are none, as an empty JSON field does.
 */
function templateVariableRows(ctx, itemIndex) {
    const rows = (ctx.getNodeParameter('templateVariables', itemIndex, {})
        ?.variable ?? []);
    if (rows.length === 0) {
        return undefined;
    }
    const stored = ctx.getNode().parameters.templateVariables
        ?.variable;
    const vars = {};
    const seen = new Set();
    for (const [index, row] of rows.entries()) {
        const name = (0, params_1.asText)(row.name, 'Variable name');
        if (!name) {
            throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), 'Every variable needs a name', { itemIndex });
        }
        if (seen.has(name)) {
            throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), `Variable ${name} is given twice`, {
                itemIndex,
            });
        }
        // The server leaves the placeholder in the message for a null, and an expression
        // that found nothing would send it empty without a word.
        if (row.value === null) {
            throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), `Variable ${name} has no value`, { itemIndex });
        }
        (0, params_1.assertResolved)(ctx, row.value, stored?.[index]?.value, `Variable ${name}`, 'To send it empty, leave the value empty instead of using an expression.', itemIndex);
        seen.add(name);
        vars[name] = String((0, params_1.assertNotOpaque)(ctx, row.value, `Variable ${name}`, itemIndex));
    }
    return vars;
}
/**
 * A message body, coerced but deliberately NOT trimmed.
 *
 * Coerced because an expression can resolve to a number, which reads as text.
 * Not trimmed because a message body's leading and trailing whitespace is content
 * the user chose: `asText` would silently eat the blank line before a signature.
 *
 * An object is refused rather than stringified. The gateway validates with
 * `enableImplicitConversion`, which rewrites a value before `@IsString()` sees it,
 * so an object reaches WhatsApp as the literal text "[object Object]" instead of
 * being rejected. A sent message cannot be recalled once the delete window closes,
 * which makes a refusal here the only place that failure is still recoverable.
 */
function messageBody(ctx, raw, itemIndex) {
    if (typeof raw === 'object' && raw !== null) {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), 'Message must be text. Point the expression at the value itself, e.g. {{ $json.payload.text }}.', { itemIndex });
    }
    (0, params_1.assertFiniteNumber)(raw, 'Message');
    const text = raw === null || raw === undefined ? '' : String(raw);
    // The gateway takes a blank body as long as it is not empty, so one made of spaces
    // alone would be delivered as an empty bubble. Its 4096 cap is checked here because
    // production strips the detail from the 400 that names the field.
    if (!text.trim()) {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), 'Message cannot be empty', { itemIndex });
    }
    if ((0, params_1.textLength)(text) > MAX_MESSAGE_LENGTH) {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`, { itemIndex });
    }
    return text;
}
/**
 * A candidate document name, kept only when it looks like a real file: a base name
 * that ends in a short extension with at least one letter, is not a server handler,
 * and fits the gateway's cap. Anything else yields ''. Both sources need this: n8n's
 * HTTP Request names a downloaded binary after the last segment of the URL path when
 * no Content-Disposition says otherwise, so a binary can be named print.php,
 * download or a path token just as a URL can.
 */
function asFileName(candidate) {
    const name = candidate.split(/[/\\]/).pop() ?? '';
    const isFile = /\.(?=[a-z0-9]*[a-z])[a-z0-9]{1,8}$/i.test(name);
    const isHandler = /\.(?:php\d?|phtml|aspx?|ashx|asmx|axd|jspx?|jsf|cfm|cgi|pl|py|rb|do|action)$/i.test(name);
    return isFile && !isHandler && (0, params_1.textLength)(name) <= MAX_FILENAME_LENGTH ? name : '';
}
/**
 * The file name at the end of a URL's path, or ''. The segment is decoded before it is
 * split, so an encoded object path (invoices%2Finv.pdf) yields inv.pdf rather than a
 * name with slashes in it.
 */
function fileNameInUrl(url) {
    try {
        return asFileName(decodeURIComponent(new URL(url).pathname.split('/').pop() ?? ''));
    }
    catch {
        return '';
    }
}
/** The optional caption of a media send, '' when none, checked against the gateway's cap. */
function readCaption(ctx, itemIndex) {
    const caption = (0, params_1.asText)((0, params_1.optionalParam)(ctx, 'caption', itemIndex), 'Caption');
    if ((0, params_1.textLength)(caption) > MAX_CAPTION_LENGTH) {
        throw new n8n_workflow_1.NodeOperationError(ctx.getNode(), `Caption cannot exceed ${MAX_CAPTION_LENGTH} characters`, { itemIndex });
    }
    return caption;
}
async function buildMessageRequest(operation, itemIndex) {
    const sessionId = (0, sanitizePathParam_1.sanitizePathParam)(this.getNodeParameter('sessionId', itemIndex), 'Session ID');
    // Bulk / batch operations are not addressed to a single chat, and Forward and
    // List name their chats through their own fields, so all of them skip Chat ID.
    let chatId = '';
    if (!CHATLESS_OPERATIONS.has(operation)) {
        chatId = (0, params_1.asText)(this.getNodeParameter('chatId', itemIndex), 'Chat ID');
        if (!chatId) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Chat ID cannot be empty', {
                itemIndex,
            });
        }
        if (!CHAT_IN_PATH_OPERATIONS.has(operation)) {
            chatId = (0, params_1.requireFullJid)(this, 'chatId', 'Chat ID', itemIndex);
        }
    }
    // --- Reads -----------------------------------------------------------------
    if (operation === 'list') {
        const options = this.getNodeParameter('messageListOptions', itemIndex, {});
        const qs = (0, params_1.toQueryParams)(options);
        for (const key of ['since', 'until']) {
            if (!(key in options))
                continue;
            const value = options[key];
            const numeric = typeof value === 'number' ||
                (typeof value === 'string' && /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value.trim()));
            // Numeric text goes through the same seconds guard as a number: the gateway's own
            // message timestamps are Unix seconds, so one taken from a payload would otherwise
            // be read as a moment in January 1970.
            const ms = (0, params_1.toEpochMs)(this, numeric ? Number(value) : value, key, itemIndex);
            if (!Number.isFinite(ms) || ms < 0 || ms > Number.MAX_SAFE_INTEGER) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), `${key} must be a non-negative epoch millisecond value`, { itemIndex });
            }
            qs[key] = ms;
        }
        if (qs.since !== undefined && qs.until !== undefined && Number(qs.since) >= Number(qs.until)) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Since must be earlier than Until (exclusive)', {
                itemIndex,
            });
        }
        return {
            endpoint: `/api/sessions/${sessionId}/messages`,
            method: 'GET',
            body: {},
            qs,
        };
    }
    if (operation === 'getHistory') {
        const options = this.getNodeParameter('historyOptions', itemIndex, {});
        return {
            endpoint: `/api/sessions/${sessionId}/messages/${encodeURIComponent(chatId)}/history`,
            method: 'GET',
            body: {},
            qs: (0, params_1.toQueryParams)(options),
        };
    }
    if (operation === 'getReactions' || operation === 'getReceipts') {
        const messageId = (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex);
        const suffix = operation === 'getReactions' ? 'reactions' : 'receipts';
        return {
            endpoint: `/api/sessions/${sessionId}/messages/${encodeURIComponent(chatId)}/${encodeURIComponent(messageId)}/${suffix}`,
            method: 'GET',
            body: {},
        };
    }
    if (operation === 'getMedia') {
        const messageId = (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex);
        // Served from the gateway's own archive rather than the engine, so this works
        // while the session is stopped. The only failure is a 404.
        return {
            endpoint: `/api/sessions/${sessionId}/messages/${encodeURIComponent(chatId)}/${encodeURIComponent(messageId)}/media`,
            method: 'GET',
            body: {},
            responseFormat: 'binary',
        };
    }
    let endpoint = '';
    let body = {};
    if (operation === 'sendText') {
        endpoint = `/api/sessions/${sessionId}/messages/send-text`;
        body = {
            chatId,
            text: messageBody(this, this.getNodeParameter('message', itemIndex), itemIndex),
        };
        applyLinkPreview.call(this, body, itemIndex);
        const preview = readCustomLinkPreview.call(this, itemIndex);
        if (preview) {
            // The server refuses exactly this pair. `true` plus a custom preview is fine,
            // and so is a custom preview with no linkPreview at all.
            if (body.linkPreview === false) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'A Custom Link Preview cannot be combined with Link Preview set to No Preview', { itemIndex });
            }
            body.customLinkPreview = preview;
        }
    }
    else if (operation === 'sendImage') {
        endpoint = `/api/sessions/${sessionId}/messages/send-image`;
        body = { chatId };
        const caption = readCaption(this, itemIndex);
        if (caption) {
            body.caption = caption;
        }
        Object.assign(body, await media_1.resolveMediaSource.call(this, itemIndex, IMAGE_MEDIA, 'image/jpeg'));
    }
    else if (operation === 'sendAlbum') {
        if (/@(?:newsletter|broadcast)$/i.test(chatId)) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Send Album goes to a contact or a group, not a channel, status or broadcast list', { itemIndex });
        }
        let items;
        try {
            items = (0, albumItems_1.parseAlbumItems)(this.getNodeParameter('albumItems', itemIndex, '[]'));
        }
        catch (e) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), e.message, { itemIndex });
        }
        endpoint = `/api/sessions/${sessionId}/messages/send-album`;
        body = { chatId, items };
    }
    else if (operation === 'sendDocument') {
        endpoint = `/api/sessions/${sessionId}/messages/send-document`;
        const media = await media_1.resolveMediaSource.call(this, itemIndex, DOCUMENT_MEDIA, 'application/octet-stream');
        // A cleared Filename takes the binary item's own name, else the file name at the
        // end of a URL's path, when either is a real file name (asFileName), and
        // 'document.pdf', the field's default, otherwise. Left unnamed, the gateway
        // calls it 'file' with no extension on Baileys. The default stays
        // 'document.pdf' because n8n does not save a default value: a node saved with it
        // would otherwise start naming its files differently.
        let filename = (0, params_1.asText)((0, params_1.optionalParam)(this, 'filename', itemIndex), 'Filename');
        if (!filename) {
            let derived = '';
            if (typeof media.url === 'string') {
                derived = fileNameInUrl(media.url);
            }
            else if (this.getNodeParameter('documentSource', itemIndex) === 'binary') {
                const property = this.getNodeParameter('documentBinaryProperty', itemIndex);
                derived = asFileName(this.helpers.assertBinaryData(itemIndex, property).fileName ?? '');
            }
            filename = derived || 'document.pdf';
        }
        else if ((0, params_1.textLength)(filename) > MAX_FILENAME_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Filename cannot exceed ${MAX_FILENAME_LENGTH} characters`, { itemIndex });
        }
        body = { chatId, filename };
        const caption = readCaption(this, itemIndex);
        if (caption) {
            body.caption = caption;
        }
        Object.assign(body, media);
    }
    else if (operation === 'sendLocation') {
        endpoint = `/api/sessions/${sessionId}/messages/send-location`;
        body = {
            chatId,
            latitude: this.getNodeParameter('latitude', itemIndex),
            longitude: this.getNodeParameter('longitude', itemIndex),
        };
        const locationName = (0, params_1.asText)((0, params_1.optionalParam)(this, 'locationName', itemIndex), 'Location name');
        if (locationName) {
            // OpenWA's SendLocationDto uses `description` for the location label.
            body.description = locationName;
        }
        // A separate field from the label: WhatsApp renders `description` as the place
        // name and `address` as the line under it.
        const address = (0, params_1.asText)((0, params_1.optionalParam)(this, 'locationAddress', itemIndex), 'Address');
        if (address) {
            body.address = address;
        }
    }
    else if (operation === 'sendAudio') {
        endpoint = `/api/sessions/${sessionId}/messages/send-audio`;
        body = { chatId };
        // Deliver as a true WhatsApp voice note (PTT). Only attach `ptt` when enabled so
        // plain-audio sends stay backward-compatible; the field requires server >= v0.7.17.
        const asVoiceNote = (0, params_1.isOn)(this.getNodeParameter('sendAsVoiceNote', itemIndex, false));
        Object.assign(body, await media_1.resolveMediaSource.call(this, itemIndex, AUDIO_MEDIA, asVoiceNote ? 'audio/ogg; codecs=opus' : 'audio/mpeg'));
        if (asVoiceNote) {
            body.ptt = true;
        }
    }
    else if (operation === 'reply') {
        endpoint = `/api/sessions/${sessionId}/messages/reply`;
        body = {
            chatId,
            quotedMessageId: (0, params_1.requireText)(this, 'quotedMessageId', 'Quoted Message ID', itemIndex),
            text: messageBody(this, this.getNodeParameter('message', itemIndex), itemIndex),
        };
    }
    else if (operation === 'react') {
        endpoint = `/api/sessions/${sessionId}/messages/react`;
        // An empty emoji removes the existing reaction — the field is intentionally sent.
        const removing = (0, params_1.clearingAsked)(this, 'reactionRemove', 'Remove Reaction', itemIndex);
        const rawEmoji = removing
            ? ''
            : (0, params_1.subjectParam)(this, 'emoji', 'Emoji', 'Remove Reaction', itemIndex);
        if (!removing) {
            (0, params_1.assertResolved)(this, rawEmoji, this.getNode().parameters.emoji, 'Emoji', 'To remove the reaction, leave the field empty.', itemIndex);
        }
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            emoji: (0, params_1.assertNotOpaque)(this, rawEmoji, 'Emoji', itemIndex),
        };
    }
    else if (operation === 'delete') {
        endpoint = `/api/sessions/${sessionId}/messages/delete`;
        const forEveryone = this.getNodeParameter('forEveryone', itemIndex, true);
        // The server reads a missing or null value as true and retracts the message from
        // every recipient, which cannot be undone, so an expression that found nothing stops.
        (0, params_1.assertFieldsResolved)(this, { forEveryone }, { forEveryone: 'Delete for Everyone' }, 'Set it to true to retract the message for everyone, or to false to remove only your copy.', itemIndex);
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            forEveryone: forEveryone,
        };
    }
    else if (operation === 'sendVideo') {
        endpoint = `/api/sessions/${sessionId}/messages/send-video`;
        body = { chatId };
        const caption = readCaption(this, itemIndex);
        if (caption) {
            body.caption = caption;
        }
        Object.assign(body, await media_1.resolveMediaSource.call(this, itemIndex, VIDEO_MEDIA, 'video/mp4'));
    }
    else if (operation === 'sendSticker') {
        endpoint = `/api/sessions/${sessionId}/messages/send-sticker`;
        body = { chatId };
        Object.assign(body, await media_1.resolveMediaSource.call(this, itemIndex, STICKER_MEDIA, 'image/webp'));
    }
    else if (operation === 'sendPoll') {
        endpoint = `/api/sessions/${sessionId}/messages/send-poll`;
        const pollOptions = (0, params_1.toStringList)(this.getNodeParameter('pollOptions', itemIndex, ''), 'Options');
        if (pollOptions.length < MIN_POLL_OPTIONS || pollOptions.length > MAX_POLL_OPTIONS) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `A poll needs between ${MIN_POLL_OPTIONS} and ${MAX_POLL_OPTIONS} options (got ${pollOptions.length})`, { itemIndex });
        }
        if (pollOptions.some((option) => (0, params_1.textLength)(option) > MAX_POLL_OPTION_LENGTH)) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Each poll option cannot exceed ${MAX_POLL_OPTION_LENGTH} characters`, { itemIndex });
        }
        body = {
            chatId,
            name: (0, params_1.requireText)(this, 'pollName', 'Poll question', itemIndex, MAX_POLL_NAME_LENGTH),
            options: pollOptions,
        };
        if ((0, params_1.isOn)(this.getNodeParameter('allowMultipleAnswers', itemIndex, false))) {
            body.allowMultipleAnswers = true;
        }
    }
    else if (operation === 'sendTemplate') {
        endpoint = `/api/sessions/${sessionId}/messages/send-template`;
        body = { chatId };
        // The API takes either a template id or a template name, not both.
        // Version 3 names the template one way, chosen with Template. Versions 1 and 2
        // show both fields, and the ID wins.
        const grouped = (0, params_1.groupsOptionalFields)(this);
        const byName = grouped && this.getNodeParameter('sendTemplateBy', itemIndex, 'id') === 'name';
        const templateId = byName
            ? ''
            : (0, params_1.asText)(this.getNodeParameter('sendTemplateId', itemIndex, ''), 'Template ID');
        const templateName = grouped && !byName
            ? ''
            : (0, params_1.asText)(this.getNodeParameter('sendTemplateName', itemIndex, ''), 'Template name');
        if (!templateId && !templateName) {
            const missing = !grouped
                ? 'Provide either a Template ID or a Template Name'
                : byName
                    ? 'Template Name cannot be empty'
                    : 'Template ID cannot be empty';
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), missing, { itemIndex });
        }
        if (templateId) {
            body.templateId = templateId;
        }
        else {
            body.templateName = templateName;
        }
        // Without its variables the message goes out with the placeholders in it.
        let parsedVars;
        if (grouped && this.getNodeParameter('templateVarsMode', itemIndex, 'fields') !== 'json') {
            parsedVars = templateVariableRows(this, itemIndex);
        }
        else {
            const rawVars = this.getNodeParameter('templateVars', itemIndex, '');
            (0, params_1.assertResolved)(this, rawVars, this.getNode().parameters.templateVars, 'Template variables', grouped
                ? 'For a template without variables, set Specify Variables to Using Fields Below.'
                : 'For a template without variables, leave the field empty.', itemIndex);
            try {
                parsedVars = (0, jsonParam_1.parseJsonParam)(rawVars);
            }
            catch {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Template variables must be valid JSON', {
                    itemIndex,
                });
            }
            // Version 3 shows this field only when JSON was asked for, so it must hold some.
            if (parsedVars === undefined && grouped) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Variables (JSON) is empty. Give a JSON object, or set Specify Variables to Using Fields Below.', { itemIndex });
            }
        }
        if (parsedVars !== undefined) {
            if (typeof parsedVars !== 'object' || parsedVars === null || Array.isArray(parsedVars)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Template variables must be a JSON object (e.g. {"name":"Alice"})', { itemIndex });
            }
            body.vars = parsedVars;
        }
        // Send Template renders the template and hands it to the text sender, so it
        // carries linkPreview. It does NOT declare customLinkPreview.
        applyLinkPreview.call(this, body, itemIndex);
    }
    else if (operation === 'edit') {
        endpoint = `/api/sessions/${sessionId}/messages/edit`;
        // Text is read like Send Text and Reply, untrimmed: its leading and trailing
        // whitespace is content, and the gateway keeps it. Anything else is read as the
        // other text fields read it, so a date or a list of strings still sends the text
        // it stands for, while a shapeless object is still refused.
        const rawBody = this.getNodeParameter('message', itemIndex);
        const newBody = typeof rawBody === 'object' && rawBody !== null
            ? (0, params_1.asText)(rawBody, 'Message')
            : messageBody(this, rawBody, itemIndex);
        if (!newBody.trim()) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Message cannot be empty', { itemIndex });
        }
        if ((0, params_1.textLength)(newBody) > MAX_MESSAGE_LENGTH) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`, { itemIndex });
        }
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            body: newBody,
        };
    }
    else if (operation === 'forward') {
        endpoint = `/api/sessions/${sessionId}/messages/forward`;
        body = {
            fromChatId: (0, params_1.requireFullJid)(this, 'fromChatId', 'From Chat ID', itemIndex),
            toChatId: (0, params_1.requireFullJid)(this, 'toChatId', 'To Chat ID', itemIndex),
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
        };
        // send-catalog has no branch because the route no longer exists at all; the
        // server removed it. The catalog reads live on the Catalog resource.
    }
    else if (operation === 'pin' || operation === 'unpin') {
        endpoint = `/api/sessions/${sessionId}/messages/${operation}`;
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
        };
        if (operation === 'pin') {
            // UnpinMessageDto does not declare this field, so it must not ride along.
            body.durationSeconds = this.getNodeParameter('pinDurationSeconds', itemIndex, 86400);
        }
    }
    else if (operation === 'star') {
        endpoint = `/api/sessions/${sessionId}/messages/star`;
        // `star` has no server-side default: omitting it is a 400, so it is always sent.
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            star: this.getNodeParameter('star', itemIndex, true),
        };
    }
    else if (operation === 'votePoll') {
        endpoint = `/api/sessions/${sessionId}/messages/vote-poll`;
        const clearing = (0, params_1.clearingAsked)(this, 'pollVoteClear', 'Clear Vote', itemIndex);
        const rawSelections = clearing
            ? ''
            : (0, params_1.subjectParam)(this, 'pollVoteOptions', 'Selected Options', 'Clear Vote', itemIndex);
        if (!clearing) {
            (0, params_1.assertResolved)(this, rawSelections, this.getNode().parameters.pollVoteOptions, 'Selected Options', 'To clear the vote, leave the field empty.', itemIndex);
        }
        const selections = (0, params_1.toStringList)(rawSelections, 'Selected Options');
        // A list of separators alone parses to no option, which the server reads as a clearing.
        if (!clearing && selections.length === 0 && (0, params_1.groupsOptionalFields)(this)) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Selected Options names no option. To withdraw the vote, turn on Clear Vote.', { itemIndex });
        }
        if (selections.length > MAX_POLL_VOTE_OPTIONS) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), `A vote can select at most ${MAX_POLL_VOTE_OPTIONS} options (got ${selections.length})`, { itemIndex });
        }
        body = {
            chatId,
            // The wire name is pollMessageId here, not messageId.
            pollMessageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            // Always sent, including empty: omitting the key is a 400, and an empty
            // array is how a vote is cleared.
            options: selections,
        };
    }
    else if (operation === 'clickButton') {
        endpoint = `/api/sessions/${sessionId}/messages/click-button`;
        body = {
            chatId,
            messageId: (0, params_1.requireText)(this, 'messageId', 'Message ID', itemIndex),
            buttonId: (0, params_1.requireText)(this, 'buttonId', 'Button ID', itemIndex, MAX_BUTTON_ID_LENGTH),
        };
        // Omitted rather than sent blank: the server marks it non-empty and resolves
        // the label from the stored prompt when it is absent.
        const text = (0, params_1.asText)((0, params_1.optionalParam)(this, 'buttonText', itemIndex), 'Button Text');
        if (text) {
            body.text = text;
        }
    }
    else if (operation === 'sendProduct') {
        endpoint = `/api/sessions/${sessionId}/messages/send-product`;
        body = {
            chatId,
            productId: (0, params_1.requireText)(this, 'productId', 'Product ID', itemIndex),
        };
        // The wire field really is called `body`, inside the request body object.
        const productBody = (0, params_1.asText)((0, params_1.optionalParam)(this, 'productBody', itemIndex), 'Body');
        if (productBody) {
            body.body = productBody;
        }
    }
    else if (operation === 'sendContact') {
        endpoint = `/api/sessions/${sessionId}/messages/send-contact`;
        body = {
            chatId,
            contactName: (0, params_1.requireText)(this, 'contactName', 'Contact name', itemIndex, 255),
            contactNumber: (0, params_1.requireText)(this, 'contactNumber', 'Contact number', itemIndex, 30),
        };
    }
    else if (operation === 'sendBulk') {
        endpoint = `/api/sessions/${sessionId}/messages/send-bulk`;
        (0, params_1.assertKeepsPlaceholders)(this, this.getNode().parameters.bulkMessages, 'Messages', itemIndex);
        let messages;
        try {
            messages = (0, bulkMessages_1.parseBulkMessages)(this.getNodeParameter('bulkMessages', itemIndex, '[]'));
        }
        catch (e) {
            throw new n8n_workflow_1.NodeOperationError(this.getNode(), e.message, { itemIndex });
        }
        body = { messages };
        const batchId = (0, params_1.asText)((0, params_1.optionalParam)(this, 'batchId', itemIndex), 'Batch ID');
        if (batchId) {
            body.batchId = batchId;
        }
        const options = this.getNodeParameter('bulkOptions', itemIndex, {});
        if (Object.keys(options).length > 0) {
            body.options = options;
        }
    }
    else if (operation === 'getBatchStatus' || operation === 'cancelBatch') {
        // Encoded rather than run through sanitizePathParam: Send Bulk accepts an ID with
        // '/', '\' or '..' in it, and the gateway routes one once it is percent-encoded,
        // so refusing those left a running batch impossible to poll or stop.
        const batchId = encodeURIComponent((0, params_1.requireText)(this, 'statusBatchId', 'Batch ID', itemIndex));
        if (operation === 'getBatchStatus') {
            return {
                endpoint: `/api/sessions/${sessionId}/messages/batch/${batchId}`,
                method: 'GET',
                body: {},
            };
        }
        return {
            endpoint: `/api/sessions/${sessionId}/messages/batch/${batchId}/cancel`,
            method: 'POST',
            body: {},
        };
    }
    else {
        return null;
    }
    // Optional quoted message. The quotable set and the mentions set below are
    // genuinely different: Send Location and Send Contact can quote but cannot tag,
    // and Send Template and Edit can tag but cannot quote. Neither is derived from
    // the other.
    if (QUOTABLE_SENDS.has(operation)) {
        const quoted = (0, params_1.asText)((0, params_1.optionalParam)(this, 'sendQuotedMessageId', itemIndex), 'Quoted Message ID');
        if (quoted) {
            body.quotedMessageId = quoted;
        }
    }
    // Optional @mentions. Guard by operation (not just the hidden field) so a mentions
    // value can never ride along on a request whose DTO rejects unknown fields (400),
    // such as sendLocation.
    //
    // `edit` is in this list for a different reason than the sends: EditMessageDto
    // carries `mentions` because an edit REPLACES the message content, so the tags are
    // re-applied rather than preserved. Omitting the field strips whatever the original
    // body tagged, which the server reports as a success.
    if (operation === 'sendText' ||
        operation === 'sendImage' ||
        operation === 'sendDocument' ||
        operation === 'sendVideo' ||
        operation === 'sendAudio' ||
        operation === 'sendSticker' ||
        operation === 'sendTemplate' ||
        operation === 'reply' ||
        operation === 'edit') {
        const mentions = (0, params_1.toStringList)((0, params_1.optionalParam)(this, 'mentions', itemIndex), 'Mentions');
        if (mentions.length > 0) {
            // The gateway's 400 for a malformed entry names nothing in production. Only the
            // domain is checked: its rules for the number part have changed before.
            if (!mentions.every(params_1.isFullJid)) {
                throw new n8n_workflow_1.NodeOperationError(this.getNode(), 'Mentions must be full WhatsApp IDs including the domain, such as 628123456789@c.us, not bare numbers', { itemIndex });
            }
            body.mentions = mentions;
        }
    }
    const spec = { endpoint, method: 'POST', body };
    if (IDEMPOTENT_SENDS.has(operation)) {
        const headers = (0, params_1.readIdempotencyKeyHeader)(this, itemIndex);
        if (headers) {
            spec.headers = headers;
        }
    }
    return spec;
}
