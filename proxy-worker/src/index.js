const allowed = new Set(['youtube.com','youtu.be','rutube.ru','wink.ru','vkvideo.ru','vk.com','kinopoisk.ru','netflix.com']);
const headers = origin => ({
  'Access-Control-Allow-Origin': origin || 'https://noah-nexora.github.io',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'public, max-age=3600',
  'Content-Type': 'application/json; charset=utf-8'
});

export default { async fetch(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (request.method === 'OPTIONS') return new Response(null, {status:204, headers:headers(origin)});
  const u = new URL(request.url); const raw = u.searchParams.get('url');
  if (!raw) return new Response(JSON.stringify({error:'url is required'}), {status:400,headers:headers(origin)});
  let target; try { target = new URL(raw); } catch { return new Response(JSON.stringify({error:'invalid url'}), {status:400,headers:headers(origin)}); }
  if (!['http:','https:'].includes(target.protocol) || !allowed.has(target.hostname.replace(/^www\./,''))) return new Response(JSON.stringify({error:'host is not allowed'}), {status:403,headers:headers(origin)});
  try {
    const upstream = await fetch(target.href, {headers:{'User-Agent':'Mozilla/5.0 (compatible; MovieTrackerPreview/1.0)'}, redirect:'follow'});
    if (!upstream.ok) throw new Error('upstream '+upstream.status);
    const html = await upstream.text();
    const meta = (names) => { for (const n of names) { const re = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]+content=["']([^"']+)["'][^>]*>`, 'i'); const m = html.match(re); if (m) return m[1]; } return ''; };
    const title = meta(['og:title','twitter:title']) || ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||'').trim();
    const description = meta(['og:description','twitter:description','description']);
    const image = meta(['og:image','og:image:url','twitter:image']);
    const decode = s => s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;/g,"'");
    return new Response(JSON.stringify({url:target.href,title:decode(title),description:decode(description),image:decode(image),source:'cloudflare-html-parser'}), {headers:headers(origin)});
  }
  catch (e) { return new Response(JSON.stringify({url:target.href,title:'',description:'',image:'',error:'preview_unavailable'}), {status:502,headers:headers(origin)}); }
} };
