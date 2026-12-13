/* Hasebni contextual autocomplete — local to this device, no network sync. */
(() => {
  'use strict';
  const STORE = 'hasebni_smart_suggestions_v1';
  const MAX_PER_GROUP = 120;
  const MIN_CHARS = 1;
  const norm = value => String(value || '').normalize('NFKC').replace(/[\u0640\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ar');
  const read = () => { try { const x = JSON.parse(localStorage.getItem(STORE) || '{}'); return x && typeof x === 'object' ? x : {}; } catch (_) { return {}; } };
  const write = data => { try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { console.warn('Hasebni suggestions storage:', e); } };
  const labelText = el => {
    const bits = [el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('name'), el.id];
    if (el.id) { const label = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (label) bits.push(label.textContent); }
    const parent = el.closest('.form-group,.form-row,.input-group,.field-group,.modal,.card');
    if (parent) bits.push(parent.querySelector('label,.form-label,.input-label,.field-label')?.textContent);
    return bits.filter(Boolean).join(' ').toLocaleLowerCase('ar');
  };
  const groupFor = el => {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return '';
    if (el.disabled || el.readOnly || el.isContentEditable) return '';
    const type = (el.type || 'text').toLowerCase();
    if (!['text','search',''].includes(type) || el instanceof HTMLTextAreaElement === false && type === 'search') return '';
    if (el.closest('[contenteditable="true"],[data-no-suggestions]')) return '';
    const context = labelText(el);
    if (/بحث|search|كلمة المرور|password|pin|رمز|هاتف|جوال|phone|email|بريد|عنوان|address|مبلغ|سعر|كمية|quantity|رقم|number|تاريخ|date|وقت|time|حساب بنكي|iban|ملاحظة خاصة|note/i.test(context)) return '';
    if (/صنف|منتج|سلعة|خدمة|item|product|service|وصف|بيان|تفاصيل المعاملة|اسم الصنف|اسم المنتج/i.test(context)) return 'items';
    return '';
  };
  const style = document.createElement('style');
  style.textContent = '.hasebni-suggest-box{position:absolute;z-index:2147483000;display:none;max-height:210px;overflow:auto;background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 8px 24px #0002;padding:4px;direction:rtl;font-family:inherit}.hasebni-suggest-option{display:block;width:100%;border:0;background:#fff;color:#111827;text-align:right;padding:9px 11px;border-radius:7px;font:800 13px inherit;cursor:pointer}.hasebni-suggest-option:active,.hasebni-suggest-option[aria-selected=true]{background:#f1f5f9}';
  document.head.appendChild(style);
  let active = null, box = null, options = [], selected = -1;
  const ensureBox = () => { if (!box) { box = document.createElement('div'); box.className = 'hasebni-suggest-box'; box.setAttribute('role','listbox'); document.body.appendChild(box); } return box; };
  const close = () => { if (box) box.style.display = 'none'; active = null; options = []; selected = -1; };
  const position = el => { const r = el.getBoundingClientRect(); const b = ensureBox(); b.style.left = Math.max(6, Math.min(window.innerWidth - r.width - 6, r.left)) + 'px'; b.style.top = Math.min(window.innerHeight - 220, r.bottom + 4) + 'px'; b.style.width = Math.max(160, r.width) + 'px'; };
  const getMatches = (group, prefix) => { const data = read(), entries = Object.entries(data[group] || {}); return entries.filter(([key]) => key.startsWith(prefix)).sort((a,b) => (b[1]?.count || 0) - (a[1]?.count || 0) || (b[1]?.last || 0) - (a[1]?.last || 0)).slice(0,8).map(([key,meta]) => meta?.value || key); };
  const apply = value => { if (!active) return; const el = active; el.value = value; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); close(); el.focus(); };
  const show = el => {
    const group = groupFor(el), prefix = norm(el.value);
    if (!group || !prefix) return close();
    const found = getMatches(group,prefix).filter(v => norm(v) !== prefix);
    if (!found.length) return close();
    active = el; options = found; selected = -1; position(el);
    const b = ensureBox(); b.replaceChildren();
    found.forEach((value,index) => { const button=document.createElement('button'); button.type='button'; button.className='hasebni-suggest-option'; button.setAttribute('role','option'); button.textContent=value; button.addEventListener('pointerdown',e=>{e.preventDefault();apply(value);}); b.appendChild(button); });
    b.style.display='block';
  };
  const remember = el => {
    const group=groupFor(el); if(!group) return;
    const value=String(el.value||'').replace(/\s+/g,' ').trim();
    if(value.length<2 || value.length>70 || !/[\p{L}]/u.test(value) || /^[\d\s.,٠-٩]+$/.test(value)) return;
    const key=norm(value); if(!key || key.length<2) return;
    const data=read(); data[group]=data[group]||{};
    const old=data[group][key]||{count:0}; data[group][key]={value,count:Math.min(999,(old.count||0)+1),last:Date.now()};
    const sorted=Object.entries(data[group]).sort((a,b)=>(b[1]?.last||0)-(a[1]?.last||0)).slice(0,MAX_PER_GROUP);
    data[group]=Object.fromEntries(sorted); write(data);
  };
  document.addEventListener('input',e=>{ if(e.target===active || groupFor(e.target)) show(e.target); });
  document.addEventListener('focusin',e=>{ if(groupFor(e.target) && e.target.value) show(e.target); });
  document.addEventListener('focusout',e=>{ if(groupFor(e.target)) { remember(e.target); setTimeout(()=>{ if(!box?.matches(':hover')) close(); },140); } });
  document.addEventListener('keydown',e=>{
    if(!active || box?.style.display==='none') return;
    if(e.key==='Escape'){close();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();selected=(selected+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;[...box.children].forEach((x,i)=>x.setAttribute('aria-selected',String(i===selected)));box.children[selected]?.scrollIntoView({block:'nearest'});}
    if(e.key==='Enter' && selected>=0){e.preventDefault();apply(options[selected]);}
  });
  window.addEventListener('resize',close,{passive:true}); window.addEventListener('scroll',close,true);
})();
