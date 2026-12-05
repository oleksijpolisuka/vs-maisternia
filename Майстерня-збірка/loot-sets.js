/* Набори луту: кілька незалежних таблиць луту й вибір, яка скриня (тупик, зала, бос, фініш…)
   і на якому поверсі бере який набір. Спільний для генератора лабіринтів і архітектурних
   лабіринтів; збирач Майстерні вшиває цей файл в обидві вкладки.

   const LS = LootSets.create({mount, kinds:[{key,label,def}], storageKey, onChange});
   LS.setLevels(n); LS.roll(kind, level, rng, {bonus, byFloor}) → [{code, qty}]
   LS.export() / LS.import(obj) — для пресетів і коду «поділитися». */
(function(){
  const CLOTHES = /*__CLOTHES__*/[];
  const TIERS = {'game:ingot-copper':1,'game:ingot-brass':1,'game:ingot-tinbronze':1,'game:ingot-bismuthbronze':1,'game:ingot-blackbronze':1,
    'game:ingot-iron':2,'game:ingot-silver':2,'game:ingot-steel':3,'game:ingot-gold':3,'game:ingot-platinum':3};
  const CATS = [
    {key:'resource', label:'Ресурси', weight:14, codes:'game:flint, game:resin, game:firewood, game:beeswax, game:honeycomb'},
    {key:'wood', label:'Дерево (колоди)', weight:8, codes:'game:log-placed-oak-ud, game:log-placed-birch-ud, game:log-placed-maple-ud, game:log-placed-pine-ud, game:log-placed-acacia-ud, game:log-placed-walnut-ud'},
    {key:'stone', label:'Камінь і подібне', weight:10, codes:'game:stone-granite, game:stone-andesite, game:stone-basalt, game:stone-peridotite, game:stone-chert, game:charcoal, game:clay-blue, game:clay-fire'},
    {key:'ingot', label:'Злитки', weight:12, codes:'game:ingot-copper, game:ingot-brass, game:ingot-tinbronze, game:ingot-bismuthbronze, game:ingot-blackbronze, game:ingot-iron, game:ingot-silver, game:ingot-steel, game:ingot-gold, game:ingot-platinum'},
    {key:'gear', label:'Шестерні', weight:12, codes:'game:gear-rusty, game:gear-temporal'},
    {key:'jonas', label:'Деталі Джонаса (рідкісні)', weight:2, codes:'game:jonasparts-cylinder01, game:jonasparts-cylinder02, game:jonasparts-tank01, game:jonasparts-tank02, game:jonasparts-valve01, game:jonasparts-connector01, game:jonasparts-oscillator01'},
    {key:'painting', label:'Картини', weight:12, codes:'game:painting-elk-north, game:painting-cow-north, game:painting-bogfort-north, game:painting-castleruin-north'},
    // увесь одяг гри 1.22 (список збирач бере з мовного файлу гри)
    {key:'clothes', label:'Одяг (усі '+CLOTHES.length+' видів)', weight:6, codes:CLOTHES.join(', ')},
    {key:'nugget', label:'Металеві самородки', weight:12, off:true, codes:'game:nugget-nativecopper, game:nugget-nativesilver, game:nugget-nativegold, game:nugget-cassiterite, game:nugget-malachite, game:nugget-limonite, game:nugget-hematite, game:nugget-magnetite, game:nugget-galena, game:nugget-sphalerite, game:nugget-bismuthinite, game:nugget-pentlandite, game:nugget-chromite, game:nugget-ilmenite, game:nugget-wolframite, game:nugget-rhodochrosite, game:nugget-uranium'},
  ];
  const RICH = {resource:6, wood:4, stone:4, ingot:26, gear:20, jonas:6, painting:12, clothes:8, nugget:12};
  // готові набори: лише перелічені категорії увімкнені, з такими вагами
  const PRESETS = [
    {id:'p-clothes', name:'Одяг і шестерні', tier:3, cats:{clothes:14, gear:10}},
    {id:'p-metals',  name:'Метали і шестерні', tier:3, cats:{ingot:14, gear:10}},
    {id:'p-nuggets', name:'Самородки і шестерні', tier:3, cats:{nugget:14, gear:10}},
    {id:'p-jonas',   name:'Деталі Джонаса і шестерні', tier:3, cats:{jonas:10, gear:10}},
  ];
  const norm = c=>{ c = String(c||'').trim(); return c && c.indexOf(':')<0 ? 'game:'+c : c; };
  const uid = ()=> 's'+Math.random().toString(36).slice(2,8);
  const esc = s=> String(s).replace(/[&<>"]/g, c=> ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  const MAX_SLOTS = 5;                         // за замовчуванням лут займає не більше 5 комірок скрині
  function defaultSets(){
    const mk = (id, name, tier, amount, w)=> ({id, name, tier, amount, slots:MAX_SLOTS, cats: CATS.map(c=>({key:c.key, label:c.label, on:!c.off, weight: w ? w[c.key] : c.weight, codes:c.codes}))});
    return [mk('common','Звичайний',1,100,null), mk('rich','Цінний',3,150,RICH)].concat(PRESETS.map(presetSet));
  }
  function presetSet(p){
    return {id:p.id, name:p.name, tier:p.tier, amount:100, slots:MAX_SLOTS,
      cats: CATS.map(c=>({key:c.key, label:c.label, on: c.key in p.cats, weight: c.key in p.cats ? p.cats[c.key] : c.weight, codes:c.codes}))};
  }
  // штучні предмети: картини й одяг — по одному в комірці
  const SINGLE = /^game:(painting-|clothes-)/;

  // ---------- лут ----------
  function pickCode(pool, rng, maxTier){
    const ws = [];
    for(const code of pool){ const t = TIERS[code]; if(t===undefined) ws.push([code,1]); else if(t<=maxTier) ws.push([code, t===2?3 : t===3?2 : 1]); }
    if(!ws.length) return pool[Math.floor(rng()*pool.length)];
    let r = rng()*ws.reduce((s,w)=> s+w[1], 0);
    for(const [c,w] of ws){ if(r<w) return c; r -= w; }
    return ws[ws.length-1][0];
  }
  function pickCat(types, rng){
    const tot = types.reduce((s,t)=> s+Math.max(0,t.weight), 0);
    if(tot<=0) return types[Math.floor(rng()*types.length)];
    let r = rng()*tot; for(const t of types){ const w = Math.max(0,t.weight); if(r<w) return t; r -= w; }
    return types[types.length-1];
  }
  function rollItems(types, rng, count, pct, tier, maxSlots){
    const items = [], per = new Map(), cap = Math.max(1, Math.min(16, maxSlots||MAX_SLOTS));
    for(let k=0;k<count*3 && items.length<count;k++){
      if(items.length>=cap) break;                                  // не більше cap комірок (у скрині їх 16)
      const t = pickCat(types, rng); if(!t || !t.codes.length) continue;
      const code = pickCode(t.codes, rng, tier); if(!code) continue;
      const cur = per.get(code)||0, jonas = /^game:jonasparts-/.test(code);
      if(jonas && (cur>=1 || items.some(it=> /^game:jonasparts-/.test(it.code)))) continue;
      if(code==='game:gear-temporal' && cur>=1) continue;
      if(code==='game:gear-rusty' && cur>=4) continue;
      let qty;
      if(code==='game:gear-temporal' || jonas){ qty = 1; per.set(code, cur+1); }
      else if(SINGLE.test(code)) qty = 1;
      else if(code==='game:gear-rusty'){ qty = 5; per.set(code, cur+1); }
      else if(/^game:log-/.test(code)) qty = 2+Math.floor(rng()*3);
      else if(/^game:ingot-/.test(code)) qty = 1+Math.floor(rng()*4);
      else qty = Math.max(1, Math.round((1+Math.floor(rng()*10))*pct));
      items.push({code, qty});
    }
    return items;
  }

  // ---------- стилі редактора ----------
  const CSS = `
.ls-sets{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}
.ls-sets button,.ls-tiers button{font:500 13.5px/1.2 inherit;font-family:inherit;width:auto;padding:7px 11px;border-radius:4px;cursor:pointer;
  background:var(--well,#17120d);color:var(--ink-dim,#b8a98d);border:1px solid var(--seam,#4b3e30);}
.ls-sets button[aria-pressed="true"],.ls-tiers button[aria-pressed="true"]{background:rgba(212,166,87,.14);border-color:var(--brass,#d4a657);color:var(--ink,#f0e5cc);}
.ls-sets .ls-add{border-style:dashed;}
.ls-use{font-size:13px;color:var(--ink-dim,#c8b896);margin:-4px 0 12px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.ls-use.ls-warn{color:#e0a070;}
.ls-use button{font:inherit;font-size:13px;color:var(--ink,#f0e5cc);background:transparent;border:1px solid var(--brass,#d4a657);border-radius:4px;padding:3px 8px;cursor:pointer;}
.ls-tpl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px;}
.ls-tpl button{width:auto;font-size:13px;padding:6px 9px;border-radius:4px;border:1px dashed var(--seam,#4b3e30);background:transparent;color:var(--ink-dim,#b8a98d);cursor:pointer;}
.ls-tpl button:hover{color:var(--ink,#f0e5cc);border-color:var(--brass,#d4a657);}
.ls-row{display:flex;gap:8px;align-items:center;margin-bottom:10px;}
.ls-row input[type=text]{flex:1;min-width:0;}
.ls-row button{width:auto;flex-shrink:0;padding:7px 10px;}
.ls-lbl{display:block;font-size:14px;color:var(--ink-dim,#b8a98d);margin:4px 0 5px;}
.ls-lbl b{color:var(--ink,#f0e5cc);font-variant-numeric:tabular-nums;}
.ls-tiers{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;}
.ls-tiers button{width:100%;}
.ls-cat{margin-bottom:9px;}
.ls-cat .ls-h{display:flex;align-items:center;gap:8px;}
.ls-cat label{display:flex;align-items:center;gap:8px;flex:1;min-width:0;font-size:14px;cursor:pointer;color:var(--ink,#f0e5cc);}
.ls-cat input[type=checkbox]{accent-color:var(--brass,#d4a657);width:16px;height:16px;margin:0;}
.ls-cat input[type=number]{width:62px;flex-shrink:0;padding:5px 6px;}
.ls-cat input[type=text]{margin-top:5px;font-family:'JetBrains Mono',Consolas,monospace;font-size:12px;}
.ls-assign{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:4px;}
.ls-assign th{font-weight:500;color:var(--ink-dim,#b8a98d);text-align:left;padding:4px 4px;}
.ls-assign td{padding:3px 4px;}
.ls-assign td:first-child{color:var(--ink,#f0e5cc);white-space:nowrap;}
.ls-assign select{width:100%;min-width:90px;padding:5px 6px;font-size:13px;}
.ls-wrap{overflow-x:auto;}
.ls-sub{font-family:'Alegreya',Georgia,serif;font-size:16px;font-weight:700;margin:18px 0 8px;padding-top:14px;border-top:1px solid var(--seam-soft,#3a3026);color:var(--ink,#f0e5cc);}
.ls-sub:first-child{margin-top:0;padding-top:0;border-top:0;}
.ls-hint{font-size:13px;color:var(--ink-faint,#8a7c64);margin:4px 0 10px;}
.ls-chk{display:flex;gap:10px;align-items:flex-start;font-size:14px;margin:2px 0 8px;color:var(--ink,#f0e5cc);}
.ls-chk input{accent-color:var(--brass,#d4a657);width:16px;height:16px;margin:2px 0 0;}
`;

  function create(opt){
    if(!document.getElementById('ls-css')){ const st = document.createElement('style'); st.id = 'ls-css'; st.textContent = CSS; document.head.appendChild(st); }
    const kinds = opt.kinds;
    let levels = 1, cur = null;
    let state = load() || fresh();
    function fresh(){
      const sets = defaultSets(), map = {};
      kinds.forEach(k=> map[k.key] = [k.def || 'common']);
      return {sets, perFloor:false, map, presets:true, active:'common'};
    }
    function sane(s){
      if(!s || !Array.isArray(s.sets) || !s.sets.length || typeof s.map!=='object') return null;
      s.sets = s.sets.filter(x=> x && x.id && Array.isArray(x.cats)).map(x=>({id:String(x.id), name:String(x.name||'Набір').slice(0,40),
        tier: Math.max(1,Math.min(3,+x.tier||1)), amount: Math.max(25,Math.min(400,+x.amount||100)),
        slots: Math.max(1,Math.min(16,+x.slots||MAX_SLOTS)),
        cats: x.cats.map(c=>({key:String(c.key||uid()), label:String(c.label||'Категорія').slice(0,60), on:c.on!==false, weight:Math.max(0,+c.weight||0), codes:String(c.codes||'')}))}));
      if(!s.sets.length) return null;
      // нові категорії (одяг, самородки) додаються й у вже збережені набори; список одягу — завжди свіжий
      for(const set of s.sets){
        for(const c of CATS){
          const have = set.cats.find(x=> x.key===c.key);
          if(!have) set.cats.push({key:c.key, label:c.label, on:!c.off, weight:c.weight, codes:c.codes});
          else if(c.key==='clothes'){ have.codes = c.codes; have.label = c.label; }
        }
      }
      // готові набори з'являються один раз і далі редагуються/видаляються як звичайні
      if(!s.presets) for(const p of PRESETS) if(!s.sets.some(x=> x.id===p.id)) s.sets.push(presetSet(p));
      const ids = new Set(s.sets.map(x=>x.id));
      const map = {};
      kinds.forEach(k=>{ const a = Array.isArray(s.map[k.key]) ? s.map[k.key].map(String) : []; map[k.key] = a.length ? a.map(id=> ids.has(id) ? id : s.sets[0].id) : [ids.has(k.def) ? k.def : s.sets[0].id]; });
      // активний набір: збережений, інакше той, що раніше брали тупики
      const active = ids.has(String(s.active)) ? String(s.active) : (map[kinds[0].key] && map[kinds[0].key][0]) || s.sets[0].id;
      return {sets:s.sets, perFloor:false, map, presets:true, active};
    }
    function load(){ try{ const raw = opt.storageKey && localStorage.getItem(opt.storageKey); return raw ? sane(JSON.parse(raw)) : null; }catch(e){ return null; } }
    function save(){ try{ if(opt.storageKey) localStorage.setItem(opt.storageKey, JSON.stringify(state)); }catch(e){} }
    function changed(rerender){ save(); if(rerender) render(); if(opt.onChange) opt.onChange(); }
    const setById = id=> state.sets.find(s=> s.id===id) || state.sets[0];

    // усі скрині беруть один і той самий набір — активний
    function tableFor(){ return setById(state.active); }

    // ---------- інтерфейс ----------
    const root = opt.mount; root.innerHTML = '';
    // лут однаковий для всіх скринь — перемикач «лут кращає з поверхами» більше не діє, ховаємо його
    try{ const lb = document.getElementById('lootByFloor'); if(lb){ lb.checked = false; (lb.closest('.chk') || lb.parentNode).hidden = true; } }catch(e){}
    function render(){
      if(!cur || !state.sets.some(s=> s.id===cur)) cur = state.sets[0].id;
      const set = setById(cur);
      const h = [];
      h.push('<div class="ls-sub">Набори луту</div>');
      h.push('<div class="ls-sets" role="group" aria-label="Набори луту">'+state.sets.map(s=>'<button type="button" data-set="'+s.id+'" aria-pressed="'+(s.id===cur)+'">'+esc(s.name)+'</button>').join('')+'<button type="button" class="ls-add" data-act="add" title="Новий набір — копія вибраного">+ Новий</button></div>');
      h.push('<div class="ls-row"><input type="text" data-f="name" value="'+esc(set.name)+'" aria-label="Назва набору" maxlength="40"><button type="button" data-act="del" '+(state.sets.length<2?'disabled':'')+'>Видалити</button></div>');
      // усі скрині беруть один набір — показуємо, чи це він
      const act = set.id===state.active;
      h.push('<div class="ls-use'+(act?'':' ls-warn')+'">'+(act ? '✓ Цей набір кладеться в усі скрині.' : 'Зараз у скрині кладеться набір «'+esc(setById(state.active).name)+'».')
        +(act ? '' : ' <button type="button" data-act="all">Класти цей у всі скрині</button>')+'</div>');
      h.push('<span class="ls-lbl">Рівень луту</span><div class="ls-tiers">'+[[1,'1: бронза','У злитках лише бронза'],[2,'2: + залізо','Бронза й залізо'],[3,'3: + сталь','Бронза, залізо й сталь']].map(([t,l,ti])=>'<button type="button" data-tier="'+t+'" aria-pressed="'+(set.tier===t)+'" title="'+ti+'">'+l+'</button>').join('')+'</div>');
      h.push('<div class="ls-tpl"><span class="ls-lbl" style="margin:0">Новий набір із шаблону:</span>'+PRESETS.map(p=>'<button type="button" data-preset="'+p.id+'">'+esc(p.name)+'</button>').join('')+'</div>');
      h.push('<label class="ls-lbl">Кількість луту <b data-v="amount">'+set.amount+'</b>%<input type="range" data-f="amount" min="25" max="400" value="'+set.amount+'" style="width:100%;display:block;margin-top:4px"></label>');
      h.push('<label class="ls-lbl">Не більше <b data-v="slots">'+set.slots+'</b> комірок у скрині<input type="range" data-f="slots" min="1" max="16" value="'+set.slots+'" style="width:100%;display:block;margin-top:4px"></label>');
      h.push('<div class="ls-hint">Категорії: число праворуч — відносна вага, сумувати до 100 не обов\'язково.</div>');
      set.cats.forEach((c,i)=> h.push('<div class="ls-cat"><div class="ls-h"><label><input type="checkbox" data-c="on" data-i="'+i+'"'+(c.on?' checked':'')+'><span>'+esc(c.label)+'</span></label><input type="number" data-c="weight" data-i="'+i+'" min="0" max="100" value="'+c.weight+'" aria-label="Вага: '+esc(c.label)+'"></div><input type="text" data-c="codes" data-i="'+i+'" value="'+esc(c.codes)+'" spellcheck="false" aria-label="Коди предметів: '+esc(c.label)+'"></div>'));
      root.innerHTML = h.join('');
    }
    root.addEventListener('click', e=>{
      const b = e.target.closest('button'); if(!b || !root.contains(b)) return;
      if(b.dataset.set){ cur = b.dataset.set; render(); return; }
      const set = setById(cur);
      if(b.dataset.tier){ set.tier = +b.dataset.tier; changed(true); return; }
      if(b.dataset.preset){
        const p = PRESETS.find(x=> x.id===b.dataset.preset); if(!p) return;
        const ns = presetSet(p); ns.id = uid();
        let n = 1, name = p.name; while(state.sets.some(s=> s.name===name)){ n++; name = p.name+' '+n; }
        ns.name = name; state.sets.push(ns); cur = ns.id;
        state.active = ns.id;                                         // шаблон одразу йде в усі скрині
        changed(true); return;
      }
      if(b.dataset.act==='all'){ state.active = set.id; changed(true); return; }
      if(b.dataset.act==='add'){
        const copy = JSON.parse(JSON.stringify(set)); copy.id = uid();
        let n = 2; while(state.sets.some(s=> s.name===set.name+' '+n)) n++;
        copy.name = set.name+' '+n; state.sets.push(copy); cur = copy.id; changed(true);
        const inp = root.querySelector('[data-f="name"]'); if(inp){ inp.focus(); inp.select(); }
        return;
      }
      if(b.dataset.act==='del' && state.sets.length>1){
        if(!confirm('Видалити набір «'+set.name+'»? Скрині, що його брали, перейдуть на інший набір.')) return;
        state.sets = state.sets.filter(s=> s.id!==set.id);
        for(const k in state.map) state.map[k] = state.map[k].map(id=> id===set.id ? state.sets[0].id : id);
        if(state.active===set.id) state.active = state.sets[0].id;
        cur = state.sets[0].id; changed(true);
      }
    });
    root.addEventListener('input', e=>{
      const el = e.target, set = setById(cur);
      if(el.dataset.f==='name'){ set.name = el.value.slice(0,40) || 'Набір';
        const chip = root.querySelector('[data-set="'+set.id+'"]'); if(chip) chip.textContent = set.name;
        root.querySelectorAll('option[value="'+set.id+'"]').forEach(o=> o.textContent = set.name); save(); return; }
      if(el.dataset.f==='amount'){ set.amount = +el.value; root.querySelector('[data-v="amount"]').textContent = set.amount; changed(false); return; }
      if(el.dataset.f==='slots'){ set.slots = +el.value; root.querySelector('[data-v="slots"]').textContent = set.slots; changed(false); return; }
      if(el.dataset.c){ const c = set.cats[+el.dataset.i]; if(!c) return;
        if(el.dataset.c==='on') c.on = el.checked; else if(el.dataset.c==='weight') c.weight = Math.max(0, +el.value||0); else c.codes = el.value;
        changed(false); return; }
    });
    root.addEventListener('change', e=>{
      const el = e.target;
      if(el.dataset.act==='perfloor'){
        state.perFloor = el.checked;
        if(state.perFloor) for(const k in state.map){ const a = state.map[k]; while(a.length<levels) a.push(a[a.length-1]); }
        changed(true); return;
      }
      if(el.dataset.kind){ const a = state.map[el.dataset.kind], l = +el.dataset.l;
        while(a.length<=l) a.push(a[a.length-1]); a[l] = el.value; if(!state.perFloor) state.map[el.dataset.kind] = [el.value]; changed(false); }
    });
    render();

    return {
      setLevels(n){ n = Math.max(1, n|0); if(n===levels) return; levels = n;
        if(state.perFloor) for(const k in state.map){ const a = state.map[k]; while(a.length<levels) a.push(a[a.length-1]); }
        render(); },
      roll(kind, level, rng, o){
        o = o||{};
        const set = tableFor(kind, level||0);
        const types = set.cats.filter(c=> c.on).map(c=>({weight:c.weight, codes:c.codes.split(',').map(norm).filter(Boolean)})).filter(t=> t.codes.length);
        if(!types.length) return [];
        const pct = Math.max(10, set.amount)/100;
        // однаково для всіх скринь: без бонусу на фініші й без поділу за поверхами;
        // виняток — скарб у залі (o.rich): той самий набір, але вдвічі щедріше й найвищого рівня
        const rich = !!o.rich, k = rich ? 2 : 1;
        const tier = rich ? 3 : set.tier;
        const count = Math.max(1, Math.round((8+Math.floor(rng()*8))*pct*k));
        return rollItems(types, rng, count, pct*k, tier, set.slots);
      },
      slotsFor(kind, level){ return tableFor(kind, level||0).slots; },   // межа комірок набору для цієї скрині
      hasLoot(kind, level){ const s = tableFor(kind, level||0); return s.cats.some(c=> c.on && c.codes.trim()); },
      export(){ return JSON.parse(JSON.stringify(state)); },
      import(obj){ const s = sane(JSON.parse(JSON.stringify(obj||{}))); if(s){ state = s; save(); render(); } },
      reset(){ state = fresh(); save(); render(); },
    };
  }
  window.LootSets = {create, CATS};
})();
