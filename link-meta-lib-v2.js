(function (global) {
  'use strict';
  const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  const imageUrl = (v, base) => { try { return v ? new URL(v, base).href : ''; } catch (_) { return ''; } };
  async function request(url, ms) {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
    try { return await fetch(url, { signal: c.signal, mode: 'cors' }); } finally { clearTimeout(t); }
  }
  function parse(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = (selectors) => { for (const s of selectors) { const e = doc.querySelector(s); const v = e && (e.content || e.textContent); if (v && clean(v)) return clean(v); } return ''; };
    let ld = null;
    for (const n of doc.querySelectorAll('script[type="application/ld+json"]')) { try { const x = JSON.parse(n.textContent || '{}'); const a = Array.isArray(x) ? x : (Array.isArray(x['@graph']) ? x['@graph'] : [x]); ld = a.find(v => { const t = v && v['@type']; return t === 'Movie' || t === 'TVSeries' || (Array.isArray(t) && (t.includes('Movie') || t.includes('TVSeries'))); }); if (ld) break; } catch (_) {} }
    const title = clean((ld && ld.name) || meta(['meta[property="og:title"]', 'meta[name="twitter:title"]', 'title']));
    const img = (ld && (typeof ld.image === 'string' ? ld.image : ld.image && ld.image.url)) || meta(['meta[property="og:image"]', 'meta[property="og:image:url"]', 'meta[name="twitter:image"]']);
    return { title, image: imageUrl(img, pageUrl), description: clean((ld && ld.description) || meta(['meta[property="og:description"]', 'meta[name="description"]'])) };
  }
  function createLinkMetaLib(config) {
    const cfg = Object.assign({ timeoutMs: 7000, proxyTemplates: ['https://allorigins.win/raw?url={url}', 'https://corsproxy.io/?url={url}'] }, config || {});
    async function fetchMetadata(raw) {
      const url = new URL(String(raw).trim()).href;
      const attempts = [async () => { const r = await request('https://api.microlink.io?url=' + encodeURIComponent(url) + '&meta=true', cfg.timeoutMs); const d = (await r.json()).data; return { title: d && d.title, image: d && d.image && d.image.url }; }, async () => { const r = await request('https://noembed.com/embed?url=' + encodeURIComponent(url), cfg.timeoutMs); const d = await r.json(); return { title: d.title, image: d.thumbnail_url }; }, ...cfg.proxyTemplates.map(t => async () => { const r = await request(t.replace('{url}', encodeURIComponent(url)), cfg.timeoutMs); return parse(await r.text(), url); })];
      for (const run of attempts) { try { const m = await run(); if (m && (m.title || m.image)) return { url, title: clean(m.title), image: imageUrl(m.image, url), description: clean(m.description) }; } catch (_) {} }
      return { url, title: new URL(url).hostname.replace(/^www\./, ''), image: '', description: '' };
    }
    function readImageAsDataUrl(file, opts) { const max = (opts && opts.maxSide) || 720, quality = (opts && opts.quality) || .78; return new Promise((resolve, reject) => { if (!file || !/^image\//i.test(file.type)) return reject(new Error('Выберите изображение')); const r = new FileReader(); r.onerror = () => reject(new Error('Ошибка чтения файла')); r.onload = () => { const raw = r.result, img = new Image(); img.onerror = () => resolve(raw); img.onload = () => { const scale = Math.min(1, max / Math.max(img.width, img.height)); if (scale === 1 && file.size < 250 * 1024) return resolve(raw); const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', quality)); }; img.src = raw; }; r.readAsDataURL(file); }); }
    return { fetchMetadata, readImageAsDataUrl };
  }
  global.createLinkMetaLib = createLinkMetaLib;
})(window);
