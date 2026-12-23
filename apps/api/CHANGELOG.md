# @skysa/api

## 3.1.1

### Patch Changes

- @skysa/core@3.1.1

## 3.1.0

### Patch Changes

- @skysa/core@3.1.0

## 3.0.1

### Patch Changes

- fa22dcc: The kit at 1.2.1.
  A send cut short by pausing sync, or by switching to another source, is never counted as a failed attempt against the note it was for.
  Where the browser or a proxy will not open the change relay's socket, the app stops asking for one for the rest of the session and goes on checking for changes as it always has.
  Nothing for an operator to do: the kit's lint rules for effects, timers and comments are on in this repository, which changes nothing a user sees.
- 1f7a2e4: The kit at 1.2.2.
  A Dropbox connection is named by the person's name and email, and by the team where the account is in one, so two Dropbox accounts that share an email address read differently. A connection keeps the name it has until it is reconnected.
  For an operator: an `EntitlementProvider` decides by `accountId`, never by the display name or the email, since Dropbox now lets several accounts share one email address.
- Updated dependencies [fa22dcc]
- Updated dependencies [1f7a2e4]
  - @skysa/core@3.0.1

## 3.0.0

### Major Changes

- b55df24: `AUTH_MODE` and `WEBDAV_ALLOW_PRIVATE` are no longer read, and the server's migration `0007_drop_sign_in_tables` drops the `users` and `identities` tables, which nothing ever read (#118; the kit at 0.2.0). Remove `AUTH_MODE` from `[vars]` in your `wrangler.toml`, and either setting from `.dev.vars` or your secrets if it is there: the Worker still boots with them, and logs a line at boot asking for each to be removed. `AUTH_MODE=account-first` is still refused at boot. The migration is applied by the routine steps. An app from before this release keeps working against the new server, which still sends the field that app reads. Code of your own that imported `AUTH_MODES` or `AuthMode` from `@skysa/core` drops them: there is nothing left to choose.
- 1294469: The server is now the shared kit's, `@skysa/server`, installed from npm with the rest; `apps/api` keeps the Worker's entry and its `wrangler.toml`. With the stock entry and `apps/api/wrangler.toml` there is nothing to do beyond the routine steps. A Worker entry of your own that imported from the server's files beside `src/worker.ts` (`./app.js`, `./env.js`, `./http.js`, `./relay/durableObject.js`) imports `createApp`, `parseEnv`, `envWarnings` and `misconfigured` from `./index.js` there, as the stock entry now does, or from `@skysa/api` anywhere else, and `ConnectionRelay` and `durableObjectRelay` from `./relay.js` or `@skysa/api/relay`; one that already imported from `@skysa/api` builds unchanged. A `wrangler.toml` of your own points `migrations_dir` at the server's migrations, which `pnpm install` puts at `apps/api/node_modules/@skysa/server/migrations`, written from wherever your file is: they are the same files under the same names, so a database migrated before applies only the migrations added since, which in this release is `0007_drop_sign_in_tables`. `pnpm db:generate` is gone with the schema it read.

### Patch Changes

- Updated dependencies [13957b2]
- Updated dependencies [b55df24]
  - @skysa/core@3.0.0

## 2.1.1

### Patch Changes

- @skysa/core@2.1.1

## 2.1.0

### Patch Changes

- @skysa/core@2.1.0

## 2.0.0

### Patch Changes

