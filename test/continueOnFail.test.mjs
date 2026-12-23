import test from 'node:test';
import assert from 'node:assert/strict';

// Imports the compiled output, so run `npm run build` before this test.
import { createRequire } from 'node:module';
import * as nodeModule from '../dist/nodes/OpenWa/OpenWa.node.js';

const { NodeApiError } = createRequire(import.meta.url)('n8n-workflow');
const { OpenWa } = nodeModule;

// What a failed item looks like when the user keeps going past it, and which input item it
// is attributed to. The wording of a message is deliberately not asserted anywhere here:
// only the key set, the relation to the error the same failure throws, and the pairing.
// Why the key set matters: n8n sends an item to the error output only when its json holds
// nothing beyond error and message, and then merges the input item underneath, so a stray
// `message` or `item.error` key either loses that routing or overwrites the input's own
// columns. Regular output keeps { error, description }, the shape saved workflows read, and
// adds what the gateway puts beside its reason, such as code and retryAfterSeconds.

const params = {
  resource: 'message',
  operation: 'sendText',
  sessionId: 'abc-123',
  chatId: '1@c.us',
  message: 'hi',
};

const refusal = () =>
  Object.assign(new Error('Request failed with status code 409'), {
    response: { status: 409, data: { message: 'Session is not ready (status: disconnected)' } },
  });

function makeCtx({ items = 1, failOnCall = 0, continueOnFail = true, onError, perItem = {} } = {}) {
  const calls = [];
  return {
    calls,
    getTimezone: () => 'UTC',
    getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
    getNodeParameter: (name, i, fallback) => {
      if (name in perItem) return perItem[name][i];
      return name in params ? params[name] : fallback;
    },
    getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
    continueOnFail: () => continueOnFail,
    getNode: () => ({
      id: 'node-1',
      name: 'OpenWA',
      type: 'n8n-nodes-openwa.openWa',
      typeVersion: 2,
      position: [0, 0],
      parameters: {},
      onError,
    }),
    helpers: {
      httpRequestWithAuthentication: async (credName, options) => {
        calls.push({ credName, options });
        if (failOnCall === 0 || calls.length === failOnCall) throw refusal();
        return { id: `sent-${calls.length}` };
      },
    },
  };
}

const sorted = (object) => Object.keys(object).sort();

// The error the same failure throws when Continue On Fail is off.
async function thrownBy(options) {
  try {
    await new OpenWa().execute.call(makeCtx({ ...options, continueOnFail: false }));
  } catch (error) {
    return error;
  }
  throw new Error('expected the run to throw');
}

for (const onError of [undefined, 'continueRegularOutput']) {
  test(`regular output (onError ${onError}) keeps exactly { error, description }`, async () => {
    const [output] = await new OpenWa().execute.call(makeCtx({ onError }));
    const [item] = output;
    const thrown = await thrownBy({ onError });
    assert.deepEqual(sorted(item.json), ['description', 'error']);
    assert.equal(item.json.error, thrown.message);
    assert.equal(typeof item.json.description, 'string');
    assert.ok(item.json.description.length > 0);
    assert.equal(item.error, undefined, 'item.error would make n8n rewrite the json');
    assert.deepEqual(item.pairedItem, { item: 0 });
  });
}

test('error output keeps exactly { error } and folds the reason into it', async () => {
  const [output] = await new OpenWa().execute.call(makeCtx({ onError: 'continueErrorOutput' }));
  const [item] = output;
  const thrown = await thrownBy({ onError: 'continueErrorOutput' });
  assert.deepEqual(sorted(item.json), ['error']);
  assert.ok(item.json.error.startsWith(thrown.message), 'the headline leads the reason');
  assert.ok(item.json.error.length > thrown.message.length, 'the reason follows it');
  assert.equal(item.error, undefined);
});

for (const onError of [undefined, 'continueRegularOutput', 'continueErrorOutput']) {
  test(`a failure with no reason from the server carries only { error } (onError ${onError})`, async () => {
    // The node's own validation: nothing was sent, so there is no description to add.
    const ctx = makeCtx({ onError, perItem: { sessionId: ['  '] } });
    const [output] = await new OpenWa().execute.call(ctx);
    assert.equal(ctx.calls.length, 0);
    assert.deepEqual(sorted(output[0].json), ['error']);
    assert.equal(typeof output[0].json.error, 'string');
  });
}

for (const onError of [undefined, 'continueRegularOutput', 'continueErrorOutput']) {
  test(`a request failing on the second of three items is attributed to it (onError ${onError})`, async () => {
    const ctx = makeCtx({ items: 3, failOnCall: 2, onError });
    const [output] = await new OpenWa().execute.call(ctx);
    assert.equal(output.length, 3);
    assert.deepEqual(
      output.map((item) => item.pairedItem),
      [{ item: 0 }, { item: 1 }, { item: 2 }],
    );
    assert.deepEqual(
      output.map((item) => 'error' in item.json),
      [false, true, false],
    );
    assert.equal(ctx.calls.length, 3, 'the items after the failure still run');
  });
}

