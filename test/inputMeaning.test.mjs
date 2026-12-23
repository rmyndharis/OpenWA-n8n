import test from 'node:test';
import assert from 'node:assert/strict';

// Imports the compiled output, so run `npm run build` before this test.
import * as nodeModule from '../dist/nodes/OpenWa/OpenWa.node.js';
import { webhookSecretProblem } from '../dist/nodes/shared/webhookSecret.js';
import { sanitizePathParam } from '../dist/nodes/shared/sanitizePathParam.js';
import { parseBulkMessages } from '../dist/nodes/OpenWa/bulkMessages.js';

const { OpenWa } = nodeModule;
const BASE = 'http://localhost:2785';

function makeCtx(params, { binary = null, timezone = 'UTC', nodeParameters = {} } = {}) {
  const calls = [];
  return {
    calls,
    getTimezone: () => timezone,
    getInputData: () => [{ json: {} }],
    getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
    getCredentials: async () => ({ serverUrl: BASE }),
    continueOnFail: () => false,
    getNode: () => ({
      id: 'node-1',
      name: 'OpenWA',
      type: 'n8n-nodes-openwa.openWa',
      typeVersion: 2,
      position: [0, 0],
      parameters: nodeParameters,
    }),
    helpers: {
      httpRequestWithAuthentication: async (_cred, options) => {
        calls.push(options);
        return {};
      },
      assertBinaryData: () => binary ?? { mimeType: 'image/png' },
      getBinaryDataBuffer: async () => Buffer.from('IMGDATA'),
      prepareBinaryData: async (buffer) => buffer,
    },
  };
}

async function run(params, opts) {
  const ctx = makeCtx({ sessionId: 'abc-123', chatId: '628123456789@c.us', ...params }, opts);
  await new OpenWa().execute.call(ctx);
  assert.equal(ctx.calls.length, 1, 'expected exactly one outgoing request');
  return ctx.calls[0];
}

async function refuses(params, pattern, opts) {
  const ctx = makeCtx({ sessionId: 'abc-123', chatId: '628123456789@c.us', ...params }, opts);
  await assert.rejects(() => new OpenWa().execute.call(ctx), pattern);
  assert.equal(ctx.calls.length, 0, 'a refused item must not reach the gateway');
}

const list = (messageListOptions) => ({
  resource: 'message',
  operation: 'list',
  messageListOptions,
});

// --- Message > List: the gateway's own timestamps are Unix seconds ------------------

for (const key of ['since', 'until']) {
  for (const value of [1700000000, '1700000000', 99999999999, '1.7e9']) {
    test(`message list refuses ${JSON.stringify(value)} as ${key}, which is epoch seconds`, async () => {
      await refuses(list({ [key]: value }), new RegExp(`${key} looks like epoch seconds`));
    });
  }
}

test('message list still takes zero and exact milliseconds as time bounds', async () => {
  assert.deepEqual((await run(list({ since: 0 }))).qs, { since: 0 });
  assert.deepEqual((await run(list({ since: '1700000000000', until: 1800000000000 }))).qs, {
    since: 1700000000000,
    until: 1800000000000,
  });
});

// --- Dates: an impossible day is refused instead of rolling into the next month -----

const IMPOSSIBLE_DAYS = [
  '2026-02-30',
  '2026-02-29',
  '2026-04-31',
  '2026-02-30T10:00:00',
  '2099-11-31T10:00:00Z',
];
const DATE_FIELDS = [
  ['chat mute until', (v) => ({ resource: 'chat', operation: 'mute', muteUntil: v })],
  ['call link start', (v) => ({ resource: 'call', operation: 'createLink', callLinkStartTime: v })],
  [
    'search date from',
    (v) => ({
      resource: 'system',
      operation: 'search',
      searchQuery: 'x',
      searchFilters: { dateFrom: v },
    }),
  ],
  ['message list since', (v) => list({ since: v })],
  [
    'api key expiry',
    (v) => ({ resource: 'apiKey', operation: 'create', keyName: 'key', keyFields: { expiresAt: v } }),
  ],
];
for (const [label, build] of DATE_FIELDS) {
  for (const value of IMPOSSIBLE_DAYS) {
    test(`${label} refuses ${value}`, async () => {
      await refuses(build(value), /is not a valid date|Expiry date is not a valid date/);
    });
  }
}

