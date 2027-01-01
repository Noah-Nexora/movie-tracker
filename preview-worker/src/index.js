const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const PRIVATE_HOSTS = new Set(['localhost', 'localhost.localdomain', '0.0.0.0', '::1']);

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  const value = !origin || allowed.includes(origin) ? (origin || '*') : allowed[0] || '*';
  return {'Access-Control-Allow-Origin': value, 'Access-Control-Allow-Methods': 'GET,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin'};
}
function json(data, status, origin, env) { return new Response(JSON.stringify(data), {status, headers:{...cors(origin, env), 'Content-Type':'application/json; charset=utf-8'}}); }
function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (PRIVATE_HOSTS.has(h) || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  const p = h.split('.').map(Number);
  if (p.length === 4 && p.every(Number.isInteger)) return p[0] === 10 || p[0] === 127 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || p[0] === 0;
  return h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:');
}
function validateTarget(raw) {
  const u = new URL(raw);
  if (!ALLOWED_PROTOCOLS.has(u.protocol) || isPrivateHost(u.hostname)) throw new Error('URL is not allowed');
  return u;
}
function youtubeId(u) {
  const h = u.hostname.replace(/^www\./, '');
  if (h === 'youtu.be') return u.pathname.split('/').filter(Boolean)[0] || '';
  if (!['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(h)) return '';
  if (u.pathname === '/watch') return u.searchParams.get('v') || '';
  const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/); return m ? m[1] : '';
}
async function sha256(value) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function readLimited(response, limit) { const reader = response.body?.getReader(); if (!reader) return new Uint8Array(await response.arrayBuffer()); const chunks=[]; let total=0; while(true){const {done,value}=await reader.read(); if(done)break; total+=value.byteLength; if(total>limit) throw new Error('response too large'); chunks.push(value);} const out=new Uint8Array(total); let p=0; for(const c of chunks){out.set(c,p);p+=c.byteLength;} return out; }
async function parseMeta(response, pageUrl) {
  let title = '', image = '';
  const rewriter = new HTMLRewriter()
    .on('meta', {element(e){const property=(e.getAttribute('property')||e.getAttribute('name')||'').toLowerCase(); const content=e.getAttribute('content')||''; if(['og:title','twitter:title'].includes(property)&&!title)title=content; if(['og:image','og:image:url','twitter:image','twitter:image:src'].includes(property)&&!image)image=content;}})
    .on('title', {text(t){if(!title) title += t.text;}});
  await rewriter.transform(new Response(response.body)).arrayBuffer();
  try { if(image) image = new URL(image, pageUrl).href; } catch (_) { image=''; }
  return {title:title.replace(/\s+/g,' ').trim(), image};
}
async function fetchImage(url) { const r=await fetch(url, {redirect:'follow', headers:{'User-Agent':'Mozilla/5.0 MovieTrackerPreview/1.0'}}); if(!r.ok) throw new Error('image '+r.status); const type=(r.headers.get('content-type')||'').split(';')[0].toLowerCase(); if(!type.startsWith('image/')) throw new Error('not image'); const bytes=await readLimited(r, MAX_IMAGE_BYTES); return {bytes,type}; }
async function thumbnailFor(target, env, requestUrl) {
  const yt = youtubeId(target);
  if(yt) { for(const quality of ['maxresdefault','hqdefault']) { try { const got=await fetchImage(`https://i.ytimg.com/vi/${encodeURIComponent(yt)}/${quality}.jpg`); return {imageUrl:`https://i.ytimg.com/vi/${yt}/${quality}.jpg`, ...got}; } catch (_) {} } }
  const page = await fetch(target.href, {redirect:'follow', headers:{'User-Agent':'Mozilla/5.0 MovieTrackerPreview/1.0','Accept':'text/html,application/xhtml+xml'}});
  if(!page.ok) throw new Error('page '+page.status);
  const meta = await parseMeta(new Response(await readLimited(page, MAX_HTML_BYTES)), target.href);
  if(!meta.image) return {...meta, imageUrl:''};
  const got=await fetchImage(meta.image); return {...meta, imageUrl:meta.image, ...got};
}
export default {async fetch(request, env) {
  const origin=request.headers.get('Origin')||'';
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers:cors(origin,env)});
  const u=new URL(request.url);
  if(u.pathname.startsWith('/img/')) { const key=u.pathname.slice(5).replace(/[^a-f0-9]/gi,''); if(!/^[a-f0-9]{64}$/i.test(key)) return new Response('Not found',{status:404}); const object=await env.PREVIEWS.get(key); if(!object)return new Response('Not found',{status:404}); return new Response(object.body,{headers:{...cors(origin,env),'Content-Type':object.httpMetadata?.contentType||'image/jpeg','Cache-Control':'public, max-age=31536000, immutable'}}); }
  if(u.pathname!=='/preview') return json({error:'Use /preview?url='},404,origin,env);
  const raw=u.searchParams.get('url'); if(!raw)return json({error:'url is required'},400,origin,env);
  let target; try{target=validateTarget(raw);}catch(e){return json({error:'invalid url'},400,origin,env);}
  try { const probe=await thumbnailFor(target,env,u); if(!probe.bytes)return json({title:probe.title||null,thumbnail:null,cached:false},200,origin,env); const key=await sha256(probe.imageUrl); const existing=await env.PREVIEWS.head(key); if(!existing) await env.PREVIEWS.put(key,probe.bytes,{httpMetadata:{contentType:probe.type}}); return json({title:probe.title||null,thumbnail:new URL('/img/'+key,u.origin).href,cached:Boolean(existing)},200,origin,env); } catch(e) { return json({title:null,thumbnail:null,cached:false},200,origin,env); }
}};
