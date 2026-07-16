import COS from 'cos-nodejs-sdk-v5';
import { homedir } from 'node:os';
import { extname, join, relative } from 'node:path';
import { readFile, readdir } from 'node:fs/promises';

const APP_ID = process.env.TENCENT_APP_ID || '1301339749';
const REGION = process.env.COS_REGION || 'ap-guangzhou';
const SITE_BUCKET = process.env.COS_SITE_BUCKET || `spacemining-site-${APP_ID}`;
const DATA_BUCKET = process.env.COS_DATA_BUCKET || `spacemining-data-${APP_ID}`;
const profilePath = process.env.TCCLI_PROFILE || join(homedir(), '.tccli', 'default.credential');

function credentials(text) {
  let profile = {};
  try { profile = JSON.parse(text); } catch { /* legacy INI profile */ }
  const get = (name) => text.match(new RegExp(`^${name}\\s*=\\s*(.+)$`, 'm'))?.[1]?.trim();
  return { SecretId: process.env.TENCENTCLOUD_SECRET_ID || profile.secretId || get('secretId'), SecretKey: process.env.TENCENTCLOUD_SECRET_KEY || profile.secretKey || get('secretKey') };
}

const auth = credentials(await readFile(profilePath, 'utf8'));
if (!auth.SecretId || !auth.SecretKey) throw new Error('Tencent Cloud credentials are not configured');
const cos = new COS(auth);
const call = (method, options) => new Promise((resolve, reject) => cos[method](options, (error, data) => error ? reject(error) : resolve(data)));
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary' };

async function ensureBucket(Bucket, publicRead) {
  try { await call('headBucket', { Bucket, Region: REGION }); }
  catch { await call('putBucket', { Bucket, Region: REGION, ACL: publicRead ? 'public-read' : 'private' }); }
  await call('putBucketAcl', { Bucket, Region: REGION, ACL: publicRead ? 'public-read' : 'private' });
}

async function files(dir) {
  const output = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) output.push(...await files(path)); else output.push(path);
  }
  return output;
}

async function upload(Bucket, Key, path, cacheControl) {
  await call('putObject', { Bucket, Region: REGION, Key, Body: await readFile(path), ContentType: mime[extname(path)] || 'application/octet-stream', CacheControl: cacheControl });
  console.log(`${Bucket}/${Key}`);
}

await ensureBucket(SITE_BUCKET, true);
await ensureBucket(DATA_BUCKET, true);
await call('putBucketWebsite', { Bucket: SITE_BUCKET, Region: REGION, WebsiteConfiguration: { IndexDocument: { Suffix: 'index.html' }, ErrorDocument: { Key: 'index.html' } } });
await call('putBucketCors', { Bucket: DATA_BUCKET, Region: REGION, CORSConfiguration: { CORSRules: [{ AllowedOrigins: ['*'], AllowedMethods: ['GET', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 86400 }] } });

const publicDir = new URL('../public/', import.meta.url).pathname;
for (const path of await files(publicDir)) {
  const key = relative(publicDir, path).replaceAll('\\', '/');
  await upload(SITE_BUCKET, key, path, key.endsWith('.html') ? 'public,max-age=60' : 'public,max-age=31536000,immutable');
}
const snapshot = new URL('../artifacts/mission-data.json', import.meta.url).pathname;
await upload(DATA_BUCKET, 'current/mission-data.json', snapshot, 'public,max-age=300,stale-while-revalidate=21600');
await upload(SITE_BUCKET, 'api/nasa/mission-data', snapshot, 'public,max-age=300,stale-while-revalidate=21600');
console.log(JSON.stringify({ siteBucket: SITE_BUCKET, dataBucket: DATA_BUCKET, region: REGION, websiteOrigin: `${SITE_BUCKET}.cos-website.${REGION}.myqcloud.com` }, null, 2));
