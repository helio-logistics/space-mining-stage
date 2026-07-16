const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=300, stale-while-revalidate=21600',
  'access-control-allow-origin': '*'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return Response.json({ ok: true, region: 'global', storage: 'r2' }, { headers: JSON_HEADERS });
    }
    if (url.pathname === '/api/nasa/mission-data') {
      const object = await env.SPACE_MINING_DATA.get('current/mission-data.json');
      if (!object) return Response.json({ ok: false, error: 'Dataset snapshot is not available' }, { status: 503, headers: JSON_HEADERS });
      return new Response(object.body, { headers: { ...JSON_HEADERS, etag: object.httpEtag } });
    }
    return env.ASSETS.fetch(request);
  }
};
