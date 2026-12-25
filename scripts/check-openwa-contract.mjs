import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import ts from 'typescript';

const snapshot = JSON.parse(
  await readFile(new URL('../test/fixtures/openwa-0.42.0.json', import.meta.url), 'utf8'),
);
// A pin is a release of the gateway: its version and the full commit id of that version's tag. Another repository
// can carry any tag, a branch or a short id is another commit tomorrow, and CI writes these values into a file it
// reads line by line.
try {
  assert.equal(snapshot.repository, 'rmyndharis/OpenWA', 'the fixture names another repository');
  assert.match(snapshot.version, /^\d+\.\d+\.\d+$/, 'the fixture names no release version');
  assert.match(snapshot.commit, /^[0-9a-f]{40}$/, 'the fixture pins no full commit id in lower case');
} catch (error) {
  console.error(`The fixture is refused: ${error.message}`);
  process.exit(1);
}
// CI asks which sources to fetch, then passes the directory it fetched them into.
if (process.argv[2] === '--pinned') {
  console.log(`repository=${snapshot.repository}\ntag=v${snapshot.version}\ncommit=${snapshot.commit}`);
  process.exit(0);
}
const paths = [
  'src/modules/webhook/dto/webhook.dto.ts',
  'src/modules/message/message.controller.ts',
  'src/modules/webhook/webhooks-list.controller.ts',
  'src/modules/group/group.controller.ts',
  'src/modules/group/dto/group.dto.ts',
  'src/modules/status/status.controller.ts',
  'src/modules/message/dto/send-message.dto.ts',
  'src/modules/search/search.controller.ts',
  'src/modules/search/dto/search-query.dto.ts',
  'src/modules/search/search.constants.ts',
  'src/modules/contact/contact.controller.ts',
  'src/modules/session/dto/recognised-session-config.validator.ts',
  'src/modules/message/dto/bulk-message.dto.ts',
  'src/modules/message/dto/message-responses.dto.ts',
  'src/modules/session/dto/session-response.dto.ts',
  'src/modules/session/dto/chat-summary.dto.ts',
  'src/modules/session/session.controller.ts',
  'src/modules/session/session-engine-controls.ts',
  'src/modules/session/push-name.util.ts',
  'src/modules/session/dto/session-actions-response.dto.ts',
  'src/modules/catalog/catalog.service.ts',
  'src/modules/auth/api-key-permissions.ts',
  'src/modules/auth/dto/api-key.dto.ts',
  'src/modules/auth/auth-validate.controller.ts',
  'src/modules/message/album-partial-send.error.ts',
  'src/engine/interfaces/whatsapp-engine.interface.ts',
  'src/modules/message/entities/send-idempotency-key.entity.ts',
  'src/modules/webhook/webhook.controller.ts',
  'src/modules/webhook/utils/deliver-once.ts',
  'src/modules/webhook/filters/filter-types.ts',
];

function decorators(node) {
  return (ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : []).map((d) => {
    const expression = d.expression;
    return {
      name: expression.expression?.getText() ?? expression.getText(),
      args: expression.arguments?.map((a) => (ts.isStringLiteral(a) ? a.text : a.getText())) ?? [],
    };
  });
}

function declaration(source, name) {
  const node = source.statements.find((n) => ts.isClassDeclaration(n) && n.name?.text === name);
  assert(node, `Missing class ${name}`);
  return node;
}

function validationArgument(node, constants = {}) {
  if (ts.isIdentifier(node) && Object.hasOwn(constants, node.text)) return constants[node.text];
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'length' &&
    ts.isIdentifier(node.expression) &&
    Array.isArray(constants[node.expression.text])
  ) {
    return constants[node.expression.text].length;
  }
  if (ts.isBinaryExpression(node)) {
    const left = validationArgument(node.left, constants);
    const right = validationArgument(node.right, constants);
    if (node.operatorToken.kind === ts.SyntaxKind.AsteriskToken) return left * right;
    if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) return left + right;
  }
  assert(ts.isObjectLiteralExpression(node), `Nonliteral validation argument ${node.getText()}`);
  return Object.fromEntries(
    node.properties.map((property) => {
      assert(ts.isPropertyAssignment(property), 'Nonliteral validation option');
      return [property.name.getText(), validationArgument(property.initializer, constants)];
    }),
  );
}

function initializer(source, name) {
  let expression = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => d.name.getText() === name)?.initializer;
  while (expression && (ts.isAsExpression(expression) || ts.isSatisfiesExpression(expression))) {
    expression = expression.expression;
  }
  assert(expression, `Missing constant ${name}`);
  return expression;
}

function stringArray(source, name) {
  const expression = initializer(source, name);
  assert(expression && ts.isArrayLiteralExpression(expression), `Missing array ${name}`);
  return expression.elements.flatMap((element) => {
    if (ts.isSpreadElement(element)) return stringArray(source, element.expression.getText());
    assert(ts.isStringLiteral(element), `Nonliteral event in ${name}`);
    return [element.text];
  });
}

