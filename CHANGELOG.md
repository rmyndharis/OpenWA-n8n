# Changelog

## [1.21.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.20.0...v1.21.0) (2026-12-30)


### Features

* support OpenWA 0.43.0 ([#118](https://github.com/rmyndharis/OpenWA-n8n/issues/118)) ([be9e9ba](https://github.com/rmyndharis/OpenWA-n8n/commit/be9e9ba17fadb9426a8e53a06e87968fa9c0841e))

## [1.20.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.19.0...v1.20.0) (2026-12-25)


### Features

* keep optional fields under Additional Fields on node version 3 ([#111](https://github.com/rmyndharis/OpenWA-n8n/issues/111)) ([b04eaae](https://github.com/rmyndharis/OpenWA-n8n/commit/b04eaaec901c7e809c444a03878281c7906b7ab4))
* support OpenWA 0.42.0 ([#113](https://github.com/rmyndharis/OpenWA-n8n/issues/113)) ([c59e209](https://github.com/rmyndharis/OpenWA-n8n/commit/c59e209d941b2cb2f8f6e3fba4a45cc8b25f9348))


### Bug Fixes

* report a webhook created with no event as a missing parameter before the workflow runs ([#111](https://github.com/rmyndharis/OpenWA-n8n/issues/111)) ([b04eaae](https://github.com/rmyndharis/OpenWA-n8n/commit/b04eaaec901c7e809c444a03878281c7906b7ab4))

## [1.19.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.18.0...v1.19.0) (2026-12-23)


### Features

* support OpenWA 0.41.3 ([#107](https://github.com/rmyndharis/OpenWA-n8n/issues/107)) ([2a71d3d](https://github.com/rmyndharis/OpenWA-n8n/commit/2a71d3d1d7c42bccef0e579ae504dada77116e15))
* support OpenWA 0.41.4 ([#110](https://github.com/rmyndharis/OpenWA-n8n/issues/110)) ([d7c3c39](https://github.com/rmyndharis/OpenWA-n8n/commit/d7c3c39dc9e27c9090f11e6b627565317931828e))


### Bug Fixes

* correct field texts and the README where they did not match the server ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* keep the server's code, reason and retryAfterSeconds on an item that continues on fail ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* read a boolean Link Preview and refuse an unknown one ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* refuse a template or bulk placeholder that n8n would blank ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* refuse a webhook secret expression that resolves to nothing instead of turning verification off ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* refuse an API key name outside 3 to 100 characters with the reason ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* refuse unresolved expressions and deliveries for a deactivated workflow ([#108](https://github.com/rmyndharis/OpenWA-n8n/issues/108)) ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))
* send an untyped file as what the operation is for, and an Opus voice note as Ogg Opus ([655b124](https://github.com/rmyndharis/OpenWA-n8n/commit/655b124e498445fb2ac97d3f578de4036cbd4109))

## [1.18.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.17.0...v1.18.0) (2026-12-20)


### Features

* support OpenWA 0.41.2 ([#105](https://github.com/rmyndharis/OpenWA-n8n/issues/105)) ([e2b64a3](https://github.com/rmyndharis/OpenWA-n8n/commit/e2b64a313eacb7096d7f959ba61d48307c3202a7))

## [1.17.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.16.0...v1.17.0) (2026-12-17)


### Features

* support OpenWA 0.40.0 ([#103](https://github.com/rmyndharis/OpenWA-n8n/issues/103)) ([71a6a80](https://github.com/rmyndharis/OpenWA-n8n/commit/71a6a80b45e4c811ac62113dd0ac864871b42ddd))

## [1.16.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.15.0...v1.16.0) (2026-12-16)


### Features

* support OpenWA 0.39.2 ([#101](https://github.com/rmyndharis/OpenWA-n8n/issues/101)) ([b6dd0e2](https://github.com/rmyndharis/OpenWA-n8n/commit/b6dd0e29ced015756db58cabdc3fea2ddc46c997))

## [1.15.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.14.0...v1.15.0) (2026-12-14)


### Features

* support OpenWA 0.38.0 ([#99](https://github.com/rmyndharis/OpenWA-n8n/issues/99)) ([6a5f51e](https://github.com/rmyndharis/OpenWA-n8n/commit/6a5f51e68cfbfe63861b769c1e59289a086d372b))

## [1.14.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.13.0...v1.14.0) (2026-12-11)


### Features

* support OpenWA 0.37.0 ([e77e85d](https://github.com/rmyndharis/OpenWA-n8n/commit/e77e85df33d65197e3965e7ea558af33c7e81980))

## [1.13.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.12.0...v1.13.0) (2026-12-08)


### Features

* support OpenWA 0.36.0 ([cff60bb](https://github.com/rmyndharis/OpenWA-n8n/commit/cff60bb5e81ad77dddb216ac83a083e0c147c0c7))

## [1.12.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.11.0...v1.12.0) (2026-12-03)


### Features

* support OpenWA 0.35.0 ([bd0b0ca](https://github.com/rmyndharis/OpenWA-n8n/commit/bd0b0caa797a845c0930b834211667db81d9fa33))

## [1.11.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.10.0...v1.11.0) (2026-12-01)


### Features

* support OpenWA 0.34.0 ([3d76cb8](https://github.com/rmyndharis/OpenWA-n8n/commit/3d76cb87684b1ba383f8bbcdf2326cabe6c7019a))

## [1.10.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.9.0...v1.10.0) (2026-11-29)


### Features

* support OpenWA 0.33.0 ([f186e36](https://github.com/rmyndharis/OpenWA-n8n/commit/f186e369ab1ee94bfaf7da49276b780b0ba40dab))

## [1.9.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.8.1...v1.9.0) (2026-11-24)


### Features

* support OpenWA 0.32.0 ([1102352](https://github.com/rmyndharis/OpenWA-n8n/commit/110235220c188345e1783f525373c9131bfc40d1))

## [1.8.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.8.0...v1.8.1) (2026-11-21)


### Bug Fixes

* correct the n8n 2.x deduplication note ([12a8d8c](https://github.com/rmyndharis/OpenWA-n8n/commit/12a8d8cdc9085859d48c1db05a2b6b59b58b72a8))

## [1.8.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.7.0...v1.8.0) (2026-11-21)


### Features

* support OpenWA 0.31.0 ([0b9aab3](https://github.com/rmyndharis/OpenWA-n8n/commit/0b9aab32b30a73433cdce6802f657d1fd7b9f6c2))

## [1.7.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.6.0...v1.7.0) (2026-11-10)

### Features

* Verify the OpenWA 0.30.0 contract, including `passkey_required` on `AccountRestrictionDto.kind` and the `SendMediaMessageDto` bounds, and document `passkey_required` on `session.restriction` deliveries and Session > Get Status / List All.

### Bug Fixes

* Enforce the 255-character ceiling on explicit filenames in Message > Send Document before sending requests.

## [1.6.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.5.0...v1.6.0) (2026-11-08)

### Features

* Verify the OpenWA 0.29.1 contract, including `isForwarded` and `forwardingScore` on `ChatHistoryMessageDto`, and document forwarded-message payload fields on Trigger deliveries and Message > Get History.

### Bug Fixes

* Normalize expression-supplied webhook event lists in OpenWA Trigger and `webhookConfigHash` the same way Webhook > Create and Update do, and enforce the 27-entry events ceiling on Trigger registration.

## [1.5.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.4.0...v1.5.0) (2026-11-06)

### Features

* Add Message > Get Receipts to read per-recipient delivery, read and played timestamps for an outbound message.
* Add Contact > Get LID to look up the `@lid` privacy ID for a phone number or phone-based user JID.

### Bug Fixes

* Accept `@c.us`, `@s.whatsapp.net` and `@hosted` user JIDs on Contact > Check Exists and Contact > Get LID while rejecting `@lid`, groups, channels and non-digit inputs locally.
* Validate the 16,384-byte JSON cap on Session > Create config, the 27-entry ceiling on Webhook > Create and Update events, and plain-object items on Message > Send Bulk before sending requests.
* Check percent-encoded slashes and backslashes for dot segments on path-parameterized routes.

### Upgrade notes

* Message > Get Receipts and Contact > Get LID require OpenWA 0.29.0; Contact > Get LID requires an OPERATOR or ADMIN API key.
* Contact > Check Exists now accepts `@c.us`, `@s.whatsapp.net` and `@hosted` user JIDs in addition to formatted phone numbers, and rejects `@lid`, group and channel IDs before calling the gateway.
* Session > Create configs over 16,384 JSON bytes, Webhook > Create or Update event lists over 27 entries, and non-object items in Message > Send Bulk now fail the item locally.

## [1.4.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.3.0...v1.4.0) (2026-10-31)

### Features

* Add Group > Set Member Label for Baileys with a 30 UTF-16 code unit limit and explicit clearing.
* Add URL and Base64 thumbnails to custom link previews on Message > Send Text.
* Add whole-word and contains matching to System > Search.

### Bug Fixes

* Verify webhook signatures when the secret expression resolves to a number.
* Reject null and list-valued member labels before they can clear an existing label.
* Validate group IDs and normalize uppercase group domains before sending requests.
* Validate preview metadata lengths, search query length and NUL characters before sending requests.

### Upgrade notes

* The new operation and optional fields require OpenWA 0.27.0; member labels and custom previews require Baileys.
* Contains search requires SEARCH_CONTAINS_ENABLED=true and follows the server's term limits and 1,000-candidate ranking window.
* Group-scoped operations now reject IDs without a valid @g.us domain locally; existing workflows keep their defaults when the new optional fields are omitted.
* Before changing a Trigger credential's Server URL, deactivate it and verify removal of its webhook from the original gateway.

## [1.3.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.2.1...v1.3.0) (2026-10-28)


### Features

* synchronize the node with OpenWA 0.26.0 ([#73](https://github.com/rmyndharis/OpenWA-n8n/issues/73)) ([940a228](https://github.com/rmyndharis/OpenWA-n8n/commit/940a2286aab3f7557cd8473c4c9901317d3792c8))


### Upgrade notes

* Message sends and actions given a Chat ID without its domain, such as 628123456789, now fail the item with the field name: every send, Reply, Edit, React, Delete, Pin, Unpin, Star, Vote Poll, Click Button and both Forward fields. The gateway answers 400 for it from 0.26.0 and answered 500 before.
* Chat > Set State still passes a Chat ID without its domain through; a 0.26.0 gateway refuses it with 400, and earlier ones answered success without sending.
* Message Receipt (Baileys) and Poll Vote (whatsapp-web.js) need server 0.26.0; an older server refuses the registration with 400, and a subscription to all events does not include Message Receipt.
* A 0.26.0 gateway refuses an object or a boolean in Emoji or in the MIME type of a Base64 source with 400.

## [1.2.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.2.0...v1.2.1) (2026-10-25)


### Bug Fixes

* correct copy that misstates current OpenWA server behaviour ([#71](https://github.com/rmyndharis/OpenWA-n8n/issues/71)) ([ab05dae](https://github.com/rmyndharis/OpenWA-n8n/commit/ab05daed76cb7323d46becddfdaa329123f01cd5))
* **message:** refuse bare-number mentions and object emoji or MIME values ([#70](https://github.com/rmyndharis/OpenWA-n8n/issues/70)) ([ca9ae3d](https://github.com/rmyndharis/OpenWA-n8n/commit/ca9ae3d2651643ed280f698ed2fb4217a7085851))
* normalize the Server URL and fail on non-JSON replies ([#66](https://github.com/rmyndharis/OpenWA-n8n/issues/66)) ([e44f18f](https://github.com/rmyndharis/OpenWA-n8n/commit/e44f18fc3c89e9dfa4f2b1d1937edf6bee599e88))
* refuse input whose meaning would change before it is sent ([#68](https://github.com/rmyndharis/OpenWA-n8n/issues/68)) ([b63a43d](https://github.com/rmyndharis/OpenWA-n8n/commit/b63a43d0c8ce27aa47f5e913afcb3727c18b0806))
* refuse unresolved filters and expressions that would widen or reset ([#69](https://github.com/rmyndharis/OpenWA-n8n/issues/69)) ([93e25c6](https://github.com/rmyndharis/OpenWA-n8n/commit/93e25c6cb04178a359ec31dce51a53dcd8d5324a))
* **trigger:** refuse deliveries whose raw body cannot be read ([#65](https://github.com/rmyndharis/OpenWA-n8n/issues/65)) ([7c2c76c](https://github.com/rmyndharis/OpenWA-n8n/commit/7c2c76c715205cf7303415ae1b9aafad54438c89))


### Upgrade notes

* A filter that narrows a list and is left without a value now fails the item with the field name instead of returning everything: Message > List Chat ID and From, System > Search, System > Get Audit Log, and Webhook > Get Delivery Failures Session. A saved node that added one of these filters and left it empty is the one case that stops working.
* A list or an object given to one of those filters now fails the item.
* An expression that resolves to nothing now fails the item where it used to act or reset: Message > Delete for Everyone, Chat > Mute Until and Mark Read Message IDs, Session > Update Config fields, and the lists, Role and Expires At of API Key > Update.
* Session > Update Config accepts Max Reconnect Attempts from -1 (unlimited) to 20; other negative numbers no longer mean unlimited.
* Message > List Since and Until reject epoch seconds, and a date that does not exist, such as 2026-02-30, is refused in every date field.
* A poll option list written with brackets that is not valid JSON, NaN or Infinity used as text, and a Send Text or Reply message that is blank or over 4096 characters now fail the item.
* Captions over 1024 characters, poll options over 100, empty or non-JSON Send Bulk messages, Set Picture media that is not an image, and path IDs with no text form now fail with the field name.
* Mentions without a domain and an object in Emoji or in the MIME type of a Base64 source now fail the item.
* The Server URL is trimmed and its trailing slashes are dropped, and a 200 reply that is not a JSON object now fails the item.
* Webhook secret length is checked the way the server counts it, and Webhook Create reads its URL and events the way Update does.
* Known issue: Deduplicate Deliveries has no effect on n8n 2.19.2 and later because n8n does not save its record; de-duplicate downstream on `idempotencyKey`.

## [1.2.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.1.0...v1.2.0) (2026-10-15)


### Features

* synchronize the node with OpenWA 0.25.0 ([234c691](https://github.com/rmyndharis/OpenWA-n8n/commit/234c691fe0e083a215bdc2b0b7db7df1fdc78932))

## [1.1.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.0.1...v1.1.0) (2026-09-24)


### Features

* synchronize the node with OpenWA 0.23.6 ([#54](https://github.com/rmyndharis/OpenWA-n8n/issues/54)) ([af89530](https://github.com/rmyndharis/OpenWA-n8n/commit/af895304f7dd22b4121a63b50f76251984f57564))


### Bug Fixes

* close the input edge cases left in names, media, dates and updates ([#57](https://github.com/rmyndharis/OpenWA-n8n/issues/57)) ([7f5fa74](https://github.com/rmyndharis/OpenWA-n8n/commit/7f5fa74d292c270646baca4581d875d9afcfa0d2))
* guard request paths, route failed items, and read expression input as meant ([#56](https://github.com/rmyndharis/OpenWA-n8n/issues/56)) ([af9b9a8](https://github.com/rmyndharis/OpenWA-n8n/commit/af9b9a8321c0d27324ca8171c209a2cd99dbc289))
* keep input fields on the error output and name documents from real file names ([#58](https://github.com/rmyndharis/OpenWA-n8n/issues/58)) ([1d8ccf9](https://github.com/rmyndharis/OpenWA-n8n/commit/1d8ccf96694ef5fb3c1f970cd07cc2431f16edd4))
* keep saved workflows on the Filename default and null clears of 1.0.1 ([#59](https://github.com/rmyndharis/OpenWA-n8n/issues/59)) ([d2a2371](https://github.com/rmyndharis/OpenWA-n8n/commit/d2a2371bac0add836a363f19937be2a1eae2008f))


### Upgrade notes

* With On Error set to Continue (using error output), a failed request now reaches the error output as the input item plus an `error` that ends with the gateway's reason. 1.0.1 sent it to the success output as `{ error, description }`. Continue (regular output) is unchanged.
* Date fields without a timezone (Chat > Mute Until, Call > Create Link Start Time, API Key Expires At, System > Search Date From and Date To) are read in the workflow timezone. A date with no time is midnight in that zone, not in UTC.
* Activating an OpenWA Trigger removes any other webhook registration on its session that uses the Trigger's URL.
* API Key > Create names the key from Name only. Fields > Name now applies to Update.
* Input that 1.0.1 dropped, altered or left for the server to reject, such as an update field whose expression found nothing, now fails the item with an error that names the field.

## [1.0.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v1.0.0...v1.0.1) (2026-09-07)


### Bug Fixes

* keep the whole-array list output behind node version 1 ([#52](https://github.com/rmyndharis/OpenWA-n8n/issues/52)) ([77980a5](https://github.com/rmyndharis/OpenWA-n8n/commit/77980a5c6c8fe501cfe42ead07227b0fa6e411bd))

## [1.0.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.10.0...v1.0.0) (2026-09-05)


### ⚠ BREAKING CHANGES

* list operations now emit one item per row instead of a single item whose `json` is the whole array. Affected: Session > List All; Chat > List; Contact > List and List Blocked; Group > List and Get Membership Requests; Message > Get History and Get Reactions; Label > List, Get Chats and Get For Chat; Template > List; Channel > List and Get Messages; Webhook > List, List All and Get Delivery Failures; Automation Rule > List; API Key > List. A workflow reading `$json[0]`, or mapping the array in a Code node, must read the item directly instead. An empty list now yields zero items rather than one holding `[]`, so a downstream node does not run; enable Always Output Data where that matters. Routes answering an envelope, such as Message > List and System > Search, keep their shape.

### Features

* synchronize the node with OpenWA 0.23.4 ([#50](https://github.com/rmyndharis/OpenWA-n8n/issues/50)) ([0364f35](https://github.com/rmyndharis/OpenWA-n8n/commit/0364f357048eaba2966e2bf7dc9b5bc2f5b29d96))

## [0.10.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.9.3...v0.10.0) (2026-08-25)


### Features

* synchronize the node with OpenWA 0.23.3 ([#45](https://github.com/rmyndharis/OpenWA-n8n/issues/45)) ([7286851](https://github.com/rmyndharis/OpenWA-n8n/commit/72868512365fb8eff964fc5752c31c25c31b885c))


### Bug Fixes

* coerce text parameters, and correct copy that misstated server behaviour ([#48](https://github.com/rmyndharis/OpenWA-n8n/issues/48)) ([48814e5](https://github.com/rmyndharis/OpenWA-n8n/commit/48814e545965ab2ef655e03d9f01d56dbd219ac8))
* stop dropping blank update fields, and recover errors from binary requests ([#47](https://github.com/rmyndharis/OpenWA-n8n/issues/47)) ([ca0a641](https://github.com/rmyndharis/OpenWA-n8n/commit/ca0a6417c9dc46d2931a81a7f08acacb9a40b904))

## [0.9.3](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.9.2...v0.9.3) (2026-08-16)


### Bug Fixes

* reject a webhook secret below the server's 16-character floor ([#43](https://github.com/rmyndharis/OpenWA-n8n/issues/43)) ([d507909](https://github.com/rmyndharis/OpenWA-n8n/commit/d5079091dbdc2f7c0ea425759f3c2a4109b235cf))

## [0.9.2](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.9.1...v0.9.2) (2026-08-15)


### Bug Fixes

* offer the group.join_request event the gateway dispatches ([#41](https://github.com/rmyndharis/OpenWA-n8n/issues/41)) ([4f8d08c](https://github.com/rmyndharis/OpenWA-n8n/commit/4f8d08c998cf4ef301fec98ff0c74529baa06ea7))

## [0.9.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.9.0...v0.9.1) (2026-08-08)


### Bug Fixes

* offer every webhook event the gateway dispatches ([#37](https://github.com/rmyndharis/OpenWA-n8n/issues/37)) ([5c1ed3d](https://github.com/rmyndharis/OpenWA-n8n/commit/5c1ed3d296ed8be856bbe85cce8af5424971abc8))


### Upgrade note

* **This release needs an OpenWA server ≥ 0.14.0**, up from 0.10.9. Five of the events above — `session.restriction`, `presence.update`, `call.accepted`, `call.rejected` and `call.missed` — do not exist in core before v0.14.0, and the server validates a webhook registration against its own event list, so a Trigger subscribing to any of them against an older gateway is refused at registration rather than degrading quietly ([#40](https://github.com/rmyndharis/OpenWA-n8n/issues/40))

## [0.9.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.8.2...v0.9.0) (2026-07-30)


### Features

* extend the node to the full usable OpenWA API surface ([9cecc6f](https://github.com/rmyndharis/OpenWA-n8n/commit/9cecc6ff9849a27788a2f3f99cd54672c7f3678c)), closes [#28](https://github.com/rmyndharis/OpenWA-n8n/issues/28)

## [0.8.2](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.8.1...v0.8.2) (2026-07-26)


### Bug Fixes

* mirror core's webhook event catalog in both nodes ([#32](https://github.com/rmyndharis/OpenWA-n8n/issues/32)) ([5640c7d](https://github.com/rmyndharis/OpenWA-n8n/commit/5640c7dcec9e371d9e2115dcc4e9acb6f797d06a))

## [0.8.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.8.0...v0.8.1) (2026-07-23)


### Bug Fixes

* satisfy the n8n Creator Portal lint gate ([#30](https://github.com/rmyndharis/OpenWA-n8n/issues/30)) ([7a152e7](https://github.com/rmyndharis/OpenWA-n8n/commit/7a152e72339bacb24e53ed49b71064546529d36b))

## [0.8.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.7.2...v0.8.0) (2026-07-23)


### Features

* **trigger:** add opt-in delivery de-duplication and reject unverifiable deliveries loudly ([16e8532](https://github.com/rmyndharis/OpenWA-n8n/commit/16e853261196a0c324d08f858c71f721b72ebb57))
* **trigger:** scope the webhook path to the session ([41653de](https://github.com/rmyndharis/OpenWA-n8n/commit/41653de8af5204e678e717f1aee038f4a56674ea))


### Bug Fixes

* **trigger:** delete the webhook from the session it was registered on ([616e845](https://github.com/rmyndharis/OpenWA-n8n/commit/616e845fed5c7c12ade9ca562965aa7caaceaba7))
* **trigger:** re-register the delivery webhook when its configuration changes ([e4d9cb5](https://github.com/rmyndharis/OpenWA-n8n/commit/e4d9cb595ee2c2c9235dada9cf222fb136b6002d))

## [0.7.2](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.7.1...v0.7.2) (2026-07-09)


### Bug Fixes

* move source to root credentials/nodes per n8n convention ([#26](https://github.com/rmyndharis/OpenWA-n8n/issues/26)) ([b9778e1](https://github.com/rmyndharis/OpenWA-n8n/commit/b9778e1688d82371ab8fd0d9007fbe74bc251daa))

## [0.7.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.7.0...v0.7.1) (2026-07-09)


### Bug Fixes

* satisfy n8n community-node package requirements ([#24](https://github.com/rmyndharis/OpenWA-n8n/issues/24)) ([00efab8](https://github.com/rmyndharis/OpenWA-n8n/commit/00efab8126ec6dad925bce7d7ea9d507d863ffb4))

## [0.7.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.6.0...v0.7.0) (2026-07-09)


### Features

* add session lifecycle ops, fix webhook update, publish with provenance ([#22](https://github.com/rmyndharis/OpenWA-n8n/issues/22)) ([ec5b669](https://github.com/rmyndharis/OpenWA-n8n/commit/ec5b669bea71a26310e0118d27bf4f7ca78b7043))

## [0.6.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.5.0...v0.6.0) (2026-07-02)


### Features

* expand OpenWA operations and harden webhook re-registration ([#18](https://github.com/rmyndharis/OpenWA-n8n/issues/18)) ([cbcb950](https://github.com/rmyndharis/OpenWA-n8n/commit/cbcb9506f15a319003ab03bff5abf1737b4b05fa))


### Bug Fixes

* correct bulk-send content docs and guard empty webhook update events ([#20](https://github.com/rmyndharis/OpenWA-n8n/issues/20)) ([c044895](https://github.com/rmyndharis/OpenWA-n8n/commit/c04489547badec07316139e30657e6928a86464a))

## [0.5.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.4.0...v0.5.0) (2026-07-01)


### Features

* add Send Audio operation with WhatsApp voice note (PTT) support ([b16cf93](https://github.com/rmyndharis/OpenWA-n8n/commit/b16cf93405308be03eed8d7a9feda1b0301dc895))

## [0.4.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.3.0...v0.4.0) (2026-07-01)


### Features

* add optional [@mentions](https://github.com/mentions) to send operations; verify OpenWA v0.7.16 compatibility ([bd19a4d](https://github.com/rmyndharis/OpenWA-n8n/commit/bd19a4dce4d5dd03efebf413985aec305a0f1228))

## [0.3.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.2.1...v0.3.0) (2026-06-24)


### Features

* sync webhook events, preserve item lineage, and harden webhook handling ([bf27433](https://github.com/rmyndharis/OpenWA-n8n/commit/bf27433633708215cda2b0b675d69c413b56a802))

## [0.2.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.2.0...v0.2.1) (2026-06-20)


### Bug Fixes

* align node with OpenWA 0.4.5 API changes ([9e7fbfb](https://github.com/rmyndharis/OpenWA-n8n/commit/9e7fbfb5fb959517e82e61dfd2e0f66570a7b2ca))
* align node with OpenWA 0.4.5 API changes ([4925c2c](https://github.com/rmyndharis/OpenWA-n8n/commit/4925c2c0850d095920dee9b3badd41ba647edbc5))

## [0.2.0](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.1.1...v0.2.0) (2026-06-18)


### Features

* support a webhook secret in the action node Create Webhook operation ([7f0b62c](https://github.com/rmyndharis/OpenWA-n8n/commit/7f0b62ccf61aaffa961878f25b3facd344fca69d))


### Bug Fixes

* sync webhook events and HMAC verification with OpenWA v0.4.0 ([78ebaf7](https://github.com/rmyndharis/OpenWA-n8n/commit/78ebaf78af52fe0922979b6508f42ed9a02f92e7))
* sync webhook events and HMAC verification with OpenWA v0.4.0 ([379c703](https://github.com/rmyndharis/OpenWA-n8n/commit/379c703aaa7005cb62aa3cacb8b401823866758a)), closes [#1](https://github.com/rmyndharis/OpenWA-n8n/issues/1)

## [0.1.1](https://github.com/rmyndharis/OpenWA-n8n/compare/v0.1.0...v0.1.1) (2026-02-17)

### Security

* add webhook secret authentication for trigger node ([#1](https://github.com/rmyndharis/OpenWA-n8n/issues/1))
* sanitize all URL path parameters to prevent path traversal injection
* default credential server URL to HTTPS instead of HTTP

### Bug Fixes

* add fallback error for unhandled resource/operation combinations
* validate webhook ID extraction from API response in trigger lifecycle
* propagate errors in webhook `create()` instead of silently returning false
* only ignore 404 errors in webhook `delete()`, rethrow other errors
* validate session ID, chat ID, phone number, and contact ID inputs
* validate events array is not empty before creating webhook
* omit empty caption and location name from request body

### Features

* add binary data support for sendImage and sendDocument operations
* add `@typescript-eslint/parser` and `@typescript-eslint/eslint-plugin` to devDependencies

## [0.1.0](https://github.com/rmyndharis/OpenWA-n8n/releases/tag/v0.1.0) (2025-01-01)

### Features

* initial release with OpenWA node and OpenWA Trigger node
* session management (get status, list all)
* message operations (send text, image, document, location)
* contact operations (check exists, get info)
* webhook management (create, delete)