- 537b4d8: The three storage OAuth flows share their token request, ID-token reading, revoking and default token lifetime (`oauth/common.ts`), and the Dropbox module is only its adapter, as the other two are.
- c1221d7: JSON the API reads from outside its own code is checked against a schema rather than cast: provider token responses (a field of the wrong kind is dropped, a lifetime sent as digits is read as a number, and an access token that is not a string fails the exchange), ID-token claims, the signed flow cookies, the stored OAuth secret, and the relay's frames and tickets.
- 51eb6f1: Signing out the last device of an account now removes the account's stored access in the same step. A sign-out cut off part way, by a tab closed at the wrong moment, could before leave that access stored on the server with no device able to use or remove it.
- c9d52c6: Each API route that acts on a connection now checks the device's credential itself, and the routes get the app's configuration and keys from `createApp` rather than from the request. A request under `/api/connection` for a path or method that is not a route now answers 404 `not_found` rather than 401. Nothing to do for an instance run from `src/worker.ts`; a second Worker entry with middleware of its own that read the app's configuration, seams or keys from the request (`c.get('config')` and the like) reads them from what it passed to `createApp`.
- 0b336f2: `GET /api/relay` checks the request's origin first: a cross-origin request is refused 403 whether or not the relay is on, rather than learning from a 404 that it is off.
- cbc1140: `/api/config` no longer offers `webdav`, whose connect answers 404, though `ENABLED_PROVIDERS=webdav` still boots. The Worker logs a warning at boot for `webdav` in `ENABLED_PROVIDERS` and for `WEBDAV_ALLOW_PRIVATE`, which is deprecated and does nothing; both are removed with the breaking change #118 tracks.
- c43ddef: The OAuth callback sends the browser back to the app, as a failed connect, where it used to answer in raw JSON: a provider the deployment does not offer or has turned off, a callback with neither a code nor an error, and a throttled callback.
- Updated dependencies [0f7b070]
- Updated dependencies [c1b5d11]
- Updated dependencies [99f3910]
- Updated dependencies [c85cf4e]
- Updated dependencies [0c7023f]
- Updated dependencies [f65a764]
- Updated dependencies [29842a6]
- Updated dependencies [56907dc]
- Updated dependencies [feab61a]
- Updated dependencies [9ee74b4]
- Updated dependencies [59c4ee6]
- Updated dependencies [0eae082]
- Updated dependencies [08ed8c8]
  - @skysa/core@2.0.0

## 1.11.2

### Patch Changes

- @skysa/core@1.11.2

## 1.11.1

### Patch Changes

- @skysa/core@1.11.1

## 1.11.0

### Patch Changes

- Updated dependencies [96d73b5]
  - @skysa/core@1.11.0

## 1.10.3

### Patch Changes

- @skysa/core@1.10.3

## 1.10.2

### Patch Changes

- @skysa/core@1.10.2

## 1.10.1

### Patch Changes

- @skysa/core@1.10.1

## 1.10.0

### Patch Changes

- @skysa/core@1.10.0

## 1.9.0

### Patch Changes

- Updated dependencies [9bc3e06]
  - @skysa/core@1.9.0

## 1.8.0

### Patch Changes

- @skysa/core@1.8.0

## 1.7.0

### Patch Changes

- @skysa/core@1.7.0

## 1.6.0

### Patch Changes

- Updated dependencies [cc56bd0]
- Updated dependencies [f4a5239]
  - @skysa/core@1.6.0

## 1.5.0

### Patch Changes

- @skysa/core@1.5.0

## 1.4.0

### Patch Changes

- Updated dependencies [8852470]
- Updated dependencies [2b44f26]
- Updated dependencies [a87444b]
- Updated dependencies [68cd617]
  - @skysa/core@1.4.0

## 1.3.0

### Patch Changes

- @skysa/core@1.3.0

## 1.2.7

### Patch Changes

- @skysa/core@1.2.7

## 1.2.6

### Patch Changes

- Updated dependencies [b6cd1a1]
- Updated dependencies [d0ea2ce]
- Updated dependencies [81dc561]
  - @skysa/core@1.2.6

## 1.2.5

### Patch Changes

- Updated dependencies [b75f2e6]
  - @skysa/core@1.2.5

## 1.2.4

### Patch Changes

- @skysa/core@1.2.4

## 1.2.3

### Patch Changes

- Updated dependencies [289466c]
  - @skysa/core@1.2.3

## 1.2.2

### Patch Changes

- Updated dependencies [14aafce]
- Updated dependencies [7bf7bfb]
  - @skysa/core@1.2.2

## 1.2.1

### Patch Changes

- @skysa/core@1.2.1

## 1.2.0

### Patch Changes

- @skysa/core@1.2.0

## 1.1.2

### Patch Changes

- @skysa/core@1.1.2

## 1.1.1

### Patch Changes

- @skysa/core@1.1.1

## 1.1.0

### Patch Changes

- Updated dependencies [2f08c6f]
  - @skysa/core@1.1.0

## 1.0.11

### Patch Changes

