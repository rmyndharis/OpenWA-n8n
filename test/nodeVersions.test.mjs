import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';

// Imports the compiled output, so run `npm run build` before this test.
import { OpenWa } from '../dist/nodes/OpenWa/OpenWa.node.js';
import { OpenWaTrigger } from '../dist/nodes/OpenWaTrigger/OpenWaTrigger.node.js';

// n8n-workflow ships a broken ESM build, so the CJS entry is the only one that loads here.
const { NodeHelpers } = createRequire(import.meta.url)('n8n-workflow');

/**
 * Node versions 1 and 2 show the optional fields at the top level. Version 3 keeps them
 * in collections and asks for a clearing with a switch of its own. A node saved in a
 * workflow keeps its version, so all three layouts stay live.
 *
 * Every case goes through n8n's own parameter resolver first, as a real run does: it
 * fills in the defaults and DROPS whatever the description does not declare for the
 * node's version. A handler-only test would pass with a declaration missing, while the
 * saved value was already gone before the handler ran.
 */
// An empty Start Time means now, so a fixed clock keeps two runs of the same parameters equal.
Date.now = () => Date.UTC(2026, 11, 25);

const action = new OpenWa().description;
const trigger = new OpenWaTrigger().description;

function resolve(description, stored, typeVersion) {
  const node = { name: 'Node', typeVersion, position: [0, 0], parameters: stored };
  return (
    NodeHelpers.getNodeParameters(description.properties, stored, true, false, node, description) ??
    {}
  );
}

/** The parameters n8n reports as missing: it does not run, and n8n 2 does not publish, a node that has one. */
function issues(description, stored, typeVersion) {
  const node = {
    name: 'Node',
    typeVersion,
    position: [0, 0],
    parameters: resolve(description, stored, typeVersion),
  };
  const found = NodeHelpers.getNodeParametersIssues(description.properties, node, description);
  return Object.keys(found?.parameters ?? {});
}

/** What a run came to: the request it sent, or the reason it sent none. */
const outcome = (run) =>
  run.then(
    (sent) => ({ sent }),
    (error) => ({ refused: error.message }),
  );

/**
 * Runs the action node on stored parameters and returns the one request it sent.
 * `evaluated` stands in for what n8n makes of an expression at run time.
 */
async function request(stored, typeVersion, evaluated = {}) {
  const params = { ...resolve(action, stored, typeVersion), ...evaluated };
  const calls = [];
  const ctx = {
    getTimezone: () => 'UTC',
    getInputData: () => [{ json: {} }],
    getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
    getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
    continueOnFail: () => false,
    getNode: () => ({
      id: 'n1',
      name: 'OpenWA',
      type: 'n8n-nodes-openwa.openWa',
      typeVersion,
      position: [0, 0],
      parameters: stored,
    }),
    helpers: {
      httpRequestWithAuthentication: async (_credential, options) => {
        calls.push(options);
        return {};
      },
    },
  };
  await new OpenWa().execute.call(ctx);
  assert.equal(calls.length, 1, 'expected exactly one outgoing request');
  return calls[0];
}

const S = { sessionId: 'abc-123' };
const CHAT = { ...S, chatId: '1@c.us' };
const JID = '628123456789@c.us';
const CONDITIONS = '{"conditions":[{"field":"isGroup","operator":"is","value":false}]}';

