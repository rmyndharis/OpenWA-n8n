import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';

// What the de-duplication ring stores for a key: a short fingerprint scoped by event name.
const fingerprint = (key, event = 'message.received') =>
  createHash('sha256').update(event ? `${event}\0${key}` : key).digest('base64url').slice(0, 16);

// Imports the compiled output, so run `npm run build` before this test.
import * as triggerModule from '../dist/nodes/OpenWaTrigger/OpenWaTrigger.node.js';

const { OpenWaTrigger } = triggerModule;

const SECRET = 's3cr3t';
const BODY = { event: 'message.received', deliveryId: 'd1', data: { id: 'm1' } };
const RAW = JSON.stringify(BODY);
const GOOD_SIG = 'sha256=' + createHmac('sha256', SECRET).update(RAW).digest('hex');

// A plain fake `this` for the delivery handler — no n8n mock framework.
// `staticData` is returned by reference so tests can inspect dedup state.
function makeCtx({
  secret = '',
  deduplicate = false,
  rawBody,
  body = BODY,
  signatureHeader,
  staticData = {},
  // 'missing' → no readRawBody; 'noop' → present but populates nothing;
  // 'populates' → sets req.rawBody like modern n8n does; 'throws' → rejects, as it
  // does once n8n has already consumed a multipart body.
  readRawBody = 'missing',
  // The Webhook Secret as the workflow stores it, when it is not what it resolves to.
  storedSecret,
  // n8n runs a production delivery in mode 'webhook' and a test one in 'manual'.
  mode = 'webhook',
  active = true,
} = {}) {
  const logs = [];
  const responseCalls = [];
  const params = { webhookSecret: secret, deduplicateDeliveries: deduplicate };
  const req = {
    body,
    rawBody,
    headers: signatureHeader ? { 'x-openwa-signature': signatureHeader } : {},
  };
  if (readRawBody === 'noop') {
    req.readRawBody = async () => {};
  } else if (readRawBody === 'populates') {
    req.readRawBody = async () => {
      req.rawBody = RAW;
    };
  } else if (readRawBody === 'throws') {
    req.readRawBody = async () => {
      throw new Error('Request body stream was aborted or is not readable');
    };
  }
  const res = {
    status: (code) => {
      responseCalls.push(['status', code]);
      return res;
    },
    send: (text) => {
      responseCalls.push(['send', text]);
      return res;
    },
  };
  const ctx = {
    getNode: () => ({ name: 'OpenWA Trigger', parameters: { webhookSecret: storedSecret ?? secret } }),
    getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
    getRequestObject: () => req,
    getResponseObject: () => res,
    getWorkflowStaticData: () => staticData,
    getMode: () => mode,
    getWorkflow: () => ({ id: 'w1', name: 'Auto-reply', active }),
    logger: {
      warn: (msg) => logs.push(['warn', msg]),
      debug: (msg) => logs.push(['debug', msg]),
    },
    helpers: {
      returnJsonArray: (data) => [{ json: data }],
    },
  };
  return { ctx, staticData, logs, responseCalls };
}

const deliver = (ctx) => new OpenWaTrigger().webhook.call(ctx);

// --- unsigned / signature handling ---
test('an unsigned configuration passes the payload through', async () => {
  const { ctx } = makeCtx();
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
});

// n8n before 1.122 keeps the route of a workflow whose webhook it could not remove, and runs it.
test('a delivery for a deactivated workflow is refused and starts no run', async () => {
  for (const signatureHeader of [undefined, GOOD_SIG]) {
    const secret = signatureHeader ? SECRET : '';
    const { ctx, responseCalls } = makeCtx({ active: false, secret, rawBody: RAW, signatureHeader });
    assert.deepEqual(await deliver(ctx), { noWebhookResponse: true });
    assert.deepEqual(responseCalls[0], ['status', 404]);
  }
});

test('a test delivery runs although the workflow is not active', async () => {
  const { ctx, responseCalls } = makeCtx({ active: false, mode: 'manual' });
  assert.deepEqual((await deliver(ctx)).workflowData[0][0].json, BODY);
  assert.deepEqual(responseCalls, []);
});

// What the field holds, and what n8n makes of it when a variable is misspelled or missing here.
const secretFrom = (options, resolved) => {
  const made = makeCtx(options);
  const read = made.ctx.getNodeParameter;
  made.ctx.getNodeParameter = (name, fallback) => (name === 'webhookSecret' ? resolved : read(name, fallback));
  return made;
};

