(function (global) {
  'use strict';
  const WORKER = 'https://movie-preview-worker.thekreker.workers.dev';
  const clean = v => String(v || '').replace(/\s+/g, ' ').trim();
  const imageUrl = (v, base) => { try { return v ? new URL(v, base).href : ''; } catch (_) { return ''; } };
  async function request(url, ms) { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); try { return await fetch(url, {signal:c.signal, mode:'cors'}); } finally { clearTimeout(t); } }
  function createLinkMetaLib(config) {
    const cfg = Object.assign({timeoutMs:7000}, config || {});
    async function fetchMetadata(raw) {
      const url = new URL(String(raw).trim()).href;
      try {
        const r = await request(WORKER + '?url=' + encodeURIComponent(url), cfg.timeoutMs);
        if (r.ok) { const d = await r.json(); if (d.title || d.image) return {url, title:clean(d.title), image:imageUrl(d.image,url), description:clean(d.description)}; }
      } catch (_) {}
      try { const r = await request('https://noembed.com/embed?url=' + encodeURIComponent(url), cfg.timeoutMs); const d = await r.json(); return {url,title:clean(d.title),image:imageUrl(d.thumbnail_url,url),description:''}; } catch (_) {}
      return {url, title:new URL(url).hostname.replace(/^www\./,''), image:'', description:''};
    }
    function readImageAsDataUrl(file, opts) { const max=(opts&&opts.maxSide)||720, quality=(opts&&opts.quality)||.78; return new Promise((resolve,reject)=>{ if(!file||!/^image\//i.test(file.type)) return reject(new Error('Выберите изображение')); const r=new FileReader(); r.onerror=()=>reject(new Error('Ошибка чтения файла')); r.onload=()=>{const raw=r.result,img=new Image(); img.onerror=()=>resolve(raw); img.onload=()=>{const s=Math.min(1,max/Math.max(img.width,img.height)); if(s===1&&file.size<250*1024)return resolve(raw); const c=document.createElement('canvas'); c.width=Math.round(img.width*s); c.height=Math.round(img.height*s); c.getContext('2d').drawImage(img,0,0,c.width,c.height); resolve(c.toDataURL('image/jpeg',quality));}; img.src=raw;}; r.readAsDataURL(file); }); }
    return {fetchMetadata, readImageAsDataUrl};
  }
  global.createLinkMetaLib = createLinkMetaLib;
})(window);
