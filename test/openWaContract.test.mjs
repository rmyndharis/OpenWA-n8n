import test from 'node:test';
import assert from 'node:assert/strict';
import {
  copyFileSync,
  readFileSync,
  mkdtempSync,
  mkdirSync,
  symlinkSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { OpenWa } from '../dist/nodes/OpenWa/OpenWa.node.js';

const fixtureFile = 'openwa-0.43.0.json';
const snapshot = JSON.parse(readFileSync(new URL(`./fixtures/${fixtureFile}`, import.meta.url)));
const { properties } = new OpenWa().description;

test('Message List exposes the complete pinned server query contract', () => {
  const options = properties.find((p) => p.name === 'messageListOptions').options;
  assert.deepEqual(options.map((p) => p.name).sort(), snapshot.contract.messageListQueries);
});

test('only the nineteen idempotent operations offer an Idempotency Key', () => {
  const fields = properties.filter((p) => p.name === 'idempotencyKey');
  const byResource = Object.fromEntries(
    fields.map((field) => {
      assert.equal(field.default, '');
      assert.equal(field.displayOptions.show.resource.length, 1);
      return [field.displayOptions.show.resource[0], [...field.displayOptions.show.operation].sort()];
    }),
  );
  assert.deepEqual(byResource, {
    message: [
      'clickButton',
      'forward',
      'reply',
      'sendAlbum',
      'sendAudio',
      'sendContact',
      'sendDocument',
      'sendImage',
      'sendLocation',
      'sendPoll',
      'sendSticker',
      'sendTemplate',
      'sendText',
      'sendVideo',
    ],
    group: ['create'],
    status: ['sendImage', 'sendText', 'sendVideo', 'sendVoice'],
  });
});

test('OpenWA 0.34.0 Send Album operation and input fields are exposed without unsupported quote or mention fields', () => {
  const messageOp = properties.find(
    (p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('message'),
  );
  assert(messageOp.options.some((o) => o.value === 'sendAlbum'));
  const chatId = properties.find(
    (p) => p.name === 'chatId' && p.displayOptions?.show?.resource?.includes('message'),
  );
  assert(chatId.displayOptions.show.operation.includes('sendAlbum'));
  const albumItems = properties.find((p) => p.name === 'albumItems');
  assert.ok(albumItems);
  assert.equal(albumItems.type, 'json');
  assert.equal(albumItems.default, '[]');
  assert.deepEqual(albumItems.displayOptions.show, {
    resource: ['message'],
    operation: ['sendAlbum'],
  });
  const quoted = properties.find((p) => p.name === 'sendQuotedMessageId');
  assert.equal(quoted.displayOptions.show.operation.includes('sendAlbum'), false);
  const mentions = properties.find((p) => p.name === 'mentions');
  assert.equal(mentions.displayOptions.show.operation.includes('sendAlbum'), false);
});

test('Redrive Delivery Failures exposes only the server selection fields and does not require a session', () => {
  const options = properties.find((p) => p.name === 'redriveOptions').options;
  assert.deepEqual(options.map((p) => p.name).sort(), ['ids', 'limit', 'sessionId', 'webhookId']);
  const session = properties.find(
    (p) => p.name === 'sessionId' && p.displayOptions?.show?.resource?.includes('webhook'),
  );
  assert(session.displayOptions.hide.operation.includes('redriveDeliveryFailures'));
});

test('OpenWA 0.27.0 group member label, custom link preview thumbnails, and search match mode are exposed', () => {
  const groupOp = properties.find(
    (p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('group'),
  );
  assert(groupOp.options.some((o) => o.value === 'setMemberLabel'));
  const groupId = properties.find((p) => p.name === 'groupId');
  assert(groupId.displayOptions.show.operation.includes('setMemberLabel'));
  const memberLabel = properties.find((p) => p.name === 'groupMemberLabel');
  assert.deepEqual(memberLabel.displayOptions.show, {
    resource: ['group'],
    operation: ['setMemberLabel'],
    '@version': [1, 2],
  });

  const previewOpts = properties.find((p) => p.name === 'customLinkPreview').options;
  assert.deepEqual(previewOpts.map((p) => p.name).sort(), [
    'previewDescription',
    'previewTitle',
    'previewUrl',
    'thumbnailBase64',
    'thumbnailUrl',
  ]);

  const searchOpts = properties.find((p) => p.name === 'searchFilters').options;
  const matchOpt = searchOpts.find((p) => p.name === 'match');
  assert.ok(matchOpt);
  assert.deepEqual(
    matchOpt.options.map((o) => o.value),
    ['contains', 'word'],
  );
});

test('OpenWA 0.29.0 contact LID lookup and message receipts are exposed', () => {
  const contactOp = properties.find(
    (p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('contact'),
  );
  assert(contactOp.options.some((o) => o.value === 'getLid'));
  const phoneNumber = properties.find(
    (p) => p.name === 'phoneNumber' && p.displayOptions?.show?.resource?.includes('contact'),
  );
  assert.deepEqual(phoneNumber.displayOptions.show.operation, ['checkExists', 'getLid']);

  const messageOp = properties.find(
    (p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('message'),
  );
  assert(messageOp.options.some((o) => o.value === 'getReceipts'));
  const messageChatId = properties.find(
    (p) => p.name === 'chatId' && p.displayOptions?.show?.resource?.includes('message'),
  );
  assert(messageChatId.displayOptions.show.operation.includes('getReceipts'));
  const messageId = properties.find(
    (p) => p.name === 'messageId' && p.displayOptions?.show?.resource?.includes('message'),
  );
  assert(messageId.displayOptions.show.operation.includes('getReceipts'));
});

test('OpenWA 0.30.3 session link preview is a three-state Update Config field', () => {
  const fields = properties.find((p) => p.name === 'sessionConfigFields');
  assert.deepEqual(fields.options.map((o) => o.name).sort(), snapshot.contract.sessionConfigKeys);
  const preview = fields.options.find((o) => o.name === 'linkPreview');
  assert.equal(preview.type, 'options');
  assert.deepEqual(preview.options.map((o) => o.value), ['default', 'yes', 'no']);
  assert.equal(preview.default, 'default');
});

test('OpenWA 0.41.3 session quiet hours are one Update Config field that starts as a reset', () => {
  const quiet = properties
    .find((p) => p.name === 'sessionConfigFields')
    .options.find((o) => o.name === 'quietHours');
  assert.equal(quiet.type, 'fixedCollection');
  assert.deepEqual(quiet.default, { settings: {} });
  const [{ name, values }] = quiet.options;
  assert.equal(name, 'settings');
  assert.deepEqual(
    values.map((v) => [v.name, v.default]),
    [
      ['mode', 'server'],
      ['start', 22],
      ['end', 7],
      ['timeZone', ''],
    ],
  );
  assert.deepEqual(values[0].options.map((o) => o.value), ['server', 'none', 'window']);
});

test('OpenWA 0.43.0 session send limits are Update Config fields that start as a reset', () => {
  const { options } = properties.find((p) => p.name === 'sessionConfigFields');
  for (const [name, maxValue] of [['minGapMs', 3600000], ['maxPerHour', 10000]]) {
    const field = options.find((o) => o.name === name);
    assert.equal(field.type, 'number');
    assert.deepEqual(field.typeOptions, { minValue: -1, maxValue });
    assert.equal(field.default, -1);
    assert.match(field.description, /Requires OpenWA 0\.43\.0/);
  }
});

test('OpenWA 0.39.0 Session Start exposes the Relink boolean toggle', () => {
  const relink = properties.find((p) => p.name === 'relink');
  assert.ok(relink);
  assert.equal(relink.type, 'boolean');
  assert.equal(relink.default, false);
  assert.deepEqual(relink.displayOptions.show, {
    resource: ['session'],
    operation: ['start'],
  });
  assert.match(relink.description, /SESSION_CREDENTIALS_ON_OTHER_NODE/);
  assert.match(relink.description, /SESSION_CREDENTIALS_SUPERSEDED/);
  assert.match(relink.description, /\?relink=true/);
});

function upstreamSources() {
  const { contract } = snapshot;
  return {
    'src/modules/auth/api-key-permissions.ts': `
      export enum ApiKeyCapability {
        ${contract.apiKeyCapabilities.map((value, i) => `C${i} = '${value}'`).join(',')}
      }
      export const API_KEY_CAPABILITIES: readonly ApiKeyCapability[] = Object.values(ApiKeyCapability);`,
    'src/modules/auth/dto/api-key.dto.ts': `
      export const ALLOWED_IPS_MAX = ${contract.apiKeyListLimits.allowedIps.ArrayMaxSize[0]};
      export const ALLOWED_SESSIONS_MAX = ${contract.apiKeyListLimits.allowedSessions.ArrayMaxSize[0]};
      export const ALLOWED_CHATS_MAX = ${contract.apiKeyListLimits.allowedChats.ArrayMaxSize[0]};
      export class CreateApiKeyDto {
        @ArrayMaxSize(ALLOWED_IPS_MAX) allowedIps?: string[];
        @ArrayMaxSize(ALLOWED_SESSIONS_MAX) allowedSessions?: string[];
        @ArrayMaxSize(ALLOWED_CHATS_MAX) allowedChats?: string[];
        @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(API_KEY_CAPABILITIES.length)
        @IsString({ each: true }) @ArrayUnique() @IsEnum(ApiKeyCapability, { each: true })
        deniedPermissions?: ApiKeyCapability[];
      }
      export class UpdateApiKeyDto {
        @ArrayMaxSize(ALLOWED_IPS_MAX) allowedIps?: string[];
        @ArrayMaxSize(ALLOWED_SESSIONS_MAX) allowedSessions?: string[];
        @ArrayMaxSize(ALLOWED_CHATS_MAX) allowedChats?: string[];
        @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(API_KEY_CAPABILITIES.length)
        @IsString({ each: true }) @ArrayUnique() @IsEnum(ApiKeyCapability, { each: true })
        deniedPermissions?: ApiKeyCapability[];
      }
      export class ApiKeyResponseDto {
        @ApiPropertyOptional() deniedPermissions?: ApiKeyCapability[];
      }
      export class ValidateApiKeyResponseDto {
        @ApiPropertyOptional() deniedPermissions?: ApiKeyCapability[];
      }`,
    'src/modules/auth/auth-validate.controller.ts': `
      @Controller('auth') export class AuthValidateController {
        @Post('validate') @CapabilityAgnostic() validate() {}
      }`,
    'src/modules/webhook/dto/webhook.dto.ts': `
      export const WEBHOOK_RESERVED_EVENTS = [] as const;
      export const WEBHOOK_EVENTS = ${JSON.stringify(contract.webhookEvents)} as const;
      export class RedriveWebhookDeliveriesDto {
        @IsOptional() @IsString() @MinLength(1) @MaxLength(128) sessionId?: string;
        @IsOptional() @IsString() @MaxLength(128) webhookId?: string;
        @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({each: true}) @MaxLength(128, {each: true}) ids?: string[];
        @IsOptional() @IsInt() @Min(1) @Max(500) limit?: number;
      }
      export class CreateWebhookDto {
        @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length + 1)
        @IsIn([...WEBHOOK_EVENTS, '*'], { each: true }) events?: string[];
        @MaxCodePoints(2048) url!: string;
        @IsOptional() @MinLength(16) @MaxCodePoints(255) secret?: string;
        @IsOptional() headers?: Record<string, string>;
        @IsOptional() filters?: WebhookFilters | null;
        @IsOptional() @Min(0) @Max(5) retryCount?: number;
      }
      export class UpdateWebhookDto {
        @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length + 1)
        @IsIn([...WEBHOOK_EVENTS, '*'], { each: true }) events?: string[];
      }`,
    'src/modules/message/message.controller.ts': `
      @Controller('sessions/:sessionId/messages')
      export class MessageController {
        @Get() getMessages(${contract.messageListQueries.map((q, i) => `@Query('${q}') q${i}?: string`).join(',')}) {}
        @ChatScoped('fenced') @Get(':chatId/:messageId/receipts')
        getReceipts(@Param('sessionId') sessionId: string, @Param('chatId') chatId: string, @Param('messageId') messageId: string) {}
        ${Object.entries(contract.messageWriteRoles).map(([p, role], i) => {
          const method =
            p === 'send-text'
              ? 'sendText'
              : p === 'send-album'
                ? 'sendAlbum'
                : p === 'send-template'
                  ? 'sendTemplate'
                  : `send${i}`;
          const parameter =
            p === 'send-text'
              ? '@Body() dto: SendTextMessageDto'
              : p === 'send-album'
                ? '@Body() dto: SendAlbumMessageDto'
                : p === 'send-template'
                  ? '@Body() dto: SendTemplateMessageDto'
                  : '';
          const extra =
            p === 'send-album'
              ? "@ChatScoped('fenced') "
              : p === 'send-template'
                ? "@ChatScoped('fenced') @Capability(ApiKeyCapability.MESSAGES_SEND, ApiKeyCapability.TEMPLATES_READ) "
                : '';
          const once = contract.idempotentSendPaths.includes(p) ? ' @IdempotentSend()' : '';
          return `${extra}@RequireRole(${role}) @Post('${p}')${once} ${method}(${parameter}) {}`;
        }).join('\n')}
      }`,
    'src/modules/message/entities/send-idempotency-key.entity.ts': `
      @Entity('send_idempotency_keys')
      @Index('UQ_send_idempotency_keys_session_apikey_key', ['sessionId', 'apiKeyId', 'idempotencyKey'], { unique: true })
      export class SendIdempotencyKey {
        @Column() sessionId!: string;
        @Column({ default: '' }) apiKeyId!: string;
        @Column() idempotencyKey!: string;
      }`,
    'src/modules/webhook/webhook.controller.ts': `
      @Controller('sessions/:sessionId/webhooks')
      export class WebhookController {
        @Capability(ApiKeyCapability.WEBHOOKS_WRITE, ApiKeyCapability.MESSAGES_READ)
        @Post() @RequireRole(ApiKeyRole.OPERATOR)
        create(@Param('sessionId') sessionId: string, @Body() dto: CreateWebhookDto) {}
        @Capability(ApiKeyCapability.WEBHOOKS_READ) @Get() @RequireRole(ApiKeyRole.OPERATOR)
        findBySession(@Param('sessionId') sessionId: string) {}
        @Capability(ApiKeyCapability.WEBHOOKS_READ) @Get(':id') @RequireRole(ApiKeyRole.OPERATOR)
        findOne(@Param('sessionId') sessionId: string, @Param('id') id: string) {}
        @Capability(ApiKeyCapability.WEBHOOKS_WRITE) @Delete(':id') @RequireRole(ApiKeyRole.OPERATOR)
        delete(@Param('sessionId') sessionId: string, @Param('id') id: string) {}
      }`,
    'src/modules/webhook/utils/deliver-once.ts': `
      const sign = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest('hex');
      const headers = {
        ${contract.triggerWebhook.signing.filter((name) => name.startsWith('X-')).map((name) => `'${name}': ''`).join(',')}
      };`,
    'src/modules/webhook/filters/filter-types.ts': `
      export const MAX_CONDITIONS = ${contract.triggerWebhook.filterConditions};
      export const FILTER_FIELDS = { message: [
        ${contract.triggerWebhook.filterFields.map((field) => `{ field: '${field}', kind: 'id' }`).join(',')}
      ] };`,
    'src/modules/webhook/webhooks-list.controller.ts': `
      @Controller('webhooks')
      export class WebhooksListController {
        @Capability(ApiKeyCapability.WEBHOOKS_WRITE)
        @Post('delivery-failures/redrive')
        @RequireRole(ApiKeyRole.ADMIN)
        @ApiResponse({ status: 200, description: 'ok' })
        @ApiResponse({ status: 403, description: 'forbidden' })
        @ApiResponse({ status: 503, description: 'saturated' })
        redriveDeliveryFailures(@Body() dto: RedriveWebhookDeliveriesDto) {
          if (dto.sessionId) throw new ForbiddenException('out of scope');
        }
      }`,
    'src/modules/group/group.controller.ts': `
      @Controller('sessions/:sessionId/groups')
      export class GroupController {
        @Post() @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()
        create(@Body() dto: CreateGroupDto) {}
        @Put(':groupId/member-label') @RequireRole(ApiKeyRole.OPERATOR)
        setMemberLabel(@Body() dto: GroupMemberLabelDto) {}
      }`,
    'src/modules/status/status.controller.ts': `
      @Controller('sessions/:sessionId/status')
      export class StatusController {
        ${contract.statusIdempotentSendPaths.map((p, i) => `@Post('${p}') @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend() sendStatus${i}() {}`).join('\n')}
      }`,
    'src/modules/group/dto/group.dto.ts': `
      export const GROUP_MEMBER_LABEL_MAX_LENGTH = 30;
      export class GroupMemberLabelDto {
        @ToStrictString() @IsString()
        @Matches(new RegExp(\`^[\\\\s\\\\S]{0,\${GROUP_MEMBER_LABEL_MAX_LENGTH}}$\`), { message: 'Label is too long' })
        label!: string;
      }`,
    'src/modules/message/dto/send-message.dto.ts': `
      export const CUSTOM_PREVIEW_URL_MAX_LENGTH = 2048;
      export const CUSTOM_PREVIEW_TITLE_MAX_LENGTH = 256;
      export const CUSTOM_PREVIEW_DESCRIPTION_MAX_LENGTH = 1024;
      export const MEDIA_FILENAME_MAX_LENGTH = 255;
      export const MEDIA_CAPTION_MAX_LENGTH = 1024;
      export const ALBUM_MIN_ITEMS = 2;
      export const ALBUM_MAX_ITEMS = 30;
      export class CustomLinkPreviewDto {
        @ToStrictString() @IsString() @IsNotEmpty() @MaxLength(CUSTOM_PREVIEW_URL_MAX_LENGTH) url!: string;
        @ToStrictString() @IsString() @IsNotEmpty() @MaxLength(CUSTOM_PREVIEW_TITLE_MAX_LENGTH) title!: string;
        @IsOptional() @ToStrictString() @IsString() @MaxLength(CUSTOM_PREVIEW_DESCRIPTION_MAX_LENGTH) description?: string;
        @IsOptional() @IsMediaUrl<CustomLinkPreviewDto>({ignoreWhen: o => !!stripBase64DataUri(o.thumbnailBase64)}) thumbnailUrl?: string;
        @IsOptional() @ToStrictString() @IsString() thumbnailBase64?: string;
      }
      export class SendTextMessageDto {
        @IsOptional() @IsObject() @ValidateNested() @Type(() => CustomLinkPreviewDto)
        customLinkPreview?: CustomLinkPreviewDto;
      }
      export class SendMediaMessageDto {
        @IsOptional() @ToStrictString() @IsString() @MaxLength(MEDIA_FILENAME_MAX_LENGTH) filename?: string;
        @IsOptional() @ToStrictString() @IsString() @MaxLength(MEDIA_CAPTION_MAX_LENGTH) caption?: string;
      }
      export class AlbumItemDto {
        @IsOptional() @IsMediaUrl<AlbumItemDto>({ignoreWhen: o => !!stripBase64DataUri(o.base64)}) url?: string;
        @IsOptional() @ToStrictString() @IsString() base64?: string;
        @IsOptional() @ToStrictString() @IsString() mimetype?: string;
        @IsOptional() @ToStrictString() @IsString() @MaxLength(MEDIA_FILENAME_MAX_LENGTH) filename?: string;
        @IsOptional() @ToStrictString() @IsString() @MaxLength(MEDIA_CAPTION_MAX_LENGTH) caption?: string;
      }
      export class SendAlbumMessageDto {
        @ToStrictArray() @IsArray() @ArrayMinSize(ALBUM_MIN_ITEMS) @ArrayMaxSize(ALBUM_MAX_ITEMS)
        @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => AlbumItemDto)
        items!: AlbumItemDto[];
      }
      export class AlbumResponseDto {
        @ApiProperty() albumId!: string;
        @ApiProperty() messages!: MessageResponseDto[];
      }`,
    'src/modules/message/album-partial-send.error.ts': `
      export const ALBUM_PARTIALLY_SENT = 'ALBUM_PARTIALLY_SENT';`,
    'src/engine/interfaces/whatsapp-engine.interface.ts': `
      export interface IncomingMessage {
        album?: { id: string; index?: number };
        hdCopyOf?: string;
        adReferral?: AdReferral;
      }
      export interface AdReferral {
        sourceType?: string;
        sourceId?: string;
        sourceUrl?: string;
        sourceApp?: string;
        title?: string;
        body?: string;
        mediaType?: 'image' | 'video';
        thumbnailUrl?: string;
        ctwaClid?: string;
        greetingMessageBody?: string;
        automatedGreetingMessageShown?: boolean;
        showAdAttribution?: boolean;
        conversionSource?: string;
        entryPointConversionSource?: string;
        entryPointConversionApp?: string;
        entryPointConversionExternalSource?: string;
        entryPointConversionExternalMedium?: string;
      }`,
    'src/modules/search/search.controller.ts': `
      @Controller('search') export class SearchController {
        @Get() @RequireRole(ApiKeyRole.OPERATOR) search(@Query() dto: SearchQueryDto) {}
      }`,
    'src/modules/search/search.constants.ts': `
      export const SEARCH_QUERY_MAX_LENGTH = 1000;
      export const SEARCH_MATCH_MODES = ['word', 'contains'] as const satisfies readonly SearchMatch[];`,
    'src/modules/search/dto/search-query.dto.ts': `
      export class SearchQueryDto {
        @ToStrictString() @IsString() @IsNotEmpty() @MaxLength(SEARCH_QUERY_MAX_LENGTH) @NoNulCharacter() q!: string;
        @IsOptional() @IsIn(SEARCH_MATCH_MODES) match?: SearchMatch;
        @IsOptional() @ToStrictString() @IsString() @NoNulCharacter() sessionId?: string;
        @IsOptional() @ToStrictString() @IsString() @NoNulCharacter() chatId?: string;
        @IsOptional() @ToStrictString() @IsString() @NoNulCharacter() from?: string;
        direction?: MessageDirection;
        @IsOptional() @ToStrictString() @IsString() @NoNulCharacter() type?: MessageType;
        dateFrom?: number; dateTo?: number; limit?: number; offset?: number;
      }`,
    'src/modules/contact/contact.controller.ts': `
      @Controller('sessions/:sessionId/contacts')
      export class ContactController {
        @Get(':number/lid') @RequireRole(ApiKeyRole.OPERATOR)
        getContactLid(@Param('sessionId') sessionId: string, @Param('number') number: string) {}
      }`,
    'src/modules/session/dto/recognised-session-config.validator.ts': `
      const RECOGNISED_KEYS = ['autoRejectCalls', 'maxReconnectAttempts', 'reconnectBaseDelay', 'linkPreview', 'quietHours', 'minGapMs', 'maxPerHour'] as const;
      export const MAX_SESSION_CONFIG_BYTES = 16 * 1024;`,
    'src/modules/message/dto/bulk-message.dto.ts': `
      export const BULK_MESSAGES_MAX = 100;
      export class SendBulkMessageDto {
        @ToStrictArray() @IsArray() @ArrayMaxSize(BULK_MESSAGES_MAX) @IsObject({ each: true }) @ValidateNested({ each: true })
        messages!: BulkMessageItemDto[];
      }`,
    'src/modules/message/dto/message-responses.dto.ts': `
      export class ChatHistoryMessageDto {
        @ApiPropertyOptional() isForwarded?: boolean;
        @ApiPropertyOptional() forwardingScore?: number;
      }`,
    'src/modules/session/dto/chat-summary.dto.ts': `
      export class ChatSummaryDto {
        @ApiPropertyOptional() phone?: string;
      }`,
    'src/modules/session/session.controller.ts': `
      @Controller('sessions')
      export class SessionController {
        @Post(':sessionId/start') @RequireRole(ApiKeyRole.OPERATOR)
        start(@Param('sessionId', SessionIdPipe) id: string, @Query('relink') relink?: string | string[]) {}
        @Get(':sessionId/proxy') @RequireRole(ApiKeyRole.ADMIN) @RequireUnscopedKey()
        getProxy(@Param('sessionId', SessionIdPipe) id: string) {}
      }`,
    'src/modules/session/session-engine-controls.ts': `
      export class SessionCredentialsMissingException extends ConflictException {
        constructor(sessionId: string, pairedNodeId?: string | null) {
          super({
            statusCode: HttpStatus.CONFLICT,
            error: 'Conflict',
            code: 'SESSION_CREDENTIALS_ON_OTHER_NODE',
            ...(pairedNodeId ? { pairedNodeId } : {}),
            message: 'Session has stored credentials on another node',
          });
        }
      }
      export class SessionCredentialsSupersededException extends ConflictException {
        constructor(sessionId: string, pairedNodeId?: string | null) {
          super({
            statusCode: HttpStatus.CONFLICT,
            error: 'Conflict',
            code: 'SESSION_CREDENTIALS_SUPERSEDED',
            ...(pairedNodeId ? { pairedNodeId } : {}),
            message: 'Session credentials on this node differ from the last READY set',
          });
        }
      }`,
    'src/modules/session/push-name.util.ts': `
      export const SESSION_PUSH_NAME_MAX_LENGTH = 100;`,
    'src/modules/catalog/catalog.service.ts': `
      export class CatalogService {
        async sendProduct(sessionId: string, to: string, productId: string, body?: string) {
          try {
            return {};
          } catch (error) {
            throw clientFacingSsrfError(error);
          }
        }
      }`,
    'src/modules/session/dto/session-actions-response.dto.ts': `
      export class SessionsOverviewResponseDto {
        @ApiPropertyOptional({ type: () => SessionMemoryUsageDto })
        memoryUsage?: SessionMemoryUsageDto;
      }`,
    'src/modules/session/dto/session-response.dto.ts': `
      export class AccountRestrictionDto {
        @ApiProperty({ enum: ['reachout_timelock', 'tos_block', 'proxy_block', 'passkey_required'] })
        kind!: 'reachout_timelock' | 'tos_block' | 'proxy_block' | 'passkey_required';
      }`,
  };
}

// Stands in for GitHub: every file gets the listed answers in turn, and the last one from then on.
const downloadStub = `data:text/javascript,${encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  const answers = process.env.CONTRACT_ANSWERS.split(',');
  const calls = new Map();
  globalThis.fetch = async (url) => {
    if (!url.startsWith(process.env.CONTRACT_SOURCES)) throw new Error('not the pinned sources: ' + url);
    const path = new URL(url).pathname.split('/').slice(4).join('/');
    const call = calls.get(path) ?? 0;
    calls.set(path, call + 1);
    const answer = answers[Math.min(call, answers.length - 1)];
    if (answer === 'throw') throw new Error('socket hang up');
    const body = answer === '200' ? await readFile(process.env.CONTRACT_DIR + '/' + path, 'utf8') : '';
    return new Response(body, { status: Number(answer) });
  };
`)}`;

function checkContract(t, change, answers) {
  const dir = mkdtempSync(join(tmpdir(), 'openwa-contract-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = upstreamSources();
  change?.(files);
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), source);
  }
  const script = 'scripts/check-openwa-contract.mjs';
  return spawnSync(process.execPath, answers ? ['--import', downloadStub, script] : [script, dir], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: {
      ...process.env,
      CONTRACT_DIR: dir,
      CONTRACT_ANSWERS: answers ?? '',
      CONTRACT_SOURCES: `https://raw.githubusercontent.com/${snapshot.repository}/${snapshot.commit}/`,
    },
  });
}