for (const [label, storedSecret, resolved] of [
  ['a variable that does not exist', '={{ $env.HOOK_SECRET }}', undefined],
  ['null', '={{ $vars.secret ?? null }}', null],
  ['a template whose parts are all missing', '={{ $env.A }}{{ $env.B }}', ''],
  ['an object', '={{ $vars.secrets }}', { hook: SECRET }],
]) {
  test(`a Webhook Secret that resolves to ${label} refuses every delivery`, async () => {
    for (const signatureHeader of [undefined, GOOD_SIG]) {
      const { ctx, logs, responseCalls } = secretFrom({ storedSecret, rawBody: RAW, signatureHeader }, resolved);
      const result = await deliver(ctx);
      assert.equal(result.workflowData, undefined);
      assert.equal(result.noWebhookResponse, true);
      assert.deepEqual(responseCalls[0], ['status', 401]);
      assert.match(logs[0][1], /Webhook Secret expression/);
    }
  });
}

test('a Webhook Secret expression that yields an empty text is a deliberate "none"', async () => {
  const { ctx } = secretFrom({ storedSecret: '={{ $vars.secret }}' }, '');
  assert.deepEqual((await deliver(ctx)).workflowData[0][0].json, BODY);
});

test('a valid signature over the raw body passes the payload through', async () => {
  const { ctx } = makeCtx({ secret: SECRET, rawBody: RAW, signatureHeader: GOOD_SIG });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
});

test('a numeric secret expression registers and verifies deliveries using its digit string', async () => {
  const secret = 1234567890123456;
  const signatureHeader = 'sha256=' + createHmac('sha256', '1234567890123456').update(RAW).digest('hex');
  const { ctx, responseCalls } = makeCtx({ secret, rawBody: RAW, signatureHeader });
  const readParameter = ctx.getNodeParameter;
  ctx.getNodeParameter = (name, fallback) => {
    if (name === 'sessionId') return 'default';
    if (name === 'events') return ['message.received'];
    return readParameter(name, fallback);
  };
  ctx.getCredentials = async () => ({ serverUrl: 'http://localhost:2785' });
  ctx.getNodeWebhookUrl = () => 'https://n8n.example/webhook/test';
  let registeredSecret;
  ctx.helpers.httpRequestWithAuthentication = async (_credential, options) => {
    if (options.method === 'GET') return [];
    assert.equal(options.method, 'POST');
    registeredSecret = options.body.secret;
    return { id: 'w1' };
  };

  await new OpenWaTrigger().webhookMethods.default.create.call(ctx);
  assert.equal(String(registeredSecret), '1234567890123456');
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
  assert.deepEqual(responseCalls, []);
});

test('event responses preserve the signed payload and deduplicate a replay by its event key', async () => {
  const body = { event: 'event.response', idempotencyKey: 'event-rsvp-1', data: { eventMessageId: 'wa-event-1', chatId: '120363000000000000@g.us', responderId: '628123456789@s.whatsapp.net', fromMe: false, response: 'going', responseMessageId: 'wa-response-1', timestamp: 1790931600, extraGuestCount: 1 } };
  const rawBody = JSON.stringify(body);
  const signatureHeader = 'sha256=' + createHmac('sha256', SECRET).update(rawBody).digest('hex');
  const staticData = {};
  const options = { secret: SECRET, body, rawBody, signatureHeader, deduplicate: true, staticData };
  const result = await deliver(makeCtx(options).ctx);
  assert.deepEqual(result.workflowData[0][0].json, body);
  assert.equal((await deliver(makeCtx(options).ctx)).workflowData, undefined);
});

test('a failed signature rejects with 401 and does not run the workflow', async () => {
  const { ctx, responseCalls } = makeCtx({
    secret: SECRET,
    rawBody: RAW,
    signatureHeader: 'sha256=deadbeef',
  });
  const result = await deliver(ctx);
  assert.deepEqual(responseCalls, [['status', 401], ['send', 'Unauthorized']]);
  assert.equal(result.noWebhookResponse, true);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
});

test('a raw body populated by readRawBody() verifies normally', async () => {
  const { ctx } = makeCtx({
    secret: SECRET,
    rawBody: undefined,
    readRawBody: 'populates',
    signatureHeader: GOOD_SIG,
  });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
});

test('a signed config without any raw body rejects loudly (no silent re-serialization)', async () => {
  const { ctx, logs, responseCalls } = makeCtx({
    secret: SECRET,
    rawBody: undefined,
    readRawBody: 'missing',
    signatureHeader: GOOD_SIG,
  });
  const result = await deliver(ctx);
  assert.deepEqual(responseCalls, [['status', 401], ['send', 'Unauthorized']]);
  assert.equal(result.noWebhookResponse, true);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], 'warn');
  assert.match(logs[0][1], /raw request body/i);
});

