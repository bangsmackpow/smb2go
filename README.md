# smb2go

A small, self-hosted Docker gateway that gives your team an encrypted, browser-based front door to the SMB shares you already run. No migration, no sync client, no second copy of your data.

![Overview dashboard](docs/screenshots/dashboard.png)

## What it does

- **Browses real SMB2/3 shares.** NTLMv2 authentication, SMB3 signing, and server-required encryption. Point it at a host, share, and service account; folders, uploads, downloads, renames, and deletes happen on your existing file server.
- **Adds a calm web workspace.** Per-folder search, list and grid views, drag-and-drop uploads, image/PDF/text previews, and a mobile layout.
- **Creates auditable public links.** Password protection, expiry dates, download limits, and one-click revocation. Links can point at a file or a whole folder.
- **Keeps the network path private.** The gateway runs inside your network and speaks SMB to the file server. Remote users only reach the gateway.
- **Protects sign-in with 2FA.** TOTP authenticator codes, one-time recovery codes, and throttled challenge attempts.
- **Sits behind the proxy you already run.** The default deployment is Nginx Proxy Manager. TLS and secure cookies come from the proxy; the container itself is unprivileged.
- **Stays small.** One Node process, one SQLite database, one data volume, and an Alpine runtime image.

| Files | Public link |
| --- | --- |
| ![File browser](docs/screenshots/files.png) | ![Shared link](docs/screenshots/shared-link.png) |

## Quick start

Requirements: Docker with Compose v2. Node 22+ if you want to develop locally.

```bash
cp .env.example .env
docker compose up -d --build
```

The first start prints a one-time setup token. Read it with:

```bash
docker compose logs app | grep "setup token"
```

Open **http://localhost:3000**, paste the token on the setup page, create the administrator account, and you will land in the demo library. Add your SMB server under **Connections** when you are ready. The token file is deleted once setup completes; you can also set `SMB2GO_SETUP_TOKEN` yourself for automated installs.

The app publishes on `127.0.0.1:3000` by default. That loopback mapping is for local setup; Nginx Proxy Manager should use the shared Docker network described below.

### Deploy behind Nginx Proxy Manager

1. Put NPM and smb2go on the same Docker network:

   ```bash
   # Find NPM's network name if it is not the default.
   docker network ls

   SMB2GO_PROXY_NETWORK=nginx-proxy-manager_default \
     docker compose -f docker-compose.yml -f docker-compose.npm.yml up -d
   ```

2. In NPM, create a **Proxy Host**:

   | Setting | Value |
   | --- | --- |
   | Domain Names | `files.example.com` |
   | Scheme | `http` |
   | Forward Hostname | `smb2go` |
   | Forward Port | `3000` |
   | Block Common Exploits | On |
   | Websockets Support | Not required |

3. On the **SSL** tab: request a certificate, enable **Force SSL**, and enable **HTTP/2**.
4. Complete the first-run setup using the token in `docker compose logs app` before exposing the proxy host.
5. Add this to the proxy host's **Advanced** tab so large SMB uploads stream through NPM:

   ```nginx
   client_max_body_size 0;
   proxy_request_buffering off;
   proxy_read_timeout 3600s;
   proxy_send_timeout 3600s;
   ```

6. Set `SMB2GO_PUBLIC_URL=https://files.example.com` in `.env` and restart the app.

NPM sets `X-Forwarded-Proto`, so smb2go issues secure cookies automatically. If your proxy does not, set `SMB2GO_SECURE_COOKIES=1`.

> Nginx Proxy Manager terminates HTTPS and HTTP/2 today; it does not expose HTTP/3. The optional Caddy profile below is available when you want QUIC instead of NPM.

### Connect an SMB share

In **Connections → Add connection**:

| Field | Example | Notes |
| --- | --- | --- |
| Host | `fileserver.office.lan` | Host name or IP reachable from the container |
| Port | `445` | Standard SMB port |
| Share | `team` | Share name, not a full UNC path |
| Base path | `Projects/Design` | Optional subfolder to use as the connection root |
| Domain | `OFFICE` | AD domain or workgroup; leave blank if not needed |
| Username | `svc-smb2go` | Dedicated service account |
| Password | `••••••••` | Encrypted before storage |

Use **Test connection** before saving. The gateway needs outbound TCP 445 to the file server; the file server does not need to expose anything to the internet.