// [label, the operation's own parameters, the optional fields as versions 1 and 2 store
// them, and where version 3 stores them when that is not Additional Fields]
const OPTIONAL = [
  [
    'session proxy',
    { resource: 'session', operation: 'create', sessionName: 's1' },
    { proxyUrl: 'http://proxy.example:8080' },
  ],
  [
    'text key, quote and mentions',
    { resource: 'message', operation: 'sendText', ...CHAT, message: 'hi' },
    { idempotencyKey: 'key-1', sendQuotedMessageId: 'true_1@c.us_AAA', mentions: JID },
  ],
  [
    'image caption',
    {
      resource: 'message',
      operation: 'sendImage',
      ...CHAT,
      imageSource: 'url',
      imageUrl: 'https://x/a.jpg',
    },
    { caption: 'A caption' },
  ],
  [
    'document file name',
    {
      resource: 'message',
      operation: 'sendDocument',
      ...CHAT,
      documentSource: 'url',
      documentUrl: 'https://x/a.pdf',
    },
    { filename: 'invoice.pdf', caption: 'An invoice' },
  ],
  [
    'location name and address',
    { resource: 'message', operation: 'sendLocation', ...CHAT, latitude: 1.5, longitude: 103.9 },
    { locationName: 'HQ', locationAddress: 'Jl. Sudirman No. 1' },
  ],
  [
    'button text',
    { resource: 'message', operation: 'clickButton', ...CHAT, messageId: 'm1', buttonId: 'b1' },
    { buttonText: 'Yes' },
  ],
  [
    'product message',
    { resource: 'message', operation: 'sendProduct', ...CHAT, productId: 'p1' },
    { productBody: 'Have a look' },
  ],
  [
    'batch id',
    {
      resource: 'message',
      operation: 'sendBulk',
      ...S,
      bulkMessages: '[{"chatId":"1@c.us","text":"hi"}]',
    },
    { batchId: 'batch-1' },
  ],
  [
    'reply mentions',
    { resource: 'message', operation: 'reply', ...CHAT, quotedMessageId: 'q1', message: 'hi' },
    { mentions: JID, idempotencyKey: 'key-2' },
  ],
  [
    'edit mentions',
    { resource: 'message', operation: 'edit', ...CHAT, messageId: 'm1', message: 'new text' },
    { mentions: JID },
  ],
  [
    'contact last name',
    { resource: 'contact', operation: 'save', ...S, contactId: '1@c.us', contactFirstName: 'Ada' },
    { contactLastName: 'Lovelace' },
  ],
  [
    'group key',
    {
      resource: 'group',
      operation: 'create',
      ...S,
      groupName: 'Launch Team',
      groupParticipants: JID,
    },
    { idempotencyKey: 'key-3' },
  ],
  [
    'webhook secret',
    {
      resource: 'webhook',
      operation: 'create',
      ...S,
      webhookUrl: 'https://n8n.example/hook',
      events: ['message.received'],
    },
    { webhookSecret: 'a-secret-of-20-chars' },
    { webhookCreateFields: { secret: 'a-secret-of-20-chars' } },
  ],
  ['read ids', { resource: 'chat', operation: 'markRead', ...CHAT }, { readMessageIds: 'A1, B2' }],
  [
    'status text styling',
    { resource: 'status', operation: 'sendText', ...S, statusText: 'Hello' },
    { statusBackgroundColor: '#112233', statusRecipients: JID, idempotencyKey: 'key-4' },
  ],
  [
    'status caption',
    {
      resource: 'status',
      operation: 'sendImage',
      ...S,
      statusImageSource: 'url',
      statusImageUrl: 'https://x/a.jpg',
    },
    { statusCaption: 'A caption' },
  ],
  [
    'template header and footer',
    {
      resource: 'template',
      operation: 'create',
      ...S,
      templateName: 'greeting',
      templateBody: 'Hi',
    },
    { templateHeader: 'Hello', templateFooter: 'Bye' },
  ],
  [
    'channel description',
    { resource: 'channel', operation: 'create', ...S, channelName: 'Updates' },
    { channelDescription: 'What is new' },
  ],
  [
    'rule conditions',
    {
      resource: 'automationRule',
      operation: 'create',
      ...S,
      ruleName: 'greeting',
      ruleReplyText: 'Hi',
    },
    { ruleConditions: CONDITIONS },
    { ruleFields: { conditions: CONDITIONS } },
  ],
  [
    'call link start',
    { resource: 'call', operation: 'createLink', ...S, callLinkType: 'video' },
    { callLinkStartTime: '2027-01-01T00:00:00Z' },
  ],
];

// What an expression can hand over in place of a value: nothing, a template whose fields are all
// missing, an empty column.
const UNRESOLVED = [
  ['={{ $json.missing }}', undefined],
  ['={{ $json.a }} {{ $json.b }}', ' '],
  ['={{ $json.column }}', null],
];
const refusedUnresolved = new Set();
// resource:field
const REFUSES_UNRESOLVED = [
  'automationRule:ruleConditions',
  'call:callLinkStartTime',
  'chat:readMessageIds',
  'group:idempotencyKey',
  'message:idempotencyKey',
  'session:proxyUrl',
  'status:idempotencyKey',
  'webhook:webhookSecret',
];

for (const [label, base, fields, grouped] of OPTIONAL) {
  test(`${label}: every node version sends the same request`, async () => {
    const bare = await request(base, 2);
    const version2 = await request({ ...base, ...fields }, 2);
    // The control: the fields change the request, so an equal one below means they arrived.
    assert.notDeepEqual(version2, bare);
    assert.deepEqual(await request({ ...base, ...fields }, 1), version2);
    assert.deepEqual(
      await request({ ...base, ...(grouped ?? { additionalFields: fields }) }, 3),
      version2,
    );
  });

  test(`${label}: version 3 does not read the top-level form`, async () => {
    assert.deepEqual(await request({ ...base, ...fields }, 3), await request(base, 3));
  });

  test(`${label}: an expression that finds nothing ends the same on every node version`, async () => {
    const [collection, values] = Object.entries(grouped ?? { additionalFields: fields })[0];
    const keys = Object.keys(values);
    for (const [index, name] of Object.keys(fields).entries()) {
      for (const [expression, found] of UNRESOLVED) {
        const version2 = await outcome(
          request({ ...base, ...fields, [name]: expression }, 2, { [name]: found }),
        );
        const version3 = await outcome(
          request({ ...base, [collection]: { ...values, [keys[index]]: expression } }, 3, {
            [collection]: { ...values, [keys[index]]: found },
          }),
        );
        assert.deepEqual(version3, version2, `${name} from ${expression}`);
        if (version2.refused) refusedUnresolved.add(`${base.resource}:${name}`);
      }
    }
  });
}

