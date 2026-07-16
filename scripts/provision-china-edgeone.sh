#!/usr/bin/env bash
set -euo pipefail

TCCLI="${TCCLI:-$HOME/.local/bin/tccli}"
ZONE_ID="${EDGEONE_ZONE_ID:-zone-3q42vs933ukq}"
DOMAIN="${CHINA_DOMAIN:-cn.spacemining.re8ch.com}"
APP_ID="${TENCENT_APP_ID:-1301339749}"
REGION="${COS_REGION:-ap-guangzhou}"
ORIGIN="spacemining-site-${APP_ID}.cos-website.${REGION}.myqcloud.com"

existing="$($TCCLI teo DescribeAccelerationDomains --cli-unfold-argument --ZoneId "$ZONE_ID")"
if ! node -e 'const x=JSON.parse(process.argv[1]);process.exit(x.AccelerationDomains?.some(d=>d.DomainName===process.argv[2])?0:1)' "$existing" "$DOMAIN"; then
  "$TCCLI" teo CreateAccelerationDomain --cli-unfold-argument \
    --ZoneId "$ZONE_ID" \
    --DomainName "$DOMAIN" \
    --OriginInfo.OriginType COS \
    --OriginInfo.Origin "$ORIGIN" \
    --OriginInfo.PrivateAccess off \
    --OriginProtocol HTTPS \
    --IPv6Status on
fi

"$TCCLI" teo DescribeAccelerationDomains --cli-unfold-argument --ZoneId "$ZONE_ID" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const x=JSON.parse(s);const d=x.AccelerationDomains.find(v=>v.DomainName===process.argv[1]);console.log(JSON.stringify(d?{domain:d.DomainName,cname:d.Cname,status:d.DomainStatus,identification:d.IdentificationStatus,origin:d.OriginDetail?.Origin}:null,null,2))})' "$DOMAIN"
