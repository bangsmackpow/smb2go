# Security policy

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting on this repository
(**Security → Advisories → Report a vulnerability**). Do not open a public
issue for a suspected vulnerability.

Include the version, deployment details (proxy, SMB server type), and a
minimal reproduction. You will get an acknowledgement as soon as possible.

## Supported versions

Security fixes land on `main` and in the latest published container image
(`ghcr.io/bangsmackpow/smb2go:latest`).

## Deployment expectations

smb2go is designed to sit behind a TLS-terminating reverse proxy such as
Nginx Proxy Manager.

- Do not publish port 3000 beyond loopback or a trusted private network.
- Terminate TLS before exposing the app to the internet.
- Keep `SMB2GO_SECRET` stable and back up `/data`.
- Use a dedicated SMB service account with access only to the shares you
  intend to expose.
- Keep the gateway ↔ SMB file-server hop on a trusted VLAN. SMB signing is
  negotiated and SMB3 encryption is used when the server requires it; otherwise
  LAN traffic may still be plaintext.
- Complete first-run setup before exposing the instance. The setup token is
  printed in the logs; set `SMB2GO_SETUP_TOKEN` for automated installs.
- Set `SMB2GO_TRUST_PROXY=1` only when the app is reachable exclusively through
  Nginx Proxy Manager. Never trust forwarded headers on a directly exposed port.
- Reset the demo data and the built-in demo connection for production use
  (`SMB2GO_DEMO=0`).
- Login and share-unlock attempts are rate limited in SQLite. Links with a
  download limit disable inline previews so every retrieval is counted.
- Enable two-factor authentication in Settings. Recovery codes are shown once;
  store them offline. The TOTP secret is encrypted with the same key as SMB
  credentials.

The container runs as a non-root user with a read-only root filesystem, all
capabilities dropped, `no-new-privileges`, and only the data volume writable.