test('the fields that refuse an unresolved expression are the ones known to', () => {
  // The control of the cases above: an equal outcome proves nothing while nothing is refused.
  assert.deepEqual([...refusedUnresolved].sort(), REFUSES_UNRESOLVED);
});

// [label, the operation's own parameters, the field, a value for it, the version 3 switch]
const SUBJECTS = [
  [
    'reaction',
    { resource: 'message', operation: 'react', ...CHAT, messageId: 'm1' },
    'emoji',
    '👍',
    'reactionRemove',
  ],
  [
    'poll vote',
    { resource: 'message', operation: 'votePoll', ...CHAT, messageId: 'm1' },
    'pollVoteOptions',
    'Pizza, Sushi',
    'pollVoteClear',
  ],
  [
    'group description',
    { resource: 'group', operation: 'updateDescription', ...S, groupId: '1@g.us' },
    'groupDescription',
    'About us',
    'groupDescriptionClear',
  ],
  [
    'member label',
    { resource: 'group', operation: 'setMemberLabel', ...S, groupId: '1@g.us' },
    'groupMemberLabel',
    'Lead',
    'groupMemberLabelClear',
  ],
  [
    'approved requests',
    { resource: 'group', operation: 'approveMembershipRequests', ...S, groupId: '1@g.us' },
    'groupRequestParticipants',
    JID,
    'groupRequestAll',
  ],
  [
    'rejected requests',
    { resource: 'group', operation: 'rejectMembershipRequests', ...S, groupId: '1@g.us' },
    'groupRequestParticipants',
    JID,
    'groupRequestAll',
  ],
  [
    'mute',
    { resource: 'chat', operation: 'mute', ...CHAT },
    'muteUntil',
    '2027-01-01T00:00:00Z',
    'muteClear',
  ],
  [
    'about text',
    { resource: 'profile', operation: 'setStatus', ...S },
    'profileStatus',
    'Away',
    'profileStatusClear',
  ],
];

for (const [label, base, field, value, clearSwitch] of SUBJECTS) {
  test(`${label}: a value sends the same request on every node version`, async () => {
    const version2 = await request({ ...base, [field]: value }, 2);
    assert.deepEqual(await request({ ...base, [field]: value }, 1), version2);
    assert.deepEqual(await request({ ...base, [field]: value }, 3), version2);
  });

  test(`${label}: the version 3 switch sends what the empty field sends on versions 1 and 2`, async () => {
    const cleared = await request(base, 2);
    assert.notDeepEqual(cleared, await request({ ...base, [field]: value }, 2));
    assert.deepEqual(await request(base, 1), cleared);
    assert.deepEqual(await request({ ...base, [clearSwitch]: true }, 3), cleared);
    // A value left behind in the hidden field does not come back.
    assert.deepEqual(await request({ ...base, [field]: value, [clearSwitch]: true }, 3), cleared);
  });

  test(`${label}: version 3 refuses the empty field instead of reading it as the clearing`, async () => {
    await assert.rejects(request(base, 3), /has no value\. Give one, or turn on /);
    await assert.rejects(request({ ...base, [field]: '   ' }, 3), /has no value/);
  });

  test(`${label}: the version 3 switch takes true or false and refuses anything else`, async () => {
    const cleared = await request({ ...base, [clearSwitch]: true }, 3);
    const kept = await request({ ...base, [field]: value }, 3);
    assert.notDeepEqual(cleared, kept);
    // A switch set from an expression, with the field filled as n8n then asks.
    const answered = (answer) =>
      request({ ...base, [field]: value, [clearSwitch]: '={{ $json.flag }}' }, 3, {
        [clearSwitch]: answer,
      });
    assert.deepEqual(await answered(true), cleared);
    assert.deepEqual(await answered(' True '), cleared);
    assert.deepEqual(await answered(false), kept);
    assert.deepEqual(await answered('false'), kept);
    for (const answer of [undefined, null, '', 'yes', 'no', 1, 0]) {
      await assert.rejects(answered(answer), / must be true or false/);
    }
  });

  test(`${label}: n8n asks for the field on version 3 unless the switch is on`, () => {
    assert.ok(issues(action, base, 3).includes(field));
    assert.deepEqual(issues(action, { ...base, [field]: value }, 3), []);
    assert.deepEqual(issues(action, { ...base, [clearSwitch]: true }, 3), []);
    // Versions 1 and 2 take the empty field for the clearing, so they ask for nothing.
    assert.deepEqual(issues(action, base, 2), []);
    assert.deepEqual(issues(action, base, 1), []);
  });
}