test('the contract checker accepts a complete source contract', (t) => {
  const result = checkContract(t);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes(snapshot.version), result.stdout);
  // A directory holds whatever it holds: the line names it, not the pinned commit.
  assert.match(result.stdout, /matches the sources in /);
  assert.ok(!result.stdout.includes(snapshot.commit), result.stdout);
});

for (const [label, answers, refusal] of [
  ['tries a download three times when GitHub answers 503', '503,503,200'],
  ['tries a download again when GitHub answers 429', '429,200'],
  ['tries a download again when the connection fails', 'throw,200'],
  ['gives up on a download after three 503 answers', '503,503,503,200', /^src\/.+: HTTP 503$/m],
  ['gives up on a download after three failed connections', 'throw,throw,throw,200', /^src\/.+: socket hang up$/m],
  ['does not repeat a download GitHub answers with 404', '404,200', /^src\/.+: HTTP 404$/m],
]) {
  test(`the contract checker ${label}`, (t) => {
    const result = checkContract(t, undefined, answers);
    if (!refusal) return assert.equal(result.status, 0, result.stderr);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, refusal);
  });
}

test('the contract checker names the sources it pins, for a runner to fetch', () => {
  const result = spawnSync(process.execPath, ['scripts/check-openwa-contract.mjs', '--pinned'], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    `repository=${snapshot.repository}\ntag=v${snapshot.version}\ncommit=${snapshot.commit}\n`,
  );
});