test('a readRawBody that populates nothing still rejects loudly', async () => {
  const { ctx, responseCalls } = makeCtx({
    secret: SECRET,
    rawBody: undefined,
    readRawBody: 'noop',
    signatureHeader: GOOD_SIG,
  });
  const result = await deliver(ctx);
  assert.deepEqual(responseCalls, [['status', 401], ['send', 'Unauthorized']]);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
});

test('a raw body that cannot be read rejects with 401 instead of throwing into an error execution', async () => {
  const staticData = { recentDeliveryIds: ['kept'] };
  const { ctx, responseCalls } = makeCtx({
    secret: SECRET,
    deduplicate: true,
    rawBody: undefined,
    readRawBody: 'throws',
    staticData,
  });
  // A throw here would reach n8n as a failed webhook: a 500 plus an error execution
  // that anyone who knows the URL could repeat with an unsigned multipart POST.
  const result = await deliver(ctx);
  assert.deepEqual(responseCalls, [['status', 401], ['send', 'Unauthorized']]);
  assert.equal(result.noWebhookResponse, true);
  assert.equal(result.workflowData, undefined);
  assert.deepEqual(staticData, { recentDeliveryIds: ['kept'] });
});

test('a delivery refused for a bad signature does not touch the dedup record', async () => {
  const staticData = { recentDeliveryIds: ['kept'] };
  const { ctx } = makeCtx({
    secret: SECRET,
    deduplicate: true,
    rawBody: RAW,
    signatureHeader: 'sha256=deadbeef',
    staticData,
  });
  const result = await deliver(ctx);
  assert.equal(result.workflowData, undefined);
  assert.deepEqual(staticData, { recentDeliveryIds: ['kept'] });
});

// --- de-duplication ---
test('dedup disabled: a repeated deliveryId runs the workflow again', async () => {
  const staticData = { recentDeliveryIds: ['d1'] };
  const { ctx } = makeCtx({ staticData });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
});

test("dedup from an expression that says 'false' is off, as n8n variables are always text", async () => {
  const staticData = { recentDeliveryIds: ['d1'] };
  const { ctx } = makeCtx({ staticData, deduplicate: 'false' });
  assert.deepEqual((await deliver(ctx)).workflowData[0][0].json, BODY);
  const { ctx: on } = makeCtx({ staticData, deduplicate: 'true' });
  assert.equal((await deliver(on)).workflowData, undefined);
});

test('dedup enabled: the first delivery runs and is recorded', async () => {
  const { ctx, staticData } = makeCtx({ deduplicate: true });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, BODY);
  assert.deepEqual(staticData.recentDeliveryIds, [fingerprint('d1')]);
});

test('dedup enabled: a key recorded by this node is recognised on the next delivery', async () => {
  const staticData = {};
  await deliver(makeCtx({ deduplicate: true, staticData }).ctx);
  const result = await deliver(makeCtx({ deduplicate: true, staticData }).ctx);
  assert.equal(result.workflowData, undefined);
});

test('dedup enabled: a full ring stays small, since n8n rewrites it on every delivery', async () => {
  // Idempotency keys run to 100-150 characters, and a ring of 500 of them was about
  // 68 KB of static data written back after each delivery.
  const staticData = {};
  for (let n = 0; n < 500; n++) {
    const body = { event: 'message.received', idempotencyKey: `${'k'.repeat(120)}-${n}`, data: {} };
    await deliver(makeCtx({ deduplicate: true, staticData, body }).ctx);
  }
  assert.equal(staticData.recentDeliveryIds.length, 500);
  assert.ok(JSON.stringify(staticData).length < 12_000);
});

test('dedup enabled: a repeated deliveryId is dropped without running or 401', async () => {
  const staticData = { recentDeliveryIds: ['d1'] };
  const { ctx, responseCalls } = makeCtx({ deduplicate: true, staticData });
  const result = await deliver(ctx);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
  assert.deepEqual(responseCalls, []);
  assert.deepEqual(staticData.recentDeliveryIds, ['d1']);
});

test('dedup enabled: a delivery without a deliveryId always passes', async () => {
  const staticData = { recentDeliveryIds: ['d1'] };
  const { ctx } = makeCtx({ deduplicate: true, staticData, body: { event: 'session.status' } });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, { event: 'session.status' });
});

test('dedup enabled: the idempotencyKey is what gets recorded, not the deliveryId', async () => {
  const body = { event: 'message.received', idempotencyKey: 'evt-7', deliveryId: 'd1', data: {} };
  const { ctx, staticData } = makeCtx({ deduplicate: true, body });
  await deliver(ctx);
  assert.deepEqual(staticData.recentDeliveryIds, [fingerprint('evt-7')]);
});