- @skysa/core@1.0.11

## 1.0.10

### Patch Changes

- @skysa/core@1.0.10

## 1.0.9

### Patch Changes

- @skysa/core@1.0.9

## 1.0.8

### Patch Changes

- @skysa/core@1.0.8

## 1.0.7

### Patch Changes

- @skysa/core@1.0.7

## 1.0.6

### Patch Changes

- @skysa/core@1.0.6

## 1.0.5

### Patch Changes

- @skysa/core@1.0.5

## 1.0.4

### Patch Changes

- @skysa/core@1.0.4

## 1.0.3

### Patch Changes

- @skysa/core@1.0.3

## 1.0.2

### Patch Changes

- @skysa/core@1.0.2

## 1.0.1

### Patch Changes

- @skysa/core@1.0.1

## 1.0.0

### Major Changes

- Version 1.0. An instance on 0.21 moves to it with nothing to do: no setting, secret, binding or database migration is new. From here on the number keeps semver's promise to the person running an instance — a major version is one they have to act on, and a minor or patch version never is.

### Patch Changes

- Updated dependencies [a68cbd3]
- Updated dependencies [678324c]
- Updated dependencies [d544a21]
- Updated dependencies [4014eed]
- Updated dependencies
  - @skysa/core@1.0.0

## 0.21.2

### Patch Changes

- @skysa/core@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies [7c4541b]
  - @skysa/core@0.21.1

## 0.21.0

### Patch Changes

- @skysa/core@0.21.0

## 0.20.3

### Patch Changes

- @skysa/core@0.20.3

## 0.20.2

### Patch Changes

- @skysa/core@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies [3eaa0b5]
  - @skysa/core@0.20.1

## 0.20.0

### Patch Changes

- @skysa/core@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [1fe2319]
  - @skysa/core@0.19.0

## 0.18.2

### Patch Changes

- @skysa/core@0.18.2

## 0.18.1

### Patch Changes

- @skysa/core@0.18.1

## 0.18.0

### Minor Changes

- 90fe489: The change relay can be turned on: `RELAY = "true"` in `wrangler.toml`'s `[vars]`. Its hub is a Durable Object per connection, `ConnectionRelay`, bound as `RELAY_HUB`. It is declared in `wrangler.toml` whether or not the relay is on, and it costs nothing while nobody addresses it. With the relay on, a device that has pushed tells the connection's other devices, which then sync within a second or two. Read docs/self-hosting.md, "Instant updates between devices", first: the server learns when each connection is edited, and on Workers Free the relay spends the request cap that token refresh shares.
  
  **For an operator with a Worker entry of their own:** it must now `export { ConnectionRelay }`, from `@skysa/api/relay` outside `apps/api/src`, because `wrangler.toml` binds that class and a deploy whose entry does not export it is refused. `RELAY = "true"` without the binding refuses to boot.
- 8d385c7: `createApp` takes an optional `relay`, a `RelayHub`, for the change relay (docs/ARCHITECTURE.md §6, "Change relay"). With one, `/api/config` says `relay: true`, a device holding a connection can ask `POST /api/connection/relay/ticket` for a 30-second ticket, and `GET /api/relay?ticket=…` hands a same-origin WebSocket upgrade to the hub. Before that, the upgrade checks the ticket and that its grant is still live. Signing a device out, revoking one, disconnecting and the grant cap's eviction each tell the hub to close the sockets that went with them. Without a hub, which is the default, nothing changes and both routes answer 404.

### Patch Changes

- Updated dependencies [d555ebc]
  - @skysa/core@0.18.0

## 0.17.1

### Patch Changes

- Updated dependencies [bca2080]
  - @skysa/core@0.17.1

## 0.17.0

### Patch Changes

- Updated dependencies [62ce687]
- Updated dependencies [6fbffb5]
  - @skysa/core@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [6d1123f]
  - @skysa/core@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [07032bf]
  - @skysa/core@0.15.0

## 0.14.0

### Minor Changes

