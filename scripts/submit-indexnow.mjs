import { readFile } from 'node:fs/promises';

const siteUrl=(process.env.SITE_URL||'https://spacemining.re8ch.com').replace(/\/$/,'');
const key=process.env.INDEXNOW_KEY||'4790e3784bdc45bf85e11ff304b3868f';
const sitemap=await readFile(new URL('../public/sitemap.xml',import.meta.url),'utf8');
const urlList=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
const response=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({host:new URL(siteUrl).host,key,keyLocation:`${siteUrl}/${key}.txt`,urlList})});
if(![200,202].includes(response.status))throw new Error(`IndexNow rejected submission: ${response.status} ${await response.text()}`);
console.log(`IndexNow accepted ${urlList.length} URLs for ${new URL(siteUrl).host} (${response.status})`);