test('version 3 refuses a vote or a requester list that names nothing', async () => {
  const vote = { resource: 'message', operation: 'votePoll', ...CHAT, messageId: 'm1' };
  await assert.rejects(request({ ...vote, pollVoteOptions: ' , ' }, 3), /names no option/);
  const approve = {
    resource: 'group',
    operation: 'approveMembershipRequests',
    ...S,
    groupId: '1@g.us',
  };
  await assert.rejects(request({ ...approve, groupRequestParticipants: ' , ' }, 3), /names nobody/);
});

test('the proxy of Update Proxy is read at the top level on every node version', async () => {
  const base = { resource: 'session', operation: 'updateProxy', ...S };
  const set = await request({ ...base, proxyUrl: 'socks5://127.0.0.1:1080' }, 2);
  assert.deepEqual(set.body, { proxyUrl: 'socks5://127.0.0.1:1080' });
  assert.deepEqual(await request({ ...base, proxyUrl: 'socks5://127.0.0.1:1080' }, 3), set);
  const cleared = await request({ ...base, proxyClear: true }, 2);
  assert.deepEqual(cleared.body, { proxyUrl: null });
  assert.deepEqual(await request({ ...base, proxyClear: true }, 3), cleared);
});

test('Clear Proxy set from an expression: version 3 takes true or false, version 2 only the boolean', async () => {
  const base = { resource: 'session', operation: 'updateProxy', ...S };
  const stored = { ...base, proxyUrl: 'socks5://127.0.0.1:1080', proxyClear: '={{ $json.c }}' };
  const answered = (answer, typeVersion) => request(stored, typeVersion, { proxyClear: answer });
  assert.deepEqual((await answered(true, 3)).body, { proxyUrl: null });
  assert.deepEqual((await answered('true', 3)).body, { proxyUrl: null });
  assert.deepEqual((await answered('false', 3)).body, { proxyUrl: 'socks5://127.0.0.1:1080' });
  for (const answer of [undefined, null, 'yes', 1]) {
    await assert.rejects(answered(answer, 3), /Clear Proxy must be true or false/);
  }
  // A saved version 2 node keeps what it did: anything but the boolean true sets the URL.
  assert.deepEqual((await answered(true, 2)).body, { proxyUrl: null });
  for (const answer of ['true', undefined, 'yes']) {
    assert.deepEqual((await answered(answer, 2)).body, { proxyUrl: 'socks5://127.0.0.1:1080' });
  }
});

test('n8n asks version 3 for a Proxy URL unless Clear Proxy is on', () => {
  const base = { resource: 'session', operation: 'updateProxy', ...S };
  assert.deepEqual(issues(action, base, 3), ['proxyUrl']);
  assert.deepEqual(issues(action, { ...base, proxyClear: '={{ $json.c }}' }, 3), ['proxyUrl']);
  assert.deepEqual(issues(action, { ...base, proxyClear: true }, 3), []);
  // Version 2 leaves the empty URL to the node, which refuses it at run time.
  assert.deepEqual(issues(action, base, 2), []);
  assert.deepEqual(issues(action, { ...base, proxyClear: '={{ $json.c }}' }, 2), []);
});

test('a webhook without an event is a missing parameter on every node version', () => {
  const base = {
    resource: 'webhook',
    operation: 'create',
    ...S,
    webhookUrl: 'https://n8n.example/hook',
  };
  for (const typeVersion of [1, 2, 3]) {
    assert.deepEqual(issues(action, { ...base, events: [] }, typeVersion), ['events']);
    assert.deepEqual(issues(action, { ...base, events: ['message.received'] }, typeVersion), []);
    // A node dropped on the canvas starts with one event.
    assert.deepEqual(issues(action, base, typeVersion), []);
  }
});

test('where an error names the way to clear a field, it is the way of that node version', async () => {
  const label = { resource: 'group', operation: 'setMemberLabel', ...S, groupId: '1@g.us' };
  const listed = (typeVersion) =>
    request({ ...label, groupMemberLabel: '={{ $json.labels }}' }, typeVersion, {
      groupMemberLabel: ['Lead'],
    });
  await assert.rejects(listed(2), /To clear the member label, leave the field empty\./);
  await assert.rejects(listed(3), /To clear the member label, turn on Clear Member Label\./);

  const template = { resource: 'message', operation: 'sendTemplate', ...CHAT, sendTemplateId: 't1' };
  const missing = (stored, typeVersion) =>
    request({ ...template, ...stored, templateVars: '={{ $json.vars }}' }, typeVersion, {
      templateVars: undefined,
    });
  await assert.rejects(missing({}, 2), /For a template without variables, leave the field empty\./);
  await assert.rejects(
    missing({ templateVarsMode: 'json' }, 3),
    /For a template without variables, set Specify Variables to Using Fields Below\./,
  );
});