test('real calendar days still convert in the workflow timezone, leap day included', async () => {
  const jakarta = { timezone: 'Asia/Jakarta' };
  assert.equal(
    (await run(list({ since: '2028-02-29T09:00:00' }), jakarta)).qs.since,
    Date.UTC(2028, 1, 29, 2),
  );
  assert.equal(
    (await run(list({ since: '2026-04-30' }), jakarta)).qs.since,
    Date.UTC(2026, 3, 29, 17),
  );
  assert.equal(
    (await run(list({ since: '2026-01-31T00:00:00Z' }))).qs.since,
    Date.UTC(2026, 0, 31),
  );
});

// --- Lists: a bracketed list that is not JSON is refused, not split on its commas ---

const poll = (pollOptions) => ({
  resource: 'message',
  operation: 'sendPoll',
  pollName: 'Lunch?',
  pollOptions,
});

for (const value of [
  "['Pizza', 'Sushi']",
  '[Pizza, Sushi]',
  '["Pizza", "Sushi",]',
  '[Pizza,\nSushi]',
]) {
  test(`poll options refuse ${JSON.stringify(value)} instead of posting its brackets`, async () => {
    await refuses(poll(value), /Options looks like a JSON array but is not valid JSON/);
  });
}

test('a list that merely contains brackets keeps being split on its separators', async () => {
  for (const [value, expected] of [
    ['[Option A], [Option B]', ['[Option A]', '[Option B]']],
    ['[Urgent] foo, bar', ['[Urgent] foo', 'bar']],
    ['["Pizza", "Sushi"]', ['Pizza', 'Sushi']],
    ['Pizza, Sushi', ['Pizza', 'Sushi']],
  ]) {
    assert.deepEqual((await run(poll(value))).body.options, expected);
  }
});

test('the refusal names the field of whichever list it came from', async () => {
  await refuses(
    {
      resource: 'group',
      operation: 'addParticipants',
      groupId: 'g@g.us',
      groupParticipants: '[1@c.us,2@c.us]',
    },
    /Participants looks like a JSON array/,
  );
});

// --- NaN and Infinity are not text ---------------------------------------------------

for (const value of [NaN, Infinity, -Infinity]) {
  test(`Send Text refuses ${value} instead of sending it as a word`, async () => {
    await refuses(
      { resource: 'message', operation: 'sendText', message: value },
      /Message is not a valid number/,
    );
  });
  test(`a text field refuses ${value}`, async () => {
    await refuses(
      {
        resource: 'message',
        operation: 'sendContact',
        contactName: value,
        contactNumber: '628123456789',
      },
      /Contact name is not a valid number/,
    );
  });
}

test('a poll option that is NaN is refused', async () => {
  await refuses(poll([NaN, 'No']), /Options entry is not a valid number/);
});

test('ordinary numbers still read as text', async () => {
  assert.equal(
    (await run({ resource: 'message', operation: 'sendText', message: 0 })).body.text,
    '0',
  );
  assert.equal(
    (await run({ resource: 'message', operation: 'sendText', message: -0.5 })).body.text,
    '-0.5',
  );
});

// --- Send Text and Reply: nothing to say, or more than the gateway takes -------------