const VALIDATORS = [
  'IsOptional', 'IsString', 'IsArray', 'IsObject', 'IsInt', 'MinLength', 'MaxLength', 'ArrayMinSize',
  'ArrayMaxSize', 'Min', 'Max', 'IsNotEmpty', 'IsIn', 'NoNulCharacter', 'Matches', 'IsMediaUrl', 'MaxCodePoints',
  'Validate',
];
/** Decorators dtoFields may leave out of a field. One named nowhere is a new rule upstream, and is refused. */
const UNCOMPARED = [
  'ApiProperty', 'ApiPropertyOptional', 'ArrayUnique', 'IsBoolean', 'IsDateString', 'IsEnum', 'IsHeaderMap',
  'IsNumber', 'IsUrl', 'IsValidWebhookFilters', 'ToStrictArray', 'ToStrictBoolean', 'ToStrictNumber',
  'ToStrictString', 'Type', 'ValidateIf', 'ValidateNested',
];

function dtoFields(source, name, constants = {}, selected, validators = VALIDATORS) {
  const fields = declaration(source, name).members.filter(ts.isPropertyDeclaration)
    .filter((field) => !selected || selected.includes(field.name.getText()));
  for (const field of fields) {
    for (const { expression: d } of ts.getDecorators(field) ?? []) {
      const decorator = (ts.isCallExpression(d) ? d.expression : d).getText();
      assert(
        [...VALIDATORS, ...UNCOMPARED].includes(decorator),
        `Unknown decorator ${decorator} on ${name}.${field.name.getText()}`,
      );
    }
  }
  return Object.fromEntries(
    fields
      .map((field) => [field.name.getText(), Object.fromEntries(
        (ts.getDecorators(field) ?? []).map((d) => d.expression)
          .filter((d) => ts.isCallExpression(d) && validators.includes(d.expression.getText()))
          .map((d) => {
            const name = d.expression.getText();
            if (name === 'IsMediaUrl') return [name, []];
            if (name === 'Matches') {
              const regex = d.arguments[0];
              assert(ts.isNewExpression(regex) && regex.expression.getText() === 'RegExp', 'Missing label RegExp');
              const [pattern, flags] = regex.arguments ?? [];
              assert(pattern && ts.isTemplateExpression(pattern) && pattern.templateSpans.length === 1, 'Invalid label pattern');
              const span = pattern.templateSpans[0];
              assert(span.expression.getText() === 'GROUP_MEMBER_LABEL_MAX_LENGTH', 'Missing label cap');
              assert(!flags || ts.isStringLiteral(flags), 'Invalid label flags');
              return [name, [pattern.head.text + constants.GROUP_MEMBER_LABEL_MAX_LENGTH + span.literal.text, flags?.text ?? '']];
            }
            return [name, d.arguments.map((arg) => validationArgument(arg, constants))];
          }),
      )]),
  );
}

function optionalDtoTypes(source, name, selected) {
  const members = declaration(source, name).members.filter(ts.isPropertyDeclaration);
  return Object.fromEntries(
    [...selected].sort().map((fieldName) => {
      const field = members.find((m) => m.name.getText() === fieldName);
      assert(field && field.questionToken, `Missing optional field ${name}.${fieldName}`);
      assert(
        decorators(field).some((d) => d.name === 'ApiPropertyOptional'),
        `Missing ApiPropertyOptional on ${name}.${fieldName}`,
      );
      return [fieldName, field.type?.getText()];
    }),
  );
}

function requiredDtoTypes(source, name, selected) {
  const members = declaration(source, name).members.filter(ts.isPropertyDeclaration);
  return Object.fromEntries(
    [...selected].sort().map((fieldName) => {
      const field = members.find((m) => m.name.getText() === fieldName);
      assert(field && field.exclamationToken, `Missing required field ${name}.${fieldName}`);
      assert(
        decorators(field).some((d) => d.name === 'ApiProperty'),
        `Missing ApiProperty on ${name}.${fieldName}`,
      );
      return [fieldName, field.type?.getText()];
    }),
  );
}

function optionalInterfaceTypes(source, name, selected) {
  const iface = source.statements.find((n) => ts.isInterfaceDeclaration(n) && n.name?.text === name);
  assert(iface, `Missing interface ${name}`);
  const members = iface.members.filter(ts.isPropertySignature);
  return Object.fromEntries(
    [...selected].sort().map((fieldName) => {
      const field = members.find((m) => m.name.getText() === fieldName);
      assert(field && field.questionToken, `Missing optional interface field ${name}.${fieldName}`);
      return [fieldName, field.type?.getText()];
    }),
  );
}

