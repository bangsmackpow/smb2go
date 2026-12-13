import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getDataDir, isDemoEnabled } from "./config";

let seedPromise: Promise<void> | null = null;

/** Seed the demo library once per process. Safe to call from any request path. */
export function ensureDemoContent(): Promise<void> {
	if (!isDemoEnabled()) return Promise.resolve();
	if (!seedPromise) {
		seedPromise = seed().catch((error) => {
			seedPromise = null;
			throw error;
		});
	}
	return seedPromise;
}

async function seed(): Promise<void> {
	const root = path.join(getDataDir(), "demo");
	mkdirSync(root, { recursive: true });

	const files: DemoFile[] = [
		{
			path: "README.md",
			daysAgo: 2,
			content: `# Welcome to better owncloud

This is a **demo library** served by the local driver, so you can explore the
product without pointing it at an SMB share.

## What to try

- Open a file to see previews and metadata.
- Upload a file by dropping it onto the file browser.
- Create a public link from the row menu or the file preview.
- Add your own SMB connection under **Connections**.

The demo library lives inside the container's data volume and is created on
first boot. Set \`BOC_DEMO=0\` to turn it off.
`,
		},
		{
			path: "Documents/Welcome to better owncloud.md",
			daysAgo: 1,
			content: `# Welcome aboard

better owncloud gives your team a calm, browser-based front door to storage
that already lives on your network. No migration, no sync client, no second
copy of your data.

## How it works

1. You register an SMB connection: host, share, and a service account.
2. The gateway opens SMB2/3 sessions from inside your network.
3. People browse, upload, and share through an authenticated web app.
4. Remote traffic is protected by TLS today and is ready for HTTP/3 (QUIC)
   when you put the included Caddy profile in front.

## Guardrails

- SMB credentials are encrypted at rest with AES-256-GCM.
- Every request is authorized against a session cookie and an origin check.
- Public links can be password protected, expiring, and download limited.
- Nothing is copied to a third party. The gateway is the only egress point.
`,
		},
		{
			path: "Documents/Office network notes.md",
			daysAgo: 3,
			content: `# Office network notes

## Shares

| Share | Host | Purpose |
| --- | --- | --- |
| \`team\` | \`fileserver.office.lan\` | Shared projects and docs |
| \`finance\` | \`fileserver.office.lan\` | Budgets, invoices, forecasts |
| \`media\` | \`nas-02.office.lan\` | Photos, video, brand assets |

## Access

- Use the \`svc-owncloud\` service account for the gateway.
- Grant **read/write** only on shares people should upload to.
- Keep the gateway on the storage VLAN; publish only 443 through the proxy.

## Change window

Friday after 18:00. Notify \`#it-ops\` before restarting the gateway container.
`,
		},
		{
			path: "Documents/Q4 budget.csv",
			daysAgo: 4,
			content: `Category,Owner,Planned,Actual,Variance
Infrastructure,M. Okafor,48000,46210,-1790
Security review,J. Alvarez,12000,11800,-200
Storage refresh,M. Okafor,36500,36500,0
Training,L. Chen,8000,6420,-1580
Contingency,M. Okafor,6000,2100,-3900
`,
		},
		{
			path: "Documents/Vendor contacts.csv",
			daysAgo: 6,
			content: `Vendor,Contact,Email,Phone,Contract ends
Northwind Storage,Priya Raman,p.raman@northwind.example,+1 555 0142,2027-03-31
Keystone Cabling,Devon Blake,d.blake@keystone.example,+1 555 0177,2026-12-31
Clearwater UPS,Ana Silva,a.silva@clearwater.example,+1 555 0198,2027-06-30
`,
		},
		{
			path: "Documents/Storage capacity report.pdf",
			daysAgo: 2,
			pdf: true,
		},
		{
			path: "Photos/Coastline dusk.svg",
			daysAgo: 8,
			content: coastlineSvg,
		},
		{
			path: "Photos/Studio desk.svg",
			daysAgo: 9,
			content: studioSvg,
		},
		{
			path: "Photos/Warehouse racks.svg",
			daysAgo: 11,
			content: warehouseSvg,
		},
		{
			path: "Projects/website-redesign/index.html",
			daysAgo: 5,
			content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Northwind — storage that stays put</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <header>
      <span class="mark">NW</span>
      <nav>
        <a href="#product">Product</a>
        <a href="#security">Security</a>
        <a href="#contact">Contact</a>
      </nav>
    </header>
    <main>
      <p class="eyebrow">Private infrastructure</p>
      <h1>Your files. Your network. Your rules.</h1>
      <p class="lede">
        A calm front door to the storage you already own. No migration, no
        shadow copies, no surprises.
      </p>
      <a class="cta" href="#contact">Book a walkthrough</a>
    </main>
  </body>
</html>
`,
		},
		{
			path: "Projects/website-redesign/styles.css",
			daysAgo: 5,
			content: `:root {
  --ink: #0f172a;
  --muted: #64748b;
  --accent: #0f766e;
  --canvas: #f6f7f9;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--canvas);
  color: var(--ink);
  font-family: Inter, system-ui, sans-serif;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 28px 40px;
  border-bottom: 1px solid #e2e8f0;
}

.mark {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--accent);
  color: white;
  font-weight: 600;
  letter-spacing: 0.04em;
}

nav a { margin-left: 24px; color: var(--muted); font-size: 14px; }

main { max-width: 760px; padding: 96px 40px; }

.eyebrow {
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

h1 { font-size: clamp(40px, 7vw, 72px); line-height: 1; letter-spacing: -0.03em; }

.lede { color: var(--muted); font-size: 18px; max-width: 560px; line-height: 1.6; }

.cta {
  display: inline-block;
  margin-top: 24px;
  padding: 12px 20px;
  border-radius: 8px;
  background: var(--accent);
  color: white;
  font-size: 14px;
  font-weight: 500;
}
`,
		},
		{
			path: "Projects/website-redesign/changelog.md",
			daysAgo: 5,
			content: `# Changelog

## 0.3 — Draft

- New hero direction: quieter type, more whitespace.
- Removed the dark gradient header.
- Added a one-column layout for the product story.

## 0.2

- Swapped illustration blocks for product screenshots.
- Tightened navigation to three links.

## 0.1

- First pass at structure and copy.
`,
		},
		{
			path: "Projects/smb-migration/cutover-plan.md",
			daysAgo: 7,
			content: `# SMB cutover plan

## Friday

- 17:30 Freeze uploads in the old file portal.
- 18:00 Snapshot the \`team\` share.
- 18:15 Deploy the gateway with the new service account.
- 18:45 Smoke test: list, upload, rename, share, download.

## Rollback

1. Point DNS back to the old portal.
2. Keep the gateway container running for log capture.
3. Confirm no SMB sessions are left open.

## Owners

| Step | Owner |
| --- | --- |
| Snapshot | M. Okafor |
| Deploy | J. Alvarez |
| Smoke test | L. Chen |
`,
		},
		{
			path: "Projects/smb-migration/share-inventory.csv",
			daysAgo: 7,
			content: `Share,Size GB,Files,Owner,Action
team,1820,184302,IT,Keep
finance,240,9120,Finance,Keep with audit
media,3110,42218,Marketing,Keep
legacy-2019,640,88112,IT,Archive then retire
scratch,95,12004,Engineering,Retire
`,
		},
		{
			path: "Team/Onboarding checklist.md",
			daysAgo: 10,
			content: `# Onboarding checklist

- [ ] Create the person's account in the directory.
- [ ] Add them to the right SMB share groups.
- [ ] Invite them to better owncloud.
- [ ] Walk through uploads, previews, and public links.
- [ ] Show where to find the activity log.
- [ ] Confirm they can sign in away from the office.
`,
		},
		{
			path: "Inbox/Scan 2026-12-08.txt",
			daysAgo: 5,
			content: `Scanned document
----------------
Form: Supplier delivery note
Reference: DN-44192
Received: 2026-12-08
Items: 4 pallets, 96 cartons
Condition: Good, two cartons re-taped
Signed: R. Patel
`,
		},
	];

	for (const file of files) {
		const target = path.join(root, file.path);
		mkdirSync(path.dirname(target), { recursive: true });
		const content = file.pdf ? createStoragePdf() : file.content;
		if (content === undefined) continue;
		try {
			writeFileSync(target, content, { flag: "wx" });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
		const stamp = daysAgo(file.daysAgo, 9);
		try {
			utimesSync(target, stamp, stamp);
		} catch {
			// Timestamps are cosmetic for the demo.
		}
	}

	// Give a couple of folders a believable timestamp as well.
	for (const folder of ["Documents", "Photos", "Projects", "Team", "Inbox"]) {
		const target = path.join(root, folder);
		const stamp = daysAgo(3, 17);
		try {
			utimesSync(target, stamp, stamp);
		} catch {
			// Ignore.
		}
	}
}

interface DemoFile {
	path: string;
	daysAgo: number;
	content?: string;
	pdf?: boolean;
}

function daysAgo(days: number, hour: number): Date {
	const date = new Date();
	date.setUTCDate(date.getUTCDate() - days);
	date.setUTCHours(hour, 24, 0, 0);
	return date;
}

function createStoragePdf(): Buffer {
	const lines: [number, number, number, string][] = [
		[72, 700, 24, "Storage capacity report"],
		[72, 672, 11, "Prepared for the operations review — December 2026"],
		[72, 620, 14, "Headline"],
		[72, 596, 11, "Aggregate usable capacity across three shares is 5.06 TB."],
		[
			72,
			578,
			11,
			"Utilization is 71 percent, up 4 points quarter over quarter.",
		],
		[72, 536, 14, "Recommendations"],
		[
			72,
			512,
			11,
			"1. Archive the legacy-2019 share before the next hardware refresh.",
		],
		[72, 494, 11, "2. Move media previews to the cold tier after 90 days."],
		[
			72,
			476,
			11,
			"3. Keep at least 18 percent free headroom on the team share.",
		],
		[72, 420, 10, "Generated by better owncloud demo data."],
	];

	const escapePdfText = (value: string) =>
		value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
	const stream = [
		"BT",
		...lines.map(
			([x, y, size, text]) =>
				`/F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj`,
		),
		"ET",
	].join("\n");
	const streamBuffer = Buffer.from(stream, "latin1");

	const objects = [
		"<< /Type /Catalog /Pages 2 0 R >>",
		"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
		"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
		"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
		`<< /Length ${streamBuffer.length} >>\nstream\n${stream}\nendstream`,
	];

	let body = "%PDF-1.4\n";
	const offsets: number[] = [0];
	objects.forEach((object, index) => {
		offsets.push(Buffer.byteLength(body, "latin1"));
		body += `${index + 1} 0 obj\n${object}\nendobj\n`;
	});
	const xrefOffset = Buffer.byteLength(body, "latin1");
	body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
	for (let index = 1; index <= objects.length; index += 1) {
		body += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
	}
	body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
	return Buffer.from(body, "latin1");
}

const coastlineSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dbeafe"/><stop offset="0.55" stop-color="#fef3c7"/><stop offset="1" stop-color="#fcd34d"/>
    </linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0f766e"/><stop offset="1" stop-color="#134e4a"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  <circle cx="880" cy="250" r="78" fill="#fff7ed" opacity="0.9"/>
  <rect y="470" width="1200" height="330" fill="url(#sea)"/>
  <path d="M0 470 L210 470 L150 800 L0 800 Z" fill="#1e293b" opacity="0.92"/>
  <path d="M150 470 L420 470 L330 800 L120 800 Z" fill="#334155" opacity="0.75"/>
  <path d="M0 470 L1200 470" stroke="#f8fafc" stroke-opacity="0.35" stroke-width="2"/>
  <path d="M410 590 q60 -14 120 0 t120 0 t120 0" fill="none" stroke="#99f6e4" stroke-opacity="0.5" stroke-width="3"/>
  <path d="M300 680 q80 -18 160 0 t160 0 t160 0" fill="none" stroke="#99f6e4" stroke-opacity="0.3" stroke-width="3"/>
</svg>`;

const studioSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#f1f5f9"/>
  <rect y="520" width="1200" height="280" fill="#d6bd9b"/>
  <rect x="120" y="250" width="520" height="300" rx="10" fill="#0f172a"/>
  <rect x="140" y="270" width="480" height="240" rx="6" fill="#134e4a"/>
  <rect x="165" y="298" width="190" height="10" rx="5" fill="#99f6e4" opacity="0.85"/>
  <rect x="165" y="322" width="300" height="8" rx="4" fill="#5eead4" opacity="0.45"/>
  <rect x="165" y="340" width="260" height="8" rx="4" fill="#5eead4" opacity="0.35"/>
  <rect x="165" y="382" width="120" height="86" rx="6" fill="#0f766e"/>
  <rect x="300" y="382" width="120" height="86" rx="6" fill="#115e59"/>
  <rect x="435" y="382" width="120" height="86" rx="6" fill="#0f766e" opacity="0.7"/>
  <rect x="520" y="550" width="160" height="10" rx="5" fill="#0f172a" opacity="0.2"/>
  <rect x="760" y="420" width="240" height="130" rx="8" fill="#e2e8f0"/>
  <rect x="782" y="442" width="90" height="10" rx="5" fill="#94a3b8"/>
  <circle cx="940" cy="380" r="34" fill="#0f766e" opacity="0.15"/>
  <path d="M960 540 l70 -190 l70 190 z" fill="#0f766e" opacity="0.55"/>
  <path d="M1030 350 l0 190" stroke="#134e4a" stroke-width="6"/>
  <circle cx="1030" cy="330" r="26" fill="#115e59" opacity="0.8"/>
</svg>`;

const warehouseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <rect width="1200" height="800" fill="#e2e8f0"/>
  <path d="M0 0 L600 150 L1200 0 L1200 800 L0 800 Z" fill="#cbd5e1"/>
  <g stroke="#475569" stroke-width="6" fill="none">
    <path d="M120 260 L560 210 L560 650 L120 700 Z"/>
    <path d="M640 210 L1080 260 L1080 700 L640 650 Z"/>
    <path d="M120 380 L560 350 M120 500 L560 470 M640 350 L1080 380 M640 470 L1080 500"/>
  </g>
  <g fill="#0f766e">
    <rect x="180" y="400" width="70" height="62" rx="4"/>
    <rect x="280" y="386" width="70" height="76" rx="4" opacity="0.8"/>
    <rect x="380" y="372" width="70" height="90" rx="4" opacity="0.65"/>
    <rect x="720" y="380" width="80" height="72" rx="4" opacity="0.9"/>
    <rect x="840" y="394" width="80" height="58" rx="4" opacity="0.55"/>
    <rect x="960" y="408" width="80" height="60" rx="4" opacity="0.4"/>
  </g>
  <g fill="#334155" opacity="0.85">
    <rect x="180" y="520" width="110" height="80" rx="4"/>
    <rect x="330" y="506" width="90" height="94" rx="4"/>
    <rect x="740" y="512" width="110" height="88" rx="4"/>
  </g>
  <circle cx="600" cy="120" r="46" fill="#f8fafc" opacity="0.7"/>
</svg>`;