test('a list arrives one item per row on version 3, as on version 2', async () => {
  const list = async (typeVersion) => {
    const ctx = {
      getTimezone: () => 'UTC',
      getInputData: () => [{ json: {} }],
      getNodeParameter: (name, _i, fallback) =>
        ({ resource: 'chat', operation: 'list', ...S })[name] ?? fallback,
      getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
      continueOnFail: () => false,
      getNode: () => ({ id: 'n1', name: 'OpenWA', typeVersion, position: [0, 0], parameters: {} }),
      helpers: {
        httpRequestWithAuthentication: async () => [{ id: 'a@c.us' }, { id: 'b@c.us' }],
      },
    };
    return (await new OpenWa().execute.call(ctx))[0].map((item) => item.json);
  };
  assert.deepEqual(await list(1), [[{ id: 'a@c.us' }, { id: 'b@c.us' }]]);
  assert.deepEqual(await list(2), [{ id: 'a@c.us' }, { id: 'b@c.us' }]);
  assert.deepEqual(await list(3), await list(2));
});

test('a version 3 document without a file name takes it from the URL', async () => {
  const base = {
    resource: 'message',
    operation: 'sendDocument',
    ...CHAT,
    documentSource: 'url',
    documentUrl: 'https://x/a.pdf',
  };
  // Versions 1 and 2 prefill document.pdf; clearing the field there is what version 3 starts from.
  assert.equal((await request(base, 2)).body.filename, 'document.pdf');
  assert.deepEqual(await request(base, 3), await request({ ...base, filename: '' }, 2));
});

const TEMPLATE = { resource: 'message', operation: 'sendTemplate', ...CHAT };

test('a template is named by ID or by name on every node version', async () => {
  const byId = await request({ ...TEMPLATE, sendTemplateId: 't1' }, 2);
  assert.equal(byId.body.templateId, 't1');
  assert.deepEqual(await request({ ...TEMPLATE, sendTemplateId: 't1' }, 1), byId);
  assert.deepEqual(await request({ ...TEMPLATE, sendTemplateId: 't1' }, 3), byId);

  const byName = await request({ ...TEMPLATE, sendTemplateName: 'hello' }, 2);
  assert.equal(byName.body.templateName, 'hello');
  assert.deepEqual(
    await request({ ...TEMPLATE, sendTemplateBy: 'name', sendTemplateName: 'hello' }, 3),
    byName,
  );
});

test('version 3 names a template one way and refuses the chosen one left empty', async () => {
  await assert.rejects(request(TEMPLATE, 3), /Template ID cannot be empty/);
  await assert.rejects(
    request({ ...TEMPLATE, sendTemplateBy: 'name' }, 3),
    /Template Name cannot be empty/,
  );
  // The name is not a fallback for an empty ID, as it is on versions 1 and 2.
  await assert.rejects(
    request({ ...TEMPLATE, sendTemplateName: 'hello' }, 3),
    /Template ID cannot be empty/,
  );
});

test('template variables arrive the same from JSON and from rows', async () => {
  const named = { ...TEMPLATE, sendTemplateId: 't1' };
  const fromJson = await request({ ...named, templateVars: '{"name":"Alice","city":"Batam"}' }, 2);
  assert.deepEqual(fromJson.body.vars, { name: 'Alice', city: 'Batam' });
  assert.deepEqual(
    await request({ ...named, templateVars: '{"name":"Alice","city":"Batam"}' }, 1),
    fromJson,
  );
  const rows = {
    variable: [
      { name: 'name', value: 'Alice' },
      { name: 'city', value: 'Batam' },
    ],
  };
  assert.deepEqual(await request({ ...named, templateVariables: rows }, 3), fromJson);
  assert.deepEqual(
    await request(
      { ...named, templateVarsMode: 'json', templateVars: '{"name":"Alice","city":"Batam"}' },
      3,
    ),
    fromJson,
  );
  // No rows is no variables, as the empty JSON field is on versions 1 and 2.
  assert.deepEqual(await request(named, 3), await request(named, 2));
});

test('version 3 refuses variable rows that cannot be sent as written', async () => {
  const named = { ...TEMPLATE, sendTemplateId: 't1' };
  const rows = (...variable) => ({ ...named, templateVariables: { variable } });
  await assert.rejects(request(rows({ name: ' ', value: 'x' }), 3), /Every variable needs a name/);
  await assert.rejects(
    request(rows({ name: 'a', value: '1' }, { name: 'a', value: '2' }), 3),
    /Variable a is given twice/,
  );
  // n8n stores no null in a row: one comes from an expression, as a missing value does.
  const fromExpression = (expression, value) =>
    request(rows({ name: 'a', value: expression }), 3, {
      templateVariables: { variable: [{ name: 'a', value }] },
    });
  await assert.rejects(fromExpression('={{ $json.column }}', null), /Variable a has no value/);
  await assert.rejects(
    fromExpression('={{ $json.missing }}', undefined),
    /Variable a resolved to nothing/,
  );
  await assert.rejects(
    fromExpression('={{ $json.a }} {{ $json.b }}', ' '),
    /Variable a resolved to nothing/,
  );
  // An empty value typed as such is a choice: the placeholder is replaced by nothing.
  assert.deepEqual((await request(rows({ name: 'a', value: '' }), 3)).body.vars, { a: '' });
  await assert.rejects(
    request({ ...named, templateVarsMode: 'json' }, 3),
    /Variables \(JSON\) is empty/,
  );
  // A value keeps its spaces and a number becomes its text: the server takes strings only.
  const sent = await request(rows({ name: 'a', value: ' x ' }, { name: 'n', value: 7 }), 3);
  assert.deepEqual(sent.body.vars, { a: ' x ', n: '7' });
});