## Container image

Published to GitHub Container Registry by the workflow in `.github/workflows/ci.yml`:

```bash
docker pull ghcr.io/bangsmackpow/smb2go:latest
```

Images are built for `linux/amd64` and `linux/arm64`. On the first publish, set the package visibility to **Public** in the package settings if unauthenticated pulls are required.

The workflow:

- runs Biome, TypeScript, unit tests, and a production build before publishing;
- uploads build provenance and an SBOM (`max` provenance, `syft` SBOM);
- scans the pushed image with Trivy and uploads SARIF results to GitHub code scanning;
- fails on fixable CRITICAL vulnerabilities;
- lints the Dockerfile with Hadolint;
- keeps dependencies current with Dependabot.

The runtime image is Alpine, runs as the `node` user, contains no `node_modules`, and is built from Nitro's bundled output.

## Configuration

All settings are environment variables.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SMB2GO_DATA_DIR` | `/data` in Docker, `./data` locally | SQLite database, secret key, demo files |
| `SMB2GO_SECRET` | auto-generated | Master key material for encrypting SMB passwords. If omitted, `/data/secret.key` is generated |
| `SMB2GO_PUBLIC_URL` | unset | Absolute public base URL shown in the UI |
| `SMB2GO_PROXY_NETWORK` | `nginx-proxy-manager_default` | NPM network name for `docker-compose.npm.yml` |
| `SMB2GO_DEMO` | `1` | Seed the local demo library on first boot |
| `SMB2GO_MAX_UPLOAD_MB` | `4096` | Per-request upload limit, enforced while streaming |
| `SMB2GO_SETUP_TOKEN` | generated | Fixed first-run token instead of the value printed in the logs |
| `SMB2GO_TRUST_PROXY` | `0` | Trust `X-Forwarded-*` headers. Required behind NPM; only enable when the app is reachable solely through the proxy |
| `SMB2GO_SESSION_IDLE_DAYS` | `7` | Invalidate sessions after this many idle days; `0` disables idle expiry |
| `SMB2GO_SECURE_COOKIES` | `0` | Force `Secure` cookies even if TLS detection fails |
| `SMB2GO_BIND` | `127.0.0.1` | Host bind address for the published port |
| `SMB2GO_PORT` | `3000` | Host port for direct access |
| `SMB2GO_QUIC_PROXY` | unset | Label shown when an HTTP/3-capable edge is in front |
| `SMB2GO_DOMAIN` | `localhost` | Optional Caddy profile site address |

Changing `SMB2GO_SECRET` after saving SMB connections makes the stored passwords unreadable. Re-enter them in **Connections** if that happens.

## Architecture

```text
Browser
   │  HTTPS (TLS 1.2+ / HTTP/2)
   ▼
Nginx Proxy Manager  ── NPM ── Docker network ──►  smb2go
                                                    Node + TanStack Start
                                                    SQLite + encrypted secrets
                                                          │
                                                          │ SMB2/3, TCP 445, LAN only
                                                          ▼
                                                    SMB file server
```

There is no third-party storage in the path. The gateway is the only component that holds SMB credentials.

### Optional Caddy + HTTP/3 edge

Instead of NPM:

```bash
SMB2GO_TRUST_PROXY=1 \
SMB2GO_DOMAIN=files.example.com \
SMB2GO_QUIC_PROXY="Caddy HTTP/3 edge" \
  docker compose --profile quic up -d --build
