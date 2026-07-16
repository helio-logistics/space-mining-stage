# Space Mining dual-region deployment

## Topology

- Global: `spacemining.re8ch.com` → Cloudflare Worker static assets → private R2 bucket `spacemining-data-global` for `/api/nasa/mission-data`.
- China: `cn.spacemining.re8ch.com` → Tencent EdgeOne → COS website bucket `spacemining-site-1301339749` in `ap-guangzhou`.
- China data staging: private COS bucket `spacemining-data-1301339749`; the current public snapshot is copied to the site bucket at `api/nasa/mission-data` during deployment.

The data snapshot contains provenance, retrieval time, measured/estimated quality and the curated fallback. It is generated before either deployment so both regions can start without waiting for NASA APIs.

## Commands

```bash
npm run deploy:global
npm run deploy:china
npm run provision:china-edgeone
```

`deploy:global` requires an authenticated Wrangler session. The China scripts read Tencent credentials from environment variables or `~/.tccli/default.credential` and default to `ap-guangzhou`.

`provision:china-edgeone` adds the acceleration domain to the existing partial-access `re8ch.com` EdgeOne zone. After EdgeOne returns the CNAME, add that CNAME in the authoritative Cloudflare DNS zone. Do not proxy the record through Cloudflare when EdgeOne is the intended delivery path.

## Data refresh

Run the two deploy commands whenever a new dataset is published. A later scheduler can run `npm run data:snapshot` and upload only `current/mission-data.json` to R2/COS; immutable versions should use `snapshots/YYYY/MM/DD/<timestamp>.json` with lifecycle retention.
