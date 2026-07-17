import { execFileSync } from 'node:child_process';

const property=process.env.GSC_PROPERTY||'sc-domain:re8ch.com';
const sitemap=process.env.SITEMAP_URL||'https://spacemining.re8ch.com/sitemap.xml';
let token;
try{token=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{throw new Error('Google authentication expired. Run: gcloud auth login --update-adc')}
const endpoint=`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/sitemaps/${encodeURIComponent(sitemap)}`;
const response=await fetch(endpoint,{method:'PUT',headers:{authorization:`Bearer ${token}`}});
if(!response.ok)throw new Error(`Search Console rejected sitemap: ${response.status} ${await response.text()}`);
console.log(`Submitted ${sitemap} to ${property}`);
