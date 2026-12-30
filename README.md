<div align="center">

<img src="https://raw.githubusercontent.com/rmyndharis/OpenWA/main/docs/logo/openwa_logo.webp" alt="OpenWA Logo" width="160"/>

# n8n-nodes-openwa

**n8n community nodes for the [OpenWA](https://github.com/rmyndharis/OpenWA) WhatsApp API Gateway.**

Send and receive WhatsApp messages, manage sessions, chats, contacts and groups, and start workflows from real-time events, all from inside n8n.

[![npm version](https://img.shields.io/npm/v/@rmyndharis/n8n-nodes-openwa.svg?color=blue)](https://www.npmjs.com/package/@rmyndharis/n8n-nodes-openwa)
[![npm downloads](https://img.shields.io/npm/dm/@rmyndharis/n8n-nodes-openwa.svg)](https://www.npmjs.com/package/@rmyndharis/n8n-nodes-openwa)
[![CI](https://github.com/rmyndharis/OpenWA-n8n/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/rmyndharis/OpenWA-n8n/actions/workflows/ci.yml)
[![n8n community node](https://img.shields.io/badge/n8n-community_node-EA4B71.svg)](https://docs.n8n.io/integrations/community-nodes/)
[![OpenWA ≥ 0.16.0](https://img.shields.io/badge/OpenWA-%E2%89%A5%200.16.0-25D366.svg)](#compatibility)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)
[![GitHub Sponsors](https://img.shields.io/badge/GitHub_Sponsors-sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/rmyndharis)

[Installation](#installation) · [Credentials](#credentials) · [Quick start](#quick-start) · [Action node](#openwa-node) · [Trigger](#openwa-trigger) · [Compatibility](#compatibility) · [Contributing](#contributing)

</div>

---

> **Status:** Active. The nodes follow the OpenWA release line; see [Compatibility](#compatibility) for the server version each operation, field and event needs.

## Overview

Two n8n nodes connect your workflows to a self-hosted [OpenWA](https://github.com/rmyndharis/OpenWA) WhatsApp API Gateway. Send and receive WhatsApp messages, manage sessions, chats, contacts, groups, labels, templates and status posts, and react to events in real time.

| Node | Type | Purpose |
| ---- | ---- | ------- |
| **OpenWA** | Action | Send messages and manage sessions, chats, contacts, groups, status, and more |
| **OpenWA Trigger** | Trigger | Start workflows on incoming messages and session events |

## Installation

### Community Nodes (recommended)

1. In n8n, open **Settings → Community Nodes**.
2. Select **Install**.
3. Enter `@rmyndharis/n8n-nodes-openwa` and accept the risk prompt.
4. Restart n8n.

### Manual

```bash
cd ~/.n8n/nodes
npm install @rmyndharis/n8n-nodes-openwa
```

Restart n8n afterwards so it loads the nodes.

## Credentials

Create an **OpenWA API** credential. Both nodes share it.

| Field | Description |
| ----- | ----------- |
| **Server URL** | URL of your OpenWA server, without a trailing slash or `/api`. Defaults to `http://localhost:2785` for a local server; behind a reverse proxy, use its public URL (for example `https://wa.example.com`). Use HTTPS in production. |
| **API Key** | API key from your OpenWA dashboard. Sent as the `X-API-Key` header. |

The credential is validated with an authenticated `POST /api/auth/validate` request, so an invalid API key fails the test. On OpenWA 0.33.0 or later, this self-check also accepts a key blocked from `sessions:read`; it does not require access to the session list. IP and chat restrictions still apply.

### Roles and key restrictions

The role of your API key decides what a workflow may do. The server enforces it, so configure it there, not in the node.

- **VIEWER:** most reads. A VIEWER key cannot send messages or manage webhooks.
- **OPERATOR:** sends, webhook management and writes in general. These reads need OPERATOR as well and answer `403` to a VIEWER key: Session > Get QR, Contact > Check Exists and Get LID, Group > Get Invite Code, Template > Get and List, Automation Rule > Get and List, Webhook > Get, List and List All, and System > Search.
- **ADMIN:** API key operations other than Validate, Webhook > Get Delivery Failures and Redrive Delivery Failures, proxy operations (Session > Get Proxy on server ≥ 0.32.0, Session > Update Proxy, and Session > Create when a Proxy URL is set), and the server-wide System reads Get Settings, Get Stats Overview, Get Message Stats and Get Audit Log.

A `403` can also mean an IP, session or chat restriction, or a capability blocked by `deniedPermissions` (server ≥ 0.33.0). **API Key > Validate** reports the credential's role and engine, plus its blocked capabilities on 0.33.0 or later; it refuses keys restricted with `allowedChats`.

**Blocked capabilities (server ≥ 0.33.0).** API Key > Create and Update expose **Denied Permissions**, all 47 capabilities the server supports. Blocks are independent of the role and scopes. Leave the field out to preserve an existing blocklist on Update. To remove all blocks, remove the Denied Permissions field and enable **Clear Denied Permissions**. Empty selections, missing values and expressions that resolve to an empty list are refused rather than silently broadening access. A restricted admin inherits its blocks when creating keys and cannot remove those blocks from keys it updates or change its own blocklist. From server 0.35.0 it is held to its own IP list and expiry as well: a key it creates takes them when the request sets none, and it gets `403` when it widens them on its own key, creates or updates a key outside them, or revokes or deletes a key that does not carry all of its limits.

A key blocked from `sessions:read` can still pass the credential test and send messages if its role, scopes and other blocks allow it. Its Session dropdown returns `403`, so supply a session UUID through an expression. On server ≥ 0.41.0, **Message > Send Template** requires `templates:read` in addition to `messages:send`. Trigger registration requires `webhooks:read`, `webhooks:write` and `messages:read`, plus the capabilities for its selected events (for example `sessions:pair` for `session.qr`); a wildcard subscription requires every event capability. The server refuses registration if the key blocks one of these capabilities.

**Per-key scoping.** The server enforces each key's `allowedIps` and `allowedSessions`.

- An IP-whitelisted key must allow the n8n host's IP.
- A session-restricted key is refused with `403` for operations on sessions outside its allow-list (servers before 0.24.0 answered `401`).
- Some surfaces are instance-level rather than per-session and refuse a session-scoped key with a `403` whatever its role: **Session > Create**, **Session > Get Proxy** (server ≥ 0.32.0), **Session > Update Proxy**, the **System** reads **Get Settings**, **Get Stats Overview** and **Get Message Stats**, and every **API Key** operation except **Validate**. **Session > Get Stats Overview** omits `memoryUsage` for non-admin and session-scoped keys (server ≥ 0.32.0).

**Chat-restricted keys.** `allowedChats` (server ≥ 0.23.6) is default-deny on routes without chat scope.

- On v0.25.0, Chat > List and Group > List return only allowed chats, and Message > List works when its Chat ID filter names an allowed chat.
- Allowed group reads and settings are available, and built-in System > Search enforces the allowlist (on server ≥ 0.32.0, `SEARCH_PROVIDER=auto` falls back to `builtin-fts` even when a search plugin is enabled; plugin-only search without built-in fallback is refused).
- The credential test, the Session dropdown, the OpenWA Trigger and API Key > Validate still return `403`, so supply the session ID with an expression for these action workflows.
- Other dropdowns depend on their route: chat and group pickers work, while routes without chat scope fail.
- The optional Quoted Message ID on sends remains refused; Reply can quote a message within its allowed chat.

## Quick start

1. Add an **OpenWA** node.
2. Select the **Message** resource and the **Send Text** operation.
3. Pick the **Session ID** from the dropdown, which lists the sessions on your server. It is the session's UUID, not its name, and a literal `default` resolves to nothing.
4. Enter the **Chat ID** (`628123456789@c.us`) and the **Message**.

> **Provisioning a session:** sessions are identified by a UUID, returned by **Create**, **Get Status** and **List All**. A full end-to-end flow is **Create → Start → Get QR** (scan) or **Request Pairing Code** (enter it on the phone), then wait for `session.authenticated`. The Trigger can listen for the `session.qr` and `session.authenticated` events; these session operations are what drive those state transitions.

### Example workflows

| Pattern | Flow |
| ------- | ---- |
| Auto-reply | `[OpenWA Trigger]` → `[IF: keyword]` → `[OpenWA: Send Text]` |
| Session monitor | `[OpenWA Trigger: session.disconnected]` → `[Slack: Alert]` |
| Lead capture | `[OpenWA Trigger]` → `[Google Sheets: Append]` → `[OpenWA: Send Text]` |

## OpenWA node

The action node. Choose a **Resource** and an **Operation** to call the gateway from a workflow step. Required API key roles are listed under [Roles and key restrictions](#roles-and-key-restrictions).

### Operations

Expand a resource to see what it offers. Operations that exist on one engine only are listed under [Engine support](#engine-support).

<details>
<summary><strong>API Key</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create an API key |
| Delete | Delete an API key |
| Get | Get an API key |
| List | List all API keys |
| Revoke | Revoke an API key |
| Update | Update an API key |
| Validate | Validate the credential in use |

</details>

<details>
<summary><strong>Automation Rule</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create an autoreply rule |
| Delete | Delete an autoreply rule |
| Get | Get an autoreply rule |
| List | List the autoreply rules of a session |
| Update | Update an autoreply rule |

</details>

<details>
<summary><strong>Call</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create Link | Create a shareable call link |
| Reject | Reject an incoming call |

</details>

<details>
<summary><strong>Catalog</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Get | Get the business catalog |
| Get Product | Get one catalog product |
| List Products | List catalog products |

</details>

<details>
<summary><strong>Channel</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create a channel |
| Delete | Permanently delete a channel this account owns |
| Demote Admin | Demote a channel admin back to a subscriber |
| Get | Get a channel |
| Get Messages | Get the messages of a channel |
| List | List followed channels |
| Mute | Mute or unmute a channel |
| Subscribe | Follow a channel by invite code |
| Transfer Ownership | Transfer channel ownership to another account |
| Unsubscribe | Unfollow a channel |

</details>

<details>
<summary><strong>Chat</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Archive | Archive or unarchive a chat |
| Clear Messages | Delete every message in a chat |
| Delete | Delete a chat |
| List | List all chats |
| Mark Read | Mark a chat as read |
| Mark Unread | Mark a chat as unread |
| Mute | Mute or unmute a chat |
| Pin | Pin or unpin a chat |
| Set State | Send a typing or recording indicator |

</details>

<details>
<summary><strong>Contact</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Block | Block a contact |
| Check Exists | Check if a number exists |
| Delete | Delete a contact from the addressbook |
| Get Info | Get contact information |
| Get LID | Look up the privacy ID of a phone number |
| Get Phone | Resolve a contact phone number |
| Get Profile Picture | Get a contact profile picture |
| Get Profile Pictures | Get profile pictures for many contacts |
| List | List all contacts |
| List Blocked | List blocked contacts |
| Save | Save a contact to the addressbook |
| Unblock | Unblock a contact |

</details>

<details>
<summary><strong>Group</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Add Participants | Add participants to a group |
| Approve Membership Requests | Approve pending join requests |
| Create | Create a group |
| Delete Picture | Remove the group picture |
| Demote Participants | Demote participants from admin |
| Get | Get group info including participants |
| Get Invite Code | Get the group invite code |
| Get Join Info | Preview a group from its invite code without joining |
| Get Membership Requests | List pending join requests |
| Get Picture | Get the group picture |
| Get Settings | Get group settings |
| Join | Join a group via invite code |
| Leave | Leave a group |
| List | List all groups |
| Promote Participants | Promote participants to admin |
| Reject Membership Requests | Reject pending join requests |
| Remove Participants | Remove participants from a group |
| Revoke Invite Code | Revoke the group invite code |
| Set Member Label | Set the member label in a group |
| Set Picture | Set the group picture |
| Update Description | Update the group description |
| Update Settings | Update group settings |
| Update Subject | Update the group subject |

</details>

<details>
<summary><strong>Label</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Add to Chat | Add a label to a chat |
| Create or Update | Create or update a label |
| Delete | Delete a label |
| Get | Get a label |
| Get Chats | Get every chat carrying a label |
| Get for Chat | Get the labels of a chat |
| List | List all labels |
| Remove From Chat | Remove a label from a chat |

</details>

<details>
<summary><strong>Media</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Check Availability | Check whether media conversion is available |
| Convert to Video | Convert video into a compatible format |
| Convert to Voice Note | Convert audio into a voice note |

</details>

<details>
<summary><strong>Message</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Cancel Batch | Cancel a bulk batch |
| Click Button | Click a button on a business prompt |
| Delete | Delete a message |
| Edit | Edit a sent message |
| Forward | Forward a message to another chat |
| Get Batch Status | Get bulk batch status |
| Get History | Get the message history of a chat |
| Get Media | Download the stored media of a message |
| Get Reactions | Get the reactions on a message |
| Get Receipts | Get the receipts on a message |
| List | List stored messages |
| Pin | Pin a message in its chat |
| React | React to a message |
| Reply | Reply to a message |
| Send Album | Send photos as an album |
| Send Audio | Send an audio or voice message |
| Send Bulk | Send messages in bulk |
| Send Contact | Send a contact card |
| Send Document | Send a document |
| Send Image | Send an image |
| Send Location | Send a location |
| Send Poll | Send a poll |
| Send Product | Send a product card from the catalog |
| Send Sticker | Send a sticker |
| Send Template | Send a rendered template |
| Send Text | Send a text message |
| Send Video | Send a video |
| Star | Star or unstar a message |
| Unpin | Remove the pin from a message |
| Vote Poll | Cast a vote on a poll |

</details>

<details>
<summary><strong>Observability</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Check | Check server health |
| Check Liveness | Check the liveness probe |
| Check Readiness | Check the readiness probe |

</details>

<details>
<summary><strong>Presence</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Get | Get the last reported presence for a chat |
| Set Own Presence | Set whether the account appears online |
| Subscribe | Subscribe to presence updates for a chat |

</details>

<details>
<summary><strong>Profile</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Delete Picture | Remove the profile picture |
| Set Name | Set the profile display name |
| Set Picture | Set the profile picture |
| Set Status | Set the profile about text |

</details>

<details>
<summary><strong>Session</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create a new session |
| Delete | Delete a session |
| Force Kill | Force kill a stuck session |
| Get Config | Get the tunable configuration for a session |
| Get Proxy | Get the egress proxy for a session |
| Get QR | Get the QR code for authentication |
| Get Stats Overview | Get an overview of all sessions |
| Get Status | Get session status |
| List All | List all sessions |
| Log Out | Log out and unlink this device |
| Request Pairing Code | Request a phone pairing code |
| Start | Start a session |
| Stop | Stop a session |
| Update Config | Update the tunable configuration for a session |
| Update Proxy | Update the egress proxy for a session |

</details>

<details>
<summary><strong>Status</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Delete | Delete a status update |
| Get by Contact | Get the statuses of a contact |
| Get Media | Get the media of a status update |
| List | List the status feed |
| Send Image | Post an image status |
| Send Text | Post a text status |
| Send Video | Post a video status |
| Send Voice | Post an audio status as a voice note |

</details>

<details>
<summary><strong>System</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Get Audit Log | Get the audit log |
| Get Message Stats | Get message statistics |
| Get Session Stats | Get statistics for one session |
| Get Settings | Get the server settings |
| Get Stats Overview | Get an overview of the statistics |
| Search | Search messages across sessions |

</details>

<details>
<summary><strong>Template</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create a template |
| Delete | Delete a template |
| Get | Get a template |
| List | List all templates |
| Update | Update a template |

</details>

<details>
<summary><strong>Webhook</strong></summary>

| Operation | Description |
| --------- | ----------- |
| Create | Create a webhook |
| Delete | Delete a webhook |
| Get | Get a webhook |
| Get Delivery Failures | List failed webhook deliveries |
| List | List the webhooks of a session |
| List All | List webhooks across all sessions |
| Redrive Delivery Failures | Replay a bounded batch of retained failed deliveries |
| Test | Send a test delivery to a webhook |
| Update | Update a webhook |

</details>


### Output and errors

**List output and node versions.** A list operation (Session > List All, Chat > List, Contact > List, Group > List, Label > List, Webhook > List, and the rest that answer a bare array) emits **one item per row** on node version 2, the version a newly added node gets. `$json.<field>` then reads a row directly and Split Out is not needed.

- An empty list yields zero items and the downstream node does not run; enable **Always Output Data** where that matters.
- A node saved on any release up to and including 1.0.0 stays on version 1 across package upgrades and keeps the whole array on a single item, so an existing workflow reading `$json[0]` is unaffected.
- A node added while on 1.0.0 got the per-row output without a version of its own, so it returns to the whole array on upgrade; delete and re-add it to move it to version 2.
- Routes that answer an envelope, such as Message > List and System > Search, keep their shape on both versions, because flattening them would drop `total` and the other envelope fields.

**Optional fields and node version 3.** A newly added node is version 3. It keeps the optional fields of an operation under **Additional Fields** (Caption, Idempotency Key, Mentions, Quoted Message ID and the rest), where versions 1 and 2 show them at the top level. Its lists are per row, as on version 2. A node saved in a workflow keeps its version and its fields across package upgrades, so an existing workflow sends what it sent before; delete and re-add a node to move it to version 3.

- **Clearing is a switch.** Where an empty field means something of its own on versions 1 and 2, version 3 asks for that meaning by name and the field itself must hold a value: **Remove Reaction** (Message > React), **Clear Vote** (Message > Vote Poll), **Clear Description** (Group > Update Description), **Clear Member Label** (Group > Set Member Label), **All Pending Requests** (Group > Approve and Reject Membership Requests), **Unmute** (Chat > Mute) and **Clear Status** (Profile > Set Status). Session > Update Proxy works this way on every version, through **Clear Proxy**; on version 3 its Proxy URL is a required field like the others. A switch set from an expression takes true or false, as a boolean or as text, and the node refuses any other result instead of guessing. n8n keeps the field on screen for such a switch, and it then needs a value or an expression of its own.
- **Message > Send Template** names the template one way, **By ID** or **By Name**, and takes its variables as rows of name and value. **Specify Variables > Using JSON** keeps the JSON object.
- **Session > Create** takes the session settings as the typed **Config Fields** of Update Config in place of a JSON object, so it sets the seven settings the server reads and nothing else.
- **Webhook > Create** keeps Webhook Secret, and **Automation Rule > Create** keeps Conditions, among their **Additional Fields**.
- **Message > Send Document** without a Filename takes the name from the URL or the binary file and falls back to `document.pdf`. Versions 1 and 2 prefill `document.pdf`.
- **A required field left empty** is reported by n8n before the workflow runs, and n8n 2 does not publish a workflow that has one. On version 3 that covers the fields above. On every version it covers **Webhook > Create** with no event selected, which the node refused at run time before.

**Failed items.** With **On Error** set to *Continue (using error output)*, a failed item reaches the error output with the input item's fields and an `error` that ends with the gateway's own reason, so an input field such as `message` is still there for a retry. With *Continue (regular output)* it stays on the main output as `error` plus that reason under `description`.

What the gateway adds to a reason comes along: `code`, `reason` and `retryAfterSeconds` of a paced send, for example, or `albumId` and `sent` of an album that went out in part. On the main output they are fields of the item. On the error output, which takes `error` alone, they follow the reason as text: `(code: SEND_PACING_LIMITED, reason: quiet_hours, retryAfterSeconds: 32400)`.

**Expressions that find nothing.** Where leaving a field empty means something of its own, an expression that finds nothing fails the item instead of being read as empty: conditions of an automation rule, filters and secret of a webhook, the proxy and config of a new session, the variables of a template, the options of a poll vote, the emoji of a reaction, the start time of a call link. A `null`, such as an empty database column, still reads as empty, except for rule conditions and the webhook secret.

**Response shapes.** **Send Product** returns `{id, timestamp}` and **Send Album** returns `{albumId, messages: [{messageId, timestamp}]}`, where the other Message sends return `{messageId, timestamp}`. **Send Bulk** returns `{batchId, status, ...}`, **React** and **Vote Poll** return `{success}`, and the Status posts return `{statusId, timestamp, expiresAt}`. The node passes the response through unchanged rather than normalising it, so the difference stays visible.

### Dropdowns

ID fields with a listing endpoint behind them offer a dropdown, in both nodes (including the Trigger's **Session Name or ID**). Each fetches a single page: up to 1000 entries where the route pages (sessions, groups, chats, contacts), and whatever the route returns where it does not (templates, labels, webhooks, channels, API keys). On an account with more than that, set the field from an expression instead of picking from the list.

- The **Label Name or ID** dropdown is whatsapp-web.js only, because the label listing behind it answers `501` on Baileys.
- Because the channel listing is whatsapp-web.js only, the Channel ID dropdown cannot populate on Baileys: supply the ID (`<digits>@newsletter`) from an expression there.
- A Baileys chat held under a privacy ID that has no name is listed by its phone number when the server reports one (server ≥ 0.31.0), and by its ID otherwise.

### Sending messages

**Message actions.** Reply, React and Delete act on an existing message identified by its message ID, the value returned by the send operations and delivered by the Trigger: `true_628123456789@c.us_3EB0…` on whatsapp-web.js, a bare `3EB0…` on Baileys. React with an empty **Emoji** to remove your reaction; Delete defaults to revoking for everyone.

**Base64 media.** When sending an image, document or audio clip from a **Base64** source, also set the **MIME Type** field (for example `image/png`, `application/pdf`, `audio/ogg; codecs=opus`), because OpenWA requires a MIME type for base64 payloads. The **Binary** source fills it in automatically from the binary metadata; when that names no type, or only `application/octet-stream`, the file is sent as what the operation is for: a JPEG image, an MP4 video, MP3 audio, an Ogg Opus voice note, a WebP sticker. n8n's `audio/opus` goes out as `audio/ogg; codecs=opus`, the type WhatsApp uses for the same file. The **URL** source needs nothing extra.

**Voice notes** (server ≥ 0.7.17). Send Audio has a **Send as Voice Note** toggle. When on, the clip is delivered as a true WhatsApp voice note (the microphone bubble with a waveform) instead of a plain audio file. Voice notes require `audio/ogg; codecs=opus` audio for reliable playback. Leave the toggle off (plain audio file) on older servers.

**Mentions.** An optional list of WhatsApp IDs: `@c.us` with the country code (for example `628123456789@c.us`), or `@lid`. For each one to render as an @mention, the message text or caption must also contain the matching `@628123456789` token. Send Audio and Send Sticker carry no text, so the tag notifies without anything visible.

- The floor differs by operation. **Send Text**, **Send Image**, **Send Video** and **Send Document** take it from server 0.7.14, and so does **Send Audio** on whatsapp-web.js (on Baileys from 0.22.0). **Send Sticker**, **Reply**, **Edit**, **Send Template** and the items of **Send Bulk** need server ≥ 0.23.0. Leave the list empty on an older server.
- On **Edit** the list is re-applied rather than preserved, because an edit replaces the message content: name every ID the edited message should still tag, or leave it empty to drop the tags the original carried.

**Album send (v0.34.0).** Baileys only, to a contact or a group (channels, status, and broadcast lists answer `400`). Provide **Photos (JSON)** as an array of 2 to 30 photo objects in send order:

```json
[
  { "url": "https://example.com/front.jpg", "caption": "Front" },
  { "base64": "iVBORw0KGgo...", "mimetype": "image/png", "filename": "back.png" }
]
```

Each item accepts an `http`/`https` `url` or `base64` with an `image/*` `mimetype`, plus optional `filename` (max 255 characters) and `caption` (max 1024 characters). Quoted messages and mentions are not supported on album photos. Photos upload sequentially, so set an **Idempotency Key** to protect retries if a long album approaches a client or proxy timeout. The returned `albumId` names the album header and answers `404` on reply, forward, react, delete, pin, star, or quoting sends; address individual photos by their `messageId`. If the gateway returns `409 ALBUM_PARTIALLY_SENT` after the header went out, do not resend the whole album: check the chat and send only missing photos (retrying with the same key answers `IDEMPOTENCY_OUTCOME_UNKNOWN`).

**Bulk send.** Provide **Messages (JSON)** as an array of up to 100 items. The media object nests under the `type` key, and `caption` sits alongside it on `content`:

```json
[
  { "chatId": "628123456789@c.us", "type": "text", "content": { "text": "Hello" } },
  { "chatId": "628123456789@c.us", "type": "image", "content": { "image": { "url": "https://example.com/a.jpg" }, "caption": "Hi" } }
]
```

Media (`image`, `video`, `audio`, `document`) uses `url` or `base64` (add `mimetype` for base64); there is no binary source in bulk. An item can also carry a `variables` object that fills `{{name}}` placeholders in its content, and `content.mentions` as on the single sends. Send Bulk returns a `batchId` immediately and sends in the background; poll **Get Batch Status** until the status is `completed`, `cancelled` or `failed`, or stop it early with **Cancel Batch**.

**Idempotent sends (v0.25.0).**

- Idempotency Key is optional on Send Text, Image, Video, Audio, Document, Sticker, Location, Contact, Poll, Template, Reply, Forward (server ≥ 0.25.0), Click Button (server ≥ 0.32.0), Send Album (server ≥ 0.34.0), Status > Send Text, Image, Video, Voice, and Group > Create (server ≥ 0.40.0).
- Supply 1-255 visible ASCII characters without spaces, with a distinct key per intended message, session, and API key (on server ≥ 0.41.0, keys are scoped per `(session, API key)` so distinct API keys on the same session no longer collide, and retries must reuse the same API key credential; older servers scope per session).
- Retrying the same route and body within 24 hours returns the first result without sending again. A changed request with the same key returns `422 IDEMPOTENCY_KEY_REUSED`; an in-progress or uncertain outcome returns `409`.
- Keep the same key on a retry and inspect an uncertain outcome before deciding whether to send again. The node never generates a key. Trigger delivery deduplication is configured separately.
- **Retry On Fail** runs the node again with every input item, so one failed item sends the others again. Before turning it on, set a key per item, for example `{{ $execution.id }}-{{ $nodeId }}-{{ $runIndex }}-{{ $itemIndex }}`. Send Bulk takes a **Batch ID** for the same purpose; Send Product takes neither, so leave Retry On Fail off there.

**Message List filters (v0.25.0).**

- Since is inclusive and Until is exclusive, both using WhatsApp message time. Date values are converted to epoch milliseconds in the workflow timezone.
- Direction selects incoming or outgoing, Type is an exact stored token, and Message ID is the WhatsApp reference, distinct from the stored row ID used by After Row ID.
- Order By defaults to ingestion time (`createdAt`); `timestamp` orders by message time and excludes rows without one. Keep the selection and ordering unchanged while paging with a cursor.
- Poll choices and media omission markers are preserved in the returned envelope.

### Groups and status posts

**Groups.**

- Reads (List, Get, Get Settings) work with a plain API key, while **Get Invite Code** needs **OPERATOR** from server ≥ 0.23.5, since the code lets anyone join the group.
- Every write (create, join, leave, participant changes, subject, description and settings, and invite-code revoke) needs a key with the **OPERATOR** role, otherwise the server answers `403`.
- Add, Remove, Promote and Demote Participants report a per-participant outcome in `results[]`, and a partial refusal does *not* fail the batch, so check `results[].success` rather than the top-level `success`.
- **Update Settings** is partial: fields you leave out stay untouched. `ephemeralSeconds` is Baileys only (whatsapp-web.js returns `501`).

**Status posts.** WhatsApp Status is never posted to a group, so **Recipients** takes `@c.us` or `@lid` JIDs (max 256). Write a phone JID with its country code: server ≥ 0.35.0 refuses one that starts with 0 or 10 or has fewer than 5 or more than 20 digits. The Baileys engine *requires* an explicit recipient list and is the only engine that takes one. On whatsapp-web.js leave **Recipients** empty: server ≥ 0.42.0 refuses a status that carries the list with `501` and posts nothing, where an older server ignored the list and posted to the account's whole status audience.

### Sessions and webhooks

**Session configuration (v0.25.0).** Creating a session with a Proxy URL requires ADMIN; without a proxy, OPERATOR is sufficient, subject to key restrictions. The recognized config keys are validated at creation (server ≥ 0.24.0, capped at 16384 bytes of JSON from v0.28.0). An invalid value is rejected with `400`.

| Key | Accepts | Takes effect |
| --- | ------- | ------------ |
| `autoRejectCalls` | boolean | the next incoming call |
| `maxReconnectAttempts` | 0-20, or null for unlimited | the next Start |
| `reconnectBaseDelay` | 1000-300000 milliseconds | the next Start |
| `linkPreview` (server ≥ 0.30.3) | boolean, or null for the engine default | the next Send Text or Send Template that sets neither Link Preview nor a custom preview |
| `quietHours` (server ≥ 0.41.3) | `{ "start": 22, "end": 7, "timeZone": "Asia/Jakarta" }` in whole hours 0-23, false for none, or null for the server's `SEND_QUIET_HOURS` | the next send |
| `minGapMs` (server ≥ 0.43.0) | 0-3600000 milliseconds between two sends, 0 for none, or null for the server's `SEND_PACING_MIN_GAP_MS` | the next send |
| `maxPerHour` (server ≥ 0.43.0) | 0-10000 sends in any 60 minutes, 0 for none, or null for the server's `SEND_PACING_MAX_PER_HOUR` | the next send |

Update Config offers `linkPreview` as Link Preview: Engine Default sends null, Generate a Preview sends true, and No Preview sends false. It offers `quietHours` as Quiet Hours: Follow the Server sends null, None sends false, and Set Hours sends the hours, with Time Zone left out when it is empty. It offers `minGapMs` as Minimum Gap and `maxPerHour` as Max Sends per Hour, where -1 sends null. A server older than the key refuses the field with `400`; in the Session Config JSON of Create, it stores the key and ignores it.

**Session Start Relink (v0.39.0).** In multi-replica HA deployments (`MAIN_DATABASE_TYPE=postgres` with `NODE_URL` and per-pod auth volumes), **Session > Start** refuses with `409 Conflict` (`code: SESSION_CREDENTIALS_ON_OTHER_NODE`, or `code: SESSION_CREDENTIALS_SUPERSEDED` on server ≥ 0.40.0 when local credentials are from an earlier pairing) when the session's active credentials belong to another node. Enable **Relink** on **Session > Start** to send `?relink=true`, clearing prior node affinity once initialization succeeds and starting fresh QR pairing on the answering pod. When **Relink** is off, `relink` is omitted so older servers see the unchanged request.

**Webhook redrive (v0.25.0).** Redrive Delivery Failures requires ADMIN and server-side `WEBHOOK_FAILURE_PAYLOAD_RETENTION_HOURS > 0`. It replays one bounded batch of eligible terminal failures with retained payloads.

- Session ID (1-128 characters), Webhook ID and Failure IDs narrow the selection. An explicit empty ID list replays nothing.
- Limit accepts 1-500; omitting the option uses the server default of 100, while adding it starts at 50.
- Each replay keeps the original event idempotency key, applies current subscription eligibility, and respects the calling key's session restrictions. On server ≥ 0.41.0, passing a `sessionId` outside the calling key's `allowedSessions` returns `403 Forbidden` (instead of `200 OK` with zero counts), disjoint sessions run concurrently behind per-session serialization and an unscoped barrier, and a saturated redrive queue returns `503 Service Unavailable`.
- Read `delivered`, `failed`, `skipped` and `remaining` from the result; redrive uses direct attempts, so `enqueued` stays zero. On server ≥ 0.40.0, rows held behind a pending message delete or edit are counted in `skipped` and excluded from `remaining`.

### Engine support

Several operations exist on one engine only. The node says so on the field or resource wherever it can, rather than leaving a `501` to explain itself.

- **Baileys only:** Catalog, Send Album, Send Product, Click Button, the Custom Link Preview of Send Text, Presence > Subscribe, Call > Reject, Group > Set Member Label, Channel > Subscribe, Demote Admin and Transfer Ownership, and the label edits (Create or Update, and Delete).
- **whatsapp-web.js only:** Message > Get History, Get Reactions and Get Receipts, the Channel listing, Channel > Get Messages, and the label reads.
- **Both engines:** Message > Vote Poll (on Baileys from server 0.43.0, and not for a poll in a channel), Label > Add to Chat and Remove From Chat, and Group > Create (on whatsapp-web.js from server 0.34.1; it fails there on older servers).

### Observability, System and scope

**Check**, **Check Liveness** and **Check Readiness** return the server's health JSON as-is, so a workflow can alert on availability. **Check Readiness** is the one that also probes the database connections.

The **System** resource reads settings, statistics and the audit log. Settings are environment-derived and the server publishes no write route for them, so the resource reads them only. **Search** uses the search built into the server unless a plugin provides one. It answers `501` on a server with `SEARCH_PROVIDER=none`, `404` on one with `SEARCH_ENABLED=false`, and `502` or `503` when a plugin provider misbehaves or does not respond; matching inside words needs `SEARCH_CONTAINS_ENABLED=true` there.

**Not offered.** The server's administration surface, which a workflow has no business driving, is deliberately left out: the infrastructure, plugin, ingress and integration controllers, the browser-session cookie endpoints (`/api/auth/session`, added in v0.32.0 for the dashboard), plus `/api/metrics`, which authenticates with its own bearer token rather than the API key this credential carries, so it could only ever answer `401` or `404` from here. **Send Catalog** is gone from the server entirely.

### Using as an AI tool

The OpenWA node can be attached to an AI agent as a tool. You choose the resource and operation when you build the workflow; the model only fills the fields you map to `$fromAI()`.

- Give the tool a key with the lowest role it needs, and restrict it with `allowedSessions` and `allowedChats`. Set Session ID yourself rather than leaving it to the model, and do not map the target ID of a destructive operation (Session > Delete, Group > Remove Participants, Webhook > Create or Update) to `$fromAI()`.
- Everything an operation returns becomes part of the model's context and is stored in the execution data like any other output. API Key > Create returns the new key in plaintext, and a key created without a Role is an OPERATOR key. Session > Get QR, Session > Request Pairing Code and Group > Get Invite Code return codes that grant access.
- Message > Get Media and Status > Get Media return a file, which an agent tool cannot carry; use them from a regular node.
- Webhook secrets, webhook headers and a session Proxy URL that carries credentials are saved as ordinary node parameters. They appear in the workflow JSON, in exports and Git sync, and in execution snapshots. Treat those as sensitive.

## OpenWA Trigger

Starts a workflow when the selected events arrive on your session. The node registers a session-scoped webhook with the gateway for you; see [Registration and server changes](#registration-and-server-changes).

### Events

| Event | Fires when | Availability |
| ----- | ---------- | ------------ |
| `message.received` | New incoming message | |
| `message.sent` | Message successfully sent | |
| `message.ack` | Message delivery or read acknowledgement | |
| `message.failed` | WhatsApp reported a sent message as failed | A send the server refuses answers with an error instead; a failed Send Bulk item shows in Get Batch Status |
| `message.revoked` | Message deleted for everyone | |
| `message.edited` | Message text or media caption edited | |
| `message.reaction` | Reaction added to or removed from a message | server ≥ 0.7.2 |
| `message.receipt` | One recipient received, read or played a group or Status message you sent | server ≥ 0.26.0, Baileys only. Select it by name: `*` does not include it |
| `poll.vote` | Someone voted on a poll or cleared their vote | server ≥ 0.26.0 on whatsapp-web.js; ≥ 0.30.2 on Baileys, and only for a poll whose creation message is still in the session's message store |
| `status.received` | A contact's Status (Story) received | |
| `session.status` | Session status changed | |
| `session.qr` | QR code generated for scanning | |
| `session.authenticated` | Session authenticated | |
| `session.disconnected` | Session lost connection | |
| `session.reconnect_loop` | Session stuck in a reconnect loop | server ≥ 0.10.0 |
| `session.restriction` | WhatsApp placed or lifted a restriction on the account | server ≥ 0.14.0 |
| `group.join` | Participant joined a group | |
| `group.leave` | Participant left a group | |
| `group.update` | Group subject, description or settings changed | A promotion or demotion raises no event |
| `group.join_request` | Someone asked to join an administered group | server ≥ 0.15.0. On Baileys a request made through an invite link may produce no event: poll **Group > Get Membership Requests** for those |
| `call.received` | Incoming call detected | Not reliable on whatsapp-web.js |
| `call.accepted` | Incoming call answered | server ≥ 0.14.0, Baileys only |
| `call.rejected` | Incoming call declined, including auto-reject | server ≥ 0.14.0, Baileys only |
| `call.missed` | Incoming call rang until WhatsApp gave up | server ≥ 0.14.0, Baileys only. A caller who hangs up first produces no outcome event: start from `call.received` and wait for one |
| `presence.update` | Subscribed chat's presence changed | server ≥ 0.14.0, Baileys only. Needs `POST /presence/subscribe` first |
| `event.response` | RSVP to a WhatsApp event invitation | server ≥ 0.25.0, Baileys only |
| `chat.update` | Chat muted, unmuted, archived or unarchived | server ≥ 0.37.0 |

### Server-side filters

The Trigger's optional **Filters** field (under **Options** on a Trigger of version 2, which a newly added Trigger is) is registered with the webhook, so the gateway drops non-matching events before delivering them and they never start a workflow execution. Supply it as JSON:

```json
{ "conditions": [{ "field": "kind", "operator": "is", "value": ["individual"] }] }
```

This one keeps direct chats only.

- Conditions are ANDed, at most 20.
- Fields are `sender`, `recipient`, `body`, `type`, `isGroup`, `kind`, `chatId`, `fromMe`, `hasMedia` and `mentions`.
- `kind` (server ≥ 0.23.4) distinguishes `individual`, `group`, `channel`, `status`, `broadcast` and `unknown`; `isGroup: false` includes all non-group kinds, and also the reactions, deletions, acks and receipts of groups, whose payload carries no `isGroup`. `chatId` (server ≥ 0.23.6) scopes a conversation.
- From v0.25.0, Message Ack and Message Failed also match a `chatId` or `kind` filter when their payload identifies the chat; on an older server such a filter drops them.
- An `is` condition suppresses a payload missing its ID, type or kind field; a sender filter therefore still suppresses acks without a sender.
- ID, mentions, type and kind values take non-empty arrays, `body` takes text, and boolean fields take real booleans.
- Filters narrow only **message** events; every other event, `chat.update` included, arrives regardless. A filtered-out delivery is silent.
- Changing a filter re-registers the webhook on the next activation. Activation removes other registrations using this Trigger URL, so give each filter set its own Trigger and URL.

### Signature verification

The Trigger has an optional **Webhook Secret**, under **Options** on a Trigger of version 2. When set, the secret is registered with OpenWA at webhook creation, and OpenWA signs every delivery with HMAC-SHA256 in the `X-OpenWA-Signature: sha256=<hex>` header. The node verifies each delivery against the raw request body and rejects (HTTP 401) any that fail.

Leave it empty to skip verification, in which case anyone who knows the Trigger's URL can start the workflow, so set one when the n8n instance is reachable from outside. The signature covers the body only and OpenWA sends no signed timestamp header, so a captured delivery can be replayed unless the workflow de-duplicates on `idempotencyKey`.

- **Secret length:** the secret must be between **16 and 255 characters**. The server enforces both bounds at registration (server ≥ 0.20.0; a short secret on an older server was already brute-forcible from one observed signature), and the node checks them before sending so the error names the field instead of surfacing a raw `400`. Webhooks registered with a short secret before the floor keep working until re-registered.
- **From an expression:** a secret expression that finds nothing, such as a misspelled variable or an environment variable the process answering webhooks does not have, fails the activation and refuses deliveries with `401`. It does not turn verification off; for that, leave the field empty.
- **Changing the secret:** changing or clearing it, or changing the events or session, re-registers the webhook automatically on the next activation (deactivate and reactivate, or an n8n restart). No manual cleanup on the server is needed.
- **Raw body:** signature verification requires the raw request body, which all current n8n versions provide. On a severely outdated n8n that cannot supply it, signed deliveries are rejected with a logged warning; upgrade n8n or leave the secret empty.

### Trigger output

```json
{
  "event": "message.received",
  "timestamp": "2024-01-15T10:30:00Z",
  "sessionId": "0f8fad5b-d9cb-469f-a165-70867728950e",
  "idempotencyKey": "msg_0f8fad5b-..._3EB0F5A2B4C..._<webhook ID>",
  "deliveryId": "dlv_7c9e6679-...",
  "data": {
    "id": "3EB0F5A2B4C...",
    "chatId": "628123456789@c.us",
    "from": "628123456789@c.us",
    "body": "Hello!",
    "type": "text",
    "timestamp": 1705312200
  }
}
```

Payload notes:

- Each delivery is an envelope (`event`, `timestamp`, `sessionId`, `idempotencyKey`, `deliveryId`, …); the actual event payload is under `data`. Read message fields from `data` (for example `data.body`, `data.chatId`).
- `message.received` and `message.sent` carry the message identifier in `data.id`. The events about an earlier message name it in `data.messageId` (`message.ack`, `message.failed`, `message.edited`, `message.reaction`, `message.receipt`) or `data.revokedId` (`message.revoked`).
- De-duplicate on `(event, idempotencyKey)`, not `deliveryId`. `idempotencyKey` identifies the message/event and is reused across both retries and crash replays (Note-to-Self messages emit both `message.sent` and `message.received` under the same `idempotencyKey`, so pairing it with `event` preserves both); `deliveryId` stays the same on a retry but is re-minted on every replay, so keying on it misses the duplicate a replay makes.
- Message `type` is engine-neutral: voice notes are `voice`, shared contacts are `contact`, and plain chats are `text`.
- Forwarded messages carry `data.isForwarded: true` (omitted when not forwarded) and `data.forwardingScore` (when positive) on `message.received` and `message.sent` deliveries, and `isForwarded` / `forwardingScore` on **Message > Get History** items (server ≥ 0.29.1; stripped on `revoked` placeholders and not stored in **Message > List** rows).
- On Baileys (server ≥ 0.34.0), a photo or video belonging to a WhatsApp album carries `data.album` (`{ id, index? }`, with `index` set only on albums sent through this gateway) on `message.received` and `message.sent`, and `metadata.album` on **Message > List** rows (`message.ack` can also reference the album header `id`).
- WhatsApp can send a photo or video twice: as one message, and as a copy in HD, in another encoding or in the original quality. The copy arrives as a separate message carrying `data.hdCopyOf` (the ID of the message it copies) on `message.received` and `message.sent`, `metadata.hdCopyOf` on **Message > List** rows and `hdCopyOf` on **Message > Get History** items; workflows wanting each picture or video once can skip messages where `hdCopyOf` is present. From server 0.34.0 this covers HD copies on Baileys only; the other copies and whatsapp-web.js need server ≥ 0.41.3.
- On Baileys (server ≥ 0.38.0), a message sent from a Meta Click-to-WhatsApp ad or promoted Facebook post carries `data.adReferral` (`sourceType`, `sourceId`, `sourceUrl`, `sourceApp`, `title`, `body`, `mediaType`, `thumbnailUrl`, `ctwaClid`, `greetingMessageBody`, `automatedGreetingMessageShown`, `showAdAttribution`, `conversionSource`, and `entryPointConversion*` fields) on `message.received` and `message.sent`, and `metadata.adReferral` on **Message > List** rows. The sender's client supplies this unverified; read it with `fromMe`, and note it is stripped on `revoked` placeholders.
- `session.restriction` deliveries (`data.kind`) and **Session > Get Status** / **List All** items (`restriction.kind`) report `reachout_timelock`, `tos_block`, `proxy_block` or `passkey_required`. `passkey_required` (server ≥ 0.30.0) means WhatsApp asks for a passkey to finish a Baileys device link, and it clears once the link reaches `ready`.
- On server ≥ 0.39.2, `sessions.pushName` is NUL-stripped and clamped to 100 Unicode code points without splitting surrogate pairs on server writes and restores; **Session > Get Status**, **List All**, and **Start** pass the server's `pushName` value through unchanged.
- **Check Exists** returns `whatsappId`, the engine-canonical chat id, which may differ from the number you sent (for example an `@lid` id).
- `chat.update` (server ≥ 0.37.0) carries the chat's whole state after the change: `data.chatId`, `data.muted`, `data.archived`, `data.muteExpiration` (epoch milliseconds, `0` for a mute with no end, absent when not muted) and `data.changedAt` (epoch milliseconds). Replace what you hold for the chat rather than merging. Deliveries are not ordered, so when two updates of one chat arrive out of order, keep the one with the larger `changedAt`.

### Missed and duplicate deliveries

A Trigger's delivery is tried three times, about 5 and 10 seconds apart (the server's `WEBHOOK_RETRY_DELAY`), and then given up. Events that arrive while n8n is away for longer are lost, unless the server keeps them: set `WEBHOOK_FAILURE_PAYLOAD_RETENTION_HOURS` there (off by default) and send them again with **Webhook > Redrive Delivery Failures** once n8n is back.

OpenWA retries a failed POST, and it replays a delivery that a gateway crash interrupted. Both carry the same `idempotencyKey`, so the same event can reach n8n twice and would otherwise run the workflow twice. Enable **Deduplicate Deliveries** on the Trigger to drop repeats; the node remembers the 500 most recent `(event, idempotencyKey)` fingerprints (kept in workflow static data, preserving both `message.sent` and `message.received` on Note-to-Self messages), falling back to `deliveryId` on a gateway too old to send one.

It is best-effort: n8n saves the record of seen events once per delivery, so deliveries that overlap can each miss the other, and a replay of one of them can then still run. The same happens when the workflow writes its own static data and an earlier run finishes after a later delivery arrived. Enable it when downstream actions are not idempotent.

> **n8n 2.19.2 to 2.45:** from n8n 2.19.2 (checked up to 2.45.3) the record of seen events is not saved, because n8n resets its change flag before it persists the Trigger's static data, so the option has no effect there. n8n 1.123.87 and 2.19.0 save it as described. n8n fixed this in 2.46 ([n8n-io/n8n#42081](https://github.com/n8n-io/n8n/pull/42081)); the fix is in the source of 2.46.4 and later. On the affected versions, de-duplicate downstream on `(event, idempotencyKey)`.

### Registration and server changes

The Trigger listens on a URL n8n builds from the workflow, `<n8n webhook URL>/<webhook ID>/openwa-<sessionId>`. The part before `openwa-<sessionId>` is different for every Trigger, so several active workflows can each run one on the same n8n instance and session without colliding. A reverse proxy or firewall rule has to allow that whole path.

- When you change the session, events, filters or secret, or when the URL shape changes across a package upgrade, the server-side webhook is re-registered automatically on the next activation.
- At the next activation or n8n start, the Trigger also re-registers when the registration on the server no longer matches what the node created: deactivated, repointed at another URL, or subscribed to a different event set. `active`, `url` and `events` have been part of the webhook response since v0.4.0, so this needs nothing newer.
- Before changing the Server URL on credentials used by an active Trigger, deactivate the workflow while the original credentials are still configured, and verify that its webhook was removed from the original gateway. Activate it again after switching servers. If the URL was changed first, remove the leftover webhook from the original gateway manually.
- A workflow deactivated while the gateway is down, or after its API key was revoked, leaves its webhook on the gateway. The next activation takes it over. If the workflow is deleted instead, remove the webhook with **Webhook > Delete**; **Webhook > List** shows it by its URL. Until then the gateway tries every event three times against a URL that refuses it.

## Compatibility

### Requirements

The nodes need an `n8n-workflow` that exports `NodeConnectionTypes` (1.83.0 or later, which ships with n8n 1.85.0 or later); with an older copy they fail to load. Requires an OpenWA server **≥ 0.16.0** for the base operations. The current contract target is **OpenWA v0.43.0**; newer operations, fields and events have their own floors below. CI verifies the contract fixture against source pinned to release commit `07bb1d3ff128b58a0329aa6c81de58e1db34c4e4`.

### OpenWA 0.43.0 behavior

- **Votes on Baileys (server ≥ 0.43.0):** **Message > Vote Poll** works on Baileys in one-to-one chats and groups. A poll in a channel answers `501` there, as every poll did on an older server. On both engines a vote on a poll that has ended, in a chat or a group, fails the item with `400`.
- **Unread counts on Baileys (server ≥ 0.43.0):** `unreadCount` in **Chat > List** is the number of messages received since the chat was last read, here or on the phone, and it survives a restart of the server. An older server gave the count of the last batch, mostly `1`: a workflow that adds up the values it sees has to take the last one.
- **A minimum gap and an hourly cap (server ≥ 0.43.0):** a server, or a session, can set the least time between two sends (`minGapMs`) and the most sends in any 60 minutes (`maxPerHour`). A send that does not fit fails with `429` (`code: SEND_PACING_LIMITED`, `reason: min_gap` or `hourly_cap`) and the wait in `retryAfterSeconds`; **Message > Send Bulk** waits for its turn instead. Set them per session with **Session > Update Config** (**Minimum Gap** and **Max Sends per Hour**), or for all sessions with the server's `SEND_PACING_MIN_GAP_MS` and `SEND_PACING_MAX_PER_HOUR`.
- **Group updates on Baileys (server ≥ 0.43.0):** `group.update` also starts a workflow, with empty `data.changes`, when WhatsApp suspends a group or releases it, and when the reports to its admins are switched on or off.

### OpenWA 0.42.1 behavior

- **Chats that wait for an answer (server ≥ 0.42.1):** **Chat > List** rows carry `lastMessageFromMe`: `true` when the account sent the chat's last message, from any of its devices, and `false` when someone else did. It is absent when the server does not know, so look for `false` itself and not for a value that is missing.
- **Files of older messages (server ≥ 0.42.1):** `POST /api/sessions/:sessionId/messages/:chatId/:messageId/media` fetches from WhatsApp a file the server does not hold and stores it with the message, after which **Message > Get Media** returns it. The node has no operation for it: call it from an HTTP Request node with an `OPERATOR` key.
- **Messages of a business AI agent (server ≥ 0.42.1):** `message.received` and `message.sent` carry `data.isAiGenerated: true` for a message that the AI agent of a WhatsApp Business account wrote, and **Message > List** rows carry `metadata.isAiGenerated`. Test it before a workflow answers, so that two bots do not keep answering each other.
- **Bulk results (server ≥ 0.42.1):** in **Message > Get Batch Status**, a failed result whose message may have gone out all the same, as after a timeout, carries `error.outcomeUnknown: true`. Check the chat before sending to that recipient again.
- **Malformed IDs on Baileys (server ≥ 0.42.1):** an ID that whatsapp-web.js refuses, such as a malformed group, channel or privacy ID or a phone ID with a `+` or a letter, answers `400` at once on Baileys too, and nothing is sent. This covers the sends, **Chat > Set State**, **Mute**, **Pin** and **Mark Read**, **Presence > Subscribe**, **Contact > Get Profile Picture**, **Block** and **Unblock**, **Label > Add to Chat** and **Remove From Chat**, the Group and Channel operations, and the **Recipients** of a Status post. An older server asked WhatsApp, which left most such requests unanswered: the item failed with `503` after up to a minute, or read as done. A phone ID that starts with 0 is refused too, except by a send, which asks WhatsApp for the number, and by Set State, which answers success and sends nothing.
- **Profile pictures (server ≥ 0.42.1):** WhatsApp's own account (`0@c.us`) is answered at once as having no picture. An older server waited for WhatsApp: **Contact > Get Profile Picture** ended in `503`, and **Get Profile Pictures** left out IDs that came after it. On whatsapp-web.js, a lookup that WhatsApp does not answer ends in `503` after 30 to 60 seconds, where it took three minutes.
- **Older messages on whatsapp-web.js (server ≥ 0.42.1):** **Message > Reply**, **Forward**, **React**, **Edit**, **Delete**, **Pin**, **Unpin**, **Star**, **Vote Poll** and **Get Reactions** find a message among the newest 600 entries of its chat. An older server looked at the newest 100 and answered `404` for one further back.
- **Page reloads on whatsapp-web.js (server ≥ 0.42.1):** when WhatsApp Web reloads its page during one of those operations, or during **Message > Get History** and **Get Receipts**, **Channel > Get Messages** or **Status > Delete**, the item fails with `409`, `code: ENGINE_PAGE_RELOADING` and `retryAfterSeconds`, and can be repeated. An older server could answer an empty or short list, `403`, `404`, or success with nothing done. The exception is a Reply or Forward whose `409` has no `code` and says that the message may have been sent: check the chat before repeating it.
- **Histories on whatsapp-web.js (server ≥ 0.42.1):** **Message > Get History** and **Channel > Get Messages** look further back until they have as many messages as **Limit** asks for, over at most 500 more entries of a chat and the newest 500 of a channel. An older server counted the album headers, notices and deleted posts it leaves out, and returned fewer. Messages of the same second come in their order, where a reply could stand ahead of its question. With **Include Media**, the newest media are the ones that fit in the answer, where it was the oldest, and a message still scheduled is listed once it is sent.
- **Edits and deletions that did not take (server ≥ 0.42.1):** on Baileys, **Message > Edit** of a caption gives the recipients the new caption, and **Message > Delete** for everyone also removes a post that somebody else made in a channel the account owns or administers. On whatsapp-web.js, **Status > Delete** also works right after a start. An older server answered success to all three, while WhatsApp Web showed the file without a caption and the post or the status stayed.
- **More messages arrive as what they hold (server ≥ 0.42.1):** on whatsapp-web.js, a business message with buttons or rows is `text` instead of `unknown`, the `body` of a shared product or an order is the text sent with it, else its title, and `message.sent` carries the message it quotes, the coordinates of a location and the detail of a call, as `message.received` does. On Baileys, an instant photo or video is `image` or `video` with its caption and file instead of `unknown`, and a business template that holds an interactive message has its text and `buttons`. A picture, video or document above the text of a business message is its `media` there, a place its `location`, and a product card has its picture as `media`. On both engines, the text written with a live location or with an invite to a group or a channel is the `body`, an announcement of WhatsApp itself has its picture or video as `media`, and a location without coordinates has no `location`. A Trigger filter on `type` or `body` now matches these messages. An invite keeps the type `unknown`, so only a `body` filter matches it, and **Message > List** rows stored as `unknown` keep that type.
- **Channel posts on Baileys (server ≥ 0.42.1):** the edit or deletion of a post starts a workflow through `message.edited` or `message.revoked`, and a post that the account makes on its phone through `message.sent` instead of `message.received`. **Message > Edit** and **Delete** work on such a post.
- **Acknowledgements (server ≥ 0.42.1):** the server sends `message.ack` after the `message.sent` of the same message, although the two deliveries can still arrive in either order. On Baileys, it no longer reports a status below the one the message has, nor takes a receipt from the account's own devices for the recipient's. `message.failed` no longer fires there for a message its recipient already has, nor for a group message or a Status because one device was refused a copy sent again, and `message.receipt` no longer misses recipients whose receipts WhatsApp sends together. **Message > List** moves a `failed` message on to `delivered` and `read` when it reaches its recipient after all.
- **Messages edited while Baileys was offline (server ≥ 0.42.1):** a message that arrives together with its own edit keeps the time it was sent, and the edit arrives as `message.edited`. An older server reported only the new text, as if it had been sent at the time of the edit.
- **Sessions that start with the server (server ≥ 0.42.1):** with `AUTO_START_SESSIONS`, a session whose start fails is tried again, and **Session > Get Status** meanwhile reads `initializing` with the reason in `lastError`. An older server tried once and left the session `failed` or `disconnected`.

### OpenWA 0.42.0 behavior

- **Refusals fail the item (server ≥ 0.42.0):** an older server answered `200` or `201` for many requests that WhatsApp refused, rate-limited or dropped, so the node reported them as done. They answer `403` when WhatsApp refuses, and `503` when it rate-limits, fails or does not answer, and the item fails. Choose what a failure does with the node's **On Error** setting. **Retry On Fail** repeats a failed item whatever its status: a `503` may pass on a later try, and a retry does not change a `403`.
- On whatsapp-web.js that covers **Message > Edit**, **Delete** and **Star**, **React** and **Vote Poll** in a channel, **Send Text**, **Send Template** and **Send Poll** to a channel, **Status > Delete**, **Group > Leave**, and **Label > Add to Chat** and **Remove From Chat**. Status > Delete and the two label operations answer the `503` alone. A forward that failed answers `500` with the name `ForwardFailed` and can be sent again with the same Idempotency Key, where it answered `201` with an empty `messageId`, and a Status post that failed answers `500` with the name `StatusNotPosted`. **Contact > Get Profile Picture** answers `503` for a lookup that failed, which read as `url: null`, like a contact without a picture.
- On Baileys, **Message > Edit**, **Delete** for everyone, **React**, **Pin** and **Unpin**, **Status > Delete** and **Group > Set Member Label** wait for WhatsApp's answer for up to 30 seconds, where they answered as soon as the request was written. **Message > Edit** answers `403` for a forwarded message and for one sent more than 20 minutes ago, as on whatsapp-web.js, and **Message > Delete** for everyone of a message sent more than 2.5 days ago deletes it for this account alone. **Group > Leave** answers `403` when WhatsApp refuses it, and **Chat > Mark Read** with Message IDs that are all the account's own answers `success: false`.
- **Group > Create on whatsapp-web.js (server ≥ 0.42.0):** a new group lets every member send messages and edit its info, as on Baileys. An older server made one in which only admins can do either. Turn on Announce and Locked in **Group > Update Settings** to close a new group, or turn them off to open one that an older server made. A create that WhatsApp refuses answers `403` and one that it rate-limits `503`, and the same Idempotency Key can be sent again, where both answered `500` and kept the key.
- **Group members (server ≥ 0.42.0):** on whatsapp-web.js, **Group > Add Participants** asks WhatsApp once for all the people named, where one request for each let only the first of them through. It answers `503` when WhatsApp rate-limits the request and gives each person that WhatsApp refuses the code of that refusal, where both were a `403` with a `400` for each person, and an account that is not an admin can add to a group that lets every member add, which was a `403`. **Remove**, **Promote** and **Demote Participants** and the membership request operations report WhatsApp's answer for each person. On Baileys those results name each person by the ID the request gave, where an older server gave the LID. A number that is not on WhatsApp is a `404` in an add, where it was a `403` with an empty `id`, and on either engine **Approve** and **Reject Membership Requests** answer `404` for a person who has no request pending and deal with the others. On Baileys the whole request could answer `500`. Also on Baileys, `participantsCount` of **Group > Create** counts only the members that WhatsApp added. A participant given as `<lid>@lid` is added by the phone number behind it on both engines. When the session does not know that number, the person is a `400` of its own in an add, and on whatsapp-web.js is left out of a new group; an add that names only such people answers `403`. An account that is not an admin and adds people to a group that approves who joins gets `421` for each person a join request was made for.
- **Group > List on whatsapp-web.js (server ≥ 0.42.0):** the list holds a community's own group, as on Baileys, and no longer a group that no longer exists on WhatsApp. A workflow that addresses every listed group gets one more ID per community: the one that `linkedParentJID` of its groups names. `isReadOnly` of **Group > Get** is `true` once the group no longer exists or the account has left it.
- **Status on whatsapp-web.js (server ≥ 0.42.0):** a Status post with **Recipients** answers `501` and posts nothing, where an older server ignored the list and posted to the account's whole status audience. The `statusId` a post answers names that status, so **Status > Delete** by it works; one answered by an older server still answers `200` and deletes nothing.
- **A number without a chat on whatsapp-web.js (server ≥ 0.42.0):** for a phone number the session has no chat with, such as one that is not on WhatsApp, **Message > Get History** and **Label > Get for Chat** return nothing and the operations on one of its messages answer `404`. All of them answered `500`.
- On whatsapp-web.js, **Message > Forward**, **Call > Create Link**, **Profile > Set Name** and **Status > Delete** answered `500` on the current WhatsApp Web build and work again. One whose page function fails to load answers `503`, and a build without it `501`, with nothing sent.
- **Channel > Create on whatsapp-web.js (server ≥ 0.42.0):** a create answers `500` after a rate limit, a timeout or a server error, because the channel may exist: check whether it does before creating it again. It answers `403` when WhatsApp refuses it. The first could be a `403` and the second a `500`. A channel that WhatsApp created without answering its invite link is reported as created, where that was a `500`.
- **Chat > Archive**, **Pin** and **Mark Unread** on whatsapp-web.js (server ≥ 0.42.0) answer once WhatsApp Web has stored the change, with `success: false` when the chat did not end up as asked. An opposite change made right after one of them, such as a pin and then an unpin, was dropped and answered as done.
- On whatsapp-web.js (server ≥ 0.42.0) the media of a channel post is fetched as channel media. An older server asked for it as chat media, which WhatsApp Web refuses for a post that has no media key.
- **System > Get Settings (server ≥ 0.42.0):** on a server that sets `BIND_HOST` and leaves `BASE_URL` unset, `general.apiBaseUrl` names that address instead of `localhost`.
- **Trigger (server ≥ 0.42.0):** an edit that whatsapp-web.js could not send, and on Baileys an edit, a deletion or a reaction that WhatsApp refused, no longer starts a workflow through `message.edited`, `message.revoked` or `message.reaction`. An older server announced a change that WhatsApp had not carried out.

### OpenWA 0.41.5 behavior

- **More whatsapp-web.js messages arrive as what they hold (server ≥ 0.41.5):** a business message that WhatsApp withholds from linked devices, such as a one-time passcode, arrives as `masked` with an empty body, where it was dropped. A round video note arrives as `video`, an instant photo or video as `image` or `video`, and the answer to a native-flow prompt or the greeting of a Click-to-WhatsApp ad as `text`. They were `unknown`, so a Trigger filter on `type` now matches them. **Status > List** and **Get by Contact** report a round video note as `video`, where they said `text`, and **Message > List** rows that an older server stored as `unknown` keep that type.
- The answer to a business's request to call no longer starts a workflow, on either engine.
- On whatsapp-web.js, `mentionedIds` of **Message > Get History** items holds IDs instead of objects, and the `businessOwnerJid` of a shared product ends in `@c.us`.

### OpenWA 0.41.4 behavior

- **Documents by link on Baileys (server ≥ 0.41.4):** a document that **Send Bulk** sends by URL without a `filename` arrives under the name at the end of the URL, as on whatsapp-web.js. An older server sends it as `file`. **Send Document** always passes a name.
- **Sends cut off by a disconnect (server ≥ 0.41.4):** on whatsapp-web.js, the `409` for a send whose session went down between its two attempts says that the message may or may not have been sent, so check the chat before sending it again. An older server says only that the session is not connected.

### OpenWA 0.41.3 behavior

- **Quiet hours (server ≥ 0.41.3):** inside a session's quiet hours the server refuses every send (**Message > Edit**, **Send Product** and the Status posts included), **Group > Create** and **Group > Add Participants** with `429` (`code: SEND_PACING_LIMITED`, `reason: quiet_hours`). Set them per session with **Session > Update Config**, or for all sessions with the server's `SEND_QUIET_HOURS`. Nothing is sent or queued, and Retry On Fail does not wait long enough to outlast the window: send again after it ends, which the error's own text names, for example `Sends are paused during quiet hours (22:00-7:00 Asia/Jakarta)`. **Send Bulk** is refused whole inside the window, and a batch that runs into it fails its remaining messages.
- **Pacing refusals name their rule (server ≥ 0.41.3):** the `reason` of a `SEND_PACING_LIMITED` refusal is `daily_cap`, `cold_daily_cap`, `breaker_open` or `quiet_hours`, and since server 0.43.0 also `min_gap` or `hourly_cap`. **Message > Get Batch Status** keeps it in `results[].error`, with `retryAfterSeconds`.
- **`hdCopyOf` on both engines (server ≥ 0.41.3):** whatsapp-web.js sets it too, it also marks a copy in another encoding or in the original quality, and **Message > Get History** items carry it.
- **More Baileys messages arrive as what they hold (server ≥ 0.41.3):** spoiler, group mention, question and bot messages, animated stickers, polls of the newest kind and scheduled channel posts carry their own `type` instead of `unknown`, a scheduled message arrives at its scheduled time, and notices that hold no message (a group call beside `call.received`, a chat's sharing setting, an option added to a poll) no longer start a workflow.
- On Baileys, **Message > React** on a channel post waits for WhatsApp's acknowledgement and answers `403` when it is refused and `503` when it is not confirmed. **Message > Forward** answers `400` instead of `500` for a message the server holds no readable content of.
- On Baileys, the **Catalog** operations and **Message > Send Product** need this version: WhatsApp no longer answers the query an older server sends. The server now reads the catalog from `graph.facebook.com`, so allow that host where outgoing traffic is restricted.
- On Baileys, `data.from` of a call event is the caller's phone number once WhatsApp has reported it to the session, and an `@lid` otherwise.

### OpenWA 0.41.2 behavior

- **Per-API-key Idempotency Key scoping (server ≥ 0.41.0):** `Idempotency-Key` records are now unique per `(session, API key, key)` across all 19 idempotent send routes (`Message`, `Status`, and `Group > Create`). Distinct API keys acting on the same session no longer collide, and retries must use the same API key credential to replay the first response. A key first used on 0.40.0 or older still protects a retry after the upgrade to 0.41.3 or later; on 0.41.0 to 0.41.2 that retry sent the message again.
- **Send Template requires `templates:read` (server ≥ 0.41.0):** **Message > Send Template** now checks both `messages:send` and `templates:read`, returning `403` when either capability is listed in `deniedPermissions`.
- **Webhook redrive `403`, `503`, and non-empty `sessionId` (server ≥ 0.41.0):** **Webhook > Redrive Delivery Failures** refuses an empty `sessionId` (leave Session ID out to cover every session the key may use), returns `403 Forbidden` when the requested `sessionId` is outside the calling key's `allowedSessions` (instead of `200 OK` with zero counts), runs disjoint sessions concurrently behind per-session serialization and an unscoped barrier, and answers `503 Service Unavailable` when the redrive queue is saturated.
- **HA live-owner peer verification (server ≥ 0.41.0, hardened in 0.41.1 and 0.41.2):** When `SESSION_PROXY_SECRET` is configured, live-owner cross-node forwarding verifies peer cluster membership before relaying caller credentials across all forwarded session routes, failing closed with `503` without local fallback if verification fails (including during rolling upgrades from `0.40.0` on a path-prefixed `NODE_URL` with a trailing slash). Server boot validation also rejects `NODE_URL` values containing `?` or `#`.
- **Automation rules, search, and status media budget (server ≥ 0.41.0):** Gateway automation rules suppress auto-replies (without consuming cooldown) on chats whose integration-plugin handover state is `human` or `closed`; **System > Search** intersects `?sessionId=` with `allowedSessions` (returning empty results when out of scope); and on `whatsapp-web.js`, **Status > List** and **Status > Get by Contact** cap aggregate decoded media per call at `STATUS_COLLECT_MEDIA_BUDGET_BYTES` (default 50 MiB), falling back to metadata-only markers once exceeded.

### OpenWA 0.40.0 behavior

- **Idempotency Key on Status posts and Group Create (server ≥ 0.40.0):** **Status > Send Text**, **Send Image**, **Send Video**, **Send Voice**, and **Group > Create** now accept the optional **Idempotency Key** field (sent as the `Idempotency-Key` header). Retrying the same request within 24 hours returns the first result without posting or creating twice; pre-send refusals (unstarted or not-ready session, missing Baileys status recipients, page reloads, and WhatsApp 4xx group-create refusals) release the key so a corrected retry succeeds. Older servers ignore the header.
- **HA credential freshness, paired-node verification, and stopped-session deletes (server ≥ 0.40.0):** **Session > Start** now returns `409 SESSION_CREDENTIALS_ON_OTHER_NODE` only on nodes with `NODE_URL` set (so a recreated single-node container can pair again) and adds `409 SESSION_CREDENTIALS_SUPERSEDED` when a peer node holds credentials from an earlier pairing. **Session > Delete** of a stopped session answers `503` while the paired node is unreachable or fails `SESSION_PROXY_SECRET` membership verification (when configured); to delete a session whose paired node is gone permanently, start it with **Relink** enabled on a live node and then delete it.
- **Webhook redrive held rows (server ≥ 0.40.0):** **Webhook > Redrive Delivery Failures** pages past rows held behind a pending message delete or edit without a timestamp cursor, counting them in `skipped` and excluding them from `remaining`.

### OpenWA 0.39.2 behavior

- **HA credential affinity and Relink (server ≥ 0.39.0):** In multi-replica deployments (`MAIN_DATABASE_TYPE=postgres` with per-pod auth volumes), **Session > Start** forwards to the node holding the session's stored credentials when reachable, or returns `409 Conflict` (`code: SESSION_CREDENTIALS_ON_OTHER_NODE`, with optional `pairedNodeId`) when that node is unavailable. Turn on **Relink** on **Session > Start** to send `?relink=true`, clearing prior node affinity once initialization succeeds and starting fresh QR pairing on the answering pod. Leaving **Relink** off omits `relink` so older servers and single-node deployments see the unchanged request.
- **Session `pushName` clamping (server ≥ 0.39.2):** `sessions.pushName` strips NUL bytes and clamps to 100 Unicode code points without splitting surrogate pairs on server writes and restores; **Session > Get Status**, **List All**, and **Start** pass `pushName` through unchanged.
- **Send Product SSRF `400` mapping (server ≥ 0.39.2):** **Message > Send Product** maps SSRF-blocked or unresolvable product image URLs to `400 Bad Request` (`Destination address is not allowed`), leaving nothing sent and freeing send pacing.

### OpenWA 0.38.0 behavior

- On Baileys, **Message > Send Image**, **Message > Send Product**, **Message > Send Album**, **Message > Send Bulk** (image items), **Status > Send Image**, **Profile > Set Picture**, and **Group > Set Picture** reject SVGs and images over 50M pixels with `400` before writing to the socket (freeing any `Idempotency Key` on sends). Sticker and custom link-preview thumbnail conversions also reject images over 50M pixels with `400`, and answer `503` (nothing sent) when the image conversion queue is full.
- On Baileys, a message sent from a Meta Click-to-WhatsApp ad or promoted Facebook post carries `data.adReferral` on `message.received` and `message.sent`, and `metadata.adReferral` on **Message > List** rows (sender-supplied and unverified; stripped on `revoked` placeholders).
- Query filter parameters on **Message > List**, **Contact > List**, **Session > List All**, **Webhook > Get Delivery Failures**, **System > Get Audit Log**, and **System > Search** reject non-scalar values and NUL bytes with `400`.

### OpenWA 0.37.0 behavior

- The Trigger and Webhook > Create / Update offer **Chat Update** (`chat.update`) on both engines; see the [payload notes](#trigger-output). A key blocked from `chats:read` cannot subscribe to it, and server-side filters do not narrow it.
- On Baileys, Message > Edit and Delete of a channel message wait up to a minute for WhatsApp's acknowledgement. They answer `403` when WhatsApp refuses the change, and `503` when no acknowledgement arrives (the change may have been applied) or while an earlier change of that message still awaits one (nothing was sent). Deleting a channel post made before 0.37.0 always answers `503`.
- On Baileys, a send whose recipient lookup WhatsApp never answers fails with `503` within a minute. A send, reaction, edit, delete, pin, status post or status delete that failed after a reconnect or stop before anything was written answers `503` instead of the `409` that said it may have been sent. In both cases nothing was sent, and a send's Idempotency Key is freed, so a retry with the same key sends.
- On Baileys, `event.response` also reports an RSVP from the event's own poster, including the account's own answer from its phone (`data.fromMe: true`).

### OpenWA 0.36.0 behavior

- A send to a chat ID written in upper case, with a `:device` or `.0` suffix, or in its hosted form is stored under the ID WhatsApp writes; messages sent by earlier versions stay under the ID as written.
- Send Bulk keeps each `chatId` in that form: entries that differ only in those ways are collapsed as exact duplicates, and Get Batch Status reports the normalized ID.
- `<n>.0@c.us` names the number `<n>`, not `<n>0`. Contact > Check Exists and Get LID strip the suffix themselves, so older servers get the right number too; another agent suffix, such as `<n>.1@c.us`, is refused.
- Contact > Get Info and Get Profile Picture take a bare number as `<n>@c.us`.
- Channel > Get and Get Messages answer `404` for an ID that is not a channel ID, and every channel route takes `@newsletter` in any case.
- An API key's `allowedIps` and `allowedSessions` hold at most 2000 entries, as `allowedChats` does; a longer list answers `400`. A key that already holds more keeps working, but an admin key with blocked capabilities and more than 2000 IPs must set Allowed IPs on every key it creates.
- On PostgreSQL, a session start, stop or delete that collides with a data restore, and a request the database cancels or aborts on a deadlock, answer a retryable `503`.

### OpenWA 0.35.0 behavior

- Phone numbers and `@c.us` IDs need their country code wherever a request names a person: Group > Create, the participant and membership request operations, Mentions (also inside Send Bulk items), Contact > Block, Unblock, Save and Delete, Channel > Demote Admin and Transfer Ownership, and Status recipients. The server answers `400` for a number that starts with 0 or 10 or has more than 20 digits (fewer than 5 is refused too for Status recipients), and the whole request fails even when the other IDs are valid. In Send Bulk, a mention filled in from `variables` is checked when its item is sent instead: that item fails, and with Stop on Error the batch stops there. Older servers passed such IDs on.
- On whatsapp-web.js, an ID WhatsApp Web cannot build (for example a phone ID that starts with 0 or 10 or holds a `+`, space or hyphen, or a malformed group or channel ID) answers `400` on every route, sends included, instead of `500`. For digits that cannot be a number with its country code, Contact > Check Exists answers `exists: false` there and Get LID answers `lid: null` on both engines, without asking WhatsApp. On Baileys, a send to a number written with a leading 0 answers at once instead of waiting up to 60 seconds.
- A restricted admin is also held to its own IP list and expiry when it manages keys; see [Roles and key restrictions](#roles-and-key-restrictions).
- From 0.34.1, a media URL that redirects is followed for up to five hops, each checked like the first, instead of being refused with `400`. Group > Create works on whatsapp-web.js, and there Get Invite Code, Revoke Invite Code and Join no longer answer `501` on a freshly loaded page; they answer `503` (retry after a pause) if the page fails to load what they need.

### OpenWA 0.34.0 behavior

- **Message > Send Album** sends 2 to 30 photos as one WhatsApp album to a contact or group on Baileys (`whatsapp-web.js` answers `501`; channels, status, and broadcast lists answer `400`). Treat `409 ALBUM_PARTIALLY_SENT` by inspecting the chat instead of resending the entire album, and address individual photos by `messages[].messageId` rather than `albumId`.
- On Baileys, album photos and videos carry `album` (`{ id, index? }`) and HD copies of photos and videos carry `hdCopyOf` on `message.received`, `message.sent`, and stored `metadata` in **Message > List**.

### OpenWA 0.33.0 behavior

- Sends can be stored under the contact ID WhatsApp resolves rather than the Chat ID submitted. Use Contact > Check Exists to obtain the resolved ID for subsequent history reads and `allowedChats`; rows stored before the upgrade retain their existing chat ID.
- A revoke withdraws pending message and edit deliveries. An API delete or an edit updates pending deliveries, so a deleted message can arrive as a `type: "revoked"` placeholder with an empty body. Workflows should not assume every queued message event will still be delivered with its original content.
- Database failures can return `503`. Failed requests remain errors in the node; retry sends with the same Idempotency Key rather than generating a new key for each attempt.

### Operation floors

| Operation or feature | Needs server |
| -------------------- | ------------ |
| Most operations | ≥ 0.14.0 |
| Membership requests, blocklist reads and session config | ≥ 0.15.0 |
| Call > Create Link (sets the base floor) | ≥ 0.16.0 |
| Session > Get Proxy and Update Proxy | ≥ 0.23.4 |
| Message > Click Button | ≥ 0.23.6 |
| Webhook > Redrive Delivery Failures | ≥ 0.25.0 |
| Group > Set Member Label | ≥ 0.27.0 |
| Contact > Get LID | ≥ 0.27.1 |
| Message > Get Receipts | ≥ 0.28.0 |
| Message > Send Album | ≥ 0.34.0 |

These operations return `404` on servers predating their route.

### Event floors

The event catalog includes all 27 events of v0.43.0, and the Availability column of the [events table](#events) lists the server floor of each.

- Subscribing to an event an older server does not recognize fails registration with `400`.
- The default subscription stays `message.received`, and a subscription to `*` does not include `message.receipt`.
- The Trigger alone still works against much older servers if you subscribe only to events that existed then; its webhook contract and HMAC verification landed in v0.4.0.

### Optional fields

A few **optional fields** need a server newer than the badge. They are opt-in, so a workflow that leaves them alone runs against any server at or above the floor, but filling one in against an older server returns a `400`, because the server rejects a request body carrying a field it does not know.

| Field | Where | Needs |
| ----- | ----- | ----- |
| **Minimum Gap / Max Sends per Hour (Config Fields)** | Session > Update Config | server ≥ 0.43.0 |
| **Quiet Hours (Config Fields)** | Session > Update Config | server ≥ 0.41.3 |
| **Idempotency Key** | Status > Send Text, Image, Video, Voice | server ≥ 0.40.0 |
| **Idempotency Key** | Group > Create | server ≥ 0.40.0 |
| **Relink** | Session > Start | server ≥ 0.39.0 |
| **Idempotency Key** | Message > Send Album | server ≥ 0.34.0 |
| **Denied Permissions / Clear Denied Permissions** | API Key > Create / Update (Clear: Update only) | server ≥ 0.33.0 |
| **Idempotency Key** | Message > Click Button | server ≥ 0.32.0 |
| **Link Preview (Config Fields)** | Session > Update Config | server ≥ 0.30.3 |
| **Thumbnail URL / Thumbnail Base64** | Message > Send Text (Custom Link Preview) | server ≥ 0.27.0 |
| **Match** | System > Search | server ≥ 0.27.0 |
| **Since / Until / Direction / Order By / Type / Message ID** | Message > List | server ≥ 0.25.0 |
| **Idempotency Key** | twelve single-recipient sends | server ≥ 0.25.0 |
| **Quoted Message ID** | the nine single-message sends | server ≥ 0.17.0 |
| **Message IDs** | Chat > Mark Read | server ≥ 0.23.0 |
| **Mentions** | Message > Edit, Reply and Send Template | server ≥ 0.23.0 |
| **Link Preview** | Message > Send Template | server ≥ 0.23.0 |
| **After Row ID** | Message > List | server ≥ 0.23.4 |
| **Inline Media** | Message > List | server ≥ 0.23.4 |
| **`kind` filter field** | Trigger Filters, Webhook > Create / Update | server ≥ 0.23.4 |
| **Name** | Session > List All | server ≥ 0.23.5 |
| **Allowed Chats** | API Key > Create / Update | server ≥ 0.23.6 |
| **`chatId` filter field** | Trigger Filters, Webhook > Create / Update, Automation Rule conditions | server ≥ 0.23.6 |

- Query parameters behave differently on older servers: After Row ID, Inline Media, Name, Match and the six v0.25.0 Message List filters can be ignored, so a request may read a broader selection or use older pagination, and Relink (`?relink=true`) is only sent when toggled on (older servers ignore the query parameter if sent). Idempotency Key is an HTTP header older servers ignore, so retry protection requires v0.25.0 (v0.32.0 for Click Button; v0.34.0 for Send Album; v0.40.0 for Status sends and Group > Create). The `kind` and `chatId` filter fields are validated when the webhook or rule is saved and are refused if unsupported.
- Existing operations keep their earlier server floors when the newer optional fields are left unset. Engine-specific limitations are described on the relevant operation.

## Development

```bash
npm install          # install dependencies
npm run build        # compile TypeScript and copy icons
npm run dev          # watch mode
npm run lint         # ESLint (.eslintrc.js)
npm run format       # format with Prettier
npm run check:openwa # compare the contract with pinned upstream source
npm test             # build, then run the unit tests (route mapping, guards, trigger delivery, webhook lifecycle)
```

- Linting uses the legacy `.eslintrc.js`, which extends `eslint:recommended`. It is the only ESLint config in the repository.
- The contract check downloads thirty source files from the pinned release commit (CI takes them from a checkout of that release's tag, which it holds to the pinned commit) and compares what they declare: routes, roles, fields, limits, names and error classes. It does not run the gateway, so it cannot tell whether a declared field is ever filled or a declared error ever thrown. It covers the session webhook routes, limits, filter fields and signing the Trigger depends on, `SendIdempotencyKey` per-`(sessionId, apiKeyId, idempotencyKey)` unique scoping, `MessageController.sendTemplate` `MESSAGES_SEND` + `TEMPLATES_READ` capabilities, `WebhooksListController.redriveDeliveryFailures` `@MinLength(1)` `sessionId` plus `403`/`503` responses and `ForbiddenException` scope guard, `StatusController` and `GroupController.create` `@IdempotentSend()`, the `session-start` `relink` query and `SESSION_CREDENTIALS_ON_OTHER_NODE` / `SESSION_CREDENTIALS_SUPERSEDED` conflict exceptions, `pushName` 100 code-point clamp, `sendProduct` SSRF error wrapper, `send-album` route/DTOs, album/HD/`adReferral` message fields, search NUL filter validation, API key capabilities, blocklist and list limit validation, and the credential self-check route. For offline verification, run `npm run check:openwa -- /path/to/OpenWA` against a checkout of the release the fixture pins. Unit tests use the checked-in fixture and run without an upstream checkout.
- CI also runs n8n's community package scanner on the source and on the built files (see `scripts/n8n-scan.mjs`), at a pinned version, and fails on any warning as well as on any error.

## Contributing

Contributions are welcome: fixes, new operations and documentation.

1. Fork the repository and branch from `main`.
2. Make the change with tests under `test/`, and run `npm test`.
3. Run `npm run build` and commit the updated `dist/` with your change. GitHub installs serve the committed `dist/`, and CI fails when it differs from a fresh build.
4. Use a [Conventional Commits](https://www.conventionalcommits.org/) title such as `feat: ...` or `fix: ...`. CI lints it, and the release version and changelog are derived from it.
5. Open a pull request describing what changed and the OpenWA version you tested against.

## Resources

- [OpenWA Project](https://github.com/rmyndharis/OpenWA): the WhatsApp API Gateway these nodes connect to
- [OpenWA Documentation](https://docs.open-wa.org)
- [API Reference](https://docs.open-wa.org/api-reference)
- [n8n Integration Guide](https://docs.open-wa.org/integrations/n8n)
- [n8n Community Nodes](https://docs.n8n.io/integrations/community-nodes/)
- [npm package](https://www.npmjs.com/package/@rmyndharis/n8n-nodes-openwa)
- [Report a bug or request a feature](https://github.com/rmyndharis/OpenWA-n8n/issues)

## Support

If these nodes save you time, you can support OpenWA development through [GitHub Sponsors](https://github.com/sponsors/rmyndharis).

[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor_on_GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/rmyndharis)

## License

[MIT](LICENSE) © Yudhi Armyndharis & OpenWA Contributors.

<div align="center">
<sub>Built for <a href="https://github.com/rmyndharis/OpenWA">OpenWA</a>, the free, self-hosted WhatsApp API Gateway.</sub>
</div>
