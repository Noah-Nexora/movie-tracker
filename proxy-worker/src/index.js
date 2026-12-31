import { getLinkPreview } from 'link-preview-js';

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
  try { const p = await getLinkPreview(target.href, {timeout:7000}); const image = Array.isArray(p.images) ? p.images[0] : p.images; return new Response(JSON.stringify({url:target.href,title:p.title||'',description:p.description||'',image:image||'',source:'link-preview-js'}), {headers:headers(origin)}); }
  catch (e) { return new Response(JSON.stringify({url:target.href,title:'',description:'',image:'',error:'preview_unavailable'}), {status:502,headers:headers(origin)}); }
} };