// The script reads the fixture beside itself, so what it does with another one is shown on a copy of both.
function pinnedWith(t, change) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'openwa-pin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'test', 'fixtures'), { recursive: true });
  const script = join('scripts', 'check-openwa-contract.mjs');
  copyFileSync(join(root, script), join(dir, script));
  writeFileSync(join(dir, 'test', 'fixtures', fixtureFile), JSON.stringify({ ...snapshot, ...change }));
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'junction');
  return spawnSync(process.execPath, [script, '--pinned'], { cwd: dir, encoding: 'utf8' });
}

test('the contract checker names the pin of a copied fixture', (t) => {
  const result = pinnedWith(t, {});
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.split('\n').length, 4);
});

for (const [label, change] of [
  ['another repository', { repository: 'someone-else/OpenWA' }],
  ['a repository that spans two lines', { repository: `${snapshot.repository}\ncommit=x` }],
  ['a branch for a commit', { commit: 'main' }],
  ['a short commit id', { commit: snapshot.commit.slice(0, 7) }],
  ['a commit id in upper case', { commit: snapshot.commit.toUpperCase() }],
  ['a commit that spans two lines', { commit: `${snapshot.commit}\nrepository=someone-else/OpenWA` }],
  ['a branch for a version', { version: 'main' }],
  ['a version that spans two lines', { version: `${snapshot.version}\ntag=v9.9.9` }],
]) {
  test(`the contract checker refuses a fixture that pins ${label}`, (t) => {
    const result = pinnedWith(t, change);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^The fixture is refused: the fixture /);
  });
}