test('a validation failure on the last of three items is attributed to it', async () => {
  const ctx = makeCtx({ items: 3, perItem: { sessionId: ['abc-123', 'abc-123', '  '] } });
  ctx.helpers.httpRequestWithAuthentication = async (_cred, options) => {
    ctx.calls.push(options);
    return { id: 'sent' };
  };
  const [output] = await new OpenWa().execute.call(ctx);
  assert.deepEqual(
    output.map((item) => item.pairedItem),
    [{ item: 0 }, { item: 1 }, { item: 2 }],
  );
  assert.deepEqual(
    output.map((item) => 'error' in item.json),
    [false, false, true],
  );
  assert.equal(ctx.calls.length, 2);
});

for (const [label, itemParams, serverError] of [
  [
    'session/start 409 SESSION_CREDENTIALS_ON_OTHER_NODE',
    { resource: 'session', operation: 'start', sessionId: 'abc-123' },
    {
      status: 409,
      data: {
        statusCode: 409,
        error: 'Conflict',
        code: 'SESSION_CREDENTIALS_ON_OTHER_NODE',
        pairedNodeId: 'pod-0',
        message:
          "Session abc-123 has stored credentials on node 'pod-0' and are not available on this node; route the request to that node or pass relink=true to pair fresh on this node",
      },
    },
  ],
  [
    'session/start 409 SESSION_CREDENTIALS_SUPERSEDED',
    { resource: 'session', operation: 'start', sessionId: 'abc-123' },
    {
      status: 409,
      data: {
        statusCode: 409,
        error: 'Conflict',
        code: 'SESSION_CREDENTIALS_SUPERSEDED',
        pairedNodeId: 'pod-1',
        message:
          "Session abc-123: the credentials on this node differ from the set recorded at its last READY on node 'pod-1'; start it there",
      },
    },
  ],
  [
    'session/delete 503 paired node unreachable',
    { resource: 'session', operation: 'delete', sessionId: 'abc-123' },
    {
      status: 503,
      data: {
        statusCode: 503,
        error: 'Service Unavailable',
        message:
          "Session abc-123 has stored credentials on node 'pod-0', which could not be reached; delete it once that node is back or relink first",
      },
    },
  ],
  [
    'message/sendProduct 400 SSRF refusal',
    {
      resource: 'message',
      operation: 'sendProduct',
      sessionId: 'abc-123',
      chatId: '1@c.us',
      productId: 'prod-1',
    },
    {
      status: 400,
      data: {
        statusCode: 400,
        error: 'Bad Request',
        message: 'Destination address is not allowed',
      },
    },
  ],
  [
    'webhook/redriveDeliveryFailures 403 out-of-scope sessionId',
    {
      resource: 'webhook',
      operation: 'redriveDeliveryFailures',
      redriveOptions: { sessionId: 'other-session' },
    },
    {
      status: 403,
      data: {
        statusCode: 403,
        error: 'Forbidden',
        message: 'API key is not permitted to redrive deliveries for session "other-session"',
      },
    },
  ],
  [
    'webhook/redriveDeliveryFailures 503 redrive queue saturated',
    {
      resource: 'webhook',
      operation: 'redriveDeliveryFailures',
    },
    {
      status: 503,
      data: {
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'Webhook redrive queue is saturated; try again later',
      },
    },
  ],
  [
    'message/sendTemplate 403 templates:read capability blocked',
    {
      resource: 'message',
      operation: 'sendTemplate',
      sessionId: 'abc-123',
      chatId: '1@c.us',
      sendTemplateName: 'welcome',
    },
    {
      status: 403,
      data: {
        statusCode: 403,
        error: 'Forbidden',
        message: 'API key is blocked from this capability (templates:read)',
      },
    },
  ],
  [
    'message/sendText 503 live-owner peer verification failed',
    {
      resource: 'message',
      operation: 'sendText',
      sessionId: 'abc-123',
      chatId: '1@c.us',
      message: 'hello',
    },
    {
      status: 503,
      data: {
        statusCode: 503,
        error: 'Service Unavailable',
        message: "Session abc-123 is hosted on node 'pod-1', which could not be verified; nothing was done, retry",
      },
    },
  ],
]) {
  test(`${label} throws NodeApiError and surfaces explanation under continueOnFail`, async () => {
    const expectedMessage = serverError.data.message;
    const { statusCode: _status, error: _error, message: _message, ...added } = serverError.data;
    const makeServerCtx = ({ continueOnFail, onError } = {}) => ({
      getTimezone: () => 'UTC',
      getInputData: () => [{ json: {} }],
      getNodeParameter: (name, _i, fallback) =>
        name in itemParams ? itemParams[name] : fallback,
      getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
      continueOnFail: () => continueOnFail,
      getNode: () => ({
        id: 'node-1',
        name: 'OpenWA',
        type: 'n8n-nodes-openwa.openWa',
        typeVersion: 2,
        position: [0, 0],
        parameters: {},
        onError,
      }),
      helpers: {
        httpRequestWithAuthentication: async () => {
          throw Object.assign(new Error(`Request failed with status code ${serverError.status}`), {
            response: serverError,
          });
        },
      },
    });

    let thrown;
    try {
      await new OpenWa().execute.call(makeServerCtx({ continueOnFail: false }));
    } catch (error) {
      thrown = error;
    }
    assert.ok(thrown instanceof NodeApiError);
    assert.equal(thrown.description, expectedMessage);

    const [regular] = await new OpenWa().execute.call(
      makeServerCtx({ continueOnFail: true, onError: 'continueRegularOutput' }),
    );
    assert.deepEqual(regular[0].json, {
      ...added,
      error: thrown.message,
      description: expectedMessage,
    });

    const [errorOut] = await new OpenWa().execute.call(
      makeServerCtx({ continueOnFail: true, onError: 'continueErrorOutput' }),
    );
    assert.deepEqual(sorted(errorOut[0].json), ['error']);
    const listed = Object.entries(added).map(([key, value]) => `${key}: ${value}`);
    assert.equal(
      errorOut[0].json.error,
      `${thrown.message}: ${expectedMessage}${listed.length ? ` (${listed.join(', ')})` : ''}`,
    );
  });
}