test('a session config arrives the same from JSON and from the typed fields', async () => {
  const base = { resource: 'session', operation: 'create', sessionName: 's1' };
  const json =
    '{"autoRejectCalls":true,"maxReconnectAttempts":5,"reconnectBaseDelay":8000,"linkPreview":false}';
  const fromJson = await request({ ...base, sessionConfig: json }, 2);
  assert.deepEqual(fromJson.body.config, {
    autoRejectCalls: true,
    maxReconnectAttempts: 5,
    reconnectBaseDelay: 8000,
    linkPreview: false,
  });
  assert.deepEqual(await request({ ...base, sessionConfig: json }, 1), fromJson);
  const typed = {
    autoRejectCalls: true,
    maxReconnectAttempts: 5,
    reconnectBaseDelay: 8000,
    linkPreview: 'no',
  };
  assert.deepEqual(await request({ ...base, sessionConfigFields: typed }, 3), fromJson);
});

test('a version 3 session leaves out a config key set to its default', async () => {
  const base = { resource: 'session', operation: 'create', sessionName: 's1' };
  // On Update Config these two send null, which resets a stored value. A new session has none.
  const defaults = { maxReconnectAttempts: -1, linkPreview: 'default' };
  assert.deepEqual(
    await request({ ...base, sessionConfigFields: defaults }, 3),
    await request(base, 3),
  );
  const sent = await request(
    { ...base, sessionConfigFields: { ...defaults, autoRejectCalls: false } },
    3,
  );
  assert.deepEqual(sent.body.config, { autoRejectCalls: false });
  // The same collection still sends the null on Update Config.
  const update = await request(
    { resource: 'session', operation: 'updateConfig', ...S, sessionConfigFields: defaults },
    3,
  );
  assert.deepEqual(update.body, { maxReconnectAttempts: null, linkPreview: null });
});

// --- the trigger: version 1 holds Webhook Secret and Filters at the top level, version 2 under Options

const SECRET = 'a-secret-of-20-chars';
const FILTERS = '{"conditions":[{"field":"type","operator":"is","value":["text"]}]}';

/** Activates the trigger on stored parameters and returns the registration it posted. */
async function registration(stored, typeVersion) {
  const params = resolve(trigger, stored, typeVersion);
  const calls = [];
  const ctx = {
    getWorkflowStaticData: () => ({}),
    getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
    getNode: () => ({ id: 'n1', name: 'OpenWA Trigger', typeVersion, parameters: stored }),
    getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
    getNodeWebhookUrl: () => 'https://n8n.example/webhook/test',
    helpers: {
      httpRequestWithAuthentication: async (_credential, options) => {
        calls.push(options);
        return options.method === 'GET' ? [] : { id: 'w1' };
      },
    },
  };
  await new OpenWaTrigger().webhookMethods.default.create.call(ctx);
  const posted = calls.filter((call) => call.method === 'POST');
  assert.equal(posted.length, 1, 'expected exactly one registration');
  return posted[0];
}

test('the trigger registers the same webhook from either node version', async () => {
  const base = { sessionId: 'default', events: ['message.received'] };
  const bare = await registration(base, 1);
  const version1 = await registration({ ...base, webhookSecret: SECRET, filters: FILTERS }, 1);
  assert.notDeepEqual(version1, bare);
  assert.equal(version1.body.secret, SECRET);
  assert.deepEqual(version1.body.filters, JSON.parse(FILTERS));
  assert.deepEqual(
    await registration({ ...base, options: { webhookSecret: SECRET, filters: FILTERS } }, 2),
    version1,
  );
  assert.deepEqual(await registration(base, 2), bare);
  // Version 2 does not read the top-level form.
  assert.deepEqual(
    await registration({ ...base, webhookSecret: SECRET, filters: FILTERS }, 2),
    bare,
  );
});

/**
 * The trigger's lifecycle hooks on stored parameters, against a gateway that keeps what is
 * registered. `world` carries the node's saved data and that gateway from one call to the next.
 */
