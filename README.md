# better owncloud

A self-hosted Docker gateway that gives your team an encrypted, browser-based front door to the SMB shares you already run. No migration, no sync client, no second copy of your data.

![Overview dashboard](docs/screenshots/dashboard.png)

## What it does

- **Browses real SMB2/3 shares.** Point it at a host, share, and service account. Folders, uploads, downloads, renames, and deletes happen on your existing file server.
- **Adds a calm web workspace.** Per-folder search, list and grid views, drag-and-drop uploads, image/PDF/text previews, and a mobile layout.
- **Creates auditable public links.** Password protection, expiry dates, download limits, and one-click revocation. Links can point at a file or a whole folder.
- **Keeps the network path private.** The gateway runs inside your network and speaks SMB to the file server. Remote users only reach the gateway.
- **Ships with TLS and an HTTP/3-ready edge.** Run the app directly on your LAN, or add the bundled Caddy profile for automatic certificates and QUIC.
- **Stays small.** One Node process, one SQLite database, one data volume.

| Files | Public link |
| --- | --- |
| ![File browser](docs/screenshots/files.png) | ![Shared link](docs/screenshots/shared-link.png) |

## Why not literal “SMB over QUIC”?

SMB over QUIC is a Windows Server feature: it wraps SMB 3.1.1 in QUIC and is terminated by Windows Server / Azure File Sync. Samba and the common Linux SMB clients do not terminate that protocol, so a Linux Docker container cannot be a literal SMB-over-QUIC server today.

better owncloud delivers the outcome people actually want: **remote access to SMB storage over an encrypted, modern transport, without a VPN**. The browser talks HTTPS today; the included Caddy profile negotiates HTTP/3 (QUIC) automatically. The gateway talks ordinary SMB2/3 to your file server over your LAN. If you already run SMB over QUIC on Windows, the gateway can connect to it as a normal SMB endpoint.

## Quick start

Requirements: Docker with Compose v2. Node 22+ if you want to develop locally.

```bash
cp .env.example .env
docker compose up -d --build
```

Open **http://localhost:3000**, create the administrator account, and you will land in the demo library. Add your SMB server under **Connections** when you are ready.

The app binds to `127.0.0.1:3000` by default. Set `BOC_BIND=0.0.0.0` to expose it on the LAN, ideally only behind the TLS proxy.

### Connect an SMB share

In **Connections → Add connection**:

| Field | Example | Notes |
| --- | --- | --- |
| Host | `fileserver.office.lan` | Host name or IP reachable from the container |
| Port | `445` | Standard SMB port |
| Share | `team` | Share name, not a full UNC path |
| Base path | `Projects/Design` | Optional subfolder to use as the connection root |
| Domain | `OFFICE` | AD domain or workgroup; leave blank if not needed |
| Username | `svc-owncloud` | Dedicated service account |
| Password | `••••••••` | Encrypted before storage |

Use **Test connection** before saving. The gateway needs outbound TCP 445 to the file server; the file server does not need to expose anything to the internet.

## TLS and HTTP/3 (QUIC)

The optional profile starts Caddy in front of the app:

```bash
# For a public hostname, point DNS at this machine first.
BOC_DOMAIN=files.example.com docker compose --profile quic up -d --build
```

- Ports **80/tcp**, **443/tcp**, and **443/udp** must be reachable.
- Caddy obtains a public certificate for a real domain. For `localhost` it uses its local CA, so browsers show a warning until you trust that root certificate.
- HTTP/3 is enabled on the TLS site automatically; browsers upgrade via the `Alt-Svc` header.
- Set `BOC_QUIC_PROXY="Caddy HTTP/3 edge"` in `.env` so the UI reports the edge accurately. This variable is a label, not a switch.
- Set `BOC_PUBLIC_URL=https://files.example.com` so generated links use the public address.

Caddy config: [`deploy/Caddyfile`](deploy/Caddyfile).

## Configuration

All settings are environment variables.