- 51f4ba2: An operator's `checkCode` may answer an accepted code with `hold`, a value the app keeps and sends in place of what was typed, for up to a year: a pass for the device, say, so a code good for minutes is typed once per device rather than once per sitting. The app never shows a held value (the gate says the code was accepted on this device, and Change opens an empty field), and asks about a held value again as it loads, at most once an hour and at once after a refused connect, keeping the answer and letting go of a value the policy refuses. A refused connect no longer drops a held value, only a typed code. An app from before this release refuses an answer that keeps a code longer than a day, so an operator should give long holds only once its app has been updated. A code, or a held value, may now be up to 256 characters. The self-hosting guide's code gate example gains the `checkCode` it needs.

### Patch Changes

- Updated dependencies [51f4ba2]
  - @skysa/core@0.14.0

## 0.13.0

### Patch Changes

- @skysa/core@0.13.0

## 0.12.0

### Patch Changes

- @skysa/core@0.12.0

## 0.11.1

### Patch Changes

- Updated dependencies [8f50a08]
  - @skysa/core@0.11.1

## 0.11.0

### Patch Changes

- Updated dependencies [7f97971]
- Updated dependencies [4697951]
- Updated dependencies [fdeb4c9]
- Updated dependencies [fe51fa7]
- Updated dependencies [cca1e62]
- Updated dependencies [c74a4f3]
- Updated dependencies [38df50c]
- Updated dependencies [1332b16]
  - @skysa/core@0.11.0

## 0.10.0

### Patch Changes

- @skysa/core@0.10.0

## 0.9.0

### Patch Changes

- @skysa/core@0.9.0

## 0.8.0

### Patch Changes

- 88872bf: A device is named from the app's own request to start connecting, not from the browser's return from the provider. A Chrome on a Mac whose User-Agent was rewritten for Google's pages was listed as "Safari on iPhone".
- @skysa/core@0.8.0

## 0.7.0

### Minor Changes

- 4fa2d24: The storage panel's device list names each device by its browser and system,
  "Safari on iPhone", and lists only the other devices, folded behind a count:
  "2 other devices signed in on this account". The server keeps the label, worked
  out from the User-Agent when a device connects, and never the header itself.
  
  Migration `0006_grant_device` adds a nullable `grants.device` column. Apply it
  before deploying (`wrangler d1 migrations apply`). Devices that connected before
  it show as "A device" until they next connect.

### Patch Changes

- @skysa/core@0.7.0

## 0.6.3

### Patch Changes

- @skysa/core@0.6.3

## 0.6.2

### Patch Changes

- @skysa/core@0.6.2

## 0.6.1

### Patch Changes

- Updated dependencies [4d583cb]
  - @skysa/core@0.6.1

## 0.6.0

### Patch Changes

- @skysa/core@0.6.0

## 0.5.2

### Patch Changes

- @skysa/core@0.5.2

## 0.5.1

### Patch Changes

- 89a96f4: The OAuth callback no longer strands a browser that asks for it twice. Its
  answer is kept for five minutes in a signed cookie, `skysa_flow_answer`, so the
  same callback asked for again, as after going on past a browser's warning page,
  a reload or the back button, is sent where the first was, `?connect=` outcome
  and all, and exchanges nothing. A callback with no flow of this browser's
  behind it, which was answered `flow_expired` in raw JSON, is sent back to the
  app as `?connect=expired`, and the app says that connecting did not finish and
  to connect again if the storage is not connected.
- @skysa/core@0.5.1

## 0.5.0

### Minor Changes

- 8d9c55c: A connect gate's code is checked as it is used. **Breaking** for a gate with
  `connectCode`: `createApp` now refuses one whose `EntitlementProvider` has no
  `checkCode(code)`, which answers `{ accepted: true, expiresIn }` in seconds (at
  most a day) or `{ accepted: false, reason? }`. The app asks it through the new
  `POST /api/connect-code`, which is same-origin and rate-limited as
  `connect-code:<ip>`, and the callback still decides with `check`.
  
  `connectCode` takes `required`, which leaves no way to the buttons without an
  accepted code. The gate is two steps, one open at a time. An accepted code is
  held in `localStorage` for as long as the policy said, and the gate folds to a
  line naming it until it runs out. A refusal is shown under the field, in the
  policy's words where it gave some.

### Patch Changes

- Updated dependencies [8d9c55c]
  - @skysa/core@0.5.0

## 0.4.1

### Patch Changes