test('OpenWA 0.33.0 exposes every supported API key blocklist option', () => {
  const fields = properties.find((p) => p.name === 'keyFields');
  const denied = fields.options.find((p) => p.name === 'deniedPermissions');
  assert.equal(denied.type, 'multiOptions');
  assert.deepEqual(denied.default, []);
  assert.deepEqual(denied.options.map((o) => o.value).sort(), [...snapshot.contract.apiKeyCapabilities].sort());
});

test('the pre-existing contract is preserved from OpenWA 0.33.0', () => {
  const previous = JSON.parse(readFileSync(new URL('./fixtures/openwa-0.33.0.json', import.meta.url)));
  for (const [name, value] of Object.entries(previous.contract)) {
    if (name === 'idempotentSendPaths') {
      assert.deepEqual(
        snapshot.contract.idempotentSendPaths,
        [...value, 'send-album'].sort(),
        name,
      );
      continue;
    }
    // OpenWA 0.37.0 adds chat.update, and the events cap grows with the catalog.
    if (name === 'webhookEvents') {
      assert.deepEqual(snapshot.contract.webhookEvents, [...value, 'chat.update'].sort(), name);
      continue;
    }
    if (name === 'webhookEventsBounds') {
      assert.deepEqual(
        snapshot.contract.webhookEventsBounds,
        { ...value, ArrayMaxSize: [value.ArrayMaxSize[0] + 1] },
        name,
      );
      continue;
    }
    // OpenWA 0.41.3 adds the quietHours session config key, and 0.43.0 minGapMs and maxPerHour.
    if (name === 'sessionConfigKeys') {
      assert.deepEqual(
        snapshot.contract.sessionConfigKeys,
        [...value, 'quietHours', 'minGapMs', 'maxPerHour'].sort(),
        name,
      );
      continue;
    }
    // OpenWA 0.38.0 adds @NoNulCharacter() to the string filter parameters of SearchQueryDto.
    if (name === 'search') {
      assert.deepEqual(
        snapshot.contract.search,
        {
          ...value,
          fields: {
            ...value.fields,
            sessionId: { IsOptional: [], IsString: [], NoNulCharacter: [] },
            chatId: { IsOptional: [], IsString: [], NoNulCharacter: [] },
            from: { IsOptional: [], IsString: [], NoNulCharacter: [] },
            type: { IsOptional: [], IsString: [], NoNulCharacter: [] },
          },
        },
        name,
      );
      continue;
    }
    // OpenWA 0.41.0 adds @MinLength(1) to sessionId, 403 out-of-scope ForbiddenException, and 503 saturated response.
    if (name === 'redrive') {
      assert.deepEqual(
        snapshot.contract.redrive,
        {
          ...value,
          capabilities: ['ApiKeyCapability.WEBHOOKS_WRITE'],
          responseStatuses: [200, 403, 503],
          outOfScopeError: 'ForbiddenException',
          fields: {
            ...value.fields,
            sessionId: { ...value.fields.sessionId, MinLength: [1] },
          },
        },
        name,
      );
      continue;
    }
    assert.deepEqual(snapshot.contract[name], value, name);
  }
});