for (const operation of ['sendText', 'reply']) {
  const message = (value) => ({
    resource: 'message',
    operation,
    quotedMessageId: 'q1',
    message: value,
  });
  for (const value of ['', '   ', '\n\t', null, undefined]) {
    test(`${operation} refuses a message of ${JSON.stringify(value)}`, async () => {
      await refuses(message(value), /Message cannot be empty/);
    });
  }
  test(`${operation} counts the 4096 cap as the gateway does`, async () => {
    assert.equal((await run(message('a'.repeat(4096)))).body.text.length, 4096);
    assert.equal((await run(message('😀'.repeat(4096)))).body.text.length, 8192);
    assert.equal((await run(message('❤️'.repeat(4096)))).body.text.length, 8192);
    await refuses(message('a'.repeat(4097)), /Message cannot exceed 4096 characters/);
    await refuses(message('😀'.repeat(4097)), /Message cannot exceed 4096 characters/);
  });
  test(`${operation} keeps the whitespace around a message`, async () => {
    assert.equal((await run(message('  hi\n'))).body.text, '  hi\n');
  });
}

for (const [operation, fields] of [
  ['sendImage', { imageSource: 'url', imageUrl: 'https://example.test/a.png' }],
  ['sendVideo', { videoSource: 'url', videoUrl: 'https://example.test/a.mp4' }],
  ['sendDocument', { documentSource: 'url', documentUrl: 'https://example.test/a.pdf' }],
]) {
  test(`${operation} counts the 1024 caption cap`, async () => {
    const base = { resource: 'message', operation, ...fields };
    assert.equal((await run({ ...base, caption: 'a'.repeat(1024) })).body.caption.length, 1024);
    await refuses({ ...base, caption: 'a'.repeat(1025) }, /Caption cannot exceed 1024 characters/);
  });
}

test('a poll option longer than 100 characters is refused by name', async () => {
  assert.equal((await run(poll(['a'.repeat(100), 'b']))).body.options[0].length, 100);
  await refuses(poll(['a'.repeat(101), 'b']), /Each poll option cannot exceed 100 characters/);
});

test('Send Bulk names the field when Messages is blank or not JSON', async () => {
  for (const value of ['', '   ', '{not json']) {
    await refuses(
      { resource: 'message', operation: 'sendBulk', bulkMessages: value },
      /Messages must be valid JSON/,
    );
  }
  assert.throws(() => parseBulkMessages(''), /Messages must be valid JSON/);
});

test('Send Album names the field when Photos is blank or not JSON', async () => {
  for (const value of ['', '   ', '{not json']) {
    await refuses(
      { resource: 'message', operation: 'sendAlbum', albumItems: value },
      /Photos must be valid JSON/,
    );
  }
});

// --- Profile and group pictures must be images ---------------------------------------

const PICTURE = [
  ['profile', { resource: 'profile', operation: 'setPicture' }, 'profilePicture'],
  [
    'group',
    { resource: 'group', operation: 'setPicture', groupId: '120363021234567890@g.us' },
    'groupPicture',
  ],
];
for (const [label, base, prefix] of PICTURE) {
  test(`${label} picture refuses a binary item that is not an image`, async () => {
    const params = { ...base, [`${prefix}Source`]: 'binary', [`${prefix}BinaryProperty`]: 'data' };
    await refuses(
      params,
      /Picture must be an image, but its MIME type is "application\/pdf"/,
      {
        binary: { mimeType: 'application/pdf' },
      },
    );
    const ok = await run(params, { binary: { mimeType: 'image/png' } });
    assert.equal(ok.body.mimetype, 'image/png');
    for (const mimeType of ['', 'application/octet-stream']) {
      assert.equal((await run(params, { binary: { mimeType } })).body.mimetype, 'image/jpeg');
    }
  });
  test(`${label} picture checks the MIME type typed beside Base64 and leaves a URL alone`, async () => {
    const b64 = { ...base, [`${prefix}Source`]: 'base64', [`${prefix}Base64`]: 'SU1H' };
    await refuses({ ...b64, [`${prefix}MimeType`]: 'application/pdf' }, /Picture must be an image/);
    assert.equal(
      (await run({ ...b64, [`${prefix}MimeType`]: 'image/webp' })).body.mimetype,
      'image/webp',
    );
    const url = await run({
      ...base,
      [`${prefix}Source`]: 'url',
      [`${prefix}Url`]: 'https://example.test/a.jpg',
    });
    assert.deepEqual(url.body, { url: 'https://example.test/a.jpg' });
  });
}