- @skysa/core@0.4.1

## 0.4.0

### Minor Changes

- fddbb56: An operator's gate can ask for a code. `ConnectGate` takes an optional
  `connectCode: { label }`, and the app shows a field under that label where the
  gate is, in front of the provider buttons and beside them. What is typed is
  held for the tab, sent with `/start` as `connectCode` (trimmed, at most
  `MAX_CONNECT_CODE` characters), carried to the callback in the signed flow
  cookie, and handed to the policy there as `check(subject, { connectCode })`.
  `/token` never passes it. A plain refusal of a connect that carried a code reads
  "The code you entered was not accepted", and the code is dropped.

### Patch Changes

- Updated dependencies [fddbb56]
  - @skysa/core@0.4.0

## 0.3.0

### Minor Changes

- 8176135: An operator can gate connecting. `EntitlementProvider` takes an optional
  `gate` — a message and one `https:` link — which `createApp` checks when it is
  built and `/api/config` serves as `connectGate`. The app shows it where the
  provider buttons are: a device with an account syncing on the instance sees the
  buttons with the gate beside them, and any other sees the gate with an "Already
  have access? Connect storage" control that shows them.
  
  A refusal can say which kind it was: `EntitlementDecision.code` is one of
  `ENTITLEMENT_CODES` (`not_allowed`, `lapsed`, `limit_reached`), carried by the
  callback as `?connect=refused&code=…` and by `/token` beside `reason`; any other
  value is dropped. The refused toast and the storage panel word the refusal by
  it, the panel shows the operator's reason, and both offer the gate's link.

### Patch Changes

- Updated dependencies [8176135]
  - @skysa/core@0.3.0

## 0.2.1

### Patch Changes

- 977583b: `parseEnv` and `AppConfig` are exported from the package entry beside
  `createApp`, so an operator writing their own Worker entry can build its
  config through the same validation the default entry uses.
- @skysa/core@0.2.1

## 0.2.0

### Minor Changes

- c228479: An operator's `EntitlementProvider` is asked at the OAuth callback as well as at
  `/api/token`, before anything is stored. An account it refuses no longer leaves
  a refresh token sealed in the database: nothing is stored, the consent just
  given is withdrawn where the provider has a call for it, and the app says the
  account cannot sync on this server. For operators: `EntitlementSubject`'s
  `connectionId` is now optional, and is absent when the account is connecting
  for the first time.
- b568603: "Connect again" now signs out the credential the device held before, so it no
  longer lingers in the device list for 180 days as a device that is not one and
  a live key to the account.
  
  On the server, revoking the last live device of an account disconnects it: the
  row is deleted and the grant withdrawn at the provider where there is a call
  for it, rather than being left as a live refresh token nothing can reach or
  revoke. `DELETE /api/connection/grants/:id` answers `disconnected` (and
  `revoked` when it is) alongside `ok`. The web app's device list only removes
  *other* devices, so this is reached through the API; an account whose only
  device clears its site data is still not cleaned up.

### Patch Changes

- cc724cb: Sign-in separate from storage is dropped rather than deferred: identity and
  storage are coupled, so a person is their storage account.
  
  Two things a user or an operator can see. The refusal for
  `AUTH_MODE=account-first` now says the mode is not implemented **and will not
  be**, rather than "not implemented yet" — a decision rather than a schedule.
  And the client stops carrying three connect outcomes the server retired in
  Phase 7: `conflict`, `occupied`, and `signin`, which rendered "Sign in before
  connecting storage" for a product that does not exist. A stale link carrying
  one of them used to render an empty red banner; now it renders nothing.
- Updated dependencies [751d856]
- Updated dependencies [74e5bc6]
- Updated dependencies [c228479]
- Updated dependencies [480405f]
- Updated dependencies [30a5c70]
- Updated dependencies [ba48ecc]
- Updated dependencies [15f05a4]
- Updated dependencies [8bb745f]
- Updated dependencies [470c58e]
- Updated dependencies [ceb0e5f]
- Updated dependencies [1fdbf29]
- Updated dependencies [c2a0296]
- Updated dependencies [4ca6bad]
- Updated dependencies [0b73ab7]
- Updated dependencies [7d827cf]
  - @skysa/core@0.2.0
