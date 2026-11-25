/* Додає до полів «код блока» квадратик із текстурою та вибір блока з каталогу Майстерні.
   Вшивається збирачем у генератор лабіринтів і воксельний конструктор.
   Налаштування задає збирач перед цим скриптом:
     window.__VT = {sel: 'CSS-селектор полів', multi: ['id полів зі списком через кому']} */
(function(){
  let T = null;
  try{ T = parent!==window ? parent.VSTex : null; }catch(e){}
  if(!T) return;
  const CFG = window.__VT || {sel:'', multi:[]};

  const css = document.createElement('style');
  css.textContent =
    '.vt-row{display:flex;gap:8px;align-items:center;min-width:0;}' +
    '.vt-row > input{flex:1;min-width:0;}' +
    '.vt-sw{flex-shrink:0;width:32px;height:32px;padding:0 !important;border-radius:4px !important;cursor:pointer;' +
      'border:1px solid #4b3e30 !important;background:#3a3026 center/cover no-repeat !important;image-rendering:pixelated;' +
      'color:#8a7c64;font:600 13px/1 "Alegreya Sans",sans-serif;width:32px !important;}' +
    '.vt-sw:hover{border-color:#d4a657 !important;}' +
    '.vt-sw.has{color:transparent;}';
  document.head.appendChild(css);

  const all = new Set();
  const first = inp=> (inp.value.split(',')[0]||'').trim();
  function labelOf(inp){
    const l = (inp.id && document.querySelector('label[for="'+inp.id+'"]')) || inp.closest('.vt-row') && inp.closest('.vt-row').previousElementSibling;
    return l && l.textContent ? l.textContent.trim().replace(/\s+/g,' ') : 'Вибір блока';
  }
  function refresh(inp){
    const sw = inp._vtSw; if(!sw) return;
    const code = first(inp); inp._vtLast = inp.value;
    const info = code ? T.info(code) : null;
    sw.title = code ? (info ? info.n+' — змінити' : 'Цього коду немає в каталозі будівельних блоків — вибрати інший') : 'Вибрати блок';
    sw.textContent = info ? '' : '?';
    sw.classList.remove('has'); sw.style.backgroundImage = '';
    if(code) T.urlForCode(code).then(u=>{ if(u && inp._vtLast===inp.value){ sw.style.backgroundImage = 'url("'+u+'")'; sw.classList.add('has'); } });
  }
  function enhance(inp){
    if(inp._vtSw) return;
    const row = document.createElement('span'); row.className = 'vt-row';
    inp.parentNode.insertBefore(row, inp);
    const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'vt-sw';
    sw.setAttribute('aria-label', 'Вибрати блок із текстурою');
    row.appendChild(sw); row.appendChild(inp);
    inp._vtSw = sw; all.add(inp);
    const multi = CFG.multi.includes(inp.id);
    sw.addEventListener('click', async ()=>{
      const cur = multi ? (inp.value.split(',').pop()||'').trim() : inp.value.trim();
      const v = await T.pick({value:cur, title:labelOf(inp)});
      if(!v) return;
      if(multi){ const list = inp.value.split(',').map(s=>s.trim()).filter(Boolean); if(!list.includes(v)) list.push(v); inp.value = list.join(', '); }
      else inp.value = v;
      inp.dispatchEvent(new Event('input', {bubbles:true}));
      inp.dispatchEvent(new Event('change', {bubbles:true}));
      refresh(inp);
    });
    inp.addEventListener('input', ()=> refresh(inp));
    refresh(inp);
  }
  const scan = ()=> document.querySelectorAll(CFG.sel).forEach(enhance);
  scan();
  new MutationObserver(scan).observe(document.body, {childList:true, subtree:true});
  // значення можуть змінюватися з коду (готові стилі, пресети) без події input
  setInterval(()=>{ all.forEach(inp=>{ if(!inp.isConnected){ all.delete(inp); return; } if(inp._vtLast!==inp.value) refresh(inp); }); }, 600);
  T.onChange(()=> all.forEach(refresh));
})();