// --- Path parameters ------------------------------------------------------------------

test('a path parameter that has no text form is refused by name, not sent as "[object Object]"', () => {
  assert.throws(() => sanitizePathParam({}, 'Session ID'), /Session ID must be text/);
  assert.throws(() => sanitizePathParam(new Map(), 'Webhook ID'), /Webhook ID must be text/);
  assert.throws(() => sanitizePathParam(NaN, 'Label ID'), /Label ID is not a valid number/);
  assert.throws(
    () => sanitizePathParam('half\uD800', 'Call ID'),
    /Call ID contains invalid characters/,
  );
});

test('a path parameter that reads as text is unchanged', () => {
  assert.equal(sanitizePathParam(12, 'Label ID'), '12');
  assert.equal(sanitizePathParam(['a'], 'Label ID'), 'a');
  assert.equal(sanitizePathParam(' abc-123 ', 'Session ID'), 'abc-123');
  assert.equal(sanitizePathParam('a b', 'Session ID'), 'a%20b');
  assert.throws(() => sanitizePathParam('a/b', 'Session ID'), /invalid characters/);
});

// --- Webhook secret length is counted as the gateway counts it ------------------------

test('the secret floor counts a surrogate pair once and the ceiling counts code points', () => {
  const emoji = (n) => '😀'.repeat(n);
  assert.match(webhookSecretProblem(emoji(8)), /at least 16 characters/);
  assert.equal(webhookSecretProblem(emoji(16)), null);
  assert.equal(webhookSecretProblem(emoji(128)), null);
  assert.equal(webhookSecretProblem(emoji(255)), null);
  assert.match(webhookSecretProblem(emoji(256)), /cannot exceed 255 characters/);
  // A presentation selector is a code point of its own for the ceiling.
  assert.equal(webhookSecretProblem('❤️'.repeat(127)), null);
  assert.match(webhookSecretProblem('❤️'.repeat(128)), /cannot exceed 255 characters/);
  assert.match(webhookSecretProblem('a'.repeat(15)), /at least 16/);
  assert.equal(webhookSecretProblem('a'.repeat(16)), null);
  assert.equal(webhookSecretProblem('a'.repeat(255)), null);
  assert.match(webhookSecretProblem('a'.repeat(256)), /cannot exceed 255/);
  assert.equal(webhookSecretProblem(''), null);
});

const webhookCreate = (extra) => ({
  resource: 'webhook',
  operation: 'create',
  events: ['message.received'],
  webhookUrl: 'https://n8n.example/hook',
  ...extra,
});

test('Webhook Create reads the URL and the events as Update does', async () => {
  assert.equal(
    (await run(webhookCreate({ webhookUrl: ' https://n8n.example/hook\n' }))).body.url,
    'https://n8n.example/hook',
  );
  assert.deepEqual(
    (await run(webhookCreate({ events: 'message.received, message.sent' }))).body.events,
    ['message.received', 'message.sent'],
  );
  assert.deepEqual((await run(webhookCreate({ events: '["message.received"]' }))).body.events, [
    'message.received',
  ]);
  assert.deepEqual((await run(webhookCreate({ events: '*' }))).body.events, ['*']);
  assert.deepEqual((await run(webhookCreate({ events: ['a', 'b'] }))).body.events, ['a', 'b']);
  await refuses(webhookCreate({ events: [] }), /At least one event must be selected/);
  for (const events of ['', ' ', 0, false, null, undefined]) {
    await refuses(webhookCreate({ events }), /At least one event must be selected/);
  }
  for (const webhookUrl of ['', '  ', null, undefined]) {
    await refuses(webhookCreate({ webhookUrl }), /URL cannot be empty/);
  }
});