function lifecycle(stored, typeVersion, world = { data: {}, registered: new Map(), calls: [] }) {
  const params = resolve(trigger, stored, typeVersion);
  const ctx = {
    getWorkflowStaticData: () => world.data,
    getCredentials: async () => ({ serverUrl: 'http://localhost:2785' }),
    getNode: () => ({ id: 'n1', name: 'OpenWA Trigger', typeVersion, parameters: stored }),
    getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
    getNodeWebhookUrl: () => 'https://n8n.example/webhook/test',
    helpers: {
      httpRequestWithAuthentication: async (_credential, options) => {
        world.calls.push(options.method);
        const id = options.url.split('/webhooks/')[1];
        if (options.method === 'POST') {
          world.registered.set('w1', { id: 'w1', active: true, ...options.body });
          return world.registered.get('w1');
        }
        if (options.method === 'DELETE') return world.registered.delete(id);
        return id ? world.registered.get(id) : [...world.registered.values()];
      },
    },
  };
  const hooks = new OpenWaTrigger().webhookMethods.default;
  return { world, create: () => hooks.create.call(ctx), exists: () => hooks.checkExists.call(ctx) };
}

for (const [typeVersion, layout] of [
  [1, (secret, filters) => ({ webhookSecret: secret, filters })],
  [2, (secret, filters) => ({ options: { webhookSecret: secret, filters } })],
]) {
  test(`trigger version ${typeVersion} keeps its registration until its secret or filters change`, async () => {
    const base = { sessionId: 'default', events: ['message.received'] };
    const first = lifecycle({ ...base, ...layout(SECRET, FILTERS) }, typeVersion);
    await first.create();
    assert.equal(await first.exists(), true);
    assert.equal(await first.exists(), true);
    assert.deepEqual(first.world.calls.filter((method) => method === 'DELETE'), []);

    for (const changed of [layout('another-secret-of-20', FILTERS), layout(SECRET, '')]) {
      const world = { data: { ...first.world.data }, registered: new Map(first.world.registered), calls: [] };
      assert.equal(await lifecycle({ ...base, ...changed }, typeVersion, world).exists(), false);
      assert.deepEqual(world.calls, ['DELETE']);
      assert.equal(world.registered.size, 0);
    }
  });
}

const DELIVERY = { event: 'message.received', deliveryId: 'd1', data: { id: 'm1' } };
const RAW = JSON.stringify(DELIVERY);
const SIGNATURE = 'sha256=' + createHmac('sha256', SECRET).update(RAW).digest('hex');

/** Hands the trigger one delivery and returns its answer with what it wrote to the response. */
async function delivery(stored, typeVersion, signature, evaluated = {}) {
  const params = { ...resolve(trigger, stored, typeVersion), ...evaluated };
  const written = [];
  const res = {
    status: (code) => (written.push(['status', code]), res),
    send: (text) => (written.push(['send', text]), res),
  };
  const ctx = {
    getNode: () => ({ name: 'OpenWA Trigger', typeVersion, parameters: stored }),
    getNodeParameter: (name, fallback) => (name in params ? params[name] : fallback),
    getRequestObject: () => ({
      body: DELIVERY,
      rawBody: RAW,
      headers: signature ? { 'x-openwa-signature': signature } : {},
    }),
    getResponseObject: () => res,
    getWorkflowStaticData: () => ({}),
    getMode: () => 'webhook',
    getWorkflow: () => ({ id: 'w1', name: 'Auto-reply', active: true }),
    logger: { warn: () => {}, debug: () => {} },
    helpers: { returnJsonArray: (data) => [{ json: data }] },
  };
  return { result: await new OpenWaTrigger().webhook.call(ctx), written };
}

for (const [typeVersion, stored] of [
  [1, { sessionId: 'default', webhookSecret: SECRET }],
  [2, { sessionId: 'default', options: { webhookSecret: SECRET } }],
]) {
  test(`trigger version ${typeVersion} checks a delivery against its secret`, async () => {
    const signed = await delivery(stored, typeVersion, SIGNATURE);
    assert.deepEqual(signed.result.workflowData[0][0].json, DELIVERY);
    for (const signature of [undefined, 'sha256=' + '0'.repeat(64)]) {
      const refused = await delivery(stored, typeVersion, signature);
      assert.equal(
        refused.result.workflowData,
        undefined,
        'an unsigned or forged delivery starts no run',
      );
      assert.deepEqual(refused.written[0], ['status', 401]);
    }
  });
}

for (const [typeVersion, stored, evaluated] of [
  [1, { sessionId: 'default', webhookSecret: '={{ $json.s }}' }, { webhookSecret: undefined }],
  [
    2,
    { sessionId: 'default', options: { webhookSecret: '={{ $json.s }}' } },
    { options: { webhookSecret: undefined } },
  ],
]) {
  test(`trigger version ${typeVersion} refuses every delivery while its secret resolves to nothing`, async () => {
    for (const signature of [undefined, SIGNATURE]) {
      const refused = await delivery(stored, typeVersion, signature, evaluated);
      assert.equal(refused.result.workflowData, undefined);
      assert.deepEqual(refused.written[0], ['status', 401]);
    }
  });
}