// What the gateway adds to its error body is what a workflow acts on: how long to wait, which photos went out.
const PACED = {
  statusCode: 429,
  error: 'Too Many Requests',
  message: 'Sends are paused during quiet hours (22:00-7:00 Asia/Jakarta)',
  code: 'SEND_PACING_LIMITED',
  reason: 'quiet_hours',
  retryAfterSeconds: 32400,
};
const HALF_ALBUM = {
  statusCode: 409,
  error: 'Conflict',
  message: 'The album failed at photo 2 of 3',
  code: 'ALBUM_PARTIALLY_SENT',
  albumId: 'A1',
  sent: [{ index: 0, messageId: 'M1' }],
};
for (const [label, body, added, asText] of [
  [
    'a paced send',
    PACED,
    { code: 'SEND_PACING_LIMITED', reason: 'quiet_hours', retryAfterSeconds: 32400 },
    '(code: SEND_PACING_LIMITED, reason: quiet_hours, retryAfterSeconds: 32400)',
  ],
  [
    'an album sent in part',
    HALF_ALBUM,
    { code: 'ALBUM_PARTIALLY_SENT', albumId: 'A1', sent: [{ index: 0, messageId: 'M1' }] },
    '(code: ALBUM_PARTIALLY_SENT, albumId: A1, sent: [{"index":0,"messageId":"M1"}])',
  ],
]) {
  for (const wrapped of [false, true]) {
    test(`${label} keeps what the gateway adds to its reason (${wrapped ? 'wrapped by n8n' : 'as thrown'})`, async () => {
      const failing = (onError) => {
        const ctx = makeCtx({ onError });
        ctx.helpers.httpRequestWithAuthentication = async () => {
          const error = Object.assign(new Error(`Request failed with status code ${body.statusCode}`), {
            response: { status: body.statusCode, data: { ...body } },
          });
          throw wrapped ? new NodeApiError(ctx.getNode(), error) : error;
        };
        return new OpenWa().execute.call(ctx);
      };
      const [[regular]] = await failing('continueRegularOutput');
      const { error, ...rest } = regular.json;
      assert.deepEqual(rest, { ...added, description: body.message });
      const [[errorOutput]] = await failing('continueErrorOutput');
      assert.deepEqual(errorOutput.json, { error: `${error}: ${body.message} ${asText}` });
    });
  }
}

test('a refusal that is not in the gateway shape adds nothing to the item', async () => {
  for (const data of [{ success: false, errors: [{ code: 1033 }] }, '<html>502</html>', [1, 2]]) {
    const ctx = makeCtx({ onError: 'continueRegularOutput' });
    ctx.helpers.httpRequestWithAuthentication = async () => {
      throw Object.assign(new Error('Request failed with status code 502'), { response: { status: 502, data } });
    };
    const [[item]] = await new OpenWa().execute.call(ctx);
    assert.ok(Object.keys(item.json).every((key) => ['error', 'description'].includes(key)), JSON.stringify(item.json));
  }
});