test('Webhook Update reads a text list of events as a list', async () => {
  const update = (updateFields) => ({
    resource: 'webhook',
    operation: 'update',
    webhookId: 'w1',
    updateFields,
  });
  assert.deepEqual((await run(update({ events: 'message.received,message.sent' }))).body.events, [
    'message.received',
    'message.sent',
  ]);
  await refuses(update({ events: '' }), /At least one event must be selected/);
});

test('Webhook Update applies a secret that is a number instead of skipping it', async () => {
  const update = (updateFields) => ({
    resource: 'webhook',
    operation: 'update',
    webhookId: 'w1',
    updateFields,
  });
  const sent = await run(update({ secret: 1234567890123456, active: true }));
  assert.deepEqual(sent.body, { active: true, secret: '1234567890123456' });
  await refuses(update({ secret: 12345 }), /at least 16 characters/);
});

test('a webhook secret is never trimmed, on Create or Update', async () => {
  const secret = '  a-secret-with-spaces  ';
  assert.equal((await run(webhookCreate({ webhookSecret: secret }))).body.secret, secret);
  const update = await run({
    resource: 'webhook',
    operation: 'update',
    webhookId: 'w1',
    updateFields: { secret },
  });
  assert.equal(update.body.secret, secret);
});

test('Webhook Create and Update reject non-string, whitespace-short, and NUL secrets consistently', async () => {
  const update = (secret) => ({
    resource: 'webhook',
    operation: 'update',
    webhookId: 'w1',
    updateFields: { secret },
  });
  for (const bad of [{}, ['1234567890123456'], true, new Date(), Object.create(null)]) {
    await refuses(webhookCreate({ webhookSecret: bad }), /Webhook secret must be a string/);
    await refuses(update(bad), /Webhook secret must be a string/);
  }
  await refuses(webhookCreate({ webhookSecret: '123456789012345\0' }), /null characters/);
  // A secret that was asked for and did not arrive must not register an unsigned webhook.
  for (const missing of [undefined, null]) {
    await refuses(webhookCreate({ webhookSecret: missing }), /Webhook secret resolved to nothing/);
  }
  await refuses(webhookCreate({ webhookSecret: '' }), /Webhook secret resolved to nothing/, {
    nodeParameters: { webhookSecret: '={{ $json.a }}{{ $json.b }}' },
  });
  await refuses(update('123456789012345\0'), /null characters/);
  await refuses(update('   '), /at least 16 characters/);
  const spaces16 = ' '.repeat(16);
  assert.equal((await run(webhookCreate({ webhookSecret: spaces16 }))).body.secret, spaces16);
  assert.equal((await run(update(spaces16))).body.secret, spaces16);
  assert.equal(
    (await run(webhookCreate({ webhookSecret: 1234567890123456 }))).body.secret,
    '1234567890123456',
  );
});

test('Status Send Text omits blank font and refuses non-integer or invalid font values', async () => {
  const base = (statusFont) => ({
    resource: 'status',
    operation: 'sendText',
    statusText: 'Hello',
    statusFont,
  });
  for (const omitted of ['', '   ', null, undefined, -1, '-1']) {
    assert.equal('font' in (await run(base(omitted))).body, false);
  }
  assert.equal((await run(base(0))).body.font, 0);
  assert.equal((await run(base('6'))).body.font, 6);
  for (const bad of [false, true, [], {}, NaN, 1.5, -2, 'abc']) {
    await refuses(base(bad), /Font must be an integer font ID or -1 for default/);
  }
});

test('Query params drop whitespace-only defaults and reject NaN, Infinity, objects, and arrays', async () => {
  const chatList = await run({
    resource: 'chat',
    operation: 'list',
    chatListOptions: { limit: '   ', offset: '' },
  });
  assert.equal(chatList.qs, undefined);
  await refuses(
    { resource: 'chat', operation: 'list', chatListOptions: { limit: NaN } },
    /not a valid number/,
  );
  await refuses(
    { resource: 'chat', operation: 'list', chatListOptions: { limit: Infinity } },
    /not a valid number/,
  );

  const groupList = await run({
    resource: 'group',
    operation: 'list',
    groupListOptions: { limit: '   ', offset: null },
  });
  assert.equal(groupList.qs, undefined);
  await refuses(
    { resource: 'group', operation: 'list', groupListOptions: { search: '' } },
    /search has no value/,
  );
  for (const bad of [NaN, {}, ['a']]) {
    await refuses(
      { resource: 'group', operation: 'list', groupListOptions: { limit: bad } },
      /valid number|single value/,
    );
  }
});