| Variable | Default | Purpose |
| --- | --- | --- |
| `BOC_DATA_DIR` | `/data` in Docker, `./data` locally | SQLite database, secret key, demo files |
| `BOC_SECRET` | auto-generated | Master key material for encrypting SMB passwords. If omitted, `/data/secret.key` is generated |
| `BOC_PUBLIC_URL` | unset | Absolute public base URL shown in the UI |
| `BOC_DEMO` | `1` | Seed the local demo library on first boot |
| `BOC_MAX_UPLOAD_MB` | `4096` | Per-request upload limit, enforced while streaming |
| `BOC_SECURE_COOKIES` | `0` | Force `Secure` cookies even if TLS detection fails |
| `BOC_BIND` | `127.0.0.1` | Host bind address for the published port |
| `BOC_PORT` | `3000` | Host port for direct access |
| `BOC_DOMAIN` | `localhost` | Caddy site address |
| `BOC_QUIC_PROXY` | unset | Label displayed for the HTTP/3 edge |

Changing `BOC_SECRET` after saving SMB connections makes the stored passwords unreadable. Re-enter them in **Connections** if that happens.

## Architecture

```text
Browser ── HTTPS (TLS 1.2+) ──┐
          HTTP/3 via Caddy ───┤
                              ▼
                     better owncloud
                     Node + TanStack Start
                     SQLite + encrypted secrets
                              │
                              │ SMB2/3, TCP 445, LAN only
                              ▼
                     Existing SMB file server
```

There is no third-party storage in the path. The gateway is the only component that holds SMB credentials.

## Security model

- **Accounts:** email + password, hashed with scrypt (N=16384, per-user salt). Sessions are 30-day random tokens stored as SHA-256 hashes; cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when TLS is detected.
- **SMB credentials:** AES-256-GCM at rest. The key comes from `BOC_SECRET` or a generated `secret.key` on the data volume, and is only used while servicing a request.
- **Authorization:** every server function and raw route checks the session. Cross-origin mutations are rejected, and paths are normalized and confined to the connection root.
- **Public links:** optional scrypt-hashed passwords, grants stored in SQLite, expiry and download limits enforced on every request, and immediate revocation.
- **Previews:** inline responses are served with `X-Content-Type-Options: nosniff` and a restrictive CSP sandbox, so an uploaded HTML/SVG file cannot run script on the app origin.
- **Transport:** the container itself speaks plain HTTP internally. Always put TLS in front before exposing it. The Caddy profile is the supported way to do that.

## Data and backups

The named volume `boc-data` holds:

```text
/data/better_owncloud.db   users, connections, links, activity
/data/secret.key           generated credential-encryption key (if BOC_SECRET unset)
/data/demo/                optional demo library
```

Back up the whole volume. The database is the source of truth for links and settings; the files stay on your SMB server. With SQLite in WAL mode, prefer a filesystem snapshot or `sqlite3 .backup` rather than copying the live database alone.

## Local development

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually <http://localhost:3000>). Data goes to `./data` unless `BOC_DATA_DIR` is set. First launch redirects to `/setup`.

Useful scripts:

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
tests/                 unit and driver tests
```

## Current limits

- SMB2/3 only; no SMB1, NFS, WebDAV, or desktop sync client.
- The SMB client library does not negotiate SMB encryption; keep the gateway ↔ file-server hop on a trusted network or VLAN.
- Uploads are streamed but not resumable. Folder downloads are one file at a time (no zip export).
- Public links are read-only and every download counts toward the limit, including downloads from a shared folder.
- One administrator role. More roles, per-connection permissions, and an exportable audit log are natural next steps.
- The bundled SMB client is a pure-JavaScript implementation and should be treated as pragmatic, not a replacement for a hardened SMB stack.

## Roadmap

- Role-based access and per-connection grants
- Resumable uploads and folder zip downloads
- WebDAV bridge for existing desktop clients
- Optional antivirus/DLP hook on upload
- Native HTTP/3 listener in the app process, so the Caddy hop is optional
- Audit export and retention controls