test('dedup enabled: a crash replay (same idempotencyKey, NEW deliveryId) is dropped', async () => {
  // The gateway re-mints deliveryId on every replay because it identifies the
  // attempt; only idempotencyKey identifies the event. Keying on deliveryId let
  // this exact delivery run the workflow a second time.
  const staticData = { recentDeliveryIds: ['evt-7'] };
  const body = { event: 'message.received', idempotencyKey: 'evt-7', deliveryId: 'd-REPLAY', data: {} };
  const { ctx, responseCalls } = makeCtx({ deduplicate: true, staticData, body });
  const result = await deliver(ctx);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
  assert.deepEqual(responseCalls, []);
});

test('dedup enabled: a different event with its own idempotencyKey still runs', async () => {
  const staticData = { recentDeliveryIds: ['evt-7'] };
  const body = { event: 'message.received', idempotencyKey: 'evt-8', deliveryId: 'd2', data: {} };
  const { ctx } = makeCtx({ deduplicate: true, staticData, body });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, body);
  // 'evt-7' is a key stored whole by an earlier release, which must still match.
  assert.deepEqual(staticData.recentDeliveryIds, ['evt-7', fingerprint('evt-8')]);
});

test('dedup enabled: falls back to deliveryId when the envelope carries no idempotencyKey', async () => {
  const staticData = { recentDeliveryIds: ['d1'] };
  const { ctx } = makeCtx({ deduplicate: true, staticData });
  const result = await deliver(ctx);
  // Absent, not empty: n8n skips the run only when workflowData is undefined, so
  // an empty item set would still register an execution for a refused delivery.
  assert.equal(result.workflowData, undefined);
});

test('dedup enabled: a Webhook Test is never de-duplicated', async () => {
  // The test event's idempotency key is derived from the webhook id alone, so every
  // test of the same webhook carries the same key. De-duplicating it would drop
  // every test after the first, which is exactly the probe people use to check a
  // trigger works.
  const body = { event: 'test', idempotencyKey: 'evt_test_abc123', deliveryId: 'd9', data: {} };
  const staticData = { recentDeliveryIds: ['evt_test_abc123'] };
  const { ctx } = makeCtx({ deduplicate: true, staticData, body });
  const result = await deliver(ctx);
  assert.deepEqual(result.workflowData[0][0].json, body);
});

test('dedup enabled: a repeated Webhook Test runs every time', async () => {
  const body = { event: 'test', idempotencyKey: 'evt_test_abc123', deliveryId: 'd9', data: {} };
  const staticData = {};
  for (let i = 0; i < 3; i++) {
    const { ctx } = makeCtx({ deduplicate: true, staticData, body });
    const result = await deliver(ctx);
    assert.equal(result.workflowData[0].length, 1, `test delivery ${i + 1} was dropped`);
  }
});

test('dedup state is bounded to the 500 most recent ids', async () => {
  const staticData = {
    recentDeliveryIds: Array.from({ length: 500 }, (_, i) => `old-${i}`),
  };
  const { ctx } = makeCtx({ deduplicate: true, staticData });
  await deliver(ctx);
  assert.equal(staticData.recentDeliveryIds.length, 500);
  assert.ok(staticData.recentDeliveryIds.includes(fingerprint('d1')));
  assert.ok(!staticData.recentDeliveryIds.includes('old-0'));
});

test('dedup enabled: distinct events sharing an idempotencyKey both run once, and replays of either drop', async () => {
  const staticData = {};
  const sent = { event: 'message.sent', idempotencyKey: 'self-msg-1', deliveryId: 'd1', data: { id: 'm1' } };
  const received = {
    event: 'message.received',
    idempotencyKey: 'self-msg-1',
    deliveryId: 'd2',
    data: { id: 'm1' },
  };
  const firstSent = await deliver(makeCtx({ deduplicate: true, staticData, body: sent }).ctx);
  assert.deepEqual(firstSent.workflowData[0][0].json, sent);
  const firstReceived = await deliver(makeCtx({ deduplicate: true, staticData, body: received }).ctx);
  assert.deepEqual(firstReceived.workflowData[0][0].json, received);
  const replaySent = await deliver(
    makeCtx({ deduplicate: true, staticData, body: { ...sent, deliveryId: 'd3' } }).ctx,
  );
  assert.equal(replaySent.workflowData, undefined);
  const replayReceived = await deliver(
    makeCtx({ deduplicate: true, staticData, body: { ...received, deliveryId: 'd4' } }).ctx,
  );
  assert.equal(replayReceived.workflowData, undefined);
});

test('array JSON bodies are refused without firing the workflow', async () => {
  for (const body of [[], [{ event: 'message.received' }]]) {
    const { ctx } = makeCtx({ body });
    const result = await deliver(ctx);
    assert.equal(result.workflowData, undefined);
  }
});