for (const [label, file, before, after] of [
  ['send album min items', 'src/modules/message/dto/send-message.dto.ts', 'ALBUM_MIN_ITEMS = 2', 'ALBUM_MIN_ITEMS = 1'],
  ['send album max items', 'src/modules/message/dto/send-message.dto.ts', 'ALBUM_MAX_ITEMS = 30', 'ALBUM_MAX_ITEMS = 20'],
  ['send album item object validator', 'src/modules/message/dto/send-message.dto.ts', '@IsObject({ each: true }) @ValidateNested({ each: true })', '@ValidateNested({ each: true })'],
  ['send album nested item type', 'src/modules/message/dto/send-message.dto.ts', '@Type(() => AlbumItemDto)', '@Type(() => SendMediaMessageDto)'],
  ['send album item caption field', 'src/modules/message/dto/send-message.dto.ts', '@MaxLength(MEDIA_CAPTION_MAX_LENGTH) caption?: string;\n      }\n      export class SendAlbumMessageDto', '@MaxLength(MEDIA_FILENAME_MAX_LENGTH) caption?: string;\n      }\n      export class SendAlbumMessageDto'],
  ['send album response albumId', 'src/modules/message/dto/send-message.dto.ts', '@ApiProperty() albumId!: string;', '@ApiProperty() id!: string;'],
  ['send album role', 'src/modules/message/message.controller.ts', "@ChatScoped('fenced') @RequireRole(ApiKeyRole.OPERATOR) @Post('send-album')", "@ChatScoped('fenced') @RequireRole(ApiKeyRole.ADMIN) @Post('send-album')"],
  ['send album chat scope', 'src/modules/message/message.controller.ts', "@ChatScoped('fenced') @RequireRole(ApiKeyRole.OPERATOR) @Post('send-album')", "@RequireRole(ApiKeyRole.OPERATOR) @Post('send-album')"],
  ['send album partial send error code', 'src/modules/message/album-partial-send.error.ts', "ALBUM_PARTIALLY_SENT = 'ALBUM_PARTIALLY_SENT'", "ALBUM_PARTIALLY_SENT = 'ALBUM_FAILED'"],
  ['incoming message album field', 'src/engine/interfaces/whatsapp-engine.interface.ts', 'album?: { id: string; index?: number };', ''],
  ['incoming message hdCopyOf field', 'src/engine/interfaces/whatsapp-engine.interface.ts', 'hdCopyOf?: string;', ''],
  ['incoming message adReferral field', 'src/engine/interfaces/whatsapp-engine.interface.ts', 'adReferral?: AdReferral;', ''],
  ['ad referral ctwaClid field', 'src/engine/interfaces/whatsapp-engine.interface.ts', 'ctwaClid?: string;', ''],
  ['search sessionId NUL validation', 'src/modules/search/dto/search-query.dto.ts', '@NoNulCharacter() sessionId?: string;', 'sessionId?: string;'],
  ['API key capability catalog', 'src/modules/auth/api-key-permissions.ts', 'messages:send', 'messages:deliver'],
  ['API key capability enumeration', 'src/modules/auth/api-key-permissions.ts', 'Object.values(ApiKeyCapability)', '[]'],
  ['API key blocklist field', 'src/modules/auth/dto/api-key.dto.ts', 'deniedPermissions?: ApiKeyCapability[];', ''],
  ['API key blocklist uniqueness', 'src/modules/auth/dto/api-key.dto.ts', '@ArrayUnique()', ''],
  ['API key blocklist item validation', 'src/modules/auth/dto/api-key.dto.ts', '@IsEnum(ApiKeyCapability, { each: true })', '@IsEnum(ApiKeyCapability)'],
  ['API key blocklist cap', 'src/modules/auth/dto/api-key.dto.ts', '@ArrayMaxSize(API_KEY_CAPABILITIES.length)', '@ArrayMaxSize(46)'],
  ['API key IP list cap', 'src/modules/auth/dto/api-key.dto.ts', 'ALLOWED_IPS_MAX = 2000', 'ALLOWED_IPS_MAX = 1000'],
  ['API key session list cap', 'src/modules/auth/dto/api-key.dto.ts', 'ALLOWED_SESSIONS_MAX = 2000', 'ALLOWED_SESSIONS_MAX = 1000'],
  ['API key chat list cap', 'src/modules/auth/dto/api-key.dto.ts', 'ALLOWED_CHATS_MAX = 2000', 'ALLOWED_CHATS_MAX = 1000'],
  ['API key list cap missing on create', 'src/modules/auth/dto/api-key.dto.ts', '@ArrayMaxSize(ALLOWED_IPS_MAX) ', ''],
  ['API key validation route', 'src/modules/auth/auth-validate.controller.ts', "@Post('validate')", "@Get('validate')"],
  ['API key validation capability exemption', 'src/modules/auth/auth-validate.controller.ts', '@CapabilityAgnostic()', ''],
  ['API key validation authentication', 'src/modules/auth/auth-validate.controller.ts', "@Post('validate')", "@Public() @Post('validate')"],
  ...['CreateApiKeyDto', 'UpdateApiKeyDto', 'ApiKeyResponseDto', 'ValidateApiKeyResponseDto'].map((name) =>
    [`${name} presence`, 'src/modules/auth/dto/api-key.dto.ts', `export class ${name} {`, `export class Ignored${name} {`],
  ),
  ['session getProxy method', 'src/modules/session/session.controller.ts', "@Get(':sessionId/proxy')", "@Post(':sessionId/proxy')"],
  ['session getProxy path', 'src/modules/session/session.controller.ts', ':sessionId/proxy', ':sessionId/egress'],
  ['session getProxy role', 'src/modules/session/session.controller.ts', '@RequireRole(ApiKeyRole.ADMIN)', '@RequireRole(ApiKeyRole.OPERATOR)'],
  ['session getProxy unscoped requirement', 'src/modules/session/session.controller.ts', '@RequireUnscopedKey()', ''],
  ['session start method', 'src/modules/session/session.controller.ts', "@Post(':sessionId/start')", "@Put(':sessionId/start')"],
  ['session start path', 'src/modules/session/session.controller.ts', ':sessionId/start', ':sessionId/boot'],
  ['session start role', 'src/modules/session/session.controller.ts', "@Post(':sessionId/start') @RequireRole(ApiKeyRole.OPERATOR)", "@Post(':sessionId/start') @RequireRole(ApiKeyRole.ADMIN)"],
  ['session start relink query', 'src/modules/session/session.controller.ts', "@Query('relink')", "@Query('force')"],
  ['session credentials missing base class', 'src/modules/session/session-engine-controls.ts', 'extends ConflictException', 'extends BadRequestException'],
  ['session credentials missing status code', 'src/modules/session/session-engine-controls.ts', 'HttpStatus.CONFLICT', 'HttpStatus.BAD_REQUEST'],
  ['session credentials missing error code', 'src/modules/session/session-engine-controls.ts', "code: 'SESSION_CREDENTIALS_ON_OTHER_NODE'", "code: 'SESSION_ELSEWHERE'"],
  ['session credentials superseded base class', 'src/modules/session/session-engine-controls.ts', 'SessionCredentialsSupersededException extends ConflictException', 'SessionCredentialsSupersededException extends BadRequestException'],
  ['session credentials superseded status code', 'src/modules/session/session-engine-controls.ts', "statusCode: HttpStatus.CONFLICT,\n            error: 'Conflict',\n            code: 'SESSION_CREDENTIALS_SUPERSEDED'", "statusCode: HttpStatus.BAD_REQUEST,\n            error: 'Conflict',\n            code: 'SESSION_CREDENTIALS_SUPERSEDED'"],
  ['session credentials superseded error code', 'src/modules/session/session-engine-controls.ts', "code: 'SESSION_CREDENTIALS_SUPERSEDED'", "code: 'SESSION_SUPERSEDED_OTHER'"],
  ['status route prefix', 'src/modules/status/status.controller.ts', "@Controller('sessions/:sessionId/status')", "@Controller('other')"],
  ['status idempotent send', 'src/modules/status/status.controller.ts', "@Post('send-text') @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()", "@Post('send-text') @RequireRole(ApiKeyRole.OPERATOR)"],
  ['group create method', 'src/modules/group/group.controller.ts', '@Post() @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()', '@Put() @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()'],
  ['group create idempotent send', 'src/modules/group/group.controller.ts', '@Post() @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()', '@Post() @RequireRole(ApiKeyRole.OPERATOR)'],
  ['group create role', 'src/modules/group/group.controller.ts', '@Post() @RequireRole(ApiKeyRole.OPERATOR) @IdempotentSend()', '@Post() @RequireRole(ApiKeyRole.ADMIN) @IdempotentSend()'],
  ['group create body validation', 'src/modules/group/group.controller.ts', '@Body() dto: CreateGroupDto', '@Body() dto: unknown'],
  ['session pushName max length', 'src/modules/session/push-name.util.ts', 'SESSION_PUSH_NAME_MAX_LENGTH = 100', 'SESSION_PUSH_NAME_MAX_LENGTH = 64'],
  ['catalog sendProduct SSRF wrapper', 'src/modules/catalog/catalog.service.ts', 'throw clientFacingSsrfError(error);', 'throw error;'],
  ['sessions overview memoryUsage field', 'src/modules/session/dto/session-actions-response.dto.ts', 'memoryUsage?: SessionMemoryUsageDto;', ''],
  ['sessions overview memoryUsage optionality', 'src/modules/session/dto/session-actions-response.dto.ts', 'memoryUsage?: SessionMemoryUsageDto;', 'memoryUsage!: SessionMemoryUsageDto;'],
  ['sessions overview memoryUsage type', 'src/modules/session/dto/session-actions-response.dto.ts', 'memoryUsage?: SessionMemoryUsageDto;', 'memoryUsage?: string;'],
  ['sessions overview memoryUsage decorator', 'src/modules/session/dto/session-actions-response.dto.ts', '@ApiPropertyOptional({ type: () => SessionMemoryUsageDto })', ''],
  ['account restriction passkey_required enum', 'src/modules/session/dto/session-response.dto.ts', "'reachout_timelock', 'tos_block', 'proxy_block', 'passkey_required'", "'reachout_timelock', 'tos_block', 'proxy_block'"],
  ['account restriction passkey_required union', 'src/modules/session/dto/session-response.dto.ts', "'reachout_timelock' | 'tos_block' | 'proxy_block' | 'passkey_required'", "'reachout_timelock' | 'tos_block' | 'proxy_block'"],
  ['send media filename cap', 'src/modules/message/dto/send-message.dto.ts', 'MEDIA_FILENAME_MAX_LENGTH = 255', 'MEDIA_FILENAME_MAX_LENGTH = 200'],
  ['send media caption cap', 'src/modules/message/dto/send-message.dto.ts', 'MEDIA_CAPTION_MAX_LENGTH = 1024', 'MEDIA_CAPTION_MAX_LENGTH = 512'],
  ['chat history isForwarded field', 'src/modules/message/dto/message-responses.dto.ts', 'isForwarded?: boolean;', ''],
  ['chat history isForwarded optionality', 'src/modules/message/dto/message-responses.dto.ts', 'isForwarded?: boolean;', 'isForwarded!: boolean;'],
  ['chat history isForwarded type', 'src/modules/message/dto/message-responses.dto.ts', 'isForwarded?: boolean;', 'isForwarded?: string;'],
  ['chat history isForwarded decorator', 'src/modules/message/dto/message-responses.dto.ts', '@ApiPropertyOptional() isForwarded?: boolean;', 'isForwarded?: boolean;'],
  ['chat history forwardingScore field', 'src/modules/message/dto/message-responses.dto.ts', 'forwardingScore?: number;', ''],
  ['chat history forwardingScore optionality', 'src/modules/message/dto/message-responses.dto.ts', 'forwardingScore?: number;', 'forwardingScore!: number;'],
  ['chat history forwardingScore type', 'src/modules/message/dto/message-responses.dto.ts', 'forwardingScore?: number;', 'forwardingScore?: string;'],
  ['chat history forwardingScore decorator', 'src/modules/message/dto/message-responses.dto.ts', '@ApiPropertyOptional() forwardingScore?: number;', 'forwardingScore?: number;'],
  ['contact LID method', 'src/modules/contact/contact.controller.ts', "@Get(':number/lid')", "@Post(':number/lid')"],
  ['contact LID path', 'src/modules/contact/contact.controller.ts', ':number/lid', ':number/privacy-id'],
  ['contact LID permission', 'src/modules/contact/contact.controller.ts', 'ApiKeyRole.OPERATOR', 'ApiKeyRole.ADMIN'],
  ['contact LID params', 'src/modules/contact/contact.controller.ts', "@Param('number')", "@Param('contactId')"],
  ['message receipts method', 'src/modules/message/message.controller.ts', "@Get(':chatId/:messageId/receipts')", "@Post(':chatId/:messageId/receipts')"],
  ['message receipts path', 'src/modules/message/message.controller.ts', ':chatId/:messageId/receipts', ':chatId/:messageId/acks'],
  ['message receipts chat scope', 'src/modules/message/message.controller.ts', "@ChatScoped('fenced') @Get(':chatId/:messageId/receipts')", "@Get(':chatId/:messageId/receipts')"],
  ['message receipts params', 'src/modules/message/message.controller.ts', "@Param('messageId')", "@Param('id')"],
  ['session config key list', 'src/modules/session/dto/recognised-session-config.validator.ts', "'linkPreview', 'quietHours', 'minGapMs'", "'linkPreview', 'quietHours'"],
  ['session config extra key', 'src/modules/session/dto/recognised-session-config.validator.ts', "'quietHours'", "'quietHours', 'proxyUrl'"],
  ['chat summary phone field', 'src/modules/session/dto/chat-summary.dto.ts', 'phone?: string;', ''],
  ['chat summary phone optionality', 'src/modules/session/dto/chat-summary.dto.ts', 'phone?: string;', 'phone!: string;'],
  ['chat summary phone type', 'src/modules/session/dto/chat-summary.dto.ts', 'phone?: string;', 'phone?: number;'],
  ['chat summary phone decorator', 'src/modules/session/dto/chat-summary.dto.ts', '@ApiPropertyOptional() phone?: string;', 'phone?: string;'],
  ['session config byte limit', 'src/modules/session/dto/recognised-session-config.validator.ts', '16 * 1024', '32 * 1024'],
  ['bulk message item object validator', 'src/modules/message/dto/bulk-message.dto.ts', '@IsObject({ each: true })', ''],
  ['bulk message max size', 'src/modules/message/dto/bulk-message.dto.ts', 'BULK_MESSAGES_MAX = 100', 'BULK_MESSAGES_MAX = 50'],
  ['webhook create events max size', 'src/modules/webhook/dto/webhook.dto.ts', 'export class CreateWebhookDto {\n        @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length + 1)', 'export class CreateWebhookDto {\n        @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length)'],
  ['webhook update events max size', 'src/modules/webhook/dto/webhook.dto.ts', 'export class UpdateWebhookDto {\n        @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length + 1)', 'export class UpdateWebhookDto {\n        @IsArray() @ArrayMinSize(1) @ArrayMaxSize(WEBHOOK_EVENTS.length)'],
  ['webhook create events wildcard', 'src/modules/webhook/dto/webhook.dto.ts', "(WEBHOOK_EVENTS.length + 1)\n        @IsIn([...WEBHOOK_EVENTS, '*'], { each: true }) events?: string[];\n        @MaxCodePoints", "(WEBHOOK_EVENTS.length + 1)\n        @IsIn(WEBHOOK_EVENTS, { each: true }) events?: string[];\n        @MaxCodePoints"],
  ['webhook reserved event', 'src/modules/webhook/dto/webhook.dto.ts', 'WEBHOOK_RESERVED_EVENTS = []', "WEBHOOK_RESERVED_EVENTS = ['group.leave']"],
  ['album item type length', 'src/modules/message/dto/send-message.dto.ts', '@IsString() mimetype?: string;', '@IsString() @MaxCodePoints(20) mimetype?: string;'],
  ['search query rule', 'src/modules/search/dto/search-query.dto.ts', '@NoNulCharacter() q!: string;', '@NoNulCharacter() @Validate(IsOneWord) q!: string;'],
  ['member label method', 'src/modules/group/group.controller.ts', "@Put(':groupId/member-label')", "@Post(':groupId/member-label')"],
  ['member label path', 'src/modules/group/group.controller.ts', ':groupId/member-label', ':groupId/label'],
  ['member label permission', 'src/modules/group/group.controller.ts', 'ApiKeyRole.OPERATOR', 'ApiKeyRole.ADMIN'],
  ['member label body', 'src/modules/group/group.controller.ts', '@Body() dto: GroupMemberLabelDto', '@Body() dto: unknown'],
  ['member label body extraction', 'src/modules/group/group.controller.ts', '@Body() dto: GroupMemberLabelDto', "@Body('label') dto: GroupMemberLabelDto"],
  ['member label cap', 'src/modules/group/dto/group.dto.ts', 'MAX_LENGTH = 30', 'MAX_LENGTH = 31'],
  ['member label code units', 'src/modules/group/dto/group.dto.ts', '}}$`)', '}}$`, \'u\')'],
  ['preview thumbnail field', 'src/modules/message/dto/send-message.dto.ts', 'thumbnailBase64?: string;', ''],
  ['preview optional thumbnail', 'src/modules/message/dto/send-message.dto.ts', '@IsOptional() @ToStrictString() @IsString() thumbnailBase64', '@ToStrictString() @IsString() thumbnailBase64'],
  ['preview title length', 'src/modules/message/dto/send-message.dto.ts', 'TITLE_MAX_LENGTH = 256', 'TITLE_MAX_LENGTH = 257'],
  ['search modes', 'src/modules/search/search.constants.ts', "['word', 'contains']", "['word', 'prefix']"],
  ['search query limit', 'src/modules/search/search.constants.ts', 'MAX_LENGTH = 1000', 'MAX_LENGTH = 1001'],
  ['search NUL validation', 'src/modules/search/dto/search-query.dto.ts', '@NoNulCharacter()', ''],
  ['search query field', 'src/modules/search/dto/search-query.dto.ts', 'match?: SearchMatch;', ''],
  ['search query validation', 'src/modules/search/search.controller.ts', '@Query() dto: SearchQueryDto', '@Query() dto: unknown'],
  ['search query extraction', 'src/modules/search/search.controller.ts', '@Query() dto: SearchQueryDto', "@Query('q') dto: SearchQueryDto"],
  ['send text role', 'src/modules/message/message.controller.ts', "@RequireRole(ApiKeyRole.OPERATOR) @Post('send-text')", "@RequireRole(ApiKeyRole.ADMIN) @Post('send-text')"],
  ['send image role', 'src/modules/message/message.controller.ts', "@RequireRole(ApiKeyRole.OPERATOR) @Post('send-image')", "@RequireRole(ApiKeyRole.ADMIN) @Post('send-image')"],
  ['validator the checker does not know', 'src/modules/webhook/dto/webhook.dto.ts', '@MinLength(1) @MaxLength(128) sessionId?: string;', '@IsUUID() @MinLength(1) @MaxLength(128) sessionId?: string;'],
  ['send text body extraction', 'src/modules/message/message.controller.ts', '@Body() dto: SendTextMessageDto', "@Body('payload') dto: SendTextMessageDto"],
  ['send text body validation', 'src/modules/message/message.controller.ts', '@Body() dto: SendTextMessageDto', '@Body() dto: unknown'],
  ['event catalog', 'src/modules/webhook/dto/webhook.dto.ts', '"event.response",', ''],
  [
    'message filters',
    'src/modules/message/message.controller.ts',
    "@Query('since')",
    "@Query('other')",
  ],
  [
    'idempotent send',
    'src/modules/message/message.controller.ts',
    "@Post('reply') @IdempotentSend()",
    "@Post('reply')",
  ],
  [
    'redrive permission',
    'src/modules/webhook/webhooks-list.controller.ts',
    'ApiKeyRole.ADMIN',
    'ApiKeyRole.OPERATOR',
  ],
  ['redrive limit', 'src/modules/webhook/dto/webhook.dto.ts', '@Max(500)', '@Max(501)'],
  [
    'message route prefix',
    'src/modules/message/message.controller.ts',
    "@Controller('sessions/:sessionId/messages')",
    "@Controller('other')",
  ],
  [
    'webhook route prefix',
    'src/modules/webhook/webhooks-list.controller.ts',
    "@Controller('webhooks')",
    "@Controller('other')",
  ],
  ['session webhook route prefix', 'src/modules/webhook/webhook.controller.ts', "@Controller('sessions/:sessionId/webhooks')", "@Controller('sessions/:sessionId/hooks')"],
  ['webhook create role', 'src/modules/webhook/webhook.controller.ts', '@Post() @RequireRole(ApiKeyRole.OPERATOR)', '@Post() @RequireRole(ApiKeyRole.ADMIN)'],
  ['webhook create capabilities', 'src/modules/webhook/webhook.controller.ts', 'ApiKeyCapability.MESSAGES_READ)', 'ApiKeyCapability.MESSAGES_READ, ApiKeyCapability.INFRA_READ)'],
  ['webhook secret floor', 'src/modules/webhook/dto/webhook.dto.ts', '@MinLength(16)', '@MinLength(32)'],
  ['webhook secret name', 'src/modules/webhook/dto/webhook.dto.ts', 'secret?: string;', 'signingSecret?: string;'],
  ['webhook signature header', 'src/modules/webhook/utils/deliver-once.ts', 'X-OpenWA-Signature', 'X-Gateway-Signature'],
  ['webhook signature algorithm', 'src/modules/webhook/utils/deliver-once.ts', 'sha256', 'sha512'],
  ['webhook filter field', 'src/modules/webhook/filters/filter-types.ts', "field: 'chatId'", "field: 'conversation'"],
  ['webhook filter condition cap', 'src/modules/webhook/filters/filter-types.ts', 'MAX_CONDITIONS = 20', 'MAX_CONDITIONS = 5'],
  ['redrive array type', 'src/modules/webhook/dto/webhook.dto.ts', '@IsArray()', ''],
  ['redrive integer type', 'src/modules/webhook/dto/webhook.dto.ts', '@IsInt()', ''],
  ['redrive string type', 'src/modules/webhook/dto/webhook.dto.ts', '@IsString()', ''],
  ['redrive optional field', 'src/modules/webhook/dto/webhook.dto.ts', '@IsOptional()', ''],
  [
    'redrive ID item type',
    'src/modules/webhook/dto/webhook.dto.ts',
    '@IsString({each: true})',
    '@IsString()',
  ],
  [
    'redrive ID item length',
    'src/modules/webhook/dto/webhook.dto.ts',
    '@MaxLength(128, {each: true})',
    '@MaxLength(128)',
  ],
  [
    'redrive body validation',
    'src/modules/webhook/webhooks-list.controller.ts',
    '@Body() dto: RedriveWebhookDeliveriesDto',
    '@Body() dto: unknown',
  ],
  ['send template capabilities', 'src/modules/message/message.controller.ts', '@Capability(ApiKeyCapability.MESSAGES_SEND, ApiKeyCapability.TEMPLATES_READ)', '@Capability(ApiKeyCapability.MESSAGES_SEND)'],
  ['send idempotency key unique tuple', 'src/modules/message/entities/send-idempotency-key.entity.ts', "['sessionId', 'apiKeyId', 'idempotencyKey']", "['sessionId', 'idempotencyKey']"],
  ['send idempotency key apiKeyId column', 'src/modules/message/entities/send-idempotency-key.entity.ts', "@Column({ default: '' }) apiKeyId!: string;", ''],
  ['send idempotency key apiKeyId @Column decorator', 'src/modules/message/entities/send-idempotency-key.entity.ts', "@Column({ default: '' }) apiKeyId!: string;", 'apiKeyId!: string;'],
  ['send idempotency key apiKeyId non-nullable', 'src/modules/message/entities/send-idempotency-key.entity.ts', "@Column({ default: '' }) apiKeyId!: string;", "@Column({ default: '', nullable: true }) apiKeyId!: string;"],
  ['redrive sessionId min length', 'src/modules/webhook/dto/webhook.dto.ts', '@MinLength(1) @MaxLength(128) sessionId?: string;', '@MaxLength(128) sessionId?: string;'],
  ['redrive capability', 'src/modules/webhook/webhooks-list.controller.ts', '@Capability(ApiKeyCapability.WEBHOOKS_WRITE)', '@Capability(ApiKeyCapability.WEBHOOKS_READ)'],
  ['redrive 403 response', 'src/modules/webhook/webhooks-list.controller.ts', "@ApiResponse({ status: 403, description: 'forbidden' })", ''],
  ['redrive 503 response', 'src/modules/webhook/webhooks-list.controller.ts', "@ApiResponse({ status: 503, description: 'saturated' })", ''],
  ['redrive out-of-scope ForbiddenException', 'src/modules/webhook/webhooks-list.controller.ts', "throw new ForbiddenException('out of scope');", 'return;'],
  ['redrive body extraction', 'src/modules/webhook/webhooks-list.controller.ts', '@Body() dto: RedriveWebhookDeliveriesDto', "@Body('ids') dto: RedriveWebhookDeliveriesDto"],
]) {
  test(`the contract checker rejects a changed ${label}`, (t) => {
    const result = checkContract(t, (files) => {
      assert(files[file].includes(before), `Missing mutation target: ${label}`);
      files[file] = files[file].replace(before, after);
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /contract differs/);
  });
}
