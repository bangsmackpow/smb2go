# AGENTS.md

Handoff notes for working on smb2go.

## Product

A self-hosted Docker gateway that exposes existing SMB2/3 shares through an authenticated web workspace. It is not a file sync client and it does not copy data into a third-party cloud. Public links are read-only and can be password protected, expiring, and download limited.

The "SMB over QUIC" framing in the brief is satisfied as **encrypted remote access to SMB storage**: HTTPS today, HTTP/3 terminated by the optional Caddy profile. Literal SMB-over-QUIC termination is a Windows Server feature and is not implemented.

## Stack

- TanStack Start 1.170 + React 19, Vite 8, Nitro 3 (`node .output/server/index.mjs`)
- Tailwind CSS v4 with `@theme` tokens in `src/styles.css`
- `node:sqlite` (Node 22+, experimental warning at boot)
- `@winlinux/smb2` + `@winlinux/auth` for SMB 2–3.1.1 with NTLMv2, signing and server-required encryption; a local filesystem driver for the demo library
- scrypt password hashing, AES-256-GCM secret encryption from `node:crypto`
- Biome for lint/format, `tsx --test` for unit tests

## Run

```bash
npm install
npm run dev            # Vite, usually :3000; may move to another free port
npm run build && npm start
npm test
npm run typecheck
```

Docker: `docker compose up -d --build` for local access, or merge `docker-compose.npm.yml` to attach the app to Nginx Proxy Manager's network. Optional `--profile quic` runs Caddy instead. Data lives in the `smb2go-data` volume (`SMB2GO_DATA_DIR=/data`). CI publishes `ghcr.io/bangsmackpow/smb2go` for amd64/arm64 (about 60 MB compressed); the package is public.

## Important files

- `src/server/db.ts` — schema, WAL SQLite, migrations, demo connection seed
- `src/server/setup-token.ts` — first-run token generation/logging/validation
- `src/server/rate-limit.ts` — SQLite-backed login/share failure limits
- `src/server/totp.ts` — RFC 6238 TOTP, base32, recovery-code generation
- `src/server/two-factor.ts` — enrollment, challenges, recovery codes, login completion
- `src/server.ts` — response security headers wrapper
- `src/server/auth.ts`, `sessions.ts` — setup, login, scrypt, session cookies, rate limiting
- `src/server/crypto.ts` — password hashing, AES-GCM, master key resolution
- `src/server/storage/` — `StorageDriver` interface, local and SMB implementations, error mapping
- `src/server/files.ts` — listing/mutations, health updates, share path rebasing on rename
- `src/server/shares.ts` — links, grants, public views, download authorization/counters
- `src/server/connections.ts` — connection CRUD, tests, dashboard data
- `src/routes/api/files.raw.ts` — authenticated streaming GET/PUT
- `src/routes/api/shares.$token.download.ts` — public streaming downloads
- `src/routes/s._token.tsx` — public share page (password gate, folder browsing, previews)
- `src/components/file-browser.tsx` — the main file workspace, uploads, modals
- `src/components/ui.tsx` — design-system primitives and the toast store

## Auth and request flow

- `/_app` `beforeLoad` calls `getAuthStateFn`, redirects to `/setup` on a fresh database, or `/login?redirect=...` without a session.
- Server functions are the API for the UI. Mutating ones call `assertSameOrigin()`, `requireUser()`, and return `{ ok, data | error }` via `asActionResult`.
- Raw download/upload routes check the session cookie directly; uploads stream the request body into the driver.
- Share grants use a separate `smb2go_sg_<shareId>` cookie backed by a hashed row in `share_grants`.
- New installs require the first-run token printed in the logs (or `SMB2GO_SETUP_TOKEN`). `logSetupTokenIfNeeded` runs from `getDb()` while the users table is empty.
- Password hashing is async scrypt (N=65536) with a two-slot concurrency queue. Old hashes are upgraded at login.
- Login and share-unlock failures are stored in `rate_limits`; proxy headers are only trusted when `SMB2GO_TRUST_PROXY=1`.
- 2FA: TOTP secrets are AES-GCM encrypted in `users.totp_secret_enc`; recovery codes are SHA-256 hashes. Login challenges are hashed in `login_challenges`, expire after 5 minutes, and cap at five attempts. A password-only login returns `{status:"totp"}` and does not create a session.
- When changing login code, remember `signIn` returns a discriminated union and the client must call `verifyTotpLoginFn` before a session exists.

## Data model

`users`, `sessions`, `connections`, `shares`, `share_grants`, `activity`. Timestamps are ISO UTC strings. The `connections.driver` is `smb` or `local`; the demo uses a `local` connection with id `demo`. Renaming or deleting a path updates/deletes affected share rows.

## Gotchas

- **Nitro dev + media requests:** the dev server treats `Sec-Fetch-Dest: image/audio/video` requests as static assets and returns 404 for dynamic routes. `useObjectUrl` fetches previews as blobs to work around this; PDFs use an iframe (document dest) and are fine. Production Nitro has no such issue.
- **PDF previews are invisible in headless Chromium** because the PDF viewer is not installed. The file itself is valid; do not "fix" it by changing the iframe.
- **SSR hydration:** never read `window` during render for URLs or dates. Share links render relative paths and are made absolute in event handlers.
- **`SMB2GO_SECRET` rotation** invalidates stored SMB credentials by design.
- **SMB client:** `@winlinux/smb2` is promise-based with connect/request timeouts. Uploads are staged in `/data/uploads` and sent with `session.upload`; downloads stream through 8 MiB `readRange` calls. Any failure evicts the cached session. Do not go back to `@marsaud/smb2`: it uses NTLMv1 and OpenSSL-3-disabled MD4/DES.
- **Path safety:** all paths cross `src/server/paths.ts`; local driver also does `realpath` checks to block symlink escapes.
- **Docker runtime** does not copy `node_modules`: Nitro bundles the server, including the SMB client, into `.output`. Re-verify with `grep -rhoE 'from "[^./][^"]*"' .output/server` after adding dependencies; only Node built-ins should appear.
- **npm is removed from the runtime image** to shrink it and clear npm's bundled transitive CVEs. Do not add runtime steps that call npm/npx.
- **CI action pins:** Trivy uses `v0.36.0` and cosign uses `v4.1.4` because those projects do not publish moving major tags. Run `actionlint` after workflow edits.
- **NPM:** `docker-compose.npm.yml` joins `SMB2GO_PROXY_NETWORK` (default `nginx-proxy-manager_default`) and sets `SMB2GO_TRUST_PROXY=1`. NPM must forward the original Host and set `X-Forwarded-Proto`; large uploads need `proxy_request_buffering off` and no body-size cap.
- **Limited links** reject `?inline=1`; the public page shows a download-only panel. Do not re-enable inline previews for limited shares without changing the counting model.

## Testing

`tests/` covers path normalization/traversal, crypto round-trips/tampering, the local driver (including symlink escape), TOTP RFC vectors, rate limits, setup tokens, and formatting. `tests/smb-integration.test.ts` is skipped unless `SMB2GO_TEST_SMB=1`; CI runs it against a real Samba server in the `samba` job. For UI smoke tests, Playwright is available at `/config/Desktop/dev/gurlpwr/node_modules/playwright`.

## Known gaps

- No roles beyond `admin`; no per-connection permissions.
- No resumable uploads, zip downloads, or WebDAV.
- Public previews are sandboxed; no rendered markdown.
- SMB transport encryption/signing is not configured by the client library.
