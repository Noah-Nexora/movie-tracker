(function (global) {
  'use strict';
  const WORKER = 'https://movie-preview-worker.thekreker.workers.dev';
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  async function fetchJson(url, ms) { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); try { const r = await fetch(url, { signal: c.signal, mode: 'cors' }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
  function createLinkMetaLib(config) {
    const cfg = Object.assign({timeoutMs:10000}, config || {});
    async function fetchMetadata(raw) {
      const url = new URL(String(raw).trim()).href;
      try { const d = await fetchJson(WORKER + '/preview?url=' + encodeURIComponent(url), cfg.timeoutMs); if (d.thumbnail) return {url, title:clean(d.title), image:d.thumbnail, description:''}; } catch (_) {}
      try { const d = await fetchJson(WORKER + '/?url=' + encodeURIComponent(url), cfg.timeoutMs); if (d.image) return {url, title:clean(d.title), image:d.image, description:clean(d.description)}; } catch (_) {}
      try { const d = await fetchJson('https://api.microlink.io?url=' + encodeURIComponent(url) + '&meta=true', cfg.timeoutMs); const title=d.data && d.data.title || ''; const image=d.data && d.data.image && (d.data.image.url || d.data.image) || ''; if (title || image) return {url,title:clean(title),image,description:clean(d.data && d.data.description)}; } catch (_) {}
      try { const d = await fetchJson('https://noembed.com/embed?url=' + encodeURIComponent(url), cfg.timeoutMs); if (d.title || d.thumbnail_url) return {url,title:clean(d.title),image:d.thumbnail_url || '',description:''}; } catch (_) {}
      return {url,title:new URL(url).hostname.replace(/^www\./,''),image:'',description:''};
    }
    function readImageAsDataUrl(file, opts) { const max=(opts&&opts.maxSide)||720, q=(opts&&opts.quality)||.78; return new Promise((resolve,reject)=>{ if(!file||!/^image\//i.test(file.type)) return reject(Error('Выберите изображение')); const r=new FileReader(); r.onerror=()=>reject(Error('Ошибка чтения файла')); r.onload=()=>{const raw=r.result,img=new Image(); img.onerror=()=>resolve(raw); img.onload=()=>{const s=Math.min(1,max/Math.max(img.width,img.height)); if(s===1&&file.size<250*1024)return resolve(raw); const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s); c.getContext('2d').drawImage(img,0,0,c.width,c.height); resolve(c.toDataURL('image/jpeg',q));}; img.src=raw;}; r.readAsDataURL(file); }); }
    return {fetchMetadata, readImageAsDataUrl};
  }
  global.createLinkMetaLib = createLinkMetaLib;
})(window);