// --- the descriptions themselves

const CONTAINERS = new Set(['collection', 'fixedCollection', 'notice', 'hidden']);
const SELECTORS = new Set(['resource', 'operation']);

/** The top-level properties a node of this version can show. */
function shownOn(description, typeVersion) {
  return description.properties.filter((property) => {
    const versions = property.displayOptions?.show?.['@version'];
    return !versions || versions.includes(typeVersion);
  });
}

for (const [label, description] of [
  ['action node', action],
  ['trigger', trigger],
]) {
  test(`${label}: a new node shows no optional field at the top level`, () => {
    const latest = Math.max(...description.version);
    const optional = shownOn(description, latest)
      .filter((p) => !CONTAINERS.has(p.type) && !SELECTORS.has(p.name) && p.required !== true)
      .map((p) => p.name);
    assert.deepEqual(optional, []);
  });
}

test('every field of the old layout is covered by a case above', () => {
  const special = new Set(['sessionConfig', 'sendTemplateId', 'sendTemplateName', 'templateVars']);
  const covered = new Set([
    ...OPTIONAL.flatMap(([, base, fields]) =>
      Object.keys(fields).map((name) => `${base.resource}:${name}`),
    ),
    ...SUBJECTS.map(([, base, field]) => `${base.resource}:${field}`),
  ]);
  const old = action.properties.filter((p) => {
    const versions = p.displayOptions?.show?.['@version'];
    return versions && !versions.includes(3);
  });
  assert.equal(old.length, 35);
  const missing = old
    .filter((p) => !special.has(p.name))
    .flatMap((p) => p.displayOptions.show.resource.map((resource) => `${resource}:${p.name}`))
    .filter((key) => !covered.has(key));
  assert.deepEqual(missing, []);
});

/** The fields versions 1 and 2 show at the top level and version 3 does not. */
const OLD_LAYOUT = action.properties.filter((p) => {
  const versions = p.displayOptions?.show?.['@version'];
  return versions && !versions.includes(3);
});

// The nine fields that a switch clears on version 3 stay at the top level.
const PLACES_ON_VERSION_3 = { topLevel: 9, inCollection: 63 };

test('no field of the old layout is required, and a saved node is asked for none of them', () => {
  assert.deepEqual(
    OLD_LAYOUT.filter((p) => p.required === true).map((p) => p.name),
    [],
  );
  const names = new Set(OLD_LAYOUT.map((p) => p.name));
  const asked = [];
  let nodes = 0;
  for (const selector of action.properties.filter((p) => p.name === 'operation')) {
    for (const resource of selector.displayOptions.show.resource) {
      for (const { value: operation } of selector.options) {
        for (const typeVersion of [1, 2]) {
          nodes++;
          for (const name of issues(action, { resource, operation }, typeVersion)) {
            if (names.has(name)) asked.push(`${resource}/${operation} v${typeVersion}: ${name}`);
          }
        }
      }
    }
  }
  assert.ok(nodes > 300, `${nodes} nodes`);
  assert.deepEqual(asked, []);
});

test('every operation that shows a field on version 2 keeps a place for it on version 3', () => {
  // These three change shape on version 3, and the cases above follow each of them.
  const reshaped = new Set(['sessionConfig', 'sendTemplateId', 'sendTemplateName', 'templateVars']);
  const renamed = {
    webhookSecret: ['webhookCreateFields', 'secret'],
    ruleConditions: ['ruleFields', 'conditions'],
  };
  const sample = (p) =>
    p.type === 'boolean'
      ? !p.default
      : p.type === 'number'
        ? 7
        : p.type === 'options'
          ? p.options[0].value
          : 'kept';
  const lost = [];
  let topLevel = 0;
  let inCollection = 0;
  for (const property of OLD_LAYOUT.filter((p) => !reshaped.has(p.name))) {
    const { resource: resources, operation: operations, '@version': _versions, ...others } =
      property.displayOptions.show;
    const context = Object.fromEntries(Object.entries(others).map(([name, values]) => [name, values[0]]));
    const value = sample(property);
    const [collection, key] = renamed[property.name] ?? ['additionalFields', property.name];
    for (const resource of resources) {
      for (const operation of operations) {
        const base = { resource, operation, ...context };
        // n8n drops what the description does not declare for this operation on version 3.
        const kept = resolve(action, { ...base, [property.name]: value }, 3)[property.name];
        const grouped = resolve(action, { ...base, [collection]: { [key]: value } }, 3)[collection];
        if (kept === value) topLevel++;
        else if (grouped?.[key] === value) inCollection++;
        else lost.push(`${resource}/${operation}: ${property.name}`);
      }
    }
  }
  assert.deepEqual(lost, []);
  assert.deepEqual({ topLevel, inCollection }, PLACES_ON_VERSION_3);
});