```

Caddy obtains a public certificate, enables HTTP/3 automatically, and upgrades browsers via `Alt-Svc`. Ports **80/tcp**, **443/tcp**, and **443/udp** must be reachable. Config: [`deploy/Caddyfile`](deploy/Caddyfile).

## Security model

- **Container:** non-root user, read-only root filesystem, all Linux capabilities dropped, `no-new-privileges`, PID limit, and only `/data` writable.
- **First-run setup:** a one-time token is generated and printed in the container logs. Without it, an exposed but uninitialized instance cannot be claimed by a stranger.
- **Two-factor authentication:** optional TOTP (SHA-1, 6 digits, 30 seconds) with the secret encrypted at rest, replay protection, five-attempt login challenges, and ten hashed one-time recovery codes. Enabling or disabling it revokes other sessions.
- **SMB transport:** NTLMv2 authentication, SMB 2.0.2–3.1.1, packet signing, and AES-GCM/CCM encryption when the server requires it.
- **Accounts:** email + password, hashed with scrypt (N=65536, per-user salt, at most two concurrent derivations). Sessions are 30-day random tokens stored as SHA-256 hashes; they expire after 7 idle days, and cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when TLS is detected.
- **Login throttling:** per-IP, per-IP/email, and global-per-email failure limits are stored in SQLite and survive restarts.
- **SMB credentials:** AES-256-GCM at rest. The key comes from `SMB2GO_SECRET` or a generated `secret.key` on the data volume, and is only used while servicing a request.
- **Authorization:** every server function and raw route checks the session. Cross-origin mutations are rejected, and paths are normalized and confined to the connection root.
- **Public links:** optional scrypt-hashed passwords (minimum 10 characters), per-IP and per-link unlock throttling, grants stored in SQLite, expiry and download limits enforced on every request, and immediate revocation. Previews are disabled on links with a download limit, so every retrieval is counted.
- **Proxy trust:** `X-Forwarded-*` is ignored unless `SMB2GO_TRUST_PROXY=1`; `docker-compose.npm.yml` enables it because NPM is the only ingress.
- **Headers:** HSTS (when TLS is detected), `X-Frame-Options: SAMEORIGIN`, `nosniff`, a restrictive referrer policy, and a no-index policy are added centrally.
- **Previews:** inline responses use `X-Content-Type-Options: nosniff` and a restrictive CSP sandbox, so an uploaded HTML/SVG file cannot run script on the app origin.
- **Transport:** the container speaks plain HTTP internally. Always terminate TLS in front of it. Do not publish port 3000 beyond loopback unless the network path is trusted.

## Data and backups

The named volume `smb2go-data` holds:

```text
/data/smb2go.db            users, connections, links, activity
/data/secret.key           generated credential-encryption key (if SMB2GO_SECRET unset)
/data/demo/                optional demo library
```

Back up the whole volume. The database is the source of truth for links and settings; the files stay on your SMB server. With SQLite in WAL mode, prefer a filesystem snapshot or `sqlite3 .backup` rather than copying the live database alone.

## Local development

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually <http://localhost:3000>). Data goes to `./data` unless `SMB2GO_DATA_DIR` is set. First launch redirects to `/setup`.

```bash
npm run typecheck   # TypeScript
npm run check       # Biome lint + format
npm test            # node:test suites (paths, crypto, local driver, formatting)
npm run build       # production build into .output
npm start           # run the production build
```

### Project layout

```text
src/routes/            UI routes, server routes (/api/files/raw, /api/shares/...)
src/server/            auth, SQLite, SMB + local drivers, links, activity
src/components/        app shell, browser, modals, UI primitives
deploy/Caddyfile       optional TLS + HTTP/3 edge
.github/workflows/     CI, tests, GHCR image build, Trivy, SBOM
tests/                 unit and driver tests
```

## Current limits

- SMB2/3 only; no SMB1, NFS, WebDAV, or desktop sync client.
- SMB signing and server-required SMB3 encryption are negotiated. If the server does not require encryption, the gateway ↔ file-server hop may still be plaintext on the LAN; keep it on a trusted VLAN.
- Uploads are staged in `/data/uploads` while they are sent to the SMB server, so the data volume needs temporary free space for the largest upload.
- Uploads are streamed to a temporary file and are not resumable. Folder downloads are one file at a time (no zip export).
- Public links are read-only and every download counts toward the limit, including downloads from a shared folder.
- One administrator role. More roles, per-connection permissions, and an exportable audit log are natural next steps.
- 2FA recovery codes are shown once; regenerate them from Settings if they are lost.
- Nginx Proxy Manager does not terminate HTTP/3; use the Caddy profile if QUIC is a hard requirement.

## Roadmap

1. **SMB policy controls** — opt-in required signing/encryption, SMB dialect pinning, and per-connection timeout tuning.
2. **Multi-user access** — roles, per-connection grants, invitation flow, and audit retention.
3. **Operations** — structured logs, request IDs, health details, metrics, and tested backup/restore.
4. **Workspace UX** — multi-select, folder zip downloads, resumable uploads, rendered Markdown, and keyboard navigation.