test('Message Send Contact enforces non-empty and DTO max lengths on contactName and contactNumber', async () => {
  const base = {
    resource: 'message',
    operation: 'sendContact',
    chatId: '628123456789@c.us',
    contactName: 'Alice',
    contactNumber: '628123456789',
  };
  await refuses({ ...base, contactName: '   ' }, /Contact name cannot be empty/);
  await refuses({ ...base, contactName: 'a'.repeat(256) }, /Contact name cannot exceed 255/);
  await refuses({ ...base, contactNumber: '   ' }, /Contact number cannot be empty/);
  await refuses({ ...base, contactNumber: '1'.repeat(31) }, /Contact number cannot exceed 30/);
});

test('Session Update Config validates integer reconnect settings and bounds', async () => {
  const updateCfg = (sessionConfigFields) => ({
    resource: 'session',
    operation: 'updateConfig',
    sessionConfigFields,
  });
  for (const bad of [2.5, -0.5, NaN, 'abc']) {
    await refuses(updateCfg({ maxReconnectAttempts: bad }), /Max Reconnect Attempts/);
  }
  for (const bad of [999, 300001, 1500.5, '', NaN, 'abc']) {
    await refuses(updateCfg({ reconnectBaseDelay: bad }), /Reconnect Base Delay/);
  }
  assert.equal((await run(updateCfg({ reconnectBaseDelay: '1000' }))).body.reconnectBaseDelay, 1000);
});

test('Chat Mute and Call Create Link reject fractional epoch-ms timestamps', async () => {
  await refuses(
    {
      resource: 'chat',
      operation: 'mute',
      chatId: '628123456789@c.us',
      muteUntil: 1800000000000.5,
    },
    /Mute Until must be a whole epoch-millisecond timestamp/,
  );
  await refuses(
    {
      resource: 'call',
      operation: 'createLink',
      callLinkType: 'video',
      callLinkStartTime: 1800000000000.5,
    },
    /Start time must be a whole epoch-millisecond timestamp/,
  );
});

test('Webhook Redrive names display labels when an optional ID resolves blank', async () => {
  await refuses(
    {
      resource: 'webhook',
      operation: 'redriveDeliveryFailures',
      redriveOptions: { sessionId: '' },
    },
    /Session ID cannot be blank\. Remove the option to leave the selection unrestricted\./,
    { nodeParameters: { redriveOptions: { sessionId: '={{ $json.missing }}' } } },
  );
  await refuses(
    {
      resource: 'webhook',
      operation: 'redriveDeliveryFailures',
      redriveOptions: { webhookId: '' },
    },
    /Webhook ID cannot be blank\. Remove the option to leave the selection unrestricted\./,
    { nodeParameters: { redriveOptions: { webhookId: '={{ $json.missing }}' } } },
  );
});

// --- An expression that found nothing is not a field left empty on purpose ----------

const BLOCK = '={{ $json.a }}';
const TEMPLATE = '={{ $json.a }}{{ $json.b }}';
const RULE = {
  resource: 'automationRule',
  operation: 'create',
  ruleName: 'Away',
  ruleReplyText: 'Closed',
};
const RULE_BODY = { name: 'Away', replyText: 'Closed' };
const HOOK_BODY = { url: 'https://n8n.example/hook', events: ['message.received'] };

