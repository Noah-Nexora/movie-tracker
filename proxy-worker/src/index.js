const allowed = new Set(['youtube.com','youtu.be','rutube.ru','wink.ru','vkvideo.ru','vk.com','kinopoisk.ru','netflix.com','i.ytimg.com','ytimg.com','st.kp.yandex.net','pic.rtbcdn.ru','nflxso.net']);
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
  if (u.pathname === '/image') {
    if (!raw) return new Response('url is required', {status:400, headers:headers(origin)});
    let imageUrl; try { imageUrl = new URL(raw); if(!['http:','https:'].includes(imageUrl.protocol) || (!allowed.has(imageUrl.hostname.replace(/^www\\./,'')) && !imageUrl.hostname.endsWith('.nflxso.net'))) throw Error('blocked'); } catch (_) { return new Response('invalid url', {status:400, headers:headers(origin)}); }
    try { const r = await fetch(imageUrl.href, {headers:{'User-Agent':'Mozilla/5.0'}, redirect:'follow'}); const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase(); if(!r.ok || !type.startsWith('image/')) throw Error('not image'); const bytes=await r.arrayBuffer(); if(bytes.byteLength>5*1024*1024) throw Error('too large'); return new Response(bytes,{headers:{...headers(origin),'Content-Type':type,'Cache-Control':'public, max-age=86400'}}); } catch (_) { return new Response('image unavailable',{status:502,headers:cors(origin,env)}); }
  }
  if (!raw) return new Response(JSON.stringify({error:'url is required'}), {status:400,headers:headers(origin)});
  let target; try { target = new URL(raw); } catch { return new Response(JSON.stringify({error:'invalid url'}), {status:400,headers:headers(origin)}); }
  if (!['http:','https:'].includes(target.protocol) || !allowed.has(target.hostname.replace(/^www\./,''))) return new Response(JSON.stringify({error:'host is not allowed'}), {status:403,headers:headers(origin)});
  try {
    // Service APIs expose poster data even when the public page is rendered dynamically.
    const host = target.hostname.replace(/^www\./, '');
    const rutubeId = host === 'rutube.ru' && (target.pathname.match(/\/video\/([a-z0-9]+)/i) || target.pathname.match(/\/play\/video\/([a-z0-9]+)/i));
    if (rutubeId) {
      const api = await fetch('https://rutube.ru/api/video/' + rutubeId[1] + '/', {headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json'}});
      if (api.ok) {
        const j = await api.json();
        const image = j.thumbnail_url || j.thumbnail || j.poster_url || (j.video && (j.video.thumbnail_url || j.video.thumbnail));
        const title = j.title || j.name || '';
        if (title || image) return new Response(JSON.stringify({url:target.href,title,description:j.description||'',image:image||'',source:'rutube-api'}), {headers:headers(origin)});
      }
    }
    if ((host === 'vkvideo.ru' || host === 'vk.com') && target.pathname.includes('video')) {
      const oe = await fetch('https://vk.com/oembed?format=json&url=' + encodeURIComponent(target.href), {headers:{'User-Agent':'Mozilla/5.0','Accept':'application/json'}});
      if (oe.ok) {
        const j = await oe.json();
        if (j.title || j.thumbnail_url) return new Response(JSON.stringify({url:target.href,title:j.title||'',description:j.author_name||'',image:j.thumbnail_url||'',source:'vk-oembed'}), {headers:headers(origin)});
      }
    }
    // Jina's public reader can render pages that reject ordinary bot requests.
    // Kinopoisk also has a stable poster URL pattern that needs no API key.
    const kpId = host === 'kinopoisk.ru' && (target.pathname.match(/\/film\/(\d+)/) || target.pathname.match(/\/series\/(\d+)/));
    if (kpId) {
      const image = 'https://st.kp.yandex.net/images/film_iphone/iphone360_' + kpId[1] + '.jpg';
      try {
        const jr = await fetch('https://r.jina.ai/http://' + target.host + target.pathname, {headers:{'Accept':'text/plain','User-Agent':'Mozilla/5.0'}});
        const text = await jr.text();
        const title = (text.match(/^Title:\s*(.+)$/m)||[])[1] || '';
        return new Response(JSON.stringify({url:target.href,title:title.trim() || ('Кинопоиск фильм ' + kpId[1]),description:'',image,source:'kinopoisk-poster'}), {headers:headers(origin)});
      } catch (_) {}
      return new Response(JSON.stringify({url:target.href,title:'Кинопоиск фильм ' + kpId[1],description:'',image,source:'kinopoisk-poster'}), {headers:headers(origin)});
    }
    if (host === 'wink.ru') {
      try {
        const jr = await fetch('https://r.jina.ai/http://' + target.host + target.pathname, {headers:{'Accept':'text/plain','User-Agent':'Mozilla/5.0'}});
        const text = await jr.text();
        const title = (text.match(/^Title:\s*(.+)$/m)||[])[1] || '';
        const imgs = [...text.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/g)].map(m=>m[1]).filter(x=>!/logo|favicon/i.test(x));
        if (title || imgs[0]) return new Response(JSON.stringify({url:target.href,title:title.trim(),description:'',image:imgs[0]||'',source:'wink-reader'}), {headers:headers(origin)});
      } catch (_) {}
    }
    const upstream = await fetch(target.href, {headers:{'User-Agent':'Mozilla/5.0 (compatible; MovieTrackerPreview/1.0)'}, redirect:'follow'});
    if (!upstream.ok) throw new Error('upstream '+upstream.status);
    const html = await upstream.text();
    const meta = (names) => { for (const n of names) { const re = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]+content=["']([^"']+)["'][^>]*>|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${n}["'][^>]*>`, 'i'); const m = html.match(re); if (m) return m[1] || m[2]; } return ''; };
    const title = meta(['og:title','twitter:title']) || ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||'').trim();
    const description = meta(['og:description','twitter:description','description']);
    const image = meta(['og:image','og:image:url','twitter:image','twitter:image:src']);
    const decode = s => s.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;/g,"'");
    return new Response(JSON.stringify({url:target.href,title:decode(title),description:decode(description),image:decode(image),source:'cloudflare-html-parser'}), {headers:headers(origin)});
  }
  catch (e) { return new Response(JSON.stringify({url:target.href,title:'',description:'',image:'',error:'preview_unavailable'}), {status:502,headers:headers(origin)}); }
} };