function dtoEnumProperty(source, className, fieldName) {
  const field = declaration(source, className)
    .members.filter(ts.isPropertyDeclaration)
    .find((m) => m.name.getText() === fieldName);
  assert(field && field.exclamationToken, `Missing required field ${className}.${fieldName}`);
  const apiProp = (ts.getDecorators(field) ?? [])
    .map((d) => d.expression)
    .find((d) => ts.isCallExpression(d) && d.expression.getText() === 'ApiProperty');
  const enumProp =
    apiProp &&
    ts.isObjectLiteralExpression(apiProp.arguments[0]) &&
    apiProp.arguments[0].properties.find(
      (p) => ts.isPropertyAssignment(p) && p.name.getText() === 'enum',
    );
  assert(
    enumProp && ts.isArrayLiteralExpression(enumProp.initializer),
    `Missing ApiProperty enum on ${className}.${fieldName}`,
  );
  const apiEnum = enumProp.initializer.elements.map((el) => {
    assert(ts.isStringLiteral(el), `Nonliteral enum value on ${className}.${fieldName}`);
    return el.text;
  });
  assert(
    field.type && ts.isUnionTypeNode(field.type),
    `Missing union type on ${className}.${fieldName}`,
  );
  const unionValues = field.type.types.map((t) => {
    assert(
      ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal),
      `Nonliteral union member on ${className}.${fieldName}`,
    );
    return t.literal.text;
  });
  assert.deepEqual(
    apiEnum,
    unionValues,
    `${className}.${fieldName} ApiProperty enum and union type differ`,
  );
  return apiEnum;
}

function route(source, className, methodName, parameterDecorator, dtoName, options = {}) {
  const controller = declaration(source, className);
  const method = controller.members.find((m) => ts.isMethodDeclaration(m) && m.name.getText() === methodName);
  assert(method, `Missing method ${methodName}`);
  if (Array.isArray(parameterDecorator)) {
    const params = method.parameters.flatMap((p) =>
      decorators(p).filter((d) => d.name === 'Param').map((d) => d.args[0]),
    );
    assert.deepEqual(params, parameterDecorator, `Unexpected ${methodName} params`);
  } else {
    assert(method.parameters.some((p) => decorators(p).some((d) => d.name === parameterDecorator && d.args.length === 0) && p.type?.getText() === dtoName), `Missing ${methodName} validation`);
  }
  const metadata = decorators(method);
  const http = metadata.find((d) => ['Get', 'Post', 'Put', 'Patch', 'Delete'].includes(d.name));
  assert(http, `Missing ${methodName} route`);
  const result = {
    method: http.name.toUpperCase(),
    path: [decorators(controller).find((d) => d.name === 'Controller')?.args[0], ...http.args].join('/'),
  };
  const role = metadata.find((d) => d.name === 'RequireRole')?.args[0];
  if (role !== undefined || !Array.isArray(parameterDecorator)) result.role = role;
  const chatScoped = metadata.find((d) => d.name === 'ChatScoped')?.args[0];
  if ((Array.isArray(parameterDecorator) || options.includeChatScope) && chatScoped !== undefined) {
    result.chatScoped = chatScoped;
  }
  if (options.includeIdempotent && metadata.some((d) => d.name === 'IdempotentSend')) {
    result.idempotent = true;
  }
  if (options.includeCapabilities) {
    const capability = metadata.find((d) => d.name === 'Capability');
    if (capability) result.capabilities = capability.args;
  }
  if (metadata.some((d) => d.name === 'RequireUnscopedKey')) result.unscoped = true;
  if (metadata.some((d) => d.name === 'CapabilityAgnostic')) result.capabilityAgnostic = true;
  if ([...decorators(controller), ...metadata].some((d) => d.name === 'Public')) result.public = true;
  return result;
}

function methodQueries(source, className, methodName) {
  const method = declaration(source, className).members.find(
    (m) => ts.isMethodDeclaration(m) && m.name.getText() === methodName,
  );
  assert(method, `Missing method ${methodName}`);
  return method.parameters
    .flatMap((p) =>
      decorators(p)
        .filter((d) => d.name === 'Query')
        .map((d) => d.args[0]),
    )
    .sort();
}

/** Every string literal in the source that `pick` accepts, sorted and without repeats. */
function stringLiterals(source, pick) {
  const found = new Set();
  (function visit(node) {
    if (ts.isStringLiteral(node) && pick(node)) found.add(node.text);
    ts.forEachChild(node, visit);
  })(source);
  return [...found].sort();
}