for (const [label, param, params, refusal, sentWithoutIt] of [
  [
    'Automation Rule Create conditions',
    'ruleConditions',
    RULE,
    /Conditions resolved to nothing\. To answer every regular chat, leave the field empty\./,
    RULE_BODY,
  ],
  [
    'Session Create config',
    'sessionConfig',
    { resource: 'session', operation: 'create', sessionName: 'shop' },
    /Session config resolved to nothing\. For a session without one, leave the field empty\./,
    { name: 'shop' },
  ],
  [
    'Session Create proxy',
    'proxyUrl',
    { resource: 'session', operation: 'create', sessionName: 'shop' },
    /Proxy URL resolved to nothing\. For a direct connection, leave the field empty\./,
    { name: 'shop' },
  ],
  [
    'Send Template variables',
    'templateVars',
    { resource: 'message', operation: 'sendTemplate', sendTemplateName: 'hello' },
    /Template variables resolved to nothing\. For a template without variables, leave the field empty\./,
    { chatId: '628123456789@c.us', templateName: 'hello' },
  ],
  [
    'Vote Poll options',
    'pollVoteOptions',
    { resource: 'message', operation: 'votePoll', messageId: 'm1' },
    /Selected Options resolved to nothing\. To clear the vote, leave the field empty\./,
    { chatId: '628123456789@c.us', pollMessageId: 'm1', options: [] },
  ],
]) {
  test(`${label}: an expression that found nothing is refused, an empty field is not`, async () => {
    await refuses({ ...params, [param]: undefined }, refusal, {
      nodeParameters: { [param]: BLOCK },
    });
    await refuses({ ...params, [param]: ' ' }, refusal, { nodeParameters: { [param]: TEMPLATE } });
    for (const nodeParameters of [{}, { [param]: BLOCK }]) {
      const { body } = await run({ ...params, [param]: '' }, { nodeParameters });
      assert.deepEqual(body, sentWithoutIt);
    }
    // A real null is an empty database column, except where it would answer everybody.
    const empty = { ...params, [param]: null };
    if (param === 'ruleConditions') {
      await refuses(empty, refusal);
    } else {
      assert.deepEqual((await run(empty)).body, sentWithoutIt);
    }
  });
}

test('React: an emoji expression that found nothing does not remove the reaction', async () => {
  const react = { resource: 'message', operation: 'react', messageId: 'm1' };
  const refusal = /Emoji resolved to nothing\. To remove the reaction, leave the field empty\./;
  await refuses({ ...react, emoji: undefined }, refusal);
  await refuses({ ...react, emoji: '' }, refusal, { nodeParameters: { emoji: TEMPLATE } });
  assert.equal((await run({ ...react, emoji: '' })).body.emoji, '');
});

test('Call Create Link: a start time expression that found nothing does not start the call now', async () => {
  const link = { resource: 'call', operation: 'createLink', callLinkType: 'video' };
  const refusal = /Start time resolved to nothing\. To start now, leave the field empty\./;
  await refuses({ ...link, callLinkStartTime: undefined }, refusal);
  await refuses({ ...link, callLinkStartTime: '' }, refusal, {
    nodeParameters: { callLinkStartTime: TEMPLATE },
  });
  for (const now of ['', null]) {
    const { body } = await run({ ...link, callLinkStartTime: now });
    assert.ok(Math.abs(Date.now() - body.startTime) < 5000);
  }
});

test('a blank idempotency key from a template is refused instead of sending without one', async () => {
  const send = { resource: 'message', operation: 'sendText', message: 'hi', idempotencyKey: '' };
  await refuses(
    send,
    /Idempotency Key resolved to nothing\. To send without one, leave the field empty\./,
    { nodeParameters: { idempotencyKey: TEMPLATE } },
  );
  assert.equal((await run(send)).headers?.['Idempotency-Key'], undefined);
});

for (const missing of [undefined, null]) {
  test(`Create refuses an added option whose value is ${missing}`, async () => {
    for (const [key, name] of [
      ['cooldownSeconds', 'Cooldown \\(Seconds\\)'],
      ['enabled', 'Enabled'],
    ]) {
      await refuses(
        { ...RULE, ruleFields: { [key]: missing } },
        new RegExp(`${name} has no value\\. Remove it from the fields to leave it unset\\.`),
      );
    }
    await refuses(
      webhookCreate({ webhookCreateFields: { retryCount: missing } }),
      /Retry Count has no value\. Remove it from the fields to leave it unset\./,
    );
  });
}