function conflictExceptionContract(source, className) {
  const cls = declaration(source, className);
  const extendsConflict = (cls.heritageClauses ?? []).some(
    (h) =>
      h.token === ts.SyntaxKind.ExtendsKeyword &&
      h.types.some((t) => t.expression.getText() === 'ConflictException'),
  );
  assert(extendsConflict, `${className} must extend ConflictException`);
  const ctor = cls.members.find(ts.isConstructorDeclaration);
  assert(ctor?.body, `Missing constructor on ${className}`);
  const superCall = ctor.body.statements
    .filter(ts.isExpressionStatement)
    .map((s) => s.expression)
    .find((e) => ts.isCallExpression(e) && e.expression.kind === ts.SyntaxKind.SuperKeyword);
  assert(
    superCall &&
      superCall.arguments.length === 1 &&
      ts.isObjectLiteralExpression(superCall.arguments[0]),
    `Missing super({...}) payload in ${className}`,
  );
  const props = new Map(
    superCall.arguments[0].properties
      .filter(ts.isPropertyAssignment)
      .map((p) => [p.name.getText(), p.initializer]),
  );
  const statusCode = props.get('statusCode')?.getText();
  const codeNode = props.get('code');
  assert(statusCode, `Missing statusCode in ${className}`);
  assert(codeNode && ts.isStringLiteral(codeNode), `Missing string literal code in ${className}`);
  return { baseClass: 'ConflictException', statusCode, code: codeNode.text };
}