for (const [key, name] of [
  ['filters', 'Filters'],
  ['headers', 'Headers'],
]) {
  test(`Webhook Create refuses ${key} from an expression that found nothing`, async () => {
    await refuses(
      webhookCreate({ webhookCreateFields: { [key]: undefined } }),
      new RegExp(`${name} has no value\\. Remove it from the fields to leave it unset\\.`),
    );
    await refuses(
      webhookCreate({ webhookCreateFields: { [key]: ' ' } }),
      new RegExp(`${name} has no value\\.`),
      { nodeParameters: { webhookCreateFields: { [key]: TEMPLATE } } },
    );
    for (const none of [null, '', '  ']) {
      const { body } = await run(webhookCreate({ webhookCreateFields: { [key]: none } }));
      assert.deepEqual(body, HOOK_BODY);
    }
  });

  test(`Webhook Update refuses ${key} from a template that rendered blank beside another change`, async () => {
    await refuses(
      {
        resource: 'webhook',
        operation: 'update',
        webhookId: 'w1',
        updateFields: { active: true, [key]: ' ' },
      },
      new RegExp(`${name} \\(JSON\\) has no value\\. Remove it from the fields to leave it unchanged\\.`),
      { nodeParameters: { updateFields: { active: true, [key]: TEMPLATE } } },
    );
  });
}

test('Automation Rule Update refuses conditions from a template that rendered blank', async () => {
  await refuses(
    {
      resource: 'automationRule',
      operation: 'update',
      ruleId: 'r1',
      ruleUpdateFields: { enabled: true, conditions: ' ' },
    },
    /Conditions has no value\. Remove it from the fields to leave it unchanged\./,
    { nodeParameters: { ruleUpdateFields: { enabled: true, conditions: TEMPLATE } } },
  );
});

// --- {{name}} placeholders belong to the gateway, not to n8n's expression engine -----

for (const [label, params, stored] of [
  [
    'Template Create body',
    { resource: 'template', operation: 'create', templateName: 't', templateBody: 'Hi , order  sent' },
    { templateBody: '=Hi {{customer}}, order {{ order.id }} sent' },
  ],
  [
    'Template Create header',
    {
      resource: 'template',
      operation: 'create',
      templateName: 't',
      templateBody: 'Hi',
      templateHeader: 'Order ',
    },
    { templateBody: 'Hi', templateHeader: '=Order {{1}}' },
  ],
  [
    'Template Update footer',
    {
      resource: 'template',
      operation: 'update',
      templateId: 't1',
      templateUpdateFields: { footer: 'Bye ' },
    },
    { templateUpdateFields: { footer: '=Bye {{name}}' } },
  ],
  [
    'Send Bulk messages',
    {
      resource: 'message',
      operation: 'sendBulk',
      bulkMessages: '[{"chatId":"628123456789@c.us","type":"text","content":{"text":"Hi "}}]',
    },
    {
      bulkMessages:
        '=[{"chatId":"628123456789@c.us","type":"text","content":{"text":"Hi {{name}}"},"variables":{"name":"{{ $json.name }}"}}]',
    },
  ],
]) {
  test(`${label}: a placeholder inside an expression is refused before n8n's blank goes out`, async () => {
    await refuses(params, /is an expression, so n8n fills in \{\{.+\}\} itself and the placeholder is lost/, {
      nodeParameters: stored,
    });
    // The same request from a Fixed field, or from an expression that names n8n's own data.
    const own = JSON.parse(
      JSON.stringify(stored).replace(/\{\{(?!\s*\$)[^}]+\}\}/g, '{{ $json.name }}'),
    );
    for (const nodeParameters of [{}, own]) await run(params, { nodeParameters });
  });
}