function methodThrowsWrapper(source, className, methodName, wrapperName) {
  const method = declaration(source, className).members.find(
    (m) => ts.isMethodDeclaration(m) && m.name.getText() === methodName,
  );
  assert(method?.body, `Missing method ${className}.${methodName}`);
  let found = false;
  function visit(node) {
    if (
      ts.isThrowStatement(node) &&
      node.expression &&
      ts.isCallExpression(node.expression) &&
      node.expression.expression.getText() === wrapperName
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(method.body);
  assert(found, `Missing throw ${wrapperName}(...) in ${className}.${methodName}`);
  return wrapperName;
}

function methodThrowsNew(source, className, methodName, exceptionClass) {
  const method = declaration(source, className).members.find(
    (m) => ts.isMethodDeclaration(m) && m.name.getText() === methodName,
  );
  assert(method?.body, `Missing method ${className}.${methodName}`);
  let found = false;
  function visit(node) {
    if (ts.isFunctionLike(node)) return;
    if (
      ts.isThrowStatement(node) &&
      node.expression &&
      ts.isNewExpression(node.expression) &&
      node.expression.expression.getText() === exceptionClass
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(method.body);
  assert(found, `Missing throw new ${exceptionClass}(...) in ${className}.${methodName}`);
  return exceptionClass;
}

function methodResponseStatuses(source, className, methodName) {
  const method = declaration(source, className).members.find(
    (m) => ts.isMethodDeclaration(m) && m.name.getText() === methodName,
  );
  assert(method, `Missing method ${className}.${methodName}`);
  const statuses = (ts.getDecorators(method) ?? [])
    .map((d) => d.expression)
    .filter((expr) => ts.isCallExpression(expr) && expr.expression.getText() === 'ApiResponse')
    .map((expr) => {
      const arg = expr.arguments[0];
      assert(arg && ts.isObjectLiteralExpression(arg), `Nonliteral ApiResponse argument on ${className}.${methodName}`);
      const statusProp = arg.properties.find(
        (p) => ts.isPropertyAssignment(p) && p.name.getText() === 'status',
      );
      assert(statusProp, `Missing status in ApiResponse on ${className}.${methodName}`);
      return validationArgument(statusProp.initializer);
    });
  return [...new Set(statuses)].sort((a, b) => a - b);
}

function uniqueEntityIndex(source, className, indexName, requiredColumns) {
  const cls = declaration(source, className);
  const indexCall = (ts.getDecorators(cls) ?? [])
    .map((d) => d.expression)
    .find(
      (expr) =>
        ts.isCallExpression(expr) &&
        expr.expression.getText() === 'Index' &&
        expr.arguments.length >= 3 &&
        ts.isStringLiteral(expr.arguments[0]) &&
        expr.arguments[0].text === indexName,
    );
  assert(indexCall, `Missing @Index('${indexName}', ...) on ${className}`);
  const columnsArg = indexCall.arguments[1];
  assert(ts.isArrayLiteralExpression(columnsArg), `Nonliteral index columns on ${className}`);
  const columns = columnsArg.elements.map((el) => {
    assert(ts.isStringLiteral(el), `Nonliteral index column on ${className}`);
    return el.text;
  });
  const opts = validationArgument(indexCall.arguments[2]);
  assert.equal(opts.unique, true, `Index ${indexName} on ${className} must be unique`);
  const fields = Object.fromEntries(
    requiredColumns.map((col) => {
      const member = cls.members.find(
        (m) => ts.isPropertyDeclaration(m) && m.name.getText() === col,
      );
      assert(member && !member.questionToken && member.type, `Missing required field ${className}.${col}`);
      const columnDec = (ts.getDecorators(member) ?? [])
        .map((d) => d.expression)
        .find((expr) => ts.isCallExpression(expr) && expr.expression.getText() === 'Column');
      assert(columnDec, `Missing @Column() decorator on ${className}.${col}`);
      if (columnDec.arguments.length > 0 && ts.isObjectLiteralExpression(columnDec.arguments[0])) {
        const nullableProp = columnDec.arguments[0].properties.find(
          (p) => ts.isPropertyAssignment(p) && p.name.getText() === 'nullable',
        );
        if (nullableProp) {
          assert.notEqual(
            validationArgument(nullableProp.initializer),
            true,
            `Column ${className}.${col} must not be nullable`,
          );
        }
      }
      return [col, member.type.getText()];
    }),
  );
  return { index: indexName, columns, unique: true, fields };
}

try {
  const sources = await Promise.all(
    paths.map(async (path) => {
      let text;
      if (process.argv[2]) {
        text = await readFile(join(process.argv[2], path), 'utf8');
      } else {
        const url = `https://raw.githubusercontent.com/${snapshot.repository}/${snapshot.commit}/${path}`;
        // GitHub answers a download with a stray 5xx or 429 now and then. Any other refusal is final.
        let response;
        for (let attempt = 1; ; attempt++) {
          response = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch((error) => {
            if (attempt === 3) throw new Error(`${path}: ${error.message}`);
          });
          const again = !response || response.status >= 500 || response.status === 429;
          if (!again || attempt === 3) break;
          await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
        }
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        text = await response.text();
      }
      return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    }),
  );
  const [
    webhook,
    message,
    webhooksList,
    group,
    groupDto,
    statusController,
    sendDto,
    search,
    searchDto,
    searchConstants,
    contact,
    sessionConfigValidator,
    bulkDto,
    messageResponsesDto,
    sessionResponsesDto,
    chatSummaryDto,
    sessionController,
    sessionEngineControls,
    pushNameUtil,
    sessionActionsResponsesDto,
    catalogService,
    apiKeyPermissions,
    apiKeyDto,
    authValidate,
    albumPartialSendError,
    whatsappEngineInterface,
    sendIdempotencyKeyEntity,
    sessionWebhooks,
    deliverOnce,
    filterTypes,
  ] = sources;
  const capabilityEnum = apiKeyPermissions.statements.find(
    (node) => ts.isEnumDeclaration(node) && node.name.text === 'ApiKeyCapability',
  );
  assert(capabilityEnum, 'Missing ApiKeyCapability enum');
  const apiKeyCapabilities = capabilityEnum.members.map((member) => {
    assert(member.initializer && ts.isStringLiteral(member.initializer), 'Nonliteral API key capability');
    return member.initializer.text;
  });
  const capabilityList = initializer(apiKeyPermissions, 'API_KEY_CAPABILITIES');
  assert.equal(capabilityList.getText(), 'Object.values(ApiKeyCapability)');
  const apiKeyValidators = ['IsOptional', 'IsArray', 'ArrayMaxSize', 'IsString', 'ArrayUnique', 'IsEnum'];
  const apiKeyConstants = { API_KEY_CAPABILITIES: apiKeyCapabilities, ApiKeyCapability: 'ApiKeyCapability' };
  const apiKeyDeniedPermissions = dtoFields(apiKeyDto, 'CreateApiKeyDto', apiKeyConstants, ['deniedPermissions'], apiKeyValidators).deniedPermissions;
  assert(apiKeyDeniedPermissions, 'Missing CreateApiKeyDto.deniedPermissions');
  assert.deepEqual(apiKeyDeniedPermissions, dtoFields(apiKeyDto, 'UpdateApiKeyDto', apiKeyConstants, ['deniedPermissions'], apiKeyValidators).deniedPermissions);
  for (const name of ['CreateApiKeyDto', 'UpdateApiKeyDto', 'ApiKeyResponseDto', 'ValidateApiKeyResponseDto']) {
    assert.deepEqual(optionalDtoTypes(apiKeyDto, name, ['deniedPermissions']), { deniedPermissions: 'ApiKeyCapability[]' });
  }
  const listConstants = Object.fromEntries(
    ['IPS', 'SESSIONS', 'CHATS'].map((list) => {
      const name = `ALLOWED_${list}_MAX`;
      return [name, validationArgument(initializer(apiKeyDto, name))];
    }),
  );
  const listLimits = (dto) =>
    dtoFields(apiKeyDto, dto, listConstants, ['allowedIps', 'allowedSessions', 'allowedChats'], ['ArrayMaxSize']);
  const apiKeyListLimits = listLimits('CreateApiKeyDto');
  assert.deepEqual(apiKeyListLimits, listLimits('UpdateApiKeyDto'));
  const webhookEvents = stringArray(webhook, 'WEBHOOK_EVENTS').sort();
  // A reserved event is accepted and never sent, so a Trigger that offers one would wait for nothing.
  assert.deepEqual(stringArray(webhook, 'WEBHOOK_RESERVED_EVENTS'), [], 'Reserved webhook events');
  for (const name of ['CreateWebhookDto', 'UpdateWebhookDto']) {
    const events = declaration(webhook, name).members.find((m) => m.name?.getText() === 'events');
    assert.equal(
      decorators(events).find((d) => d.name === 'IsIn')?.args[0],
      "[...WEBHOOK_EVENTS, '*']",
      `Unexpected values of ${name}.events`,
    );
  }
  const webhookEventValidators = ['IsArray', 'ArrayMinSize', 'ArrayMaxSize'];
  const createEventsBounds = dtoFields(
    webhook,
    'CreateWebhookDto',
    { WEBHOOK_EVENTS: webhookEvents },
    ['events'],
    webhookEventValidators,
  ).events;
  const updateEventsBounds = dtoFields(
    webhook,
    'UpdateWebhookDto',
    { WEBHOOK_EVENTS: webhookEvents },
    ['events'],
    webhookEventValidators,
  ).events;
  assert.deepEqual(
    createEventsBounds,
    updateEventsBounds,
    'CreateWebhookDto and UpdateWebhookDto events bounds differ',
  );
  const groupConstants = { GROUP_MEMBER_LABEL_MAX_LENGTH: validationArgument(initializer(groupDto, 'GROUP_MEMBER_LABEL_MAX_LENGTH')) };
  const previewConstants = Object.fromEntries(
    ['URL', 'TITLE', 'DESCRIPTION'].map((field) => {
      const name = `CUSTOM_PREVIEW_${field}_MAX_LENGTH`;
      return [name, validationArgument(initializer(sendDto, name))];
    }),
  );
  const mediaConstants = {
    MEDIA_FILENAME_MAX_LENGTH: validationArgument(
      initializer(sendDto, 'MEDIA_FILENAME_MAX_LENGTH'),
    ),
    MEDIA_CAPTION_MAX_LENGTH: validationArgument(
      initializer(sendDto, 'MEDIA_CAPTION_MAX_LENGTH'),
    ),
  };
  const preview = declaration(sendDto, 'SendTextMessageDto').members.find((m) => ts.isPropertyDeclaration(m) && m.name.getText() === 'customLinkPreview');
  assert(preview?.type?.getText() === 'CustomLinkPreviewDto', 'Missing custom link preview body');
  for (const name of ['IsOptional', 'IsObject', 'ValidateNested']) {
    assert(decorators(preview).some((d) => d.name === name), `Missing preview ${name}`);
  }
  const previewType = (ts.getDecorators(preview) ?? []).map((d) => d.expression)
    .find((d) => ts.isCallExpression(d) && d.expression.getText() === 'Type')?.arguments[0];
  assert(previewType && ts.isArrowFunction(previewType) && previewType.body.getText() === 'CustomLinkPreviewDto', 'Missing nested preview type');
  const albumConstants = {
    ALBUM_MIN_ITEMS: validationArgument(initializer(sendDto, 'ALBUM_MIN_ITEMS')),
    ALBUM_MAX_ITEMS: validationArgument(initializer(sendDto, 'ALBUM_MAX_ITEMS')),
  };
  const albumItemsField = declaration(sendDto, 'SendAlbumMessageDto').members.find(
    (m) => ts.isPropertyDeclaration(m) && m.name.getText() === 'items',
  );
  assert(albumItemsField?.type?.getText() === 'AlbumItemDto[]', 'Missing album items body');
  const albumItemType = (ts.getDecorators(albumItemsField) ?? [])
    .map((d) => d.expression)
    .find((d) => ts.isCallExpression(d) && d.expression.getText() === 'Type')?.arguments[0];
  assert(
    albumItemType && ts.isArrowFunction(albumItemType) && albumItemType.body.getText() === 'AlbumItemDto',
    'Missing nested album item type',
  );
  const partialSendCodeNode = initializer(albumPartialSendError, 'ALBUM_PARTIALLY_SENT');
  assert(ts.isStringLiteral(partialSendCodeNode), 'Missing ALBUM_PARTIALLY_SENT code');
  const messageController = declaration(message, 'MessageController');
  const statusControllerDecl = declaration(statusController, 'StatusController');
  const webhookController = declaration(webhooksList, 'WebhooksListController');
  const messagePath = decorators(messageController).find((d) => d.name === 'Controller')?.args[0];
  const statusPath = decorators(statusControllerDecl).find((d) => d.name === 'Controller')?.args[0];
  const webhookPath = decorators(webhookController).find((d) => d.name === 'Controller')?.args[0];
  assert(messagePath && statusPath && webhookPath, 'Missing controller prefix');
  const methods = messageController.members.filter(ts.isMethodDeclaration);
  const statusMethods = statusControllerDecl.members.filter(ts.isMethodDeclaration);
  const list = methods.find((m) =>
    decorators(m).some((d) => d.name === 'Get' && d.args.length === 0),
  );
  assert(list, 'Missing message listing route');
  const fields = dtoFields(webhook, 'RedriveWebhookDeliveriesDto');
  const actual = {
    apiKeyCapabilities,
    apiKeyDeniedPermissions,
    apiKeyListLimits,
    apiKeyValidate: route(authValidate, 'AuthValidateController', 'validate', []),
    webhookEvents,
    webhookEventsBounds: createEventsBounds,
    // What the Trigger itself registers, reads, removes and verifies.
    triggerWebhook: {
      ...Object.fromEntries(
        [
          ['create', 'Body', 'CreateWebhookDto'],
          ['findBySession', ['sessionId']],
          ['findOne', ['sessionId', 'id']],
          ['delete', ['sessionId', 'id']],
        ].map(([name, params, dto]) => [
          name,
          route(sessionWebhooks, 'WebhookController', name, params, dto, { includeCapabilities: true }),
        ]),
      ),
      fields: dtoFields(
        webhook,
        'CreateWebhookDto',
        {},
        ['url', 'secret', 'headers', 'filters', 'retryCount'],
        ['MinLength', 'MaxCodePoints', 'Min', 'Max'],
      ),
      signing: stringLiterals(deliverOnce, (n) => /^(X-OpenWA-|sha\d)/.test(n.text)),
      filterFields: stringLiterals(
        filterTypes,
        (n) => ts.isPropertyAssignment(n.parent) && n.parent.name.getText() === 'field',
      ),
      filterConditions: validationArgument(initializer(filterTypes, 'MAX_CONDITIONS')),
    },
    messageListPath: messagePath,
    messageListQueries: list.parameters
      .flatMap((p) =>
        decorators(p)
          .filter((d) => d.name === 'Query')
          .map((d) => d.args[0]),
      )
      .sort(),
    idempotentSendPaths: methods
      .filter((m) => decorators(m).some((d) => d.name === 'IdempotentSend'))
      .map((m) => decorators(m).find((d) => d.name === 'Post')?.args[0])
      .sort(),
    sendIdempotencyKey: uniqueEntityIndex(
      sendIdempotencyKeyEntity,
      'SendIdempotencyKey',
      'UQ_send_idempotency_keys_session_apikey_key',
      ['sessionId', 'apiKeyId', 'idempotencyKey'],
    ),
    messageWriteRoles: Object.fromEntries(
      methods
        .map(decorators)
        .filter((found) => found.some((d) => d.name === 'Post'))
        .map((found) => [
          found.find((d) => d.name === 'Post').args[0],
          found.find((d) => d.name === 'RequireRole')?.args[0] ?? null,
        ])
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
    sendText: route(message, 'MessageController', 'sendText', 'Body', 'SendTextMessageDto'),
    sendTemplate: route(message, 'MessageController', 'sendTemplate', 'Body', 'SendTemplateMessageDto', {
      includeChatScope: true,
      includeIdempotent: true,
      includeCapabilities: true,
    }),
    statusPath,
    statusIdempotentSendPaths: statusMethods
      .filter((m) => decorators(m).some((d) => d.name === 'IdempotentSend'))
      .map((m) => decorators(m).find((d) => d.name === 'Post')?.args[0])
      .sort(),
    groupCreate: route(group, 'GroupController', 'create', 'Body', 'CreateGroupDto', {
      includeIdempotent: true,
    }),
    sendAlbum: {
      ...route(message, 'MessageController', 'sendAlbum', 'Body', 'SendAlbumMessageDto', {
        includeChatScope: true,
      }),
      items: dtoFields(
        sendDto,
        'SendAlbumMessageDto',
        albumConstants,
        ['items'],
        ['IsArray', 'ArrayMinSize', 'ArrayMaxSize', 'IsObject', 'ValidateNested'],
      ).items,
      itemFields: dtoFields(sendDto, 'AlbumItemDto', mediaConstants),
      response: requiredDtoTypes(sendDto, 'AlbumResponseDto', ['albumId', 'messages']),
      partialSendCode: partialSendCodeNode.text,
    },
    incomingAlbumAndHdFields: optionalInterfaceTypes(whatsappEngineInterface, 'IncomingMessage', [
      'album',
      'hdCopyOf',
    ]),
    incomingAdReferralField: optionalInterfaceTypes(whatsappEngineInterface, 'IncomingMessage', [
      'adReferral',
    ]),
    adReferralFields: optionalInterfaceTypes(whatsappEngineInterface, 'AdReferral', [
      'automatedGreetingMessageShown',
      'body',
      'conversionSource',
      'ctwaClid',
      'entryPointConversionApp',
      'entryPointConversionExternalMedium',
      'entryPointConversionExternalSource',
      'entryPointConversionSource',
      'greetingMessageBody',
      'mediaType',
      'showAdAttribution',
      'sourceApp',
      'sourceId',
      'sourceType',
      'sourceUrl',
      'thumbnailUrl',
      'title',
    ]),
    contactGetLid: route(contact, 'ContactController', 'getContactLid', ['sessionId', 'number']),
    messageGetReceipts: route(message, 'MessageController', 'getReceipts', [
      'sessionId',
      'chatId',
      'messageId',
    ]),
    chatHistoryForwardedFields: optionalDtoTypes(messageResponsesDto, 'ChatHistoryMessageDto', [
      'isForwarded',
      'forwardingScore',
    ]),
    accountRestrictionKinds: dtoEnumProperty(
      sessionResponsesDto,
      'AccountRestrictionDto',
      'kind',
    ),
    sendMediaFields: dtoFields(sendDto, 'SendMediaMessageDto', mediaConstants, [
      'filename',
      'caption',
    ]),
    maxSessionConfigBytes: validationArgument(
      initializer(sessionConfigValidator, 'MAX_SESSION_CONFIG_BYTES'),
    ),
    sessionConfigKeys: stringArray(sessionConfigValidator, 'RECOGNISED_KEYS').sort(),
    sessionGetProxy: route(sessionController, 'SessionController', 'getProxy', ['sessionId']),
    sessionStart: {
      ...route(sessionController, 'SessionController', 'start', ['sessionId']),
      queries: methodQueries(sessionController, 'SessionController', 'start'),
    },
    sessionCredentialsMissing: conflictExceptionContract(
      sessionEngineControls,
      'SessionCredentialsMissingException',
    ),
    sessionCredentialsSuperseded: conflictExceptionContract(
      sessionEngineControls,
      'SessionCredentialsSupersededException',
    ),
    sessionPushNameMaxLength: validationArgument(
      initializer(pushNameUtil, 'SESSION_PUSH_NAME_MAX_LENGTH'),
    ),
    catalogSendProductSsrf: methodThrowsWrapper(
      catalogService,
      'CatalogService',
      'sendProduct',
      'clientFacingSsrfError',
    ),
    sessionsOverviewFields: optionalDtoTypes(
      sessionActionsResponsesDto,
      'SessionsOverviewResponseDto',
      ['memoryUsage'],
    ),
    chatSummaryFields: optionalDtoTypes(chatSummaryDto, 'ChatSummaryDto', ['phone']),
    bulkMessages: dtoFields(
      bulkDto,
      'SendBulkMessageDto',
      { BULK_MESSAGES_MAX: validationArgument(initializer(bulkDto, 'BULK_MESSAGES_MAX')) },
      ['messages'],
    ).messages,
    redrive: {
      ...route(webhooksList, 'WebhooksListController', 'redriveDeliveryFailures', 'Body', 'RedriveWebhookDeliveriesDto', {
        includeCapabilities: true,
      }),
      responseStatuses: methodResponseStatuses(webhooksList, 'WebhooksListController', 'redriveDeliveryFailures'),
      outOfScopeError: methodThrowsNew(
        webhooksList,
        'WebhooksListController',
        'redriveDeliveryFailures',
        'ForbiddenException',
      ),
      fields,
    },
    groupMemberLabel: {
      ...route(group, 'GroupController', 'setMemberLabel', 'Body', 'GroupMemberLabelDto'),
      fields: dtoFields(groupDto, 'GroupMemberLabelDto', groupConstants),
    },
    customLinkPreview: dtoFields(sendDto, 'CustomLinkPreviewDto', previewConstants),
    search: {
      ...route(search, 'SearchController', 'search', 'Query', 'SearchQueryDto'),
      queries: declaration(searchDto, 'SearchQueryDto').members.filter(ts.isPropertyDeclaration).map((m) => m.name.getText()).sort(),
      fields: dtoFields(searchDto, 'SearchQueryDto', {
        SEARCH_QUERY_MAX_LENGTH: validationArgument(initializer(searchConstants, 'SEARCH_QUERY_MAX_LENGTH')),
        SEARCH_MATCH_MODES: stringArray(searchConstants, 'SEARCH_MATCH_MODES'),
      }, ['q', 'match', 'sessionId', 'chatId', 'from', 'type']),
    },
  };
  assert.deepEqual(actual, snapshot.contract);
  // A directory is read as it is: which commit it holds is for the caller to know.
  const matched = process.argv[2] ? `the sources in ${process.argv[2]}` : snapshot.commit;
  console.log(`OpenWA ${snapshot.version} contract matches ${matched}`);
} catch (error) {
  console.error('OpenWA contract differs from the pinned fixture or could not be verified.');
  console.error(error.message);
  process.exitCode = 1;
}
