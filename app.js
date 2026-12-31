"use strict";
/* HOST: "web" (GitHub Pages / locale) oppure "artifact" (pagina claude.ai: niente microfono né iframe YouTube, progressi sincronizzati online). */
const HOST = window.SHADOW_HOST || "web";
const HAS_MIC = HOST!=="artifact" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const PAGES_URL = "https://giovacchinorosati.github.io/inglese-shadowing/";
/* Perché il voto della voce non c'è, detto chiaramente dove si fa lo shadowing. */
function micNote(){
  if(HOST==="artifact") return `<div class="note"><b>Voto della voce non disponibile qui.</b> Dentro claude.ai la pagina non può usare il microfono. Per lo shadowing con il voto apri <a target="_blank" rel="noopener" href="${PAGES_URL}">la versione sul telefono</a> in Safari.</div>`;
  if(!HAS_MIC) return `<div class="note"><b>Questo browser non dà accesso al microfono.</b> Apri <a target="_blank" rel="noopener" href="${PAGES_URL}">${PAGES_URL.replace("https://","")}</a> direttamente in Safari o Chrome, non dentro un'altra app.</div>`;
  if(!S.settings.judge) return `<div class="note">Il voto della voce è spento: attivalo in <a href="#" data-act="go" data-to="settings">Impostazioni</a>.</div>`;
  return `<p class="small muted" style="margin:8px 0 0">La verifica della pronuncia è dentro lo shadowing: ogni giro ha il suo voto. Al primo uso il telefono chiede il permesso del microfono: tocca «Consenti».</p>`;
}
const HAS_YT = false; // niente YouTube: pubblicità e minuti non sincronizzabili. Audio originale solo da TED (file ufficiali).
/* ---------------- Stato e persistenza ---------------- */
const LS_KEY = "shadowing-en-v1";
const DEFAULTS = { conv:[], cards:{}, wcards:{}, scards:{}, wmiss:{}, yt:[], days:{}, dict:{}, comp:{}, miss:{}, ev:{}, full:{}, prog:{}, voice:{}, vhist:{},
  settings:{ voice:"", neural:true, original:true, judge:true, rate:0.9, reps:3, gap:1.3, blindLast:true, unlockAll:false, remindTime:"19:00" } };
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function load(){
  try{
    const raw = localStorage.getItem(LS_KEY);
    if(raw){ const s = JSON.parse(raw);
      return { ...clone(DEFAULTS), ...s, settings:{ ...DEFAULTS.settings, ...(s.settings||{}) } }; }
  }catch(e){}
  return clone(DEFAULTS);
}
let S = load();
/* Safari cancella i dati di un sito dopo 7 giorni senza visite: chiediamo l'archiviazione persistente (iOS 17+), così i progressi restano. */
/* Aggiornamento automatico: l'icona Home di iPhone tiene in memoria la pagina vecchia. A ogni apertura si legge
   version.txt (senza cache); se è uscita una versione nuova, la pagina si ricarica con un indirizzo nuovo. */
async function checkUpdate(){ if(HOST!=="web" || !window.APP_VERSION) return;
  try{ const r=await fetch("version.txt?t="+Date.now(), { cache:"no-store" }); if(!r.ok) return; const v=(await r.text()).trim();
    if(/^\d{12}$/.test(v) && v>window.APP_VERSION && sessionStorage.getItem("upd")!==v){ sessionStorage.setItem("upd", v);
      if(typeof inSession==="function" && inSession()) return; location.replace(location.pathname+"?v="+v+location.hash); } }catch(e){} }
setTimeout(checkUpdate, 400);
document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") checkUpdate(); });
try{ navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(()=>{}); }catch(e){}
function save(){
  S.updated=Date.now();
  try{ localStorage.setItem(LS_KEY, JSON.stringify(S)); }catch(e){ if(!SYNC.doc) toast("Salvataggio non riuscito: esporta un backup."); }
  pushRemote();
}
/* Sincronizzazione su claude.ai: un documento privato per persona (data/users/<id>/progress). */
const SYNC={ doc:null, busy:false, again:false, timer:null, status:HOST==="artifact"?"Connessione…":"" };
function syncLabel(t){ SYNC.status=t; const e=document.getElementById("sync"); if(e) e.textContent=t; }
/* Sincronizzazione nella versione GitHub: un file progress.json in un repository PRIVATO dell'utente,
   scritto con un token "fine-grained" limitato a quel repository (Contents: read/write).
   Il token resta solo in questo browser (localStorage), non entra mai nei progressi né nel codice. */
const GH={ sha:null, file:"progress.json" };
const lsGet=k=>{ try{ return localStorage.getItem(k)||""; }catch(e){ return ""; } };
const lsSet=(k,v)=>{ try{ v?localStorage.setItem(k,v):localStorage.removeItem(k); }catch(e){} };
const ghToken=()=>lsGet("gh-token"), ghRepo=()=>lsGet("gh-repo");
const b64e=str=>{ const b=new TextEncoder().encode(str); let s=""; for(let i=0;i<b.length;i+=0x8000) s+=String.fromCharCode.apply(null,b.subarray(i,i+0x8000)); return btoa(s); };
const b64d=str=>new TextDecoder().decode(Uint8Array.from(atob(str.replace(/\s/g,"")),c=>c.charCodeAt(0)));
function ghFetch(method, body){
  return fetch(`https://api.github.com/repos/${ghRepo()}/contents/${GH.file}`, { method, cache:"no-store",
    headers:{ Authorization:`Bearer ${ghToken()}`, Accept:"application/vnd.github+json", "X-GitHub-Api-Version":"2022-11-28" },
    body: body?JSON.stringify(body):undefined });
}
async function ghRead(){
  const r=await ghFetch("GET"); if(r.status===404){ GH.sha=null; return null; }
  if(!r.ok) throw new Error("HTTP "+r.status);
  const j=await r.json(); GH.sha=j.sha; return JSON.parse(b64d(j.content));
}
async function ghWrite(){
  const body=()=>({ message:"Progressi "+new Date().toISOString().slice(0,16).replace("T"," "), content:b64e(JSON.stringify({ updated:S.updated, coach:coachSummary(), state:S })), ...(GH.sha?{ sha:GH.sha }:{}) });
  let r=await ghFetch("PUT", body());
  if(r.status===409 || r.status===422){ const g=await ghFetch("GET"); GH.sha = g.ok ? (await g.json()).sha : null; r=await ghFetch("PUT", body()); }
  if(!r.ok) throw new Error("HTTP "+r.status);
  GH.sha=(await r.json()).content.sha;
}
function pushRemote(){
  if(!SYNC.doc && !SYNC.gh) return;
  clearTimeout(SYNC.timer);
  SYNC.timer=setTimeout(async()=>{
    if(SYNC.busy){ SYNC.again=true; return; }
    SYNC.busy=true; syncLabel("Salvataggio…");
    if(SYNC.gh){
      try{ await ghWrite(); syncLabel("Sincronizzato"); }catch(e){ syncLabel("Sincronizzazione non riuscita"); }
      SYNC.busy=false; if(SYNC.again){ SYNC.again=false; pushRemote(); } return;
    }
    try{ await SYNC.doc.set({ state:JSON.stringify(S), updated:S.updated });
      if(SYNC.coach){ try{ await SYNC.coach.set(coachSummary()); }catch(e){} }
      syncLabel("Sincronizzato"); }
    catch(e){ syncLabel(e && e.code==="invalid_argument" ? "Solo su questo dispositivo" : "Sincronizzazione non riuscita"); if(e && e.code==="invalid_argument") SYNC.doc=null; }
    SYNC.busy=false; if(SYNC.again){ SYNC.again=false; pushRemote(); }
  }, SYNC.gh ? 15000 : 1200); // su GitHub ogni salvataggio è un commit: si raggruppano 15 secondi di attività
}
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden" && SYNC.gh && SYNC.timer){ clearTimeout(SYNC.timer); SYNC.timer=null; ghWrite().catch(()=>{}); } });
function adopt(r){ S={ ...clone(DEFAULTS), ...r, settings:{ ...DEFAULTS.settings, ...(r.settings||{}) } }; try{ localStorage.setItem(LS_KEY, JSON.stringify(S)); }catch(e){} }
/* Unione di due stati (telefono e copia remota): nessun progresso si perde quando si collega un secondo dispositivo. */
function mergeState(a,b){
  a=a||{}; b=b||{}; const o={ ...clone(DEFAULTS), ...a, settings:{ ...DEFAULTS.settings, ...(a.settings||{}) } };
  const maxMap=(x,y)=>{ const r={...(x||{})}; for(const [k,v] of Object.entries(y||{})) r[k]=Math.max(r[k]||0, v||0); return r; };
  const newer=(x,y,f)=>{ const r={...(x||{})}; for(const [k,v] of Object.entries(y||{})){ if(!(k in r) || (f(v)>f(r[k]))) r[k]=v; } return r; };
  o.days=maxMap(a.days,b.days); o.miss=maxMap(a.miss,b.miss);
  o.cards=newer(a.cards,b.cards,c=>(c&&(c.last||c.learned))||0);
  o.wcards=newer(a.wcards,b.wcards,c=>(c&&(c.last||c.learned))||0);
  o.scards=newer(a.scards,b.scards,c=>(c&&(c.last||c.learned))||0); o.wmiss=newer(a.wmiss,b.wmiss,m=>(m&&m.at)||0);
  o.dict=newer(a.dict,b.dict,d=>(d&&d.n)||0); o.voice=newer(a.voice,b.voice,v=>(v&&v.n)||0);
  o.comp={...(b.comp||{}),...(a.comp||{})};
  o.ev=newer(a.ev,b.ev,e=>Object.values(e||{}).reduce((s,x)=>s+(typeof x==="number"?x:0),0));
  o.vhist=newer(a.vhist,b.vhist,h=>(h&&h.n)||0);
  { const seen=new Set(), cv=[]; for(const h of [...(a.conv||[]),...(b.conv||[])]) if(h && !seen.has(h.at)){ seen.add(h.at); cv.push(h); } o.conv=cv.sort((x,y)=>x.at-y.at).slice(-400); }
  o.prog=newer(a.prog,b.prog,p=>(p&&p.b)||0);
  o.full={}; for(const uid of new Set([...Object.keys(a.full||{}),...Object.keys(b.full||{})])){ const fa=(a.full||{})[uid]||{}, fb=(b.full||{})[uid]||{};
    o.full[uid]=newer(fa,fb,x=>x&&typeof x==="object"?Object.keys(x).length:(x?1:0)); }
  o.yt=(a.yt&&a.yt.length?a.yt:b.yt)||[];
  o.updated=Math.max(a.updated||0,b.updated||0);
  return o;
}
async function initSync(){
  if(HOST!=="artifact"){
    if(!ghToken() || !ghRepo()){ syncLabel("Solo su questo dispositivo"); return; }
    syncLabel("Connessione…");
    try{
      const d=await ghRead(); SYNC.gh=true;
      if(d && d.state){ adopt(mergeState(S, d.state)); if(!inSession()) render(); pushRemote(); syncLabel("Sincronizzato"); return; }
      if(S.updated) pushRemote(); else syncLabel("Sincronizzato");
    }catch(e){ SYNC.gh=false; syncLabel("GitHub non raggiungibile: controlla il token"); }
    return;
  }
  for(let i=0;i<30 && !(window.claude && window.claude.use);i++) await sleep(100);
  if(!(window.claude && window.claude.use)){ syncLabel("Solo su questo dispositivo"); return; }
  try{
    const [db,user]=await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    const uid = user ? await user.id() : null;
    if(!db || !uid){ syncLabel("Solo su questo dispositivo"); return; }
    const doc=db.doc("data/users/"+uid+"/progress");
    SYNC.coach=db.doc("coach/summary");
    const snap=await doc.get();
    SYNC.doc=doc;
    if(snap.exists){
      const d=snap.data();
      if((d.updated||0) > (S.updated||0)){
        adopt(JSON.parse(d.state));
        syncLabel("Sincronizzato"); if(!inSession()) render(); return;
      }
    }
    if(S.updated) pushRemote(); else syncLabel("Sincronizzato");
  }catch(e){ syncLabel("Solo su questo dispositivo"); }
}

/* ---------------- Utilità ---------------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove("show"),2600); }
function dayStart(t=Date.now()){ const d=new Date(t); d.setHours(0,0,0,0); return d.getTime(); }
function addDays(n){ const d=new Date(dayStart()); d.setDate(d.getDate()+n); return d.getTime(); }
function dayKey(t=Date.now()){ const d=new Date(t); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function fmtDays(n){ return n<=1 ? "1 g" : n<30 ? `${n} g` : n<365 ? `${Math.round(n/30)} mesi` : "1 anno"; }
function mmss(sec){ sec=Math.max(0,Math.round(sec*10)/10); const m=Math.floor(sec/60), s=(sec%60).toFixed(1).replace(/\.0$/,""); return `${m}:${String(s).padStart(2,"0")}`; }
function clock(sec){ sec=Math.max(0,Math.floor(sec)); return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,"0")}`; }
function parseTime(v){ v=String(v||"").trim(); if(!v) return NaN; if(v.includes(":")){ const [m,s]=v.split(":"); return (+m)*60+(+s); } return +v; }

/* ---------------- Contenuti ---------------- */
const SENT = {};
UNITS.forEach(u => u.s.forEach((x,i) => { const id=`${u.id}-${i+1}`;
  SENT[id]={ id, unit:u, en:x[0], it:x[1], note:x[2]||"", type:"tts" };
  if(u.track==="tech" || u.track==="ted" || u.track==="prog"){ const e=x[3]||{}; Object.assign(SENT[id], { tech:true, x:e, videoId:u.src.yt,
    start: e.t!=null && !u.src.approx ? e.t : null,
    end: e.t!=null ? (e.tEnd || e.t + Math.ceil(x[0].split(/\s+/).length/2.6) + 2) : null }); }
}));
function item(id){
  if(SENT[id]) return SENT[id];
  const y = S.yt.find(y => y.id===id);
  return y ? { ...y, type:"yt", unit:UNITS.find(u=>u.id===y.unitId) } : null;
}
const unitIds = u => u.s.map((_,i)=>`${u.id}-${i+1}`);
const unitLearned = u => unitIds(u).filter(id=>S.cards[id]).length;
const unitDone = u => u.full ? progOf(u).b>=u.full.length : unitLearned(u)===u.s.length;
const unitIdx = id => UNITS.findIndex(u=>u.id===id);
const trackOf = u => u.track || "grammar";
function prevSame(i){ for(let j=i-1;j>=0;j--) if(trackOf(UNITS[j])===trackOf(UNITS[i])) return UNITS[j]; return null; }
const unitUnlocked = i => { if(S.settings.unlockAll || (UNITS[i]&&UNITS[i].full)) return true; const p=prevSame(i); return !p || unitDone(p); };
const nextUnit = (tr="grammar") => UNITS.find((u,i)=>trackOf(u)===tr && unitUnlocked(i) && !unitDone(u));

/* ---------------- Ripetizione dilazionata (SM-2 semplificato) ----------------
   Dopo lo shadowing iniziale: ripasso a 1 g, poi ~3, ~8, ~20, ~50 giorni se ricordi bene. */
function newCard(){ return { ef:2.5, interval:1, reps:1, lapses:0, due:addDays(1), learned:Date.now() }; }
function schedule(card, g){ // g: 1 di nuovo, 2 difficile, 3 bene, 4 facile
  const q=[0,1,3,4,5][g];
  let { ef=2.5, interval=1, reps=0, lapses=0 } = card;
  if(q<3){ reps=0; interval=1; lapses++; }
  else{
    if(reps===0) interval = q===5?3:1;
    else if(reps===1) interval = q===5?6 : q===3?2 : 3;
    else interval = q===5 ? Math.round(interval*ef*1.3) : q===3 ? Math.max(interval+1, Math.round(interval*1.2)) : Math.round(interval*ef);
    reps++;
  }
  ef = Math.max(1.3, ef + (0.1-(5-q)*(0.08+(5-q)*0.02)));
  interval = Math.min(interval, 365);
  return { ...card, ef:+ef.toFixed(2), interval, reps, lapses, due:addDays(interval), last:Date.now() };
}
function dueIds(){ const end=addDays(1);
  return Object.entries(S.cards).filter(([id,c])=>c.due<end && item(id)).sort((a,b)=>a[1].due-b[1].due).map(([id])=>id); }
function markActivity(){ const k=dayKey(); S.days[k]=(S.days[k]||0)+1; }
function streak(){ let n=0; const d=new Date(dayStart()); if(!S.days[dayKey(d)]) d.setDate(d.getDate()-1);
  while(S.days[dayKey(d)]){ n++; d.setDate(d.getDate()-1); } return n; }

/* ---------------- Audio: sintesi vocale ---------------- */
let voices=[], runId=0;
function loadVoices(){ if(!("speechSynthesis" in window)) return; voices=speechSynthesis.getVoices().filter(v=>/^en([-_]|$)/i.test(v.lang)); }
if("speechSynthesis" in window){ loadVoices(); speechSynthesis.onvoiceschanged=()=>{ loadVoices(); if(view()==="settings") render(); }; }
function pickVoice(us){ return voices.find(v=>v.voiceURI===S.settings.voice) || (us && voices.find(v=>/en[-_]US/i.test(v.lang))) || voices.find(v=>/en[-_]GB/i.test(v.lang)) || voices[0]; }
function speak(text, rate, us){
  return new Promise(res=>{
    if(!("speechSynthesis" in window)){ toast("Sintesi vocale non disponibile in questo browser."); res(0); return; }
    const busy=speechSynthesis.speaking||speechSynthesis.pending; if(busy) speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text), v=pickVoice(us);
    if(v){ u.voice=v; u.lang=v.lang; } else u.lang="en-GB";
    u.rate=rate; const t0=performance.now(); let done=false;
    const fin=()=>{ if(done) return; done=true; res(performance.now()-t0); };
    u.onend=fin; u.onerror=fin; if(busy) setTimeout(()=>speechSynthesis.speak(u),80); else speechSynthesis.speak(u);
    setTimeout(fin, 4000 + text.length*160/rate);
  });
}

/* ---------------- Audio: voce neurale pre-generata (Kokoro af_heart, file per unità) ---------------- */
const HAS_NEURAL = typeof AUDIO!=="undefined";
let neuralBroken=false, neuralFails=0, actx=null, curSrc=null;
const bufs={};
/* Web Audio: il file dell'unità viene decodificato per intero e la frase è tagliata al campione esatto
   (il seek sugli MP3 dei browser mobili è impreciso di qualche centinaio di millisecondi). */
/* iPhone: senza questa impostazione l'audio Web Audio tace con l'interruttore silenzioso attivo. */
/* "playback" fa suonare l'audio anche con l'interruttore silenzioso, ma impedisce di usare il microfono:
   si passa a "play-and-record" solo mentre il microfono è aperto. */
function audioSession(t){ try{ if(navigator.audioSession) navigator.audioSession.type=t; }catch(e){} }
audioSession("playback");
let wakeLock=null;
async function keepAwake(on){
  try{
    if(on && !wakeLock && navigator.wakeLock){ wakeLock=await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release",()=>{ wakeLock=null; }); }
    if(!on && wakeLock){ await wakeLock.release(); wakeLock=null; }
  }catch(e){ wakeLock=null; }
}
/* Ogni attesa sull'audio ha un limite: su iPhone una promessa può non risolversi mai (audio interrotto), e l'app restava ferma. */
const withTimeout=(p,ms,fb)=>Promise.race([p, new Promise(r=>setTimeout(()=>r(fb),ms))]);
function audioCtx(fresh){
  const C=window.AudioContext||window.webkitAudioContext; if(!C) return null;
  if(actx && (fresh || actx.state==="closed")){ try{ actx.close(); }catch(e){} actx=null; }
  if(!actx) actx=new C();
  if(actx.state!=="running") actx.resume().catch(()=>{});
  return actx;
}
/* Contesto pronto a suonare: se dopo 1,5 s non riparte (es. "interrupted" dopo il microfono o una notifica) se ne crea uno nuovo. */
async function readyCtx(){
  let c=audioCtx(); if(!c) return null;
  if(c.state!=="running"){ await withTimeout(c.resume().catch(()=>{}), 1500); }
  if(c.state!=="running"){ await askAudioTap(); c=actx; }
  return c;
}
/* Banner con pulsante: il tocco dell'utente è l'unico modo sicuro per far ripartire l'audio su iPhone. */
let tapWait=null;
function askAudioTap(){
  if(tapWait) return tapWait.p;
  if(IS_IOS && srAt && Date.now()-srAt<30000 && !srBroken){ srBroken=true; toast("Riconoscimento parole spento per oggi: su questo iPhone interrompeva l'audio. Il voto usa il ritmo."); }
  let done; const p=new Promise(r=>done=r);
  tapWait={ p, done };
  const el=document.createElement("div"); el.id="audiotap"; el.className="audiotap";
  el.innerHTML=`<p>iPhone ha messo in pausa l'audio.</p><button class="pri">🔊 Tocca per riprendere</button>`;
  document.body.appendChild(el);
  el.querySelector("button").addEventListener("click", async ()=>{
    if(mediaRun && MEDIA && MEDIA.paused) MEDIA.play().catch(()=>{}); // dentro il tocco: il lettore in streaming riparte
    const c=audioCtx(); try{ await withTimeout(c.resume(), 1000); }catch(e){}
    if(c.state!=="running"){ const c2=audioCtx(true); try{ await withTimeout(c2.resume(), 1000); }catch(e){} }
    el.remove(); const t=tapWait; tapWait=null; DIAG.taps=(DIAG.taps||0)+1; t.done();
  });
  return withTimeout(p, 120000);
}
const bufOrder=[];
function getBuf(name){
  if(/^orig\//.test(name)){ const i=bufOrder.indexOf(name); if(i>=0) bufOrder.splice(i,1); bufOrder.push(name);
    while(bufOrder.length>3){ const old=bufOrder.shift(); delete bufs[old]; } }
  if(!bufs[name]) bufs[name]=fetch("audio/"+name+".mp3").then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(b=>withTimeout(new Promise((res,rej)=>audioCtx().decodeAudioData(b,res,rej)), 20000, null))
    .then(x=>{ if(!x) throw new Error("decode timeout"); return x; });
  bufs[name].catch(()=>{ delete bufs[name]; });
  return bufs[name];
}
function prefetch(it){ if(!it || !audioCtx()) return; if(hasOrig(it)){ if(typeof OCLIP!=="undefined" && OCLIP[it.id]) getBuf("c/o_"+it.id).catch(()=>{}); else prefetchOrig(it.unit, it.x.ot, it.x.oe); } if(HAS_NEURAL && S.settings.neural && AUDIO[it.id]) getBuf(AUDIO[it.id][0]).catch(()=>{}); }
function stopNeural(){ if(curSrc){ try{ curSrc.onended=null; curSrc.stop(); }catch(e){} curSrc=null; } curPlay=null; }
let curPlay=null, lastRef=null; // { t0 (tempo del contesto audio all'avvio), st, en } per mostrare l'avanzamento
async function playRange(name, st, en, my, base=0){
  let buf; try{ buf=await withTimeout(getBuf(name), 25000, null); }catch(x){ buf=null; } if(!buf) return -1;
  const c=await readyCtx(); if(!c) return -1;
  if(my!==runId) return 0;
  stopNeural();
  en=Math.min(en, buf.duration);
  return new Promise(res=>{
    const src=c.createBufferSource(); src.buffer=buf; src.connect(c.destination);
    const dur=Math.max(0.05, en-st);
    let done=false; const fin=v=>{ if(done) return; done=true; res(v); };
    src.onended=()=>{ if(curSrc===src){ curSrc=null; curPlay=null; } fin(dur*1000); };
    // Su iPhone, quando si apre il microfono, l'audio può essere interrotto e onended non arriva: si va avanti comunque.
    setTimeout(()=>{ if(!done){ if(curSrc===src){ try{ src.onended=null; src.stop(); }catch(e){} curSrc=null; curPlay=null; } fin(dur*1000); } }, dur*1000+1500);
    curSrc=src; curPlay={ t0:c.currentTime, st:st+base, en:en+base }; lastRef={ buf, st, en }; src.start(0, st, dur);
    const h=setInterval(()=>{ if(my!==runId){ clearInterval(h); stopNeural(); fin(0); } else if(curSrc!==src) clearInterval(h); },50);
  });
}
async function playNeural(key, rate, my){
  const e=AUDIO[key];
  const slow = rate<0.85 && e.length>=5;
  const d=await playRange(e[0]+(slow?"-slow":""), slow?e[3]:e[1], slow?e[4]:e[2], my);
  if(d<0){ if(++neuralFails>=3) neuralBroken=true; } else neuralFails=0;
  return d;
}
/* Audio originale dei talk TED (licenza CC BY-NC-ND), in un file per pezzo: su iPhone decodificare il talk
   intero in memoria fallisce. playTimeline suona un intervallo del talk passando da un file al successivo. */
const hasOrig = it => it && it.unit && it.unit.track==="ted" && it.unit.src.parts && it.x && it.x.ot!=null;
const partsIn = (u,a,z) => u.src.parts.filter(p=>p[2]>a+0.01 && p[1]<z-0.01);
function prefetchOrig(u,a,z){ for(const p of partsIn(u,a,z).slice(0,2)) getBuf(p[0]).catch(()=>{}); }
async function playTimeline(u, a, z, my){
  const ps=partsIn(u,a,z); if(!ps.length) return -1;
  let total=0;
  for(let i=0;i<ps.length;i++){
    const [name,p0,p1]=ps[i];
    if(ps[i+1]) getBuf(ps[i+1][0]).catch(()=>{});
    const d=await playRange(name, Math.max(0,a-p0), Math.min(z,p1)-p0, my, p0);
    if(d<0) return i===0 ? -1 : total;
    if(my!==runId) return 0;
    total+=d;
  }
  return total;
}
/* Ascolti lunghi (riascolto dall'inizio, primo ascolto) e frasi di grammatica/comprensione: lettore <audio> in streaming.
   Non decodifica il file in memoria (un pezzo da 5 minuti sono ~60 MB in Web Audio: su iPhone può fallire e restare muto),
   suona anche con l'interruttore silenzioso e parte subito dentro il tocco. Lo shadowing resta su Web Audio (taglio preciso). */
const MEDIA = typeof Audio!=="undefined" ? new Audio() : null;
if(MEDIA){ MEDIA.preload="auto"; MEDIA.setAttribute("playsinline",""); }
let mediaRun=null; // { p0, my } del pezzo in corso, per la barra di avanzamento
const mediaPos = () => mediaRun && MEDIA && !MEDIA.paused ? mediaRun.p0 + MEDIA.currentTime : null;
function stopMedia(){ if(MEDIA && !MEDIA.paused) MEDIA.pause(); if(mediaRun && mediaRun.fin) mediaRun.fin(); mediaRun=null; }
function mediaRange(name, st, en, my, p0){
  return new Promise(res=>{
    if(!MEDIA){ res(-1); return; }
    let done=false, guard=null; const run={ p0, my };
    const fin=v=>{ if(done) return; done=true; clearInterval(guard); MEDIA.ontimeupdate=null; MEDIA.onerror=null; MEDIA.onloadedmetadata=null; if(mediaRun===run) mediaRun=null; res(v); };
    run.fin=()=>fin(0); mediaRun=run;
    const url=new URL("audio/"+name+".mp3", location.href).href, t0=performance.now();
    const seek=()=>{ try{ if(Math.abs(MEDIA.currentTime-st)>0.3) MEDIA.currentTime=st; }catch(e){} };
    if(MEDIA.src!==url){ MEDIA.src=url; MEDIA.onloadedmetadata=seek; } else seek();
    MEDIA.onerror=()=>fin(-1);
    MEDIA.ontimeupdate=()=>{ if(my!==runId){ MEDIA.pause(); fin(0); return; } if(MEDIA.currentTime>=en-0.05){ MEDIA.pause(); fin(Math.max(1,(en-st)*1000)); } };
    const pr=MEDIA.play(); if(pr && pr.catch) pr.catch(e=>{ if(!done){ if(e && e.name==="NotAllowedError"){ askAudioTap(); } else if(!(e && e.name==="AbortError")) fin(-1); } });
    // rete lenta o audio bloccato: dopo 25 s senza partire si rinuncia; oltre la durata prevista si chiude comunque
    guard=setInterval(()=>{ const el=performance.now()-t0; if(my!==runId){ MEDIA.pause(); fin(0); } else if(MEDIA.paused && MEDIA.currentTime<st+0.1 && el>25000 && !tapWait) fin(-1); else if(el > (en-st)*1000+60000) { MEDIA.pause(); fin((en-st)*1000); } }, 250);
  });
}
async function mediaTimeline(u, a, z, my){
  const ps=partsIn(u,a,z); if(!ps.length) return -1;
  let total=0;
  for(let i=0;i<ps.length;i++){
    const [name,p0,p1]=ps[i];
    const d=await mediaRange(name, Math.max(0,a-p0), Math.min(z,p1)-p0, my, p0);
    if(d<0) return i===0 && my===runId ? playTimeline(u, a, z, my) : total; // ripiego su Web Audio
    if(my!==runId) return 0;
    total+=d;
  }
  return total;
}
/* Frase singola fuori dallo shadowing: un margine prima e dopo, perché il salto nel file MP3 è impreciso di qualche decimo. */
const playSentMedia = (u, x, my) => mediaTimeline(u, Math.max(0, x.x.ot-0.25), x.x.oe+0.3, my);
/* Pronuncia una frase: voce neurale se disponibile, altrimenti voce di sistema. */
async function say(key, text, rate, us){
  const my=runId;
  if(HAS_NEURAL && S.settings.neural && !neuralBroken && AUDIO[key]){
    const d=await playNeural(key, rate, my);
    if(d>=0) return d;
    if(my!==runId) return 0;
  }
  return speak(text, rate, us);
}

/* ---------------- Audio: YouTube (player ufficiale incorporato) ---------------- */
let ytReady=null, ytPlayer=null;
function loadYT(){
  if(ytReady) return ytReady;
  ytReady=new Promise((res,rej)=>{
    window.onYouTubeIframeAPIReady=()=>res();
    const s=document.createElement("script"); s.src="https://www.youtube.com/iframe_api";
    s.onerror=()=>{ ytReady=null; rej(new Error("YouTube non raggiungibile")); };
    document.head.appendChild(s);
  });
  return ytReady;
}
let ytPending=null;
function ytAlive(){ try{ return !!(ytPlayer && ytPlayer.getIframe && document.body.contains(ytPlayer.getIframe())); }catch(e){ return false; } }
async function ensurePlayer(){
  await loadYT();
  if(ytAlive() && ytPlayer.getCurrentTime) return ytPlayer;
  const host=document.getElementById("yt-player");
  if(ytPending && !(host && host.tagName==="DIV")) return ytPending;
  if(!host) throw new Error("player assente");
  ytPending=new Promise(res=>{
    const p=new YT.Player("yt-player",{ width:"100%", height:"100%",
      playerVars:{ playsinline:1, rel:0, modestbranding:1 }, events:{ onReady:()=>{ ytPlayer=p; ytPending=null; res(p); } } });
  });
  return ytPending;
}
function ytId(url){
  url=String(url||"").trim(); if(/^[\w-]{11}$/.test(url)) return url;
  const m=url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/); return m?m[1]:null;
}
function ytStart(url){ const m=String(url).match(/[?&#]t=(\d+)(?:s)?/); return m?+m[1]:null; }
async function playSegment(seg, rate, my){
  let p; try{ p=await ensurePlayer(); }catch(e){ toast("Impossibile caricare YouTube: serve connessione e pagina servita via http(s)."); return 0; }
  const cur = p.getVideoData && p.getVideoData().video_id;
  if(cur===seg.videoId){ p.seekTo(seg.start,true); p.playVideo(); }
  else p.loadVideoById({ videoId:seg.videoId, startSeconds:seg.start });
  const yr = rate<0.9 ? 0.75 : 1;
  const len=(seg.end-seg.start)/yr*1000, t0=Date.now();
  let started=false, blocked=false;
  await new Promise(res=>{
    const h=setInterval(()=>{
      if(my!==runId){ clearInterval(h); try{p.pauseVideo();}catch(e){} res(); return; }
      const stt=p.getPlayerState ? p.getPlayerState() : -1;
      if(stt===1) started=true;
      if(!started && Date.now()-t0>3000){ clearInterval(h); blocked=true; res(); return; }
      try{ if(p.getPlaybackRate()!==yr) p.setPlaybackRate(yr); }catch(e){}
      const t=p.getCurrentTime ? p.getCurrentTime() : 0;
      if((t>=seg.end && t>0) || Date.now()-t0>len+10000){ clearInterval(h); p.pauseVideo(); res(); }
    },100);
  });
  if(blocked){ setPhase("Il telefono blocca l'avvio del video: tocca una volta ▶ dentro il riquadro del video, mettilo in pausa, poi premi di nuovo Ascolta."); toast("Tocca una volta il video per attivarlo."); return -1; }
  return len;
}
const useOriginal = it => HAS_YT && ((it.type==="yt") || (it.tech && it.start!=null && S.settings.original));
async function play(it, rate, my){
  track(it,"plays");
  // Clip della sola frase (pochi KB): su iPhone decodificare il pezzo da 5 minuti può fallire o metterci troppo.
  if(hasOrig(it) && S.settings.original && rate>=0.85 && typeof OCLIP!=="undefined" && OCLIP[it.id]){ const d=await playRange("c/o_"+it.id, 0, OCLIP[it.id], my, it.x.ot); if(d>=0) return d; if(my!==runId) return 0; }
  if(hasOrig(it) && S.settings.original && rate>=0.85){ const d=await playTimeline(it.unit, it.x.ot, it.x.oe, my); if(d>=0) return d; toast("Audio originale non caricato: uso la voce chiara."); }
  return useOriginal(it) ? playSegment(it, rate, my) : say(it.id, it.en, rate, !!it.tech);
}

function stopAll(){
  runId++;
  if("speechSynthesis" in window) speechSynthesis.cancel();
  stopNeural(); stopMedia(); clearInterval(turnTimer);
  { const tt=document.getElementById("turn"); if(tt && !tt.classList.contains("idle")){ tt.className="turn idle"; tt.querySelector(".tl").textContent="In pausa"; setLevel(0); } }
  try{ ytPlayer && ytPlayer.pauseVideo && ytPlayer.pauseVideo(); }catch(e){}
  if(rec && rec.state==="recording") rec.stop();
  setPhase("");
}

/* ---------------- Fasi visive dello shadowing ---------------- */
function setPhase(text, ms){
  const el=$("#phase"); if(!el) return;
  el.innerHTML = text ? `<div class="lbl">${esc(text)}</div>${ms?'<div class="bar"><i></i></div>':""}` : "";
  if(ms){ const i=el.querySelector("i"); i.style.transition="none"; i.style.width="0";
    requestAnimationFrame(()=>requestAnimationFrame(()=>{ i.style.transition=`width ${ms}ms linear`; i.style.width="100%"; })); }
}
function setBlind(on){ const e=$("#en-text"); if(e) e.classList.toggle("blind", on); }

/* Mostra solo le parole chiave (nomi, verbi, aggettivi): le parole grammaticali brevi diventano «·». */
function keywordsHTML(en){ return en.split(/\s+/).map(w=>{ const c=w.toLowerCase().replace(/[^a-z']/g,"").replace(/'/g,""); return /\d/.test(w) ? esc(w) : (FUNC.has(c) || c.length<3) ? `<span class="kwh">·</span>` : esc(w); }).join(" "); }
async function oneRound(it, my, rate, label, mode, last){
  const e=$("#en-text");
  if(e){ if(mode==="kw"){ e.dataset.full=e.dataset.full||e.innerHTML; e.innerHTML=keywordsHTML(it.en); e.classList.remove("blind"); e.classList.add("kw"); }
         else { if(e.dataset.full){ e.innerHTML=e.dataset.full; delete e.dataset.full; } e.classList.remove("kw"); setBlind(mode==="blind"); } }
  setPhase(label); setTurn("listen","ASCOLTA — non parlare");
  lastRef=null;
  let d = await play(it, rate, my);
  if(my!==runId) return { stop:true };
  if(d<0){ toast("Audio non partito: riprovo con la voce di sistema."); d = await speak(it.en, rate, true); if(my!==runId) return { stop:true }; }
  const gap = Math.round(Math.max(d,1200)*S.settings.gap)+400;
  const ref=lastRef, refDur=d/1000;
  beep(); await sleep(180);
  const cap = judgeOn() ? await startCapture(srForRound(last)) : null;
  setPhase("Ripeti la frase ad alta voce, stessa intonazione e ritmo", gap);
  setTurn("speak", cap ? "PARLA ORA — ti sto ascoltando" : "PARLA ORA", gap);
  await sleep(gap);
  setTurn("idle", cap ? "Stop — sto valutando…" : "Stop");
  if(!cap) return {};
  const res=await withTimeout(cap.stop(), 6000, { env:[], said:null, alts:null, dead:true, srErr:"timeout" });
  if(MIC_PAUSE) pauseMic();
  if(my!==runId) return { stop:true };
  return { v: scoreVoice(it, res, ref, refDur) };
}
async function shadowLoop(it){
  stopAll(); const my=runId; keepAwake(true); const n=Math.max(1,+S.settings.reps), base=+S.settings.rate;
  let lastVote=null;
  for(let k=0;k<n;k++){
    if(my!==runId) return;
    const rate = n===1 ? base : Math.max(0.6, base-0.15 + 0.3*k/(n-1));
    const blind = S.settings.blindLast && n>1 && k===n-1;
    const r=await oneRound(it, my, rate, `Giro ${k+1} di ${n} · velocità ${rate.toFixed(2)}${blind?" · senza testo":""}`, blind?"blind":"text", k===n-1);
    if(r.stop){ keepAwake(false); setBlind(false); return; }
    if(r.v){ showVote(it, k+1, r.v); lastVote=r.v; }
  }
  // 4° giro adattivo: frase lunga e terzo giro (senza testo) andato male → si riprova con le sole parole chiave
  const long = it.en.split(/\s+/).length>=12;
  if(my===runId && judgeOn() && long && lastVote && (lastVote.silent || lastVote.vote<65)){
    const r=await oneRound(it, my, Math.max(0.85,+S.settings.rate), `Giro in più: solo le parole chiave (la frase è lunga)`, "kw", true);
    if(r.stop){ keepAwake(false); return; }
    if(r.v) showVote(it, n+1, r.v, "parole chiave");
  }
  if(my!==runId) return;
  { const e=$("#en-text"); if(e && e.dataset.full){ e.innerHTML=e.dataset.full; delete e.dataset.full; e.classList.remove("kw"); } }
  if(my!==runId) return;
  keepAwake(false); setBlind(false); beep(520,160); setTurn("done","Fine dello shadowing: non devi più parlare"); setPhase(judgeOn() ? "I voti di ogni giro sono qui sotto." : "");
  markActivity(); save();
}

/* ---------------- Voto automatico della tua voce durante lo shadowing ----------------
   Nessuna registrazione viene salvata. Mentre ripeti nella pausa:
   - parole: riconoscimento vocale del browser confrontato con il testo originale;
   - ritmo: inviluppo dell'energia della tua voce (pause, accenti, durata) confrontato con quello
     dell'audio appena ascoltato (voce originale TED o voce neurale) con allineamento DTW. */
let micStream=null, srBroken=false, micEverOk=false;
/* Su iPhone il riconoscimento delle parole, quando si chiude, può spegnere l'audio dell'app: lì è spento salvo scelta in Impostazioni. */
const standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches));
function diagReport(){ return `Shadowing ${window.APP_VERSION||""} · ${navigator.userAgent.replace(/^Mozilla\/5.0 /,"").slice(0,90)} · ${standalone()?"icona Home":"Safari"} · voto ${S.settings.judge?"acceso":"spento"} · parole ${SR?(wordsOn()?"sì":"spente"):"n/d"}${srBroken?" (rotto)":""} · mic ${micEverOk?"ok":"mai aperto"}${micErrorText?" – "+micErrorText:""}\n`+(S.diag||[]).slice(-8).map(d=>`${d.t} ${d.ctx}/${d.rate} tr:${d.track}${d.muted?"(muto)":""}→${d.trackEnd} max:${d.max} ${d.src} rec:${d.rec?d.n:"no"} sr:${d.sr?(d.words?"parole":"0"+(d.srErr?"/"+d.srErr:"")):"off"}${d.decodeErr?" dec:"+d.decodeErr:""}`).join("\n"); }
async function copyDiag(){ const t=diagReport(); try{ await navigator.clipboard.writeText(t); toast("Diagnosi copiata: incollala nella chat con Claude"); }catch(e){ const b=$("#diagbox"); if(b){ b.hidden=false; b.value=t; b.select(); } toast("Seleziona il testo e copialo"); } }
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
const wordsOn = () => S.settings.words!==false;
/* Su iPhone il riconoscimento delle parole gira solo nell'ultimo giro di ogni frase (meno rischi per l'audio);
   altrove in ogni giro. Se dopo un giro con il riconoscimento iPhone mette in pausa l'audio, si spegne per la sessione. */
const srForRound = last => SR && !srBroken && wordsOn() && (!IS_IOS || last || S.settings.words===true);
let srAt=0, srNoted=false;
const judgeOn = () => HAS_MIC && S.settings.judge;
let micP=null;
let micErrorText="";
function micError(e){
  const n=e && e.name;
  if(n==="NotAllowedError" || n==="SecurityError") return "Permesso del microfono negato. Su iPhone: tocca «aA» nella barra di Safari → Impostazioni sito web → Microfono: Consenti, poi ricarica la pagina.";
  if(n==="NotFoundError") return "Nessun microfono trovato.";
  if(n==="NotReadableError") return "Il microfono è usato da un'altra app (chiamata, registratore): chiudila e riprova.";
  return "Microfono non disponibile ("+(n||"errore")+").";
}
/* Va chiamata dentro il tocco dell'utente (Safari chiede il permesso solo lì). */
function mic(){
  if(micStream && micStream.getTracks().some(t=>t.readyState==="live")) return Promise.resolve(micStream);
  if(!micP){
    audioSession("play-and-record");
    micP=navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } })
      .then(s=>{ micStream=s; micP=null; micBadge(); return s; })
      .catch(e=>{ micP=null; audioSession("playback"); throw e; });
  }
  return micP;
}
/* Su iPhone, con il microfono aperto, l'audio dell'app viene abbassato molto («perde la voce»).
   Tra una ripetizione e l'altra il microfono si chiude e si riapre al giro dopo (il permesso resta). */
let MIC_PAUSE=false;
function pauseMic(){ if(micStream){ micStream.getTracks().forEach(t=>t.stop()); micStream=null; } audioSession("playback"); micBadge(); }
function releaseMic(){ if(micStream){ micStream.getTracks().forEach(t=>t.stop()); micStream=null; audioSession("playback"); } micBadge(); }
/* Contesto audio dedicato alla misura del microfono. Su iPhone va creato e avviato dentro il tocco
   (altrimenti resta sospeso e misura solo silenzio) e separato da quello che riproduce l'audio. */
let capCtx=null, zeroRuns=0;
const DIAG={ last:null };
function diagText(){ const d=DIAG.last; if(!d) return "nessuna ripetizione ancora misurata";
  return `audio ${d.ctx} ${d.rate} Hz · microfono ${d.track}${d.muted?" (muto)":""} · livello ${d.max??"?"} (${d.src||"?"}) · parole ${d.sr?(d.words?"sì":"no"+(d.srErr?" – "+d.srErr:"")):"spente"}${DIAG.decodeErr?" · decodifica: "+DIAG.decodeErr:""}`; }
function captureCtx(fresh){
  const C=window.AudioContext||window.webkitAudioContext; if(!C) return null;
  if(fresh && capCtx){ try{ capCtx.close(); }catch(e){} capCtx=null; }
  if(!capCtx || capCtx.state==="closed") capCtx=new C();
  if(capCtx.state==="suspended") capCtx.resume().catch(()=>{});
  return capCtx;
}
async function startCapture(useSR){
  let stream;
  try{ stream=await withTimeout(mic(), 6000, null); if(!stream) throw { name:"Timeout" }; }
  catch(e){
    // Se riaprire il microfono fuori dal tocco non è permesso, si torna a tenerlo aperto per tutta la sessione.
    if(MIC_PAUSE && e && e.name==="NotAllowedError" && micEverOk){ MIC_PAUSE=false; showVoteNote("Questo telefono non permette di riaprire il microfono tra un giro e l'altro: da ora resta aperto (la voce potrebbe sentirsi più bassa)."); }
    micErrorText=e && e.name==="Timeout" ? "Il microfono non ha risposto in tempo." : micError(e); setPhase(micErrorText); showVoteNote("Voto sospeso: "+micErrorText); return null; }
  micEverOk=true;
  const c=captureCtx(); if(c.state!=="running"){ await withTimeout(c.resume().catch(()=>{}), 1500); }
  const srcN=c.createMediaStreamSource(stream), an=c.createAnalyser(); an.fftSize=1024; srcN.connect(an);
  const buf=new Float32Array(an.fftSize), env=[];
  const h=setInterval(()=>{ an.getFloatTimeDomainData(buf); let s2=0; for(const v of buf) s2+=v*v; const rms=Math.sqrt(s2/buf.length); env.push(rms); setLevel(rms*3); },40);
  // Registrazione in memoria durante la ripetizione: serve solo a misurare l'energia se il misuratore live resta muto (iPhone). Non viene salvata.
  let mr=null, chunks=[];
  try{ if(window.MediaRecorder){ const type=["audio/mp4","audio/webm;codecs=opus","audio/webm"].find(t=>MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    mr=type?new MediaRecorder(stream,{ mimeType:type }):new MediaRecorder(stream); mr.ondataavailable=e=>{ if(e.data && e.data.size) chunks.push(e.data); }; mr.start(); } }catch(e){ mr=null; }
  DIAG.last={ ctx:c.state, rate:c.sampleRate, track:(stream.getAudioTracks()[0]||{}).readyState, muted:(stream.getAudioTracks()[0]||{}).muted, sr:!!(SR&&!srBroken), rec:!!mr };
  let words=null, r=null, srErr=null;
  if(useSR && SR && !srBroken){
    try{ r=new SR(); r.lang="en-US"; r.continuous=true; r.interimResults=false; r.maxAlternatives=3;
      const got=[]; r.onresult=e=>{ for(let i=e.resultIndex;i<e.results.length;i++) got.push([...e.results[i]].map(a=>a.transcript)); words=got; };
      r.onerror=e=>{ srErr=e.error; if(e.error==="not-allowed"||e.error==="service-not-allowed"||e.error==="audio-capture"){ srBroken=true; if(!srNoted){ srNoted=true; showVoteNote(e.error==="audio-capture"?"Riconoscimento parole spento: il microfono è occupato. Il voto usa il ritmo.":"Riconoscimento parole non consentito. Per attivarlo: Impostazioni → «🎙 Prova il microfono» e consenti il riconoscimento vocale."); } } };
      r.start(); }catch(e){ srBroken=true; r=null; }
  }
  return { stop: async()=>{
    clearInterval(h); setLevel(0); try{ srcN.disconnect(); }catch(e){}
    if(r){ try{ r.stop(); }catch(e){} await sleep(900); srAt=Date.now(); }
    const said = words ? words.map(alts=>alts[0]).join(" ") : null;
    let mx = env.length ? Math.max(...env) : 0, src="live";
    if(mr){ try{ await new Promise(ok=>{ mr.onstop=ok; mr.stop(); setTimeout(ok,1500); }); }catch(e){} }
    // La registrazione in memoria si analizza sempre: su iPhone il misuratore live spesso dà un segnale debole o nullo
    // anche quando la voce c'è. Si usa la fonte con il segnale più forte.
    if(chunks.length && mx<0.02){
      try{ const ab=await new Blob(chunks,{ type:chunks[0].type }).arrayBuffer(); const b=await withTimeout(audioCtx().decodeAudioData(ab), 3000, null);
        if(b){ const d=b.getChannelData(0), step=Math.round(b.sampleRate*0.04), e2=[];
          for(let i=0;i+step<=d.length;i+=step){ let s2=0; for(let j=i;j<i+step;j++) s2+=d[j]*d[j]; e2.push(Math.sqrt(s2/step)); }
          const m2=e2.length?Math.max(...e2):0; if(m2>mx*1.5){ env.length=0; env.push(...e2); mx=m2; src="registrazione"; } } }catch(e){ DIAG.decodeErr=String(e&&e.name||e); } }
    Object.assign(DIAG.last, { max:+mx.toFixed(4), src, words:!!words, srErr, trackEnd:(stream.getAudioTracks()[0]||{}).readyState });
    try{ const L=S.diag||(S.diag=[]); L.push({ t:new Date().toISOString().slice(5,19), ...DIAG.last, sa:standalone(), n:chunks.length }); if(L.length>15) L.splice(0,L.length-15); save(); }catch(e){}
    // Misuratore muto (contesto sospeso o microfono preso dal riconoscimento vocale): al giro dopo si ricrea il contesto
    // e, se succede di nuovo con il riconoscimento attivo e senza parole, lo si spegne per lasciare il microfono al misuratore.
    if(mx<0.0005){ zeroRuns++; captureCtx(true); if(zeroRuns>=2 && r && !words) srBroken=true; } else zeroRuns=0;
    return { env, said, alts: words, dead: mx<0.0005, srErr };
  } };
}
function showVoteNote(t){ const box=$("#votes"); if(box) box.insertAdjacentHTML("beforeend", `<div class="vote small muted">${esc(t)}</div>`); }
/* Prova del microfono (Impostazioni): 4 secondi, mostra livello e parole riconosciute. */
async function micTest(){
  const out=$("#mictest-out"); if(!out) return;
  captureCtx(); out.innerHTML="Parla in inglese per 4 secondi: «I am testing the microphone»…";
  srBroken=false; const cap=await startCapture(!!SR && wordsOn()); if(!cap){ out.innerHTML=`<b>Microfono non disponibile.</b> ${esc(micErrorText||"")}`; return; }
  await sleep(4000); const res=await cap.stop(); releaseMic();
  const mx=res.env.length?Math.max(...res.env):0;
  const mx2=(DIAG.last&&DIAG.last.max)||mx;
  out.innerHTML=`<p class="small muted" style="margin:.3em 0">Dettagli tecnici: ${esc(diagText())}</p><p style="margin:.3em 0">Livello massimo: <b>${(mx2*1000).toFixed(0)}</b> ${mx===0?"— il misuratore non riceve audio (riprova: la seconda prova ricrea il collegamento).":mx<0.004?"— molto basso: parla più vicino al telefono.":"— ok."}</p>
    <p style="margin:.3em 0">Riconoscimento parole: ${res.said?`“${esc(res.said)}”`:SR?(srBroken?"spento su questo telefono (toglieva il microfono al misuratore): il voto userà solo il ritmo.":`nessuna parola${res.srErr?` (${esc(res.srErr)})`:""}.`):"non disponibile in questo browser: il voto userà solo il ritmo."}</p>`;
}
function refEnvelope(ref){
  if(!ref) return null;
  const d=ref.buf.getChannelData(0), sr=ref.buf.sampleRate, step=Math.round(sr*0.04), a=Math.floor(ref.st*sr), z=Math.min(d.length, Math.floor(ref.en*sr)), out=[];
  for(let i=a;i+step<=z;i+=step){ let s2=0; for(let j=i;j<i+step;j++) s2+=d[j]*d[j]; out.push(Math.sqrt(s2/step)); }
  return out;
}
function trimNorm(env){
  if(!env || !env.length) return [];
  const mx=Math.max(...env); if(mx<=0) return [];
  const thr=mx*0.12; let a=0, z=env.length-1;
  while(a<z && env[a]<thr) a++; while(z>a && env[z]<thr) z--;
  return env.slice(a,z+1).map(v=>v/mx);
}
function dtw(a,b){
  const n=a.length, m=b.length, w=Math.max(Math.abs(n-m), Math.ceil(Math.max(n,m)*0.25)), INF=1e9;
  let prev=new Float64Array(m+1).fill(INF); prev[0]=0;
  for(let i=1;i<=n;i++){ const cur=new Float64Array(m+1).fill(INF);
    for(let j=Math.max(1,i-w); j<=Math.min(m,i+w); j++){ const c=Math.abs(a[i-1]-b[j-1]); cur[j]=c+Math.min(prev[j], cur[j-1], prev[j-1]); }
    prev=cur; }
  return prev[m]/(n+m);
}
function scoreVoice(it, res, ref, refDur){
  const me=trimNorm(res.env), mxRaw=res.env.length?Math.max(...res.env):0;
  const sorted=[...res.env].sort((a,b)=>a-b), floor=sorted.length?sorted[Math.floor(sorted.length*0.2)]:0;
  const heard = !res.dead && mxRaw>0.004 && mxRaw>floor*3 && me.length>=5;
  if(!heard){
    // Il misuratore non ha sentito nulla ma il riconoscimento sì: voto solo sulle parole.
    if(res.alts && res.alts.length){ const cands=[res.said, ...res.alts.flat()].filter(Boolean).map(t=>matchWords(it.en,t)), best=cands.reduce((a,b)=>b.score>a.score?b:a);
      const w=Math.round(100*best.score); return { vote:w, words:w, rhythm:null, said:res.said, missed:best.words.filter((x,i)=>!best.ok.has(i)), okIdx:[...best.ok], wl:best.words, ratio:null, shape:null }; }
    return { silent:true, dead:res.dead };
  }
  const myDur=me.length*0.04, ro=trimNorm(refEnvelope(ref));
  const target = ro.length ? ro.length*0.04 : refDur*0.9;
  const durScore=Math.round(100*Math.exp(-Math.abs(Math.log(myDur/target))*2.5));
  let shape=null; if(ro.length>4){ shape=Math.round(Math.max(0, 100*(1-dtw(me,ro)/0.2))); }
  const rhythm = shape==null ? durScore : Math.round(0.4*durScore+0.6*shape);
  let words=null, best=null;
  if(res.alts && res.alts.length){
    const cands=[res.said, ...res.alts.flat()].filter(Boolean).map(t=>matchWords(it.en,t));
    best=cands.reduce((a,b)=>b.score>a.score?b:a); words=Math.round(100*best.score);
  }
  const vote = words==null ? rhythm : Math.round(0.6*words+0.4*rhythm);
  let missed=null, okIdx=null, wl=null;
  if(best){ wl=best.words; okIdx=[...best.ok]; missed=wl.filter((w,i)=>!best.ok.has(i)); }
  return { vote, words, rhythm, said:res.said, missed, okIdx, wl, ratio:+(myDur/target).toFixed(2), shape, durScore };
}
/* Cosa correggere, in italiano, a partire dai numeri della ripetizione. */
function voiceTips(v){
  const t=[];
  if(v.ratio==null){}
  else if(v.ratio>1.3) t.push(`Troppo lento (${Math.round(v.ratio*100)}% della durata originale): lega le parole e non fermarti tra una e l'altra.`);
  else if(v.ratio>1.12) t.push("Un po' più lento dell'originale: accorcia le parole brevi (to, of, and) come fa l'oratore.");
  else if(v.ratio<0.75) t.push(`Troppo veloce o hai saltato un pezzo (${Math.round(v.ratio*100)}% della durata): ripeti la frase intera.`);
  else if(v.ratio<0.88) t.push("Un po' più veloce dell'originale: rispetta le pause dell'oratore.");
  if(v.shape!=null && v.shape<60 && v.ratio>=0.88 && v.ratio<=1.12) t.push("Durata giusta, ma pause e accenti sono in punti diversi: spingi le stesse parole forti dell'originale e fermati dove si ferma lui.");
  else if(v.shape!=null && v.shape<60) t.push("Anche pause e accenti non seguono l'originale: ascolta di nuovo e conta i gruppi di parole tra una pausa e l'altra.");
  if(v.missed && v.missed.length){
    const fn=v.missed.filter(w=>FUNC.has(w)), ct=v.missed.filter(w=>!FUNC.has(w));
    if(ct.length) t.push(`Parole importanti non riconosciute: <b>${esc(ct.slice(0,6).join(", "))}</b>. Ripetile da sole due volte, poi dentro la frase.`);
    if(fn.length>=2) t.push(`Perdi le parole brevi (${esc(fn.slice(0,5).join(", "))}): nel parlato americano si riducono (to → tə, and → n, of → ə) ma vanno dette.`);
  }
  if(!t.length && v.vote>=80) t.push("Buona ripetizione: parole e ritmo vicini all'originale.");
  return t;
}
function showVote(it, rep, v, tag){
  const box=$("#votes"); if(!box) return;
  if(v.silent){ box.insertAdjacentHTML("beforeend", `<div class="vote small muted">Giro ${rep}: ${v.dead?`<span class="small">[${esc(diagText())}]</span> `:""}${v.dead?"il microfono non ha dato segnale (problema tecnico, non tuo): riprovo al giro successivo.":"non ti ho sentito. Parla più forte o più vicino al telefono, subito dopo il bip."} <button class="mini" data-act="copydiag">📋 Copia diagnosi per Claude</button></div>`); return; }
  const cls=v.vote>=80?"ok":v.vote>=60?"mid":"low";
  const ok=new Set(v.okIdx||[]);
  const colored = v.wl ? `<p class="words vw">${v.wl.map((w,i)=>`<span class="${ok.has(i)?"ok":"miss"}">${esc(w)}</span>`).join(" ")}</p>` : "";
  const tips=voiceTips(v);
  box.insertAdjacentHTML("beforeend", `<div class="vote"><b class="${cls}">${v.vote}</b><span class="small">Giro ${rep}${tag?` (${tag})`:""} · ${v.words!=null?`parole ${v.words}%`:""}${v.words!=null&&v.rhythm!=null?" · ":""}${v.rhythm!=null?`ritmo ${v.rhythm}%`:""}</span>
    ${colored}${v.wl?`<div class="small muted">Verde: detta bene · rosso: non riconosciuta.</div>`:`<div class="small muted">${SR && wordsOn() && !srBroken && IS_IOS ? "Su iPhone le parole si controllano nell'ultimo giro: questo voto misura durata, pause e accenti." : SR && !wordsOn() ? "Riconoscimento parole spento (Impostazioni): il voto misura solo durata, pause e accenti." : srBroken ? "Riconoscimento parole spento per oggi: il voto misura solo durata, pause e accenti." : "Su questo telefono il riconoscimento delle parole non è disponibile: il voto misura solo durata, pause e accenti."}</div>`}
    ${tips.length?`<ul class="tips small">${tips.map(x=>`<li>${x}</li>`).join("")}</ul>`:""}
    ${v.said?`<div class="small muted">Ho capito: “${esc(v.said)}”</div>`:""}</div>`);
  if(SENT[it.id]){ const r=S.voice[it.id]||(S.voice[it.id]={ n:0, best:0 });
    if(r.first==null) r.first=v.vote;
    r.n++; r.last=v.vote; r.best=Math.max(r.best,v.vote); r.words=v.words; r.rhythm=v.rhythm; r.ratio=v.ratio; r.at=Date.now();
    // parole importanti non riconosciute: entrano in «New words» come difficili
    for(const w of new Set((v.missed||[]).map(x=>String(x).toLowerCase()))) if(!tooEasy(w)){ const m=(S.wmiss||(S.wmiss={}))[w]||(S.wmiss[w]={ n:0 }); m.n++; m.id=it.id; m.at=Date.now(); } }
  const hd=(S.vhist||(S.vhist={}))[dayKey()]||(S.vhist[dayKey()]={ n:0, sum:0, wn:0, w:0, rn:0, r:0, best:0 });
  hd.n++; hd.sum+=v.vote; hd.best=Math.max(hd.best,v.vote); if(v.words!=null){ hd.wn++; hd.w+=v.words; } if(v.rhythm!=null){ hd.rn++; hd.r+=v.rhythm; }
  markActivity(); save();
}

/* ---------------- Registrazione e confronto ---------------- */
let rec=null, recChunks=[], recUrl=null;
async function toggleRecord(){
  const b=$("#btn-rec");
  if(rec && rec.state==="recording"){ rec.stop(); return; }
  try{
    const stream=await mic();
    const type=["audio/mp4","audio/webm;codecs=opus","audio/webm"].find(t=>window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    rec=type?new MediaRecorder(stream,{ mimeType:type }):new MediaRecorder(stream); recChunks=[];
    rec.ondataavailable=e=>recChunks.push(e.data);
    rec.onstop=()=>{
      if(recUrl) URL.revokeObjectURL(recUrl);
      recUrl=URL.createObjectURL(new Blob(recChunks,{ type:rec.mimeType }));
      const bb=$("#btn-rec"); if(bb){ bb.textContent="🎙 Registrati"; bb.classList.remove("on"); } setTurn("done","Registrazione finita: ascoltala con «La mia voce»");
      ["#btn-me","#btn-cmp"].forEach(s=>{ const x=$(s); if(x) x.disabled=false; });
    };
    rec.start(); if(b){ b.textContent="⏹ Stop"; b.classList.add("on"); } setTurn("speak","PARLA ORA — registrazione in corso, premi ⏹ Stop per finire");
  }catch(e){ toast(micError(e)); setPhase(micError(e)); }
}
function playMe(){ return new Promise(res=>{ if(!recUrl){ res(); return; } const a=new Audio(recUrl); a.onended=res; a.onerror=res; a.play().catch(res); }); }
async function compare(it){ stopAll(); const my=runId; setPhase("Modello…"); await play(it, +S.settings.rate, my); if(my!==runId) return; setPhase("La tua voce…"); await playMe(); setPhase(""); }

/* ---------------- Verifica pronuncia (riconoscimento vocale del browser) ---------------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const norm = s => s.toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(Boolean);
function matchWords(target, said){
  const a=norm(target), b=norm(said), dp=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--) for(let j=b.length-1;j>=0;j--) dp[i][j]= a[i]===b[j] ? dp[i+1][j+1]+1 : Math.max(dp[i+1][j],dp[i][j+1]);
  const ok=new Set(); let i=0,j=0;
  while(i<a.length&&j<b.length){ if(a[i]===b[j]){ ok.add(i); i++; j++; } else if(dp[i+1][j]>=dp[i][j+1]) i++; else j++; }
  return { words:a, ok, score: a.length ? ok.size/a.length : 0 };
}
function checkPron(it){
  const out=$("#pron");
  if(!SR){ out.innerHTML=`<p class="small muted">Il riconoscimento vocale non è supportato qui: usa Chrome, Edge o Safari recente.</p>`; return; }
  stopAll();
  const r=new SR(); r.lang=(pickVoice()&&pickVoice().lang)||"en-GB"; r.interimResults=false; r.maxAlternatives=3;
  out.innerHTML=`<p><b>Parla ora…</b> pronuncia la frase in inglese.</p>`;
  let got=false;
  r.onresult=e=>{ got=true;
    const alts=[...e.results[0]].map(x=>x.transcript);
    const best=alts.map(t=>({ t, m:matchWords(it.en,t) })).sort((x,y)=>y.m.score-x.m.score)[0];
    const pct=Math.round(best.m.score*100);
    out.innerHTML=`<p><b>${pct}%</b> delle parole riconosciute ${pct>=90?"— ottimo.":pct>=70?"— buono, ripeti le parole sottolineate.":"— riascolta e rallenta."}</p>
      <p class="words">${best.m.words.map((w,i)=>`<span class="${best.m.ok.has(i)?"ok":"miss"}">${esc(w)}</span>`).join(" ")}</p>
      <p class="small muted">Hai detto: “${esc(best.t)}”. Il riconoscimento misura l'intelligibilità, non l'accento.</p>`;
    markActivity(); save();
  };
  r.onerror=e=>{ out.innerHTML=`<p class="small muted">Errore microfono/riconoscimento: ${esc(e.error)}</p>`; };
  r.onend=()=>{ if(!got && !out.querySelector(".muted")) out.innerHTML=`<p class="small muted">Nessuna voce rilevata. Riprova.</p>`; };
  try{ r.start(); }catch(e){}
}

/* ---------------- Tracciamento automatico dell'ascolto ----------------
   Senza azioni da parte tua: quante volte ascolti una frase prima di guardare il testo, se usi il lento,
   quanto tempo ci passi. Insieme a dettati e ripassi, stimano livello e difficoltà. */
function evOf(id){ return S.ev[id] || (S.ev[id]={}); }
function track(it, k){ if(!it || !SENT[it.id]) return; const ev=evOf(it.id); ev[k]=(ev[k]||0)+1;
  const e=$("#en-text"); if(k==="plays" && e && e.classList.contains("blind") && ev.pre0==null) ev.pre=(ev.pre||0)+1; }
function revealed(it){ if(!it || !SENT[it.id]) return; const ev=evOf(it.id); if(ev.pre0==null){ ev.pre0=ev.pre||0; ev.slow0=ev.slow||0; save(); } }
/* Punteggio di comprensione 0-100 per frase, dal segnale più affidabile disponibile. */
function compScore(id){
  const d=S.dict[id]; if(d) return d.first;
  if(S.comp[id]!=null) return S.comp[id]*45+5;
  const ev=S.ev[id]; if(ev && ev.pre0>0){ return Math.max(25, 90 - 15*(ev.pre0-1) - (ev.slow0>0?10:0)); }
  return null;
}
function levelEstimate(){
  const pts=[]; // [wpm, score]
  for(const id of Object.keys(SENT)){ const it=SENT[id]; if(it.unit.track!=="ted") continue; const sc=compScore(id); if(sc!=null) pts.push([it.unit.src.wpm, sc]); }
  const tech=Object.keys(SENT).filter(id=>SENT[id].unit.track==="tech").map(compScore).filter(v=>v!=null);
  for(const [uid,f] of Object.entries(S.full)){ const u=UNITS[unitIdx(uid)]; if(!u) continue;
    for(const [kk,x] of Object.entries(f)){ if(kk.startsWith("peek") || !x || x.r==null) continue; const sc=[25,55,85][x.r]-(x.peek?10:0);
      if(u.src && u.src.wpm) pts.push([u.src.wpm, sc], [u.src.wpm, sc]); else tech.push(sc, sc); } } // peso doppio: è ascolto reale continuo
  const g={}; for(const [id,c] of Object.entries(S.cards)){ const it=SENT[id]; if(!it || trackOf(it.unit)!=="grammar" || !c.last) continue;
    const l=it.unit.level; (g[l]||(g[l]={ n:0, ok:0 })).n++; if(!(c.lapses>0) && c.reps>=2) g[l].ok++; }
  const n=pts.length+tech.length;
  if(n<5) return { ready:false, n, grammar:g };
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const all=[...pts.map(p=>p[1]), ...tech], score=Math.round(avg(all));
  const wpm=pts.length?Math.round(avg(pts.map(p=>p[0]))):null;
  const band = score>=85 && (wpm||150)>=160 ? "C1" : score>=75 ? "B2" : score>=60 ? "B1+" : "B1";
  return { ready:true, n, score, wpm, band, grammar:g };
}

/* ---------------- Dettato ---------------- */
function checkDict(it){
  const typed=$("#dict-in").value.trim(); if(!typed){ toast("Scrivi prima quello che hai sentito."); return; }
  const m=matchWords(it.en, typed), pct=Math.round(m.score*100);
  const missed=m.words.filter((w,i)=>!m.ok.has(i));
  const prev=S.dict[it.id];
  S.dict[it.id]={ score:pct, at:Date.now(), n:(prev?prev.n:0)+1, first: prev ? prev.first : pct, missed };
  if(!prev) missed.forEach(w=>{ S.miss[w]=(S.miss[w]||0)+1; });
  markActivity(); save();
  $("#dict-out").innerHTML=`<p><b>${pct}%</b> ${pct>=90?"— ottimo.":pct>=70?"— buono: guarda le parole sottolineate.":"— normale all'inizio: riascolta a velocità lenta e riprova."}</p>
    <p class="words">${m.words.map((w,i)=>`<span class="${m.ok.has(i)?"ok":"miss"}">${esc(w)}</span>`).join(" ")}</p>
    ${missed.length?`<p class="small muted">Perse: ${esc(missed.join(", "))}. ${hintFor(missed)}</p>`:""}`;
  revealed(it); const e=$("#en-text"); if(e) e.classList.remove("blind");
  const tb=$("#tech-box"); if(tb) tb.hidden=false;
  const cb=$("#comp-box"); if(cb && it.tech && S.comp[it.id]==null) cb.hidden=false;
}
const FUNC=new Set("a an the of to in on at for and or but that it is was be been have has had do does did you we they he she i my your our their this these those there what if as so with from by will would can could should might must going gonna got just".split(" "));
function hintFor(missed){
  const f=missed.filter(w=>FUNC.has(w)).length;
  return f>=missed.length/2 ? "Sono soprattutto parole grammaticali brevi: nel parlato americano si riducono (to → tə, of → ə, and → n). Leggi la sezione “Come suona”." : "Sono parole di contenuto: probabilmente lessico nuovo o pronuncia non attesa. Ripetile in shadowing lento.";
}

/* ---------------- Difficoltà: aggregati usati dalla pagina e dal giro giornaliero ---------------- */
function aggregates(){
  const byUnit={};
  const add=(u,k,v)=>{ const a=byUnit[u.id]||(byUnit[u.id]={ id:u.id, title:u.title, track:trackOf(u), wpm:u.src&&u.src.wpm||null, dict:[], comp:[], lapses:0, hard:0 }); a[k].push?a[k].push(v):a[k]+=v; };
  for(const [id,d] of Object.entries(S.dict)){ const it=SENT[id]; if(it) add(it.unit,"dict",d.first); }
  for(const [id,c] of Object.entries(S.comp)){ const it=SENT[id]; if(it) add(it.unit,"comp",c); }
  for(const [id,c] of Object.entries(S.cards)){ const it=SENT[id]; if(it){ add(it.unit,"lapses",c.lapses||0); if((c.lapses||0)>0 || c.ef<2.2) add(it.unit,"hard",1); } }
  const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null;
  const units=Object.values(byUnit).map(a=>({ id:a.id, title:a.title, track:a.track, wpm:a.wpm,
    dictAvg:avg(a.dict), dictN:a.dict.length, compAvg:a.comp.length?Math.round(avg(a.comp.map(v=>v*50))):null, compN:a.comp.length, lapses:a.lapses, hard:a.hard }));
  const topMissed=Object.entries(S.miss).sort((a,b)=>b[1]-a[1]).slice(0,25);
  const hardIds=Object.keys(SENT).filter(id=>(S.dict[id]&&S.dict[id].score<80) || (S.cards[id]&&(S.cards[id].lapses||0)>=1) || S.comp[id]===0 || (compScore(id)!=null && compScore(id)<60))
    .sort((a,b)=>((S.dict[a]||{}).score??100)-((S.dict[b]||{}).score??100));
  return { units, topMissed, hardIds };
}
/* Andamento del voto della voce, giorno per giorno. */
function voiceTrend(){
  const days=Object.entries(S.vhist||{}).filter(([,d])=>d.n>0).sort((a,b)=>a[0]<b[0]?-1:1)
    .map(([k,d])=>({ day:k, n:d.n, avg:Math.round(d.sum/d.n), words:d.wn?Math.round(d.w/d.wn):null, rhythm:d.rn?Math.round(d.r/d.rn):null, best:d.best }));
  const avgOf=a=>{ const n=a.reduce((x,d)=>x+d.n,0); return n?Math.round(a.reduce((x,d)=>x+d.avg*d.n,0)/n):null; };
  const k=Math.min(3,Math.floor(days.length/2)), first=k?avgOf(days.slice(0,k)):null, last=avgOf(days.slice(-(k||1)));
  return { days, first, last, delta: days.length>=4 && first!=null && last!=null ? last-first : null };
}
function voiceTrendHTML(){
  const t=voiceTrend(); if(!t.days.length) return "";
  const show=t.days.slice(-14), w=Math.max(8, Math.floor(280/show.length));
  const bars=show.map(d=>`<div class="vbar" title="${d.day}: ${d.avg} (${d.n} ripetizioni)"><i style="height:${Math.max(4,d.avg)}%" class="${d.avg>=80?"ok":d.avg>=60?"mid":"low"}"></i><span>${d.avg}</span><small>${d.day.slice(8)}/${d.day.slice(5,7)}</small></div>`).join("");
  return `<div class="card"><div class="tag">Voto della voce nel tempo</div>
    <div class="vbars">${bars}</div>
    <p class="small" style="margin:.5em 0 0">${t.delta!=null?`Primi giorni di studio: <b>${t.first}</b> → ultimi giorni: <b>${t.last}</b> (${t.delta>=0?"+":""}${t.delta}).`:`Media di oggi o dei primi giorni: ${t.last}. Il confronto compare dopo 4 giorni con voti.`} ${(d=>d?`Oggi: ${d.avg} su ${d.n} ripetizioni${d.words!=null?`, parole ${d.words}%`:""}${d.rhythm!=null?`, ritmo ${d.rhythm}%`:""}.`:"")(t.days.find(d=>d.day===dayKey()))}</p></div>`;
}
function coachSummary(){
  const a=aggregates();
  const evs=Object.values(S.ev).filter(e=>e.pre0!=null);
  const vv=Object.values(S.voice||{});
  const voiceAgg = vv.length ? { sentences:vv.length, avgLast:Math.round(vv.reduce((a,x)=>a+x.last,0)/vv.length), avgWords: (w=>w.length?Math.round(w.reduce((a,b)=>a+b,0)/w.length):null)(vv.map(x=>x.words).filter(x=>x!=null)), avgRhythm:Math.round(vv.reduce((a,x)=>a+(x.rhythm||0),0)/vv.length) } : null;
  return { updated:Date.now(), learned:Object.keys(S.cards).length, streak:streak(), level:levelEstimate(), voice:voiceAgg, voiceTrend:voiceTrend().days.slice(-30),
    voiceWeak:Object.entries(S.voice||{}).filter(([id,x])=>SENT[id] && x.best<65).slice(0,20).map(([id,x])=>({ id, en:SENT[id].en, best:x.best, words:x.words, rhythm:x.rhythm })),
    listening:{ items:evs.length, avgListensBeforeText: evs.length? +(evs.reduce((a,e)=>a+e.pre0,0)/evs.length).toFixed(2) : null, slowShare: evs.length? +(evs.filter(e=>e.slow0>0).length/evs.length).toFixed(2) : null },
    units:a.units, topMissed:a.topMissed,
    tedProgress:UNITS.filter(u=>u.full).map(u=>({ id:u.id, blocks:u.full.length, done:progOf(u).b, lastDay:progOf(u).day })),
    full:Object.entries(S.full).map(([uid,f])=>{ const u=UNITS[unitIdx(uid)], r=Object.entries(f).filter(([k,x])=>!k.startsWith("peek") && x && x.r!=null).map(([,x])=>x); return { id:uid, title:u?u.title:uid, wpm:u&&u.src?u.src.wpm||null:null, blocks:u&&u.full?u.full.length:1, rated:r.length, avg: r.length? +(r.reduce((s,x)=>s+x.r,0)/r.length).toFixed(2) : null, peeked:r.filter(x=>x.peek).length,
      pieces:Object.entries(f).filter(([k,x])=>!k.startsWith("peek") && k!=="rev" && x).map(([k,x])=>({ k:+k, r0:x.r0??null, r:x.r??null, q0:x.q0??null, q1:x.q1??null, nq:u?quizOf(u,+k).length:0, gram:x.gram??null, gramWrong:x.gramWrong||null, cloze:x.cloze??null })) }; }), hard:a.hardIds.slice(0,40).map(id=>({ id, en:SENT[id].en, dict:S.dict[id]?S.dict[id].score:null, comp:S.comp[id]??null, lapses:S.cards[id]?S.cards[id].lapses||0:0, missed:S.dict[id]?S.dict[id].missed:[] })) };
}
function vStats(){
  const a=aggregates(), auth=a.units.filter(u=>u.track!=="grammar"), gram=a.units.filter(u=>u.track==="grammar" && u.lapses>0).sort((x,y)=>y.lapses-x.lapses);
  const cell=v=>v==null?`<span class="muted">—</span>`:`${v}%`;
  const lv=levelEstimate();
  $("#app").innerHTML=`<h1>Le tue difficoltà</h1>
  <div class="card">${lv.ready?`<div class="tag">Livello di ascolto stimato</div><div class="stat-big">${lv.band}</div>
    <p class="small muted" style="margin:0">Comprensione media ${lv.score}% su ${lv.n} frasi${lv.wpm?`, a ${lv.wpm} parole/min in media`:""}. È una stima automatica: si affina con ogni sessione.</p>`
    :`<div class="tag">Livello di ascolto stimato</div><p style="margin:.3em 0">Servono ancora ${5-lv.n} frasi ascoltate dei talk TED per una prima stima.</p><p class="small muted" style="margin:0">Non devi fare nulla di speciale: l'app registra da sola quante volte ascolti prima di guardare il testo.</p>`}
    ${Object.keys(lv.grammar).length?`<p class="small" style="margin:.6em 0 0">Grammatica ripassata, frasi solide: ${["B1","B2","C1"].filter(l=>lv.grammar[l]).map(l=>`${l} ${lv.grammar[l].ok}/${lv.grammar[l].n}`).join(" · ")}</p>`:""}</div>
  <p class="muted small">Calcolate da dettati, autovalutazioni e ripassi. Il giro giornaliero le legge per scegliere il talk successivo e le frasi di rinforzo.</p>
  <div class="row"><button class="pri" data-act="drill" ${a.hardIds.length?"":"disabled"}>Allenamento mirato (${Math.min(a.hardIds.length,10)} frasi)</button><button data-act="copysum">📋 Copia riepilogo per Claude</button></div>
  <textarea id="sumbox" class="small" rows="8" hidden readonly style="width:100%"></textarea>
  ${(()=>{ const vv=Object.entries(S.voice||{}).filter(([id])=>SENT[id]); if(!vv.length) return HAS_MIC?`<h2>La tua voce</h2><p class="muted">Ancora nessun voto: fai uno shadowing e ripeti ad alta voce nelle pause.</p>`:""; const avg=k=>{ const a=vv.map(([,x])=>x[k]).filter(x=>x!=null); return a.length?Math.round(a.reduce((p,q)=>p+q,0)/a.length):null; };
    const weak=vv.sort((a,b)=>a[1].best-b[1].best).slice(0,5);
    const impr=vv.filter(([,x])=>x.first!=null && x.n>=2).map(([id,x])=>[id,x.best-x.first]).sort((a,b)=>b[1]-a[1]).slice(0,3);
    return `<h2>La tua voce</h2>${voiceTrendHTML()}${impr.length&&impr[0][1]>0?`<div class="card small"><div class="tag">Frasi migliorate di più (primo voto → migliore)</div>${impr.filter(x=>x[1]>0).map(([id,d])=>`<div>${esc(SENT[id].en.slice(0,70))}${SENT[id].en.length>70?"…":""} <b>${S.voice[id].first} → ${S.voice[id].best}</b></div>`).join("")}</div>`:""}<div class="card"><div class="row"><div><div class="tag">Voto medio</div><div class="stat-big">${avg("last")}</div></div><div class="small">Parole ${avg("words")!=null?avg("words")+"%":"—"} · Ritmo ${avg("rhythm")!=null?avg("rhythm")+"%":"—"} · ${vv.length} frasi</div></div>
      <p class="small muted" style="margin:.5em 0 0">Più difficili da riprodurre:</p>${weak.map(([id,x])=>`<div class="small">${esc(SENT[id].en.slice(0,70))}${SENT[id].en.length>70?"…":""} <b>${x.best}</b></div>`).join("")}</div>`; })()}
  <h2>Comprensione per oratore</h2>
  ${auth.length?`<div class="card tbl"><table><thead><tr><th>Oratore</th><th>Parole/min</th><th>Dettato</th><th>Capito al 1° ascolto</th></tr></thead><tbody>
    ${auth.map(u=>`<tr><td>${esc(u.title.split(" · ")[0].split(" (")[0])}</td><td>${u.wpm||"—"}</td><td>${cell(u.dictAvg)}</td><td>${cell(u.compAvg)}</td></tr>`).join("")}</tbody></table></div>`
   :`<p class="muted">Ancora nessun dato: fai il dettato sulle frasi dei talk TED.</p>`}
  <h2>Parole che perdi più spesso</h2>
  ${a.topMissed.length?`<p class="words">${a.topMissed.map(([w,n])=>`<span class="miss">${esc(w)} ×${n}</span>`).join(" ")}</p><p class="small muted">${hintFor(a.topMissed.map(x=>x[0]))}</p>`:`<p class="muted">Nessun dettato ancora.</p>`}
  <h2>Grammatica: unità con più errori nei ripassi</h2>
  ${gram.length?`<div class="card">${gram.slice(0,8).map(u=>`<div class="sent"><a href="#" data-act="go" data-to="unit/${u.id}">${esc(u.title)}</a> <span class="small muted">· ${u.lapses} errori</span></div>`).join("")}</div>`:`<p class="muted">Nessun errore registrato nei ripassi.</p>`}`;
}

/* ---------------- Router ---------------- */
let NAV={ v:"home", arg:null };
const parts = () => [NAV.v, NAV.arg];
const view = () => NAV.v;
function go(to){ const i=to.indexOf("/"); NAV = i<0 ? { v:to, arg:null } : { v:to.slice(0,i), arg:to.slice(i+1) }; render(); }
const inSession = () => (NAV.v==="speakgo" && C && C.res && C.res.length>0) || (NAV.v==="learn" && L) || (NAV.v==="review" && R && R.done>0) || ((NAV.v==="sentgo"||NAV.v==="nwordgo") && P && P.done>0);
let L=null, R=null; // sessioni: apprendimento e ripasso
function render(){
  stopAll(); if(!(NAV.v==="learn" || NAV.v==="review" || NAV.v==="sentgo" || NAV.v==="nwordgo")) releaseMic();
  const [v,arg]=parts();
  const sy=document.getElementById("sync"); if(sy) sy.textContent=SYNC.status;
  document.body.dataset.v = (v==="sentgo"||v==="keep"||v==="keepgo") ? "sent" : (v==="nwordgo"||v==="words") ? "nword" : v==="speakgo" ? "speak" : (v==="unit"||v==="learn"||v==="cum"||v==="first"||v==="quiz"||v==="gram"||v==="cloze"||v==="full") ? "path" : v;
  document.querySelectorAll("#nav a, .top .ico").forEach(a=>a.classList.toggle("on", a.dataset.v===v || (v==="sentgo"||v==="keep"||v==="keepgo") && a.dataset.v==="sent" || (v==="nwordgo"||v==="words") && a.dataset.v==="nword" || v==="speakgo" && a.dataset.v==="speak" || (v==="unit"||v==="learn") && a.dataset.v==="path"));
  const n=dueIds().length; $("#due-badge").textContent = n||"";
  const views={ relisten:()=>{ $("#app").innerHTML=`<p class="small"><a href="#" data-act="go" data-to="review">← Ripasso</a></p>${relistenHTML()||"<p class='muted'>Nessun pezzo completato ancora.</p>"}`; }, quiz:vQuiz, gram:vGram, first:vFirst, cloze:vCloze, cum:vCum, full:vFull, stats:vStats, home:vHome, path:vPath, unit:vUnit, learn:vLearnStart, review:vReviewStart, speak:vSpeak, speakgo:vSpeakGo, sent:vSent, sentgo:vSentGo, nword:vNword, nwordgo:vNwordGo, keep:vSent, keepgo:vSentGo, words:vNwordGo, yt:vYT, settings:vSettings };
  (views[v]||vHome)(arg);
  window.scrollTo(0,0);
}

/* ---------------- Viste ---------------- */
/* ----- New sentences e New words: frasi di lavoro di tutti i giorni e parole difficili, allenate come lo shadowing -----
   Ogni scheda: richiamo (dall'italiano), poi ascolto + shadowing con il voto della voce, poi la valutazione
   che programma il ripasso a intervalli. Prima le cose dei talk già studiati e quelle che ti sono costate di più. */
const KEEP_N=8;
const studiedTalk = u => progOf(u).b>0 || u.s.some((_,i)=>shadowed(`${u.id}-${i+1}`));
const WLIST = () => { const seen=new Set(), out=[];
  for(const w of [...(typeof WORDS!=="undefined"?WORDS:[]), ...UNITS.filter(u=>u.full).flatMap(u=>(u.words||[]).map(x=>({...x, u:u.id})))])
    if(UNITS.some(u=>u.id===w.u) && !seen.has(w.w)){ seen.add(w.w); out.push(w); }
  return out; };
const blank = (text, w) => esc(text).replace(new RegExp(`\\b${w}\\b`,"i"), m=>"_".repeat(Math.max(4,m.length)));
function wordEx(w){ const re=new RegExp(`\\b${w.w.replace(/[^a-z'-]/gi,"")}\\b`,"i");
  if(w.sid && SENT[w.sid] && re.test(SENT[w.sid].en)) return SENT[w.sid];
  for(const u of [UNITS.find(u=>u.id===w.u), ...UNITS.filter(u=>u.full)]){ if(!u) continue; const i=u.s.findIndex(x=>re.test(x[0])); if(i>=0) return SENT[`${u.id}-${i+1}`]; }
  return null; }
function hl(text, w){ return esc(text).replace(new RegExp(`\\b(${w})\\b`,"i"),"<b class=\"hlw\">$1</b>"); }
/* Frasi: la versione «per il tuo lavoro» di ogni frase chiave (voce chiara pre-generata), con la frase del talk come modello. */
function SLIST(){
  const out=[];
  for(const u of UNITS.filter(u=>u.full)) u.s.forEach((x,i)=>{ const sid=`${u.id}-${i+1}`, e=x[3]||{};
    if(!e.key || !e.reuse || !SENT[sid]) return;
    const v=S.voice[sid], diff=(v&&v.best!=null?100-v.best:30) + ((S.cards[sid]||{}).lapses||0)*15;
    out.push({ id:sid+"r", sid, en:e.reuse, it:(typeof REUSE_IT!=="undefined"&&REUSE_IT[e.reuse])||"", build:e.build||"", type:"tts", unit:u, studied:studiedTalk(u), diff }); });
  return out; }
/* Parole: quelle che non ti ha riconosciuto il microfono o che hai perso nei dettati (le tue difficoltà), più quelle scelte dai talk. */
const tooEasy = w => w.length<4 || FUNC.has(w) || !/^[a-z][a-z'-]+$/.test(w);
function NWLIST(){
  const cur=WLIST(), byW=new Map(cur.map(w=>[w.w,{...w, n:0}]));
  const add=(w,n,sid)=>{ w=String(w).toLowerCase(); if(tooEasy(w)) return; const o=byW.get(w) || { w, u:sid&&SENT[sid]?SENT[sid].unit.id:null, it:"", use:"", n:0, sid };
    o.n+=n; if(!o.sid && sid) o.sid=sid; byW.set(w,o); };
  for(const [w,o] of Object.entries(S.wmiss||{})) add(w, o.n||1, o.id);
  for(const [w,n] of Object.entries(S.miss||{})) add(w, n, null);
  return [...byW.values()].map(w=>{ const ex=wordEx(w); if(!ex) return null; const u=w.u||ex.unit.id; return { ...w, u, hard:w.n>0, studied:studiedTalk(UNITS.find(x=>x.id===u)) }; }).filter(Boolean); }
/* Coda del giorno: prima i ripassi in scadenza, poi le nuove (max KEEP_N): difficili e dei talk studiati per prime. */
function planQueue(list, cards, rank){ const end=addDays(1), due=list.filter(x=>cards[x.key]&&cards[x.key].due<end).sort((a,b)=>cards[a.key].due-cards[b.key].due), fresh=list.filter(x=>!cards[x.key]).sort(rank);
  return [...due, ...fresh.slice(0, Math.max(0, KEEP_N-due.length))].map(x=>x.key); }
const sRank = (a,b) => (b.studied-a.studied) || (b.diff-a.diff);
const wRank = (a,b) => (b.hard-a.hard) || (b.n-a.n) || (b.studied-a.studied);
function newPlan(){ const sl=SLIST().map(x=>({...x,key:x.id})), wl=NWLIST().map(x=>({...x,key:x.w})), sc=S.scards||{}, wc=S.wcards||{}, end=addDays(1);
  return { sl, wl, sKnown:sl.filter(x=>sc[x.key]).length, wKnown:wl.filter(x=>wc[x.key]).length, wHard:wl.filter(x=>x.hard).length,
    sDue:sl.filter(x=>sc[x.key]&&sc[x.key].due<end).length, wDue:wl.filter(x=>wc[x.key]&&wc[x.key].due<end).length }; }
function vSent(){
  const k=newPlan(), sc=S.scards||{};
  const rows=k.sl.slice().sort((a,b)=>(!!sc[a.key])-(!!sc[b.key]) || sRank(a,b)).map(x=>`<div class="sent keepr"><div>${sc[x.key]?"✓ ":""}<b>${esc(x.en)}</b> <button class="mini" data-act="saysent" data-id="${esc(x.id)}">🔊</button></div>${x.it?`<div class="small muted">🇮🇹 ${esc(x.it)}</div>`:""}<div class="small muted">🎧 ${esc(shortName(x.unit))}${x.studied?"":" · talk non ancora studiato"}</div></div>`).join("");
  $("#app").innerHTML=`<h1>🗣 New sentences</h1>
  <p class="muted">Frasi da usare ogni giorno al lavoro, costruite sulle strutture dei talk. Come nello shadowing: le dici dall'italiano, le ascolti, le ripeti con il voto della voce, poi il ripasso a intervalli le riporta quando stai per dimenticarle. Ogni giorno ${KEEP_N} nuove più quelle in scadenza.</p>
  <div class="card daily row" style="justify-content:space-between;gap:10px"><div><b>${k.sKnown}/${k.sl.length}</b> frasi avviate${k.sDue?` · <b>${k.sDue}</b> da ripassare oggi`:""}</div><a class="btn pri" href="#" data-act="go" data-to="sentgo">🔁 Allenati</a></div>
  <div class="card">${rows||"<p class='muted'>Nessuna frase ancora.</p>"}</div>`;
}
function vNword(){
  const k=newPlan(), wc=S.wcards||{};
  const row=w=>{ const ex=wordEx(w); return `<div class="sent keepr"><div>${wc[w.w]?"✓ ":""}<b>${esc(w.w)}</b> ${w.hard?`<span class="tag" style="margin:0">difficile ×${w.n}</span> `:""}<span class="small muted">${w.it?esc(w.it):""}</span> <button class="mini" data-act="sayw" data-w="${esc(w.w)}">🔊</button></div>${ex?`<div class="small">🎧 <i>${hl(ex.en,w.w)}</i></div>`:""}${w.use?`<div class="small">💼 <i>${esc(w.use)}</i></div>`:""}</div>`; };
  const hard=k.wl.filter(w=>w.hard).sort(wRank), rest=k.wl.filter(w=>!w.hard).sort((a,b)=>(!!wc[a.w])-(!!wc[b.w]) || wRank(a,b));
  $("#app").innerHTML=`<h1>🔤 New words</h1>
  <p class="muted">Le parole che devi conoscere: prima quelle che nello shadowing il microfono non ti ha riconosciuto o che hai perso nei dettati, poi quelle importanti dei talk. Per ognuna: la richiami, la ripeti con il voto, la senti nella frase del talk e la alleni dentro la frase.</p>
  <div class="card daily row" style="justify-content:space-between;gap:10px"><div><b>${k.wKnown}/${k.wl.length}</b> parole avviate · <b>${k.wHard}</b> difficili per te${k.wDue?` · <b>${k.wDue}</b> da ripassare oggi`:""}</div><a class="btn pri" href="#" data-act="go" data-to="nwordgo">🔁 Allenati</a></div>
  ${hard.length?`<h2>Difficili per te</h2><div class="card">${hard.map(row).join("")}</div>`:`<p class="small muted">Le parole difficili compaiono qui da sole quando fai lo shadowing con il voto o i dettati.</p>`}
  <h2>Dai talk</h2><div class="card">${rest.map(row).join("")}</div>`;
}
/* Sessione comune: P.items, P.idx, P.sub ("main" o "ctx" = frase del talk), P.shown. cur() restituisce l'elemento da allenare. */
let P=null;
function sentItem(key){ const x=SLIST().find(s=>s.id===key); return x; }
function wordData(key){ return NWLIST().find(w=>w.w===key) || { w:key, it:"", use:"" }; }
function pCur(){
  if(!P) return null; const key=P.q[P.idx]; if(key==null) return null;
  if(P.kind==="s"){ const x=sentItem(key); if(!x) return null; return P.sub==="ctx" ? SENT[x.sid] : x; }
  const w=wordData(key), ex=wordEx(w);
  return P.sub==="ctx" && ex ? ex : { id:"w:"+w.w, en:w.w, it:w.it||"", type:"tts" };
}
function vSentGo(){ const k=newPlan(); P={ kind:"s", q:planQueue(k.sl, S.scards||(S.scards={}), sRank), idx:0, shown:false, sub:"main", done:0 }; renderP(); }
function vNwordGo(){ const k=newPlan(); P={ kind:"w", q:planQueue(k.wl, S.wcards||(S.wcards={}), wRank), idx:0, shown:false, sub:"main", done:0 }; renderP(); }
function renderP(){
  stopAll();
  const back=P.kind==="s"?"sent":"nword", label=P.kind==="s"?"🗣 New sentences":"🔤 New words", cards=P.kind==="s"?S.scards:S.wcards;
  if(P.idx>=P.q.length){ $("#app").innerHTML=`<div class="card"><h1>${P.done?"Allenamento completato":"Niente in scadenza"}</h1><p>${P.done?`${P.done} ${P.kind==="s"?"frasi":"parole"} fatte. Usane due oggi in una mail o in riunione.`:"Torna domani."}</p><div class="row"><a class="btn pri" href="#" data-act="go" data-to="${back}">← ${label}</a><a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div></div>`; return; }
  const key=P.q[P.idx], c=cards[key];
  const grades=[["Di nuovo","1 g",1],["Difficile",fmtDays(schedule(c||newCard(),2).interval),2],["Bene",fmtDays(schedule(c||newCard(),3).interval),3],["Facile",fmtDays(schedule(c||newCard(),4).interval),4]];
  let front, after="";
  if(P.kind==="s"){ const x=sentItem(key), t=SENT[x.sid];
    front=`<div class="tag">${esc(shortName(x.unit))}</div><div class="it-big">🇮🇹 ${esc(x.it||t.it)}</div>${x.build?`<div class="small muted">Struttura: <i>${esc(x.build)}</i></div>`:""}`;
    if(P.shown){ const it=pCur();
      front+=`<div class="row" style="gap:6px;margin:8px 0"><button class="mini ${P.sub==="main"?"pri":""}" data-act="psub" data-s="main">💼 La frase di lavoro</button><button class="mini ${P.sub==="ctx"?"pri":""}" data-act="psub" data-s="ctx">🎧 La frase del talk (voce originale)</button></div>
        <div id="en-text" class="big">${esc(it.en)}</div><div class="it" id="it-text" hidden>${esc(it.it||"")}</div>`;
      after=P.sub==="main"?`<div class="note small">Modello dal talk: <i>${esc(t.en)}</i></div>`:""; } }
  else { const w=wordData(key), ex=wordEx(w);
    front=`${w.u?`<div class="tag">${esc(shortName(UNITS.find(u=>u.id===w.u)))}</div>`:""}${w.hard?`<span class="tag">difficile per te ×${w.n}</span>`:""}
      ${w.it?`<div class="it-big">🇮🇹 ${esc(w.it)}</div>`:""}${!P.shown&&ex?`<div class="big" style="font-size:1.15em">${blank(ex.en,w.w)}</div><div class="small muted">🇮🇹 ${esc(ex.it)}</div>`:""}`;
    if(P.shown){ const it=pCur();
      front+=`<div class="row" style="gap:6px;margin:8px 0"><button class="mini ${P.sub==="main"?"pri":""}" data-act="psub" data-s="main">🔤 La parola</button>${ex?`<button class="mini ${P.sub==="ctx"?"pri":""}" data-act="psub" data-s="ctx">🎧 Dentro la frase del talk</button>`:""}</div>
        <div id="en-text" class="big">${P.sub==="ctx"?hl(it.en,w.w):esc(it.en)}</div><div class="it" id="it-text" hidden>${esc(it.it||"")}</div>`;
      after=w.use?`<div class="note small"><b>Al lavoro:</b> ${hl(w.use,w.w)} <button class="mini" data-act="sayuse">▶</button></div>`:""; } }
  $("#app").innerHTML=`<p class="small"><a href="#" data-act="go" data-to="${back}">← Esci</a> · ${label} · ${P.idx+1}/${P.q.length}</p>
  <div class="card">${front}
    ${P.shown?`${controls(true)}${after}<h3>Ti è venuta prima di vederla?</h3><div class="grades">${grades.map(g=>`<button class="g${g[2]}" data-act="pgrade" data-g="${g[2]}">${g[0]}<small>${g[1]}</small></button>`).join("")}</div>`
      :`<p class="muted">${P.kind==="s"?"Dilla in inglese ad alta voce, poi controlla.":w0hint(key)}</p><button class="pri" data-act="preveal">Mostra e ascolta</button>`}
  </div>`;
}
const w0hint = key => wordData(key).it ? "Di' la parola inglese ad alta voce, poi controlla." : "Quale parola manca? Dilla ad alta voce, poi controlla.";
/* Parole: voce chiara pre-generata (audio/words.mp3); per le parole difficili senza file, la voce del telefono. */
const sayWord = w => say("w:"+w, w, 1, true);

/* ----- Coach locale: consiglio del giorno calcolato sul telefono, senza sincronizzazione ----- */
const LAB=["poco","metà","quasi tutto"];
const curTed = () => { const T=UNITS.filter(u=>u.full), l=T.find(u=>u.id===S.lastTed && !unitDone(u)); return l || T.slice().reverse().find(u=>!unitDone(u)) || T.slice(-1)[0]; };
const shortName = u => u.title.split(" · ")[0];
function tedList(){
  const T=UNITS.filter(u=>u.full), open=T.filter(u=>!unitDone(u)).reverse(), done=T.filter(unitDone);
  if(!open.length) return " — tutti completati: il prossimo arriva domattina.";
  return `<div style="margin-top:6px">${open.map(u=>{ const st=tedState(u), fresh=!progOf(u).b && !(S.full[u.id]||{})[0];
    return `<div class="sent row" style="justify-content:space-between;gap:8px"><span>${fresh?'<b class="tag">Nuovo</b> ':''}${esc(u.title)} <span class="small muted">· ${u.src.wpm} parole/min · pezzo ${st.k+1} di ${st.N}</span></span><a class="btn ${u===curTed()?"pri":""}" href="#" data-act="go" data-to="unit/${u.id}">Apri</a></div>`; }).join("")}${done.length?`<p class="small muted" style="margin:.3em 0 0">Completati: ${done.map(o=>`<a href="#" data-act="go" data-to="unit/${o.id}">${esc(shortName(o))}</a>`).join(" · ")}</p>`:""}</div>`;
}
/* Ultimo pezzo chiuso andato male e non ancora ripassato (né saltato): va consolidato prima del nuovo. */
function weakPiece(u){
  if(!u || !u.full) return null;
  const p=progOf(u); if(!p.b) return null;
  const k=Math.min(p.b,u.full.length)-1, f=(S.full[u.id]||{})[k]||{}, nq=quizOf(u,k).length, why=[];
  if(f.q1!=null && nq && f.q1/nq<0.6) why.push(`domande dopo il riascolto ${f.q1} su ${nq}`);
  if(f.r===0) why.push("al riascolto hai capito poco");
  if(f.cloze!=null && f.cloze<50) why.push(`parole riconosciute ${f.cloze}%`);
  if(!why.length) return null;
  if(((S.full[u.id]||{}).rev||{})[k]) return null;
  return { u, k, why };
}
function topGramWrong(){
  const c={}; for(const f of Object.values(S.full||{})) for(const [k,x] of Object.entries(f||{})){ if(k==="rev"||k.startsWith("peek")||!x||!x.gramWrong) continue; for(const [n,v] of Object.entries(x.gramWrong)) c[n]=(c[n]||0)+v; }
  return Object.entries(c).sort((a,b)=>b[1]-a[1]);
}
function coachLocal(){
  const u=curTed(); if(!u) return null;
  const w=weakPiece(u);
  if(w) return { weak:w, focus:`Il pezzo ${w.k+1} di ${shortName(u)} è da consolidare (${w.why.join(", ")}). Prima del pezzo nuovo rifai lo shadowing delle sue frasi e riascoltalo dall'inizio.` };
  const p=progOf(u), k=p.b-1, f=k>=0?((S.full[u.id]||{})[k]||{}):{}, nq=k>=0?quizOf(u,k).length:0;
  const vt=voiceTrend(), vd=vt.days.slice(-1)[0], gw=topGramWrong(), miss=Object.entries(S.miss||{}).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]);
  let focus;
  if(p.b===0 && !Object.keys(S.full[u.id]||{}).length) focus=`Si parte da ${shortName(u)} (${u.src.wpm} parole/min): primo ascolto del pezzo 1 e 5 domande, poi gli altri passi in «Oggi».`;
  else if(k>=0) focus=`Ultimo pezzo chiuso: ${k+1} di ${u.full.length}${f.q1!=null?` · domande ${f.q0!=null?f.q0+"→":""}${f.q1}/${nq}`:""}${f.r!=null?` · capito ${f.r0!=null?LAB[f.r0]+"→":""}${LAB[f.r]}`:""}${vd?` · voce ${vd.avg}${vt.delta!=null?` (${vt.delta>=0?"+":""}${vt.delta} rispetto ai primi giorni)`:""}`:""}. Oggi il pezzo ${Math.min(p.b+1,u.full.length)}.`;
  else focus=`Continua ${shortName(u)}: completa i 5 passi del pezzo aperto.`;
  let tip;
  if(gw.length && gw[0][1]>=2) tip=`La struttura che sbagli di più è «${gw[0][0]}» (${gw[0][1]} errori): nella grammatica del pezzo apri «Perché questa struttura» quando la incontri.`;
  else if(miss.length>=2) tip=`Parole che perdi più spesso: ${miss.join(", ")}. Quando le senti nello shadowing, ripeti la frase in versione lenta 🐢.`;
  else if(vd && vd.rhythm!=null && vd.rhythm<55) tip=`Il ritmo della voce è sotto 55: segui i suggerimenti sotto ogni voto e lega le parole come l'oratore.`;
  else if(vd && vd.avg<65) tip=`Voto medio della voce ${vd.avg}: rifai lo shadowing delle 3 frasi con il voto più basso (in «Difficoltà»).`;
  else tip=`Nel riascolto dall'inizio non aprire la trascrizione: è il segnale più affidabile di comprensione.`;
  return { focus, tip, u };
}
function coachCard(){
  const c=coachLocal(); if(!c) return "";
  if(c.weak){ const {u,k}=c.weak;
    return `<div class="card daily"><div class="tag">Il tuo consiglio di oggi · dai tuoi risultati</div><p style="margin:.3em 0">${esc(c.focus)}</p>
      <div class="row"><button class="pri" data-act="coachrev" data-u="${u.id}" data-k="${k}">🔁 Ripassa il pezzo ${k+1}</button><a class="btn" href="#" data-act="go" data-to="cum/${u.id}@${k}">🎧 Riascolta</a><button class="mini" data-act="coachskip" data-u="${u.id}" data-k="${k}">Salta il ripasso</button></div></div>`; }
  return `<div class="card daily"><div class="tag">Il tuo consiglio di oggi · dai tuoi risultati</div><p style="margin:.3em 0">${esc(c.focus)}</p><p class="small muted" style="margin:0">${esc(c.tip)}</p></div>`;
}
/* Riepilogo testuale da incollare nella chat con Claude: solo numeri dello studio, nessun dato personale. */
function summaryText(){
  const L=[], lv=levelEstimate(), a=aggregates();
  L.push(`Riepilogo shadowing ${dayKey()}${window.APP_VERSION?` (app ${window.APP_VERSION})`:""}`);
  L.push(`Serie: ${streak()} giorni · frasi acquisite: ${Object.keys(S.cards).filter(id=>SENT[id]).length} · ripassi in scadenza: ${dueIds().length}`);
  L.push(`Ascolto stimato: ${lv.ready?`${lv.band} (${lv.score}%${lv.wpm?`, ${lv.wpm} parole/min`:""})`:"non ancora"}`);
  for(const u of UNITS.filter(u=>u.full)){ const p=progOf(u), f=S.full[u.id]||{}; if(!p.b && !Object.keys(f).length) continue;
    L.push(`${shortName(u)} (${u.src.wpm} p/min): pezzi ${Math.min(p.b,u.full.length)}/${u.full.length}`);
    u.full.forEach((_,k)=>{ const x=f[k]; if(!x) return; const nq=quizOf(u,k).length, gw=x.gramWrong?Object.entries(x.gramWrong).map(([n,c])=>`${n}×${c}`).join(", "):"";
      L.push(`  P${k+1}: capito ${x.r0!=null?LAB[x.r0]:"–"}→${x.r!=null?LAB[x.r]:"–"} · domande ${x.q0??"–"}→${x.q1??"–"}/${nq} · grammatica ${x.gram??"–"}%${gw?` (errori: ${gw})`:""} · parole ${x.cloze??"–"}%`); }); }
  const vt=voiceTrend().days.slice(-7);
  if(vt.length) L.push(`Voce: ${vt.map(d=>`${d.day.slice(8)}/${d.day.slice(5,7)} ${d.avg}${d.rhythm!=null?` r${d.rhythm}`:""}${d.words!=null?` p${d.words}`:""} (${d.n})`).join(" · ")}`);
  if(a.topMissed.length) L.push(`Parole perse: ${a.topMissed.slice(0,12).map(([w,n])=>`${w}×${n}`).join(", ")}`);
  const dd=Object.values(S.dict||{}); if(dd.length) L.push(`Dettati: ${dd.length}, media ${Math.round(dd.reduce((s,x)=>s+x.score,0)/dd.length)}%`);
  if(DIAG.last) L.push(`Microfono: ${diagText()}`);
  return L.join("\n");
}
async function copySummary(){
  const t=summaryText(), box=$("#sumbox");
  try{ await navigator.clipboard.writeText(t); toast("Riepilogo copiato: incollalo nella chat con Claude."); }
  catch(e){ if(box){ box.hidden=false; box.value=t; box.focus(); box.select(); } toast("Seleziona il testo e copialo."); }
  if(box && box.hidden){ box.value=t; }
}
/* Backup di fine sessione: un web app non può scrivere da solo su iCloud, quindi dopo ogni giorno di studio
   la home propone il salvataggio con un tocco (foglio di condivisione di iPhone → «Salva su File»). */
const hasProgress = () => Object.keys(S.cards).length || Object.values(S.prog).some(p=>p.b>0) || Object.keys(S.wcards||{}).length;
function backupCard(){
  if(HOST!=="web") return "";
  // Sempre visibile: piena se oggi non hai ancora salvato, una riga sola se l'hai già fatto.
  if(S.lastBackup===dayKey()) return `<div class="row small" style="justify-content:space-between;margin:6px 0">✓ <span class="muted" style="flex:1">Backup di oggi salvato.</span><button class="mini" data-act="backupnow">💾 Salva di nuovo</button></div>`;
  const last=S.lastBackup ? new Date(S.lastBackup).toLocaleDateString("it-IT") : "mai";
  return `<div class="card daily row" style="justify-content:space-between;gap:10px"><span>💾 <b>Salva i progressi di oggi</b><br><span class="small muted">Ultimo backup: ${last}. Tocca, poi «Salva su File» → iCloud Drive. Per ripristinare: Impostazioni → Importa backup.</span></span><button class="pri" data-act="backupnow">Salva</button></div>`;
}
async function backupNow(){
  const name=`shadowing-backup-${dayKey()}.json`, text=JSON.stringify(S,null,1);
  const done=()=>{ S.lastBackup=dayKey(); save(); toast("Backup salvato."); if(view()==="home") render(); };
  try{
    const f=new File([text], name, { type:"application/json" });
    if(navigator.canShare && navigator.canShare({ files:[f] })){ await navigator.share({ files:[f], title:"Backup Shadowing" }); done(); return; }
  }catch(e){ if(e && e.name==="AbortError") return; }
  await download(name, text, "application/json"); done();
}
function vHome(){
  const kp=newPlan(), total=Object.keys(SENT).length, learned=Object.keys(S.cards).filter(id=>SENT[id]).length, due=dueIds().length, nu=nextUnit(), nd=curTed(), others=UNITS.filter(u=>u.full && u!==nd);
  const lv=["TED","B1","B2","C1"].map(l=>{ const us=UNITS.filter(u=>u.level===l), t=us.reduce((a,u)=>a+u.s.length,0), d=us.reduce((a,u)=>a+unitLearned(u),0);
    return `<div class="stat"><span class="lvl ${l}">${l==="TECH"?"Voci tech":l==="TED"?"TED":l}</span> <span class="small muted">${d}/${t} frasi</span><div class="bar" style="margin-top:8px"><i style="width:${t?d/t*100:0}%"></i></div></div>`; }).join("");
  $("#app").innerHTML=`
  <h1>Oggi</h1>
  ${backupCard()}
  ${coachCard()}
  ${typeof DAILY!=="undefined" && DAILY.focus?`<div class="card daily"><div class="tag">Programma del ${esc(new Date(DAILY.date).toLocaleDateString("it-IT"))}</div><p style="margin:.3em 0">${esc(DAILY.focus)}</p>${DAILY.tip?`<p class="small muted" style="margin:0">${esc(DAILY.tip)}</p>`:""}</div>`:""}
  <div class="grid">
    <div class="stat"><span class="muted small">Ripassi in scadenza</span><b>${due}</b></div>
    <div class="stat"><span class="muted small">Serie di giorni</span><b>${streak()}</b></div>
    <div class="stat"><span class="muted small">Frasi acquisite</span><b>${learned}<span class="small muted">/${total}</span></b></div>
    ${(t=>t.days.length?`<a class="stat" href="#" data-act="go" data-to="stats" style="text-decoration:none;color:inherit"><span class="muted small">Voto voce${t.delta!=null?" (andamento)":""}</span><b>${t.days[t.days.length-1].avg}${t.delta!=null?`<span class="small ${t.delta>=0?"ok":"low"}"> ${t.delta>=0?"+":""}${t.delta}</span>`:""}</b></a>`:"")(voiceTrend())}
    <a class="stat" href="#" data-act="go" data-to="stats" style="text-decoration:none;color:inherit"><span class="muted small">Ascolto stimato</span><b>${(()=>{ const l=levelEstimate(); return l.ready?l.band:"—"; })()}</b></a>
  </div>
  <div class="card">
    <h2 style="margin-top:0">Piano di oggi</h2>
    <ol class="steps">
      <li><b>Ripasso</b> — ${due? `${due} frasi da richiamare.` : "nessuna frase in scadenza."} ${due?`<a class="btn pri" href="#" data-act="go" data-to="review">Inizia ripasso</a>`:""}</li>
      <li><b>Talk TED</b> <span class="small muted">(scegli tu quale)</span>${tedList()}</li>
      <li><b>🗣 New sentences</b> — ${kp.sDue?`${kp.sDue} da ripassare oggi`:`${kp.sKnown}/${kp.sl.length} avviate`} <a class="btn" href="#" data-act="go" data-to="sentgo">Allenati</a></li>
      <li><b>🔤 New words</b> — ${kp.wDue?`${kp.wDue} da ripassare oggi`:`${kp.wKnown}/${kp.wl.length} avviate`}${kp.wHard?` · ${kp.wHard} difficili per te`:""} <a class="btn" href="#" data-act="go" data-to="nwordgo">Allenati</a></li>
      <li><b>Grammatica</b> — ${nu? `<span class="lvl ${nu.level}">${nu.level}</span> ${esc(nu.title)} <a class="btn ${due?"":"pri"}" href="#" data-act="go" data-to="unit/${nu.id}">Apri</a>` : "percorso completato."}</li>
    </ol>
    <p class="small muted">Ritmo consigliato: prima il ripasso, poi il pezzo del giorno del talk TED (ascolto, shadowing, grammatica, comprensione, riascolto dall'inizio), e una unità di grammatica ogni 1-2 giorni. Le tue difficoltà sono in <a href="#" data-act="go" data-to="stats">Difficoltà</a>. Non aprire unità nuove se i ripassi arretrati superano 40 frasi.</p>
  </div>
  ${relistenHTML()}
  <h2>Livelli</h2><div class="grid">${lv}</div>
  ${window.APP_VERSION?`<p class="small muted">Versione dell'app: ${esc(window.APP_VERSION.replace(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/,"$3/$2/$1 $4:$5 UTC"))}</p>`:""}
  <div class="card small">
    <h3 style="margin-top:0">Il metodo</h3>
    <ol class="steps">
      <li><b>Primo ascolto</b> del pezzo nuovo del talk (circa 5 minuti), voce originale, senza testo; poi 5 domande sul contenuto.</li>
      <li><b>Shadowing</b> di tutte le frasi del pezzo, in ordine: tre giri (l'ultimo senza testo), un quarto con le sole parole chiave se la frase lunga non va. Ogni ripetizione ha un voto con le parole perse e il ritmo.</li>
      <li><b>Grammatica</b> sulle frasi del pezzo, nell'ordine del discorso.</li>
      <li><b>Comprensione</b>: completi le parole che senti.</li>
      <li><b>Riascolto</b> di tutto il discorso dall'inizio fino al pezzo di oggi, poi di nuovo le domande: vedi quanto hai migliorato.</li>
      <li><b>Richiami</b>: le frasi chiave tornano dall'italiano dopo 1 giorno, poi circa 3, 8, 20 e 50 giorni.</li>
    </ol>
  </div>`;
}

function vPath(){
  let h=`<h1>Percorso</h1><p class="muted">Ogni unità si sblocca completando la precedente. ${S.settings.unlockAll?"<b>Sblocco totale attivo.</b>":""}</p>`;
  ["TED","B1","B2","C1"].forEach(l=>{
    h+= l==="TED" ? `<h2>Talk TED</h2><p class="small muted">${esc(LEVELS.TED)}</p>` : `<h2><span class="lvl ${l}">${l}</span> Grammatica</h2><p class="small muted">${esc(LEVELS[l])}</p>`;
    UNITS.forEach((u,i)=>{ if(u.level!==l) return;
      const ok=unitUnlocked(i), dueU=dueIds().filter(id=>id.startsWith(u.id+"-")).length;
      const tedP = u.full ? progOf(u).b : null, d = tedP!=null ? tedP : unitLearned(u), tot = tedP!=null ? u.full.length : u.s.length;
      h+=`<a class="unit ${ok?"":"locked"}" href="#" data-act="go" data-to="unit/${u.id}"><span class="n">${u.track==="tech"?"VOCE "+(+u.id.slice(2)):u.track==="ted"?"TED "+(+u.id.slice(4)):u.track==="prog"?"PROG "+(+u.id.slice(3)):u.id.toUpperCase()}</span>
        <span class="t">${esc(u.title)}<div class="bar" style="margin-top:6px"><i style="width:${d/tot*100}%"></i></div></span>
        <span class="p">${ok? `${d}/${tot}${tedP!=null?" pezzi":""}${dueU?` · ${dueU} da ripassare`:""}` : "🔒"}</span></a>`;
    });
  });
  $("#app").innerHTML=h;
}

function ytSearch(q){ return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`; }
function vUnit(id){
  const i=unitIdx(id), u=UNITS[i]; if(!u){ go("path"); return; }
  if(!unitUnlocked(i)){ const p=prevSame(i); $("#app").innerHTML=`<p>Unità bloccata. Completa prima <a href="#" data-act="go" data-to="unit/${p.id}">${esc(p.title)}</a>.</p>`; return; }
  if(u.full) return vTedUnit(u);
  if(u.track==="tech" || u.track==="ted") return vTechUnit(u);
  const segs=S.yt.filter(y=>y.unitId===u.id);
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="path">← Percorso</a></p>
  <h1><span class="lvl ${u.level}">${u.level}</span> ${esc(u.title)}</h1>
  <div class="card"><dl class="rules"><dt>Forma</dt><dd>${esc(u.f)}</dd><dt>Uso</dt><dd>${esc(u.u)}</dd><dt>Trappola</dt><dd>${esc(u.t)}</dd></dl></div>
  <div class="row"><a class="btn pri" href="#" data-act="go" data-to="learn/${u.id}">${unitDone(u)?"Ripeti lo shadowing":unitLearned(u)?"Continua lo shadowing":"Inizia lo shadowing"}</a>
    <span class="small muted">${unitLearned(u)}/${u.s.length} frasi acquisite</span><button class="mini" data-act="tr">🇮🇹 Mostra traduzioni</button></div>
  <div class="card">${u.s.map((x,k)=>{ const c=S.cards[`${u.id}-${k+1}`];
    return `<div class="sent"><div class="en">${esc(x[0])}</div><div class="it tr" hidden>${esc(x[1])}</div><div class="small muted">${esc(x[2])}${c?` · prossimo richiamo: ${new Date(c.due).toLocaleDateString("it-IT")}`:""}</div></div>`; }).join("")}</div>
  <p class="small muted">Ascolto autentico: la stessa struttura la ritrovi nei talk TED del <a href="#" data-act="go" data-to="path">percorso</a>, con la voce originale.</p>
  ${segs.length?`<div class="card">${segs.map(y=>`<div class="sent"><div class="en">${esc(y.en)}</div><div class="it">${esc(y.it)}</div>
     <div class="row small"><a href="#" data-act="go" data-to="learn/yt:${y.id}">Shadowing</a><span class="muted">${mmss(y.start)}–${mmss(y.end)}</span></div></div>`).join("")}</div>`:""}`;
}

/* ----- Voci della tecnologia ----- */
const ytLink = (id,t) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}${t!=null?`&t=${t}s`:""}`;
function techBox(it){
  if(!it.tech) return "";
  const x=it.x, s=it.unit.src;
  if(!x.sound){ return `<p class="small muted" style="margin-top:12px">Traduzione ufficiale TED (allineata per tempo). ${esc(s.name)}, ${esc(s.date)}.</p>`; }
  const isTed = it.unit.track==="ted";
  const when = x.t==null ? "" : isTed ? ` (circa da ${mmss(x.t)})` : s.approx ? ` (capitolo da ${mmss(x.t)})` : ` da ${mmss(x.t)}`;
  return `<dl class="rules tech">
      <dt>Come suona</dt><dd>${esc(x.sound)}</dd>
      <dt>Costruzione</dt><dd>${esc(x.build)}</dd>
      <dt>Riusala</dt><dd><i>${esc(x.reuse)}</i> <button class="mini" data-act="sayreuse" aria-label="Ascolta l'esempio">▶</button><div class="small muted">Esempio scritto per il tuo lavoro, non è una citazione.</div></dd>
    </dl>
    <div class="row small" style="margin-top:10px">
      ${useOriginal(it)||hasOrig(it)?`<button class="mini" data-act="synth">🤖 Voce chiara (sintetica)</button>`:""}
      ${isTed?`<a target="_blank" rel="noopener" href="${esc(s.talk)}">Talk su TED.com</a>`:""}
      <a target="_blank" rel="noopener" href="${esc(s.tx)}">Trascrizione</a>
    </div>
    <p class="small muted">${esc(s.name)}, ${esc(s.date)}${isTed&&x.t!=null?` · sul player TED la frase inizia a ${mmss(x.t)}; ritmo del talk ${s.wpm} parole/min`:""}.</p>`;
}
function vTechUnit(u){
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="path">← Percorso</a></p>
  <h1>${esc(u.title)}</h1>
  <p class="small muted">${esc(u.src.name)}, ${esc(u.src.date)}${u.src.wpm?` · ${u.src.wpm} parole/min`:""} · <a target="_blank" rel="noopener" href="${esc(u.src.tx)}">Trascrizione ufficiale</a></p>
  <div class="card"><dl class="rules"><dt>Come parla</dt><dd>${esc(u.f)}</dd><dt>Cosa allenare</dt><dd>${esc(u.u)}</dd><dt>Attenzione</dt><dd>${esc(u.t)}</dd></dl></div>
  <div class="row"><a class="btn ${unitDone(u)?"":"pri"}" href="#" data-act="go" data-to="learn/${u.id}">${unitDone(u)?"Ripeti":unitLearned(u)?"Continua":"Inizia"}: ascolto, comprensione, shadowing</a>
    ${unitDone(u)?`<a class="btn pri" href="#" data-act="go" data-to="full/${u.id}">🎧 Ascolto integrale (${fullStatus(u).rated}/${fullStatus(u).n})</a>`:`<span class="small muted">L'ascolto integrale si apre dopo lo shadowing.</span>`}
    <span class="small muted">${unitLearned(u)}/${u.s.length} frasi acquisite</span><button class="mini" data-act="tr">🇮🇹 Mostra traduzioni</button></div>
  <div class="card">${u.s.map((x,k)=>{ const c=S.cards[`${u.id}-${k+1}`], e=x[3]||{};
    return `<div class="sent"><div class="en">${c?esc(x[0]):"<span class='muted'>Testo nascosto fino al primo ascolto</span>"}</div><div class="it tr" hidden>${c?esc(x[1]):""}</div>
      <div class="small muted">${esc(x[2])}${e.t!=null?` · ${u.track==="ted"?"":u.src.approx?"capitolo da ":""}${mmss(e.t)}`:""}${c?` · prossimo richiamo: ${new Date(c.due).toLocaleDateString("it-IT")}`:""}</div></div>`; }).join("")}</div>
  <p class="small muted">Le frasi sono citate parola per parola dalla trascrizione ufficiale, per uso di studio personale.${HAS_YT?" Con l'audio originale attivo, il loop parte dal minuto indicato con una durata stimata: se taglia, usa il link YouTube.":" Su claude.ai i video non si incorporano: lo shadowing usa una voce americana sintetica, l'originale si apre su YouTube nel punto giusto."}</p>`;
}

/* ----- TED: percorso progressivo a pezzi con ascolto cumulativo dell'originale ----- */
function progOf(u){ return S.prog[u.id] || (S.prog[u.id]={ b:0, day:null }); }
/* Recupero una tantum (31/12/2026, progressi cancellati da Safari): i primi quattro talk, fino a Daniela Rus compresa, risultano completati. */
if(!S.mig2612){ for(const id of ["ted-01","ted-02","ted-03","ted-04"]){ const u=UNITS.find(x=>x.id===id); if(u && u.full) progOf(u).b=Math.max(progOf(u).b, u.full.length); } S.mig2612=1; save(); }
const shadowed = id => !!S.cards[id] || !!(S.ev[id] && S.ev[id].sh);
function pieceOf(u,t){ let j=0; for(let i=0;i<u.full.length;i++) if(u.full[i][2]<=t+0.5) j=i; return j; }
function blockIds(u,k){ return u.s.map((x,i)=>[`${u.id}-${i+1}`, (x[3]||{}).ot ?? (x[3]||{}).t]).filter(([,t])=>t!=null && pieceOf(u,t)===k).sort((a,b)=>a[1]-b[1]).map(([id])=>id); }
function tedState(u){
  const p=progOf(u), N=u.full.length, today=dayKey();
  const done=p.b>=N, waiting=false;
  return { p, N, done, waiting, k: done?N-1:p.b };
}
function vTedUnit(u){
  if(S.lastTed!==u.id){ S.lastTed=u.id; save(); }
  const st=tedState(u), src=u.src, k=st.k, ids=blockIds(u,k), studied=ids.every(shadowed);
  const blocks=u.full.map((b,j)=>{ const ok=j<st.p.b, now=j===st.p.b && !st.waiting && !st.done;
    return `<div class="sent row" style="justify-content:space-between"><span>${ok?"✓":now?"▶":"·"} Pezzo ${j+1} <span class="small muted">${clock(b[2])}–${clock(b[3])} · ${blockIds(u,j).length} frasi</span></span>${ok?`<span class="small muted">${(x=>x?`${x.r0!=null?["poco","metà","quasi tutto"][x.r0]+" → ":""}${["poco","metà","quasi tutto"][x.r]||""}${x.q1!=null?` · domande ${x.q0!=null?x.q0+"→":""}${x.q1}/${quizOf(u,j).length}`:""}`:"")((S.full[u.id]||{})[j])}</span>`:""}</div>`; }).join("");
  let today;
  if(st.done) today=`<div class="card daily"><b>Discorso completato.</b> <p class="small muted" style="margin:.3em 0 .6em">Riascoltalo intero ogni tanto: è il miglior test di comprensione.</p><a class="btn pri" href="#" data-act="go" data-to="cum/${u.id}@${st.N-1}">🎧 Ascolta tutto il discorso</a></div>`;
  else if(st.waiting) today=`<div class="card daily"><b>Oggi hai completato il pezzo ${st.p.b}.</b> Il pezzo ${st.p.b+1} si apre domani.
      <div class="row" style="margin-top:8px"><a class="btn" href="#" data-act="go" data-to="cum/${u.id}@${st.p.b-1}">🎧 Riascolta dall'inizio</a><button class="mini" data-act="tedforce" data-u="${u.id}">Vai avanti oggi</button></div></div>`;
  else { const f=(S.full[u.id]||{})[k]||{}, s1=f.r0!=null, sg=f.gram!=null, s3=f.cloze!=null, next = !s1?1 : !studied?2 : !sg?3 : !s3?4 : 5;
    const step=(n,done,html)=>`<li class="${done?"stepdone":n===next?"stepnow":""}">${done?"✓ ":""}${html}</li>`;
    today=`<div class="card daily"><div class="tag">Oggi</div><b>Pezzo ${k+1} di ${st.N}</b> <span class="small muted">(${clock(u.full[k][2])}–${clock(u.full[k][3])}, ${Math.round((u.full[k][3]-u.full[k][2])/60*10)/10} min)</span>
      <ol class="steps">
      ${step(1,s1,`<a class="btn ${next===1?"pri":""}" href="#" data-act="go" data-to="first/${u.id}">🎧 1° ascolto senza testo + test 1, poi 2° ascolto con trascrizione + test 2</a>${s1?` <span class="small muted">capito: ${["poco","metà","quasi tutto"][f.r0]}${f.q0!=null?` · test 1 ${f.q0}/${quizOf(u,k).length}`:""}${f.qT!=null?` · test 2 ${f.qT}/${quizOf(u,k).length}`:` · <a href="#" data-act="go" data-to="first/${u.id}@tx">2° ascolto</a>`}</span>`:""}`)}
      ${step(2,studied,ids.length?`<a class="btn ${next===2?"pri":""}" href="#" data-act="go" data-to="learn/${u.id}@${k}">🔁 Shadowing delle ${ids.length} frasi del pezzo, in ordine</a>`:`Nessuna frase in questo pezzo.`)}
      ${step(3,sg,`<a class="btn ${next===3?"pri":""}" href="#" data-act="go" data-to="gram/${u.id}">📘 Grammatica del pezzo: le strutture che usa</a>${sg?` <span class="small muted">${f.gram}%</span>`:""}`)}
      ${step(4,s3,`<a class="btn ${next===4?"pri":""}" href="#" data-act="go" data-to="cloze/${u.id}">✍ Comprensione: completa le parole che senti</a>${s3?` <span class="small muted">${f.cloze}%</span>`:""}`)}
      ${step(5,false,`<a class="btn ${next===5?"pri":""}" href="#" data-act="cumgo" data-u="${u.id}">🎧 Riascolta tutto dall'inizio fino a ${clock(u.full[k][3])}</a> <span class="small muted">poi di nuovo le domande, con le correzioni</span>`)}
      </ol>
      <p class="small muted" style="margin:0">Primo ascolto e domande per misurare quanto capisci oggi, poi il lavoro sulle frasi, poi il riascolto e le stesse domande: alla fine vedi la differenza.</p></div>`;  if(weakPiece(u)) today=coachCard()+today; }
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="path">← Percorso</a></p>
  <h1>${esc(u.title)}</h1>
  <p class="small muted">${esc(src.name)}, ${esc(src.date)}${src.wpm?` · ${src.wpm} parole/min`:""} · ${src.orig?"audio originale TED":HAS_YT?"video originale incorporato":"video originale su YouTube"}</p>
  ${today}
  <div class="card"><dl class="rules"><dt>Come parla</dt><dd>${esc(u.f)}</dd><dt>Cosa allenare</dt><dd>${esc(u.u)}</dd></dl></div>
  <h2>I pezzi</h2><div class="card">${blocks}</div>
  ${setDoneHTML(u)}
  <p class="small muted">${src.orig?`Audio e trascrizione © TED, licenza <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>, uso personale non commerciale. <a target="_blank" rel="noopener" href="${esc(src.talk)}">Talk su TED.com</a>`:`Video ufficiale riprodotto con il player YouTube; frasi citate dalla <a target="_blank" rel="noopener" href="${esc(src.tx)}">trascrizione ufficiale</a>.`}</p>`;
}
/* Recupero del percorso (es. dati cancellati da Safari): segna come fatti i pezzi già studiati e i talk precedenti. */
function setDoneHTML(u){
  const b=progOf(u).b, T=UNITS.filter(x=>x.full), before=T.slice(0, T.indexOf(u)), openBefore=before.filter(x=>!unitDone(x));
  const opts=u.full.map((_,j)=>`<button class="mini ${b===j+1?"pri":""}" data-act="setdone" data-u="${u.id}" data-n="${j+1}">${j+1===u.full.length?"Tutto il talk":`Fino al pezzo ${j+1}`}</button>`).join("");
  return `<details class="card small"><summary><b>Hai già fatto questi pezzi?</b> Recupera il percorso</summary>
    <p class="muted" style="margin:.5em 0">Se i progressi sono stati cancellati, segna qui fin dove eri arrivato: l'app riparte dal pezzo successivo.</p>
    <div class="row" style="gap:6px;flex-wrap:wrap">${opts}${b?`<button class="mini" data-act="setdone" data-u="${u.id}" data-n="0">Nessuno (riparti da capo)</button>`:""}</div>
    ${openBefore.length?`<p style="margin:.8em 0 .3em">Talk precedenti non segnati: ${openBefore.map(x=>esc(shortName(x))).join(", ")}.</p><button class="mini" data-act="setprev" data-u="${u.id}">✓ Segna completati i ${openBefore.length} talk prima di questo</button>`:""}
  </details>`;
}
let CUM=null;
/* Passo 1: primo ascolto del pezzo nuovo, voce originale, senza testo. */
/* Trascrizione che segue la voce: evidenzia la frase che l'oratore sta dicendo; tocca una frase per ripartire da lì. */
function liveTx(u, a, z, kNew){
  const ss=u.s.map((x,i)=>({ id:`${u.id}-${i+1}`, en:x[0], it:x[1], a:(x[3]||{}).ot, z:(x[3]||{}).oe })).filter(s=>s.a!=null && s.a>=a-0.5 && s.a<z).sort((p,q)=>p.a-q.a);
  return u.full.map((b,j)=>{ const g=ss.filter(s=>s.a>=b[2]-0.5 && s.a<b[3]); if(!g.length) return "";
    return `<p class="${j===kNew?"newblk":""}"><span class="small muted">Pezzo ${j+1} · ${clock(b[2])}</span><br>${g.map(s=>`<span class="lt" data-act="ltjump" data-a="${s.a}" data-z="${s.z}">${esc(s.en)}</span>`).join(" ")}</p>`; }).join("");
}
let ltLast=null;
function ltFollow(pos){
  const box=$("#cum-tx"); if(!box || box.hidden) return;
  let cur=null;
  for(const s of box.querySelectorAll(".lt")){ const a=+s.dataset.a, z=+s.dataset.z; s.classList.toggle("past", z<=pos); if(pos>=a-0.1 && pos<z+0.15) cur=s; }
  if(cur!==ltLast){ box.querySelectorAll(".lt.now").forEach(s=>s.classList.remove("now")); if(cur){ cur.classList.add("now"); const r=cur.getBoundingClientRect(); if(r.top<90 || r.bottom>innerHeight-110) cur.scrollIntoView({ block:"center", behavior:"smooth" }); } ltLast=cur; }
}
function vFirst(arg){
  const [uid,mode]=String(arg).split("@"); const u=UNITS[unitIdx(uid)]; if(!u || !u.full){ go("path"); return; }
  if(mode==="tx" && u.src.orig) return vSecond(u);
  const st=tedState(u), k=st.k, a=u.full[k][2], z=u.full[k][3], f=(S.full[u.id]||{})[k]||{};
  CUM={ u, k, pos:0, a0:a, end:z, first:true };
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a></p>
  <h1>Primo ascolto · pezzo ${k+1}</h1>
  <p class="muted">${Math.round((z-a)/60*10)/10} minuti di voce originale, senza testo: cerca il senso generale. Poi: <b>test 1</b> → <b>2° ascolto con la trascrizione</b> che segue la voce → <b>test 2</b>.</p>
  <div class="card">
    <div class="row"><button class="pri" data-act="cumplay" data-from="${a}">▶ 1° ascolto · senza testo</button></div>
    <div class="row" style="margin-top:8px"><button data-act="cumresume">⏯ Riprendi</button><button data-act="stop">■ Stop</button></div>
    <div class="bar" style="margin-top:12px"><i id="cum-bar" style="width:0;background:var(--link)"></i></div>
    <div class="row small" style="justify-content:space-between;margin-top:4px"><span id="cum-pos">${clock(a)} / ${clock(z)}</span><span id="cum-blk" class="muted"></span></div>
  </div>
  <div class="card">
    <p style="margin:0 0 6px"><b>Dopo il primo ascolto, quanto hai capito?</b></p>
    <div class="row">${[[2,"Quasi tutto"],[1,"Metà"],[0,"Poco"]].map(([v,l])=>`<button class="${f.r0===v?"on-ok":""}" data-act="firstrate" data-v="${v}">${l}</button>`).join("")}</div>
    <p class="small muted" style="margin:.6em 0 0">Rispondi dopo il 1° ascolto, senza testo: è il punto di partenza che confronti con il riascolto finale.</p>
  </div>
  `;
}
/* 2° ascolto: stesso pezzo con la trascrizione che segue la voce, poi il test 2 (stesse domande, ancora senza risposte). */
function vSecond(u){
  const k=tedState(u).k, a=u.full[k][2], z=u.full[k][3], f=(S.full[u.id]||{})[k]||{}, nq=quizOf(u,k).length;
  CUM={ u, k, pos:0, a0:a, end:z, first:true };
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a></p>
  <h1>2° ascolto · con trascrizione</h1>
  <p class="muted">Stesso pezzo, ora con il testo: la frase che l'oratore sta dicendo si colora. Tocca una frase per riascoltarla da lì.${f.q0!=null?` Al test 1 hai fatto <b>${f.q0}/${nq}</b>.`:""}</p>
  <div class="card">
    <div class="row"><button class="pri" data-act="cumplaytx" data-from="${a}">▶ Ascolta con trascrizione</button><button data-act="cumresume">⏯ Riprendi</button><button data-act="stop">■ Stop</button></div>
    <div class="bar" style="margin-top:12px"><i id="cum-bar" style="width:0;background:var(--link)"></i></div>
    <div class="row small" style="justify-content:space-between;margin-top:4px"><span id="cum-pos">${clock(a)} / ${clock(z)}</span><span id="cum-blk" class="muted"></span></div>
  </div>
  <div class="ftx" id="cum-tx">${liveTx(u,a,z,-1)}</div>
  <div class="card">${nq?`<p style="margin:0 0 8px"><b>Finito il 2° ascolto?</b> Rifai le stesse ${nq} domande: misuri quanto aiuta leggere.</p>
    <a class="btn pri" href="#" data-act="go" data-to="quiz/${u.id}@${k}@2">📝 Test 2</a>`:`<a class="btn pri" href="#" data-act="go" data-to="learn/${u.id}@${k}">🔁 Avanti: shadowing del pezzo</a>`}</div>`;
}
/* Passo 3: comprensione all'ascolto — completa le parole mancanti (generato dalle frasi del pezzo). */
function clozeItems(u,k){
  const ids=blockIds(u,k).filter(id=>SENT[id].en.split(/\s+/).length>=7);
  const N=8, pick = ids.length<=N ? ids : Array.from({length:N},(_,i)=>ids[Math.round(i*(ids.length-1)/(N-1))]);
  return pick.map(id=>{
    const words=SENT[id].en.split(/\s+/);
    const cand=words.map((w,i)=>[i,w.replace(/[^A-Za-z'’-]/g,"")]).filter(([i,w])=>i>0 && w.length>=4 && !FUNC.has(w.toLowerCase().replace(/[’']/g,"")));
    cand.sort((a,b)=>b[1].length-a[1].length);
    const holes=[]; for(const c of cand){ if(holes.every(h=>Math.abs(h[0]-c[0])>1)) holes.push(c); if(holes.length===2) break; }
    return { id, words, holes:holes.sort((a,b)=>a[0]-b[0]) };
  });
}
function lev(a,b){ const d=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]); for(let j=1;j<=b.length;j++) d[0][j]=j;
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[a.length][b.length]; }
function vCloze(uid){
  const u=UNITS[unitIdx(uid)]; if(!u || !u.full){ go("path"); return; }
  const k=tedState(u).k, items=clozeItems(u,k);
  CUM={ u, k, cloze:items };
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a></p>
  <h1>Comprensione · pezzo ${k+1}</h1>
  <p class="muted">${items.length} frasi prese dall'inizio alla fine del pezzo, in ordine. Ascolta ognuna con la voce originale e scrivi le parole mancanti. Riascolta quante volte vuoi.</p>
  ${items.map((it,n)=>`<div class="card cz">
    <div class="row" style="margin-bottom:6px"><button class="mini" data-act="czplay" data-n="${n}">▶ Originale</button><button class="mini" data-act="czslow" data-n="${n}">🐢 Lenta</button></div>
    <p class="czs">${it.words.map((w,i)=>{ const h=it.holes.find(x=>x[0]===i); if(!h) return esc(w);
      const pre=w.slice(0,w.indexOf(h[1])), post=w.slice(w.indexOf(h[1])+h[1].length);
      return `${esc(pre)}<input class="czin" data-n="${n}" data-i="${i}" size="${Math.max(4,h[1].length)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${esc(post)}`; }).join(" ")}</p>
  </div>`).join("")}
  <div class="row"><button class="pri" data-act="czcheck">Correggi</button></div>
  <div id="czout"></div>`;
}
function clozeCheck(){
  const { u, k, cloze }=CUM; let ok=0, tot=0; const missed=[];
  cloze.forEach((it,n)=>it.holes.forEach(([i,w])=>{ tot++;
    const inp=document.querySelector(`.czin[data-n="${n}"][data-i="${i}"]`), v=(inp.value||"").trim().toLowerCase().replace(/[’]/g,"'"), t=w.toLowerCase().replace(/[’]/g,"'");
    const good = v===t || (t.length>=5 && lev(v,t)<=1);
    if(good) ok++; else missed.push(t.replace(/'/g,""));
    inp.classList.toggle("ok",good); inp.classList.toggle("bad",!good); if(!good){ inp.insertAdjacentHTML("afterend",` <span class="czfix">${esc(w)}</span>`); inp.disabled=true; }
  }));
  const pct=tot?Math.round(ok/tot*100):0, f=fullOf(u.id); f[k]=Object.assign(f[k]||{}, { cloze:pct });
  missed.forEach(w=>{ S.miss[w]=(S.miss[w]||0)+1; }); markActivity(); save();
  $("#czout").innerHTML=`<div class="card"><b>${pct}%</b> delle parole riconosciute (${ok} su ${tot}). ${pct>=80?"Ottimo.":pct>=50?"Buono: riascolta le frasi con le parole sbagliate.":"Normale al primo tentativo: riascolta le frasi in versione lenta."}
    <div class="row" style="margin-top:8px"><a class="btn pri" href="#" data-act="cumgo" data-u="${u.id}">🎧 Ultimo passo: riascolta dall'inizio</a></div>
    <p class="small muted" style="margin:.5em 0 0">Dopo il riascolto rispondi di nuovo alle domande sul contenuto e vedi le correzioni.</p></div>`;
}
function vCum(arg){
  const [uid,kk]=String(arg).split("@"), u=UNITS[unitIdx(uid)]; if(!u || !u.full){ go("path"); return; }
  const st=tedState(u), replay=kk!=null || st.waiting, k = kk!=null ? Math.min(+kk, u.full.length-1) : st.waiting ? st.p.b-1 : st.k, end=u.full[k][3], newA=u.full[k][2];
  const rated=(S.full[u.id]||{})[k];
  CUM={ u, k, pos:0, end, replay };
  const r0=((S.full[u.id]||{})[k]||{}).r0;
  const blockText=(b,j)=> b[1] ? markStudied(u,b[1]) : blockIds(u,j).map(id=>`<mark>${esc(SENT[id].en)}</mark>`).join(" … ");
  const tx=u.src.orig ? liveTx(u, u.full[0][2], end, k) : u.full.slice(0,k+1).map((b,j)=>`<p class="${j===k?"newblk":""}"><span class="small muted">Pezzo ${j+1} · ${clock(b[2])}</span><br>${blockText(b,j)}</p>`).join("")
    + (u.src.orig?"":`<p class="small muted">Qui compaiono solo le frasi studiate; il testo completo è nella <a target="_blank" rel="noopener" href="${esc(u.src.tx)}">trascrizione ufficiale</a>.</p>`);
  const yt=!u.src.orig, canPlay=!yt || HAS_YT;
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a></p>
  <h1>${replay?`Riascolto · pezzi 1–${k+1} di ${st.N}`:st.done?"Il discorso intero":`Ascolto cumulativo · pezzo ${k+1} di ${st.N}`}</h1>
  <p class="muted">Voce originale, ${st.done?"dall'inizio alla fine":`dall'inizio${u.src.orig?"":" dell'estratto"} fino a ${clock(end)}`}. Ascolta senza leggere: i pezzi già studiati ti fanno da appoggio per capire quello nuovo.</p>
  ${yt&&HAS_YT?`<div class="yt-wrap"><div id="yt-player"></div></div>`:""}
  ${canPlay?"":`<div class="card"><p style="margin:0 0 8px">Qui il video non si può incorporare: aprilo su YouTube e ascolta da <b>${clock(u.full[0][2])}</b> a <b>${clock(end)}</b>, senza leggere.</p><a class="btn pri" target="_blank" rel="noopener" href="${ytLink(u.src.yt,Math.floor(u.full[0][2]))}">▶ Apri su YouTube da ${clock(u.full[0][2])}</a></div>`}
  <div class="card" ${canPlay?"":"hidden"}>
    <div class="row">
      <button class="pri" data-act="cumplay" data-from="${u.full[0][2]}">▶ Dall'inizio</button>
      ${u.src.orig?`<button class="pri" data-act="cumplaytx" data-from="${u.full[0][2]}" style="--acc:#0ea5a4;--acc2:#3b82f6">📄 Dall'inizio con trascrizione</button>`:""}
      ${k>0?`<button class="mini" data-act="cumplay" data-from="${newA}">${replay?`Solo il pezzo ${k+1}`:"Solo il pezzo nuovo"}</button>`:""}
      <button data-act="cumresume">⏯ Riprendi</button>
      <button data-act="stop">■ Stop</button>
    </div>
    <div class="bar" style="margin-top:12px"><i id="cum-bar" style="width:0;background:var(--link)"></i></div>
    <div class="row small" style="justify-content:space-between;margin-top:4px"><span id="cum-pos">${clock(u.full[0][2])} / ${clock(end)}</span><span id="cum-blk" class="muted"></span></div>
  </div>
  <div class="card" ${replay?"hidden":""}>
    <p style="margin:0 0 6px"><b>${st.done?"Quanto hai capito del discorso?":"Quanto hai capito, soprattutto del pezzo nuovo?"}</b></p>
    <div class="row">${[[2,"Quasi tutto"],[1,"Metà"],[0,"Poco"]].map(([v,l])=>`<button class="${rated&&rated.r===v?"on-ok":""}" data-act="cumrate" data-v="${v}">${l}</button>`).join("")}</div>
    <p class="small muted" style="margin:.6em 0 0">${st.done?"":`${r0!=null?`Al primo ascolto avevi detto «${["poco","metà","quasi tutto"][r0]}». `:""}Dopo la valutazione rifai le domande sul contenuto, con le correzioni: chiudono il pezzo di oggi.`}</p>
  </div>
  <div class="row"><button class="mini" data-act="cumtx">📄 Mostra la trascrizione</button></div>
  <div class="ftx" id="cum-tx" hidden>${tx}</div>
  <p class="small muted">${u.src.orig?"Audio e trascrizione © TED, licenza CC BY-NC-ND 4.0.":"Video ufficiale tramite player YouTube."}</p>`;
  if(!u.src.parts && HAS_YT) ensurePlayer().then(p=>p.cueVideoById({ videoId:u.src.yt, startSeconds:Math.floor(u.full[0][2]) })).catch(()=>{});
}
async function cumPlay(from){
  if(!CUM) return; const { u, k }=CUM, end=CUM.end ?? u.full[k][3];
  stopAll(); const my=runId; keepAwake(true);
  const yt=!u.src.orig, a0=CUM.a0 ?? u.full[0][2], span=end-a0;
  const tick=setInterval(()=>{
    if(my!==runId) return;
    let pos;
    if(yt){ if(!ytPlayer || !ytPlayer.getCurrentTime) return; pos=ytPlayer.getCurrentTime(); if(pos<a0-1) return; }
    else { pos=mediaPos(); if(pos==null){ if(!curPlay) return; pos=curPlay.st + (actx.currentTime-curPlay.t0); } }
    CUM.pos=pos; ltFollow(pos);
    const b=$("#cum-bar"), l=$("#cum-pos"), z=$("#cum-blk"); if(!b){ clearInterval(tick); return; }
    b.style.width=Math.max(0,Math.min(100,(pos-a0)/span*100))+"%"; l.textContent=`${clock(pos)} / ${clock(end)}`;
    const j=u.full.findIndex(x=>pos>=x[2] && pos<x[3]); z.textContent= j>=0 ? `pezzo ${j+1}${j===k?" (nuovo)":""}` : "";
  },250);
  const d= yt ? await playSegment({ videoId:u.src.yt, start:from, end }, 1, my) : await mediaTimeline(u, from, end, my);
  clearInterval(tick); keepAwake(false);
  if(d<0) toast("Audio originale non disponibile.");
  if(my===runId){ CUM.pos=0; const l=$("#cum-pos"); if(l) l.textContent=`fine · ${clock(end)}`; const t=$("#cum-blk"); if(t) t.textContent="Ora valuta quanto hai capito."; }
}

/* ----- Domande sul contenuto del pezzo: dopo il primo ascolto (solo punteggio) e dopo il riascolto (con le correzioni) ----- */
function seedShuffle(n, seed){ let h=7; for(const c of seed) h=(h*31+c.charCodeAt(0))>>>0; const a=[...Array(n).keys()];
  for(let i=n-1;i>0;i--){ h=(h*1103515245+12345)>>>0; const j=(h>>>8)%(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; }
const quizOf = (u,k) => (u.quiz||[])[k] || [];
function vQuiz(arg){
  const [uid,kk,ph]=String(arg).split("@"), u=UNITS[unitIdx(uid)], k=+kk, phase=+ph;
  if(!u || !u.full){ go("path"); return; }
  const qs=quizOf(u,k); if(!qs.length){ phase ? cumDone(u,k) : go("unit/"+u.id); return; }
  CUM={ u, k, quiz:qs, phase, sel:{} };
  const f=(S.full[u.id]||{})[k]||{};
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a></p>
  <h1>${phase===2?"Test 2":phase?"Test finale":"Test 1"} · pezzo ${k+1}</h1>
  <p class="muted">${phase===2?`Test 2, dopo l'ascolto con la trascrizione: stesse domande del test 1${f.q0!=null?` (allora ${f.q0}/${qs.length})`:""}. Le risposte giuste le vedi alla fine della giornata, dopo il riascolto.`:phase?`Dopo il riascolto: stesse domande del primo ascolto${f.q0!=null?` (allora ${f.q0}/${qs.length})`:""}. Ora vedi anche le risposte giuste, con la frase del discorso che le contiene.`:"Rispondi con quello che hai capito dal primo ascolto. Non ti mostro le risposte giuste adesso: le vedrai dopo il riascolto finale, così misuri quanto hai migliorato."}</p>
  ${qs.map((q,n)=>`<div class="card qz" id="qz-${n}"><p style="margin:0 0 8px"><b>${n+1}.</b> ${esc(q.q)}</p>
    <div class="qopts">${seedShuffle(q.o.length, q.q).map(o=>`<button class="qopt" data-act="qpick" data-n="${n}" data-o="${o}">${esc(q.o[o])}</button>`).join("")}</div>
    <div class="qwhy small" hidden></div></div>`).join("")}
  <div class="row"><button class="pri" data-act="qcheck">Conferma le risposte</button></div><div id="qout"></div>`;
}
function quizCheck(){
  const { u, k, quiz, phase, sel }=CUM;
  if(Object.keys(sel).length<quiz.length){ toast(`Rispondi a tutte le ${quiz.length} domande.`); return; }
  const ok=quiz.filter((q,n)=>sel[n]===q.a).length, f=fullOf(u.id); f[k]=f[k]||{};
  if(phase===2){ f[k].qT=ok; } else if(phase){ f[k].q1=ok; } else if(f[k].q0==null){ f[k].q0=ok; }
  f[k]["q"+phase+"wrong"]=quiz.map((q,n)=>sel[n]===q.a?null:n).filter(x=>x!=null);
  markActivity(); save();
  document.querySelectorAll(".qopt").forEach(b=>b.disabled=true);
  if(phase===2){
    const q0=f[k].q0, d=q0==null?null:ok-q0;
    $("#qout").innerHTML=`<div class="card"><b>${ok} su ${quiz.length}</b> con la trascrizione${q0!=null?` · test 1: ${q0} su ${quiz.length}`:""}. ${d==null?"":d>0?"Leggere ti ha aiutato: il problema è soprattutto l'orecchio, ed è quello che allena lo shadowing.":d===0?(ok>=4?"Avevi già capito bene a orecchio.":"Anche col testo restano dubbi: sono parole e strutture da studiare, le trovi nella grammatica del pezzo."):"Normale: domande sullo stesso contenuto, ascoltato in un altro modo."}
      <div class="row" style="margin-top:8px"><a class="btn pri" href="#" data-act="go" data-to="learn/${u.id}@${k}">🔁 Avanti: shadowing del pezzo</a><a class="btn" href="#" data-act="go" data-to="unit/${u.id}">Il talk</a></div></div>`;
    return;
  }
  if(!phase){
    $("#qout").innerHTML=`<div class="card"><b>${ok} su ${quiz.length}</b> al primo ascolto. ${ok>=4?"Ottimo punto di partenza.":ok>=2?"Normale: ora lo riascolti leggendo.":"Normale al primo ascolto di un pezzo nuovo: ora lo riascolti leggendo."}
      <div class="row" style="margin-top:8px">${u.src.orig?`<a class="btn pri" href="#" data-act="go" data-to="first/${u.id}@tx">📄 Avanti: 2° ascolto con trascrizione</a>`:`<a class="btn pri" href="#" data-act="go" data-to="learn/${u.id}@${k}">🔁 Avanti: shadowing del pezzo</a>`}<a class="btn" href="#" data-act="go" data-to="unit/${u.id}">Il talk</a></div></div>`;
    return;
  }
  quiz.forEach((q,n)=>{ const box=document.getElementById("qz-"+n), good=sel[n]===q.a;
    box.querySelectorAll(".qopt").forEach(b=>{ const o=+b.dataset.o; b.classList.toggle("on-ok", o===q.a); b.classList.toggle("on-bad", o===sel[n] && !good); });
    const w=box.querySelector(".qwhy"); w.hidden=false; w.innerHTML=`${good?"✓ Giusto.":"✗ La risposta giusta è evidenziata."} Nel discorso: <i>“${esc(q.why)}”</i>`; });
  $("#qout").innerHTML=`<div class="card"><b>${ok} su ${quiz.length}</b>${f[k].q0!=null?` · test 1 ${f[k].q0}${f[k].qT!=null?`, test 2 ${f[k].qT}`:""} su ${quiz.length}${ok>f[k].q0?" — sei migliorato.":ok===f[k].q0?"":" — rileggi le frasi indicate e riascolta il pezzo."}`:""}
    <div class="row" style="margin-top:8px"><button class="pri" data-act="qdone">Chiudi il pezzo di oggi</button></div></div>`;
}
function cumDone(u,k){
  const f=(S.full[u.id]||{})[k]||{}, fin=progOf(u).b>=u.full.length, lab=["poco","metà","quasi tutto"], nq=quizOf(u,k).length;
  $("#app").innerHTML=`<div class="card"><h1>${fin?"Hai ascoltato tutto il discorso":"Pezzo "+(k+1)+" completato"}</h1>
    ${f.r0!=null&&f.r!=null?`<p><b>Quanto hai capito: ${lab[f.r0]} → ${lab[f.r]}</b>${f.r>f.r0?" — lo shadowing ha funzionato.":""}</p>`:""}
    ${f.q1!=null?`<p>Domande sul contenuto: ${f.q0!=null?`${f.q0} → `:""}${f.qT!=null?`${f.qT} (con testo) → `:""}<b>${f.q1} su ${nq}</b></p>`:""}
    ${f.gram!=null||f.cloze!=null?`<p class="small">${f.gram!=null?`Grammatica ${f.gram}%`:""}${f.gram!=null&&f.cloze!=null?" · ":""}${f.cloze!=null?`parole riconosciute ${f.cloze}%`:""}</p>`:""}
    <p>${fin?"Da domani entra il prossimo talk. Le frasi chiave restano nei ripassi.":"Domani si apre il pezzo "+(k+2)+": primo ascolto, domande, shadowing, grammatica, comprensione e riascolto dall'inizio."}</p>
    <div class="row"><a class="btn pri" href="#" data-act="go" data-to="home">Oggi</a><a class="btn" href="#" data-act="go" data-to="unit/${u.id}">Il talk</a></div></div>`;
}
/* Riascolto libero dei talk: sempre dall'inizio fino all'ultimo pezzo completato. */
function relistenHTML(){
  const us=UNITS.filter(u=>u.full && progOf(u).b>0);
  if(!us.length) return "";
  return `<h2>Riascolta dall'inizio</h2><div class="card">${us.map(u=>{ const b=Math.min(progOf(u).b,u.full.length), end=u.full[b-1][3];
    return `<div class="sent row" style="justify-content:space-between"><span>${esc(u.title.split(" · ")[0])} <span class="small muted">pezzi 1–${b} · fino a ${clock(end)}</span></span><a class="btn" href="#" data-act="go" data-to="cum/${u.id}@${b-1}">🎧 Ascolta</a></div>`; }).join("")}
    <p class="small muted" style="margin:.5em 0 0">Voce originale, senza testo, sempre dall'inizio: il contesto dei pezzi precedenti aiuta a capire quelli nuovi.</p></div>`;
}

/* ----- Ascolto integrale dello speech originale (dopo lo shadowing) ----- */
const fullOf = uid => S.full[uid] || (S.full[uid]={});
function fullStatus(u){
  const f=S.full[u.id]||{}, n = u.full ? u.full.length : 1, rated=Object.entries(f).filter(([k,x])=>!k.startsWith("peek") && x && x.r!=null).length;
  return { n, rated, done: rated>=n };
}
function markStudied(u, text){
  let h=esc(text);
  for(const x of u.s){ const e=esc(x[0]); if(h.includes(e)) h=h.replace(e, `<mark>${e}</mark>`); }
  return h;
}
function vFull(uid){
  const u=UNITS[unitIdx(uid)]; if(!u || !(u.track==="ted"||u.track==="tech")){ go("path"); return; }
  if(u.full) return vCum(uid);
  const f=fullOf(u.id), st=fullStatus(u), src=u.src;
  const rate=(k,lbl,v)=>`<button class="mini${f[k]&&f[k].r===v?" on-ok":""}" data-act="frate" data-u="${u.id}" data-k="${k}" data-v="${v}">${lbl}</button>`;
  let body;
  if(u.full){
    body=u.full.map(([t,txt],k)=>{ const next=u.full[k+1]?u.full[k+1][0]:null;
      return `<div class="card blk">
        <div class="row" style="justify-content:space-between"><b>Blocco ${k+1} di ${u.full.length}</b><span class="small muted">${mmss(t)}${next!=null?`–${mmss(next)}`:" → fine"}</span></div>
        <div class="row small" style="margin:8px 0">
          ${HAS_YT?`<button data-act="fplay" data-u="${u.id}" data-k="${k}">▶ Ascolta il blocco</button>`:""}
          <a class="btn" target="_blank" rel="noopener" href="${ytLink(src.yt,Math.max(0,t-2))}">▶ YouTube da ${mmss(Math.max(0,t-2))}</a>
          <button class="mini" data-act="ftx" data-k="${k}">📄 Trascrizione</button>
        </div>
        <div class="ftx small" id="ftx-${k}" hidden>${markStudied(u,txt)}</div>
        <div class="row small" style="margin-top:8px"><span class="muted">Quanto hai capito?</span>${rate(k,"Quasi tutto",2)}${rate(k,"Metà",1)}${rate(k,"Poco",0)}</div>
      </div>`; }).join("");
  }else{
    const ts=u.s.map(x=>(x[3]||{}).t).filter(v=>v!=null), t0=ts.length?Math.max(0,Math.min(...ts)-60):0;
    body=`<div class="card">
      <p>Ascolta <b>15 minuti</b> dell'episodio originale${ts.length?` a partire da <b>${mmss(t0)}</b>, un minuto prima della prima frase che hai studiato`:" dall'inizio"}. Senza testo: quando perdi il filo, non fermarti, aspetta la frase successiva.</p>
      <div class="row small"><a class="btn pri" target="_blank" rel="noopener" href="${ytLink(src.yt,ts.length?t0:null)}">▶ Apri l'episodio${ts.length?` da ${mmss(t0)}`:""}</a><a target="_blank" rel="noopener" href="${esc(src.tx)}">Trascrizione ufficiale</a></div>
      <p class="small muted">Riconoscerai le frasi studiate: è il segnale che lo shadowing sta funzionando. La trascrizione completa non è riportata qui perché non è libera da diritti.</p>
      <div class="row small" style="margin-top:8px"><span class="muted">Quanto hai capito?</span>${rate(0,"Quasi tutto",2)}${rate(0,"Metà",1)}${rate(0,"Poco",0)}</div></div>`;
  }
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0].split(" (")[0])}</a></p>
  <h1>Ascolto integrale</h1>
  <p class="muted">${esc(src.name)}${src.wpm?` · ${src.wpm} parole/min`:""}. Ora che hai lavorato le frasi in shadowing, ascolta lo speech originale com'è, senza testo, e prova a seguirlo.</p>
  ${u.full?`<ol class="steps small"><li>Apri il blocco su YouTube${src.talk?` (o il <a target="_blank" rel="noopener" href="${esc(src.talk)}">talk su TED.com</a>)`:""} e ascoltalo senza leggere.</li><li>Valuta quanto hai capito: lo uso per tarare i talk dei prossimi giorni.</li><li>Solo dopo, se vuoi, apri la trascrizione: le frasi che hai studiato sono evidenziate.</li></ol>
  ${HAS_YT?`<div class="yt-wrap"><div id="yt-player"></div></div><div id="phase" class="phase"></div>`:""}`:""}
  ${body}
  <p class="small muted">${st.rated}/${st.n} ${u.full?"blocchi valutati":"valutazione"}.${u.full?` Trascrizione © TED, licenza <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>; i minuti su YouTube possono differire di qualche secondo.`:""}</p>`;
  if(HAS_YT && u.full) ensurePlayer().then(p=>p.cueVideoById({ videoId:src.yt, startSeconds:0 })).catch(()=>{});
}

/* ----- Grammatica del pezzo: strutture riconosciute nelle frasi ascoltate, spiegate con le unità del corso ----- */
const PART="(?:\\w+ed|been|done|gone|seen|made|taken|given|known|grown|built|shown|become|come|had|got|gotten|found|taught|brought|thought|learnt|spent|left|written|run|begun|said|told|put|set|held|kept|led|felt|meant|met|sent|understood)";
/* Ordine = priorità: in ogni frase si allena una sola struttura, la più specifica trovata.
   why = che cosa fa la struttura, spiegato in italiano. */
const GRAM=[
 { k:"modpast", unit:"b2-09", name:"Modale + have + participio", why:"Guarda al passato: must have = quasi certamente è successo; might/may/could have = forse è successo; can't have = di sicuro no; should have = avrebbe dovuto; would have = avrebbe (condizionale passato).", re:new RegExp("\\b(?:must|might|may|could|couldn't|can't|should|shouldn't|would|wouldn't|\\w+'d)\\s+(?:not\\s+)?have\\s+"+PART+"\\b","i") },
 { k:"ppc", unit:"b1-04", name:"Present perfect continuous", why:"have/has been + -ing: un'azione iniziata nel passato che continua ancora (o è appena finita). In italiano spesso presente + «da»: I've been working = lavoro da…", re:new RegExp("\\b(?:have|has)\\s+been\\s+\\w+ing\\b|\\b\\w+'ve\\s+been\\s+\\w+ing\\b|\\b\\w+'s\\s+been\\s+\\w+ing\\b","i") },
 { k:"pastperf", unit:"b2-01", name:"Past perfect", why:"had + participio: un fatto avvenuto prima di un altro momento del passato (trapassato: «aveva fatto»).", re:new RegExp("\\b(?:had|\\w+'d)\\s+(?:(?:never|already|just|not|ever|always)\\s+)?"+PART+"\\b(?!\\s+to\\b)","i") },
 { k:"pp", unit:"b1-03", name:"Present perfect", why:"have/has + participio: un fatto passato collegato a oggi (esperienza, risultato, periodo non finito). Non dice quando: con un tempo preciso (yesterday, in 2010) si usa il past simple.", re:new RegExp("\\b(?:have|has|haven't|hasn't|\\w+'ve)\\s+(?:(?:never|already|just|ever|always|also|not|actually|now|finally|really)\\s+)?"+PART+"\\b","i") },
 { k:"passive", unit:"b1-11", name:"Passivo", why:"be + participio: conta chi o cosa subisce l'azione, non chi la fa (che, se serve, arriva con «by»).", re:new RegExp("\\b(?:is|are|was|were|be|been|being|isn't|aren't|wasn't|weren't|\\w+'s|\\w+'re)\\s+(?:(?:not|also|now|being|often|still|already|actually)\\s+)?(?:\\w+ed|built|made|done|taken|given|shown|known|seen|driven|written|found|called|born|held|told|taught|brought|thought|sold|run|set)\\b(?!\\s+(?:to|of|that)\\b)","i") },
 { k:"cond", unit:"b1-07", name:"Condizionale con would", why:"would + verbo base: «farei, sarebbe». Indica un'ipotesi o un risultato immaginato; spesso accompagna una frase con if + passato.", re:/\b(?:would|wouldn't|\w+'d)\s+(?:not\s+)?(?:(?:also|all|actually|even|really|just|still|never|always|consistently|probably|only|then|now|definitely|certainly)\s+)?(?!and\b|or\b|but\b|so\b)(?!have\b)[a-z]+\b/i },
 { k:"if", unit:"b1-06", name:"Frase con if", why:"Condizione: if + presente → risultato reale o probabile (will/presente); if + passato → ipotesi poco probabile (would). Dopo if non si usa will.", re:/\bif\s+(?:\w+\s+){1,2}\w+/i },
 { k:"going", unit:"b1-05", name:"Futuro con going to", why:"be going to + verbo: intenzione già decisa o previsione basata su ciò che si vede ora. Nel parlato diventa «gonna».", re:/\b(?:am|is|are|'m|'re|'s)\s+(?:not\s+)?going\s+to\s+\w+/i },
 { k:"will", unit:"b1-05", name:"Futuro con will", why:"will + verbo base: previsione, promessa o decisione presa al momento. Nel parlato si contrae: we'll, it'll, won't.", re:/\b(?:will|won't|\w+'ll)\s+(?:not\s+)?(?:(?:also|all|actually|even|really|just|still|never|always|consistently|probably|only|then|now|definitely|certainly)\s+)?(?!and\b|or\b|but\b|so\b)(?:be\s+)?\w+/i },
 { k:"deduz", unit:"b1-09", name:"Deduzione: must / might / can't be", why:"must be = sono quasi sicuro che sia; might/may/could be = forse è; can't be = è impossibile che sia. È un ragionamento, non un obbligo.", re:/\b(?:must|might|may|could|can't|cannot|couldn't)\s+(?:not\s+)?be\b(?:\s+\w+)?/i },
 { k:"oblig", unit:"b1-08", name:"Obbligo e consiglio: must, have to, should, need to", why:"have to / must = è necessario; should = è consigliabile; don't have to = non è necessario; mustn't = è vietato.", re:/\b(?:must|should|shouldn't|have\s+to|has\s+to|had\s+to|need\s+to|needs\s+to|don't\s+have\s+to|doesn't\s+have\s+to|ought\s+to)\s+\w+/i },
 { k:"poss", unit:"b1-09", name:"Possibilità: might / may + verbo", why:"might/may + verbo base: è possibile ma non sicuro («potrebbe…»). Might è un po' meno probabile di may.", re:/\b(?:might|may)\s+(?:not\s+)?(?:(?:also|all|actually|even|really|just|still|never|always|consistently|probably|only|then|now|definitely|certainly)\s+)?(?!and\b|or\b|but\b|so\b)\w+/i },
 { k:"can", unit:null, name:"Capacità e possibilità: can / could", why:"can + verbo base = sa/può fare (presente); could = poteva/sapeva fare (passato) oppure «potrebbe» (possibilità o proposta cortese). Can't = non può/non riesce.", re:/\b(?:can|can't|cannot|could|couldn't)\s+(?:not\s+)?(?:(?:also|all|actually|even|really|just|still|never|always|consistently|probably|only|then|now|definitely|certainly)\s+)?(?!and\b|or\b|but\b|so\b)\w+/i },
 { k:"usedto", unit:"b1-12", name:"Used to", why:"used to + verbo base: abitudine o situazione del passato che oggi non c'è più («una volta…»).", re:/\bused\s+to\s+\w+/i },
 { k:"pastcont", unit:"b1-02", name:"Past continuous", why:"was/were + -ing: azione in corso in un momento del passato, spesso interrotta da un'altra al past simple.", re:/\b(?:was|were|wasn't|weren't)\s+(?!going\b)\w{2,}ing\b/i },
 { k:"prescont", unit:"b1-01", name:"Present continuous", why:"am/is/are + -ing: azione in corso adesso o in questo periodo, o un piano già fissato.", re:/\b(?:am|is|are|isn't|aren't|'m|'re)\s+(?:(?:now|still|also|actually|really|just|not)\s+)?(?!going\b)\w{3,}ing\b/i },
 { k:"rel", unit:"b1-14", name:"Frase relativa (who, which, that, whose, where)", why:"Aggiunge informazioni su un nome: who per persone, which per cose, whose = il cui; in inglese parlato that sostituisce spesso who/which.", re:/\b(?:who|which|whose)\s+\w+(?:\s+\w+)?/i },
 { k:"comp", unit:"b1-10", name:"Comparativo o superlativo", why:"-er / more … than = più … di; the -est / the most = il più. Con aggettivi brevi si usa -er/-est, con quelli lunghi more/most.", re:/\b(?:\w+er|more\s+\w+|less\s+\w+)\s+than\b|\bthe\s+(?:most|least)\s+\w+|\bthe\s+\w+est\b/i },
 { k:"ger", unit:"b1-13", name:"Gerundio dopo verbo o preposizione", why:"Dopo una preposizione (about, of, for, by, without, before, after) e dopo verbi come enjoy, avoid, keep, stop, start il verbo prende -ing.", re:/\b(?:enjoy|avoid|finish|keep|keeps|kept|mind|start|started|stop|stopped|about|of|for|by|without|before|after|in)\s+\w{3,}ing\b/i }
];
const NOT_ING=/^(?:something|nothing|anything|everything|thing|things|during|bring|king|ring|sing|string|morning|evening|ceiling|spring|wing|swing|building|meaning|being|thing)$/;
const NOT_COMP=/^(?:other|rather|whether|either|neither|never|ever|over|under|after|together|however|matter|number|consider|order|later|water|paper|computer|power|answer|corner|center|enter|offer|cover|remember|member|letter|wonder|danger|finger|tower|whatever|whenever|wherever|super|user|player|laser|her|per|differ|faster|smarter)$/;
const ADJ_ING=/^(?:interesting|amazing|exciting|fascinating|surprising|boring|astonishing|terrifying|charming|stunning|inspiring|promising|challenging|disappointing|frightening|confusing|overwhelming|encouraging|compelling|humbling)$/;
const ADJ_ED=/^(?:interested|excited|surprised|scared|worried|tired|bored|pleased|concerned|involved|related|supposed|used|amazed|thrilled|inspired|convinced|obsessed|determined|frustrated|fascinated|delighted|terrified|motivated|qualified|complicated|sophisticated|talented|advanced|limited|skilled|focused|committed|based)$/;
function gramMatch(en){
  for(const g of GRAM){ const m=en.match(g.re); if(!m) continue;
    const a=m.index, z=a+m[0].length, mw=m[0].toLowerCase().split(/\s+/), last=mw[mw.length-1].replace(/[^a-z]/g,""), first=mw[0].replace(/[^a-z']/g,"");
    if((g.k==="prescont"||g.k==="pastcont"||g.k==="ger") && (NOT_ING.test(last) || ADJ_ING.test(last))) continue;
    if(g.k==="passive" && ADJ_ED.test(last)) continue;
    if((g.k==="pp"||g.k==="pastperf") && /\bto\s*$/i.test(en.slice(0,a))) continue;
    if(g.k==="comp" && NOT_COMP.test(first) && !/^(?:more|less|the)$/.test(first)) continue;
    return { g, a, z };
  }
  return null;
}
/* Una frase per struttura trovata, nell'ordine del discorso, distribuite su tutto il pezzo (massimo 12). */
function grammarOf(u,k){
  const all=[]; for(const id of blockIds(u,k)){ const m=gramMatch(SENT[id].en); if(m) all.push({ id, ...m }); }
  const spread=(a,n)=> a.length<=n ? a : Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/(n-1))]);
  const byK={}; all.forEach(e=>(byK[e.g.k]||(byK[e.g.k]=[])).push(e));
  const capped=Object.values(byK).flatMap(a=>spread(a,3)).sort((x,y)=>SENT[x.id].x.ot-SENT[y.id].x.ot);
  const N=12; if(capped.length<=N) return capped;
  return spread(capped,N);
}
const hintOf = t => t.split(/\s+/).map(w=>w.replace(/[A-Za-z]/g,(c,i)=>i===w.search(/[A-Za-z]/)?c:"_")).join(" ");
/* ----- Grammatica del pezzo, a missioni: per ogni struttura del pezzo (massimo 4)
   1 Scopri: formula + esempi del talk evidenziati, con la voce originale, e una domanda sul significato
   2 Ripeti: shadowing con voto della frase del talk che la contiene
   3 Usala: una frase di lavoro con la stessa struttura, dall'italiano all'inglese, poi shadowing
   4 Prova: scrivi la struttura che manca in un'altra frase del pezzo, ascoltandola ----- */
const GFORM={ modpast:"must / might / could / should / would + have + participio", ppc:"have / has + been + verbo-ing", pastperf:"had + participio", pp:"have / has + participio", passive:"be (is / was / been…) + participio",
  cond:"would + verbo base", if:"if + condizione , risultato", going:"am / is / are + going to + verbo", will:"will + verbo base", deduz:"must / might / can't + be", oblig:"must / have to / should / need to + verbo",
  poss:"might / may + verbo base", can:"can / could + verbo base", usedto:"used to + verbo base", pastcont:"was / were + verbo-ing", prescont:"am / is / are + verbo-ing", rel:"nome + who / which / that + frase", comp:"-er / more … than · the -est / the most", ger:"preposizione o verbo + verbo-ing" };
const GQ={
  pp:{ q:"«We have built a robot»: quando è successo?", o:["Non lo dice: conta il risultato oggi","Ieri, in un momento preciso","Sta succedendo adesso"], a:0 },
  ppc:{ q:"«I've been working on robots for ten years»: lavora ancora sui robot?", o:["Sì, è iniziato 10 anni fa e continua","No, ha smesso 10 anni fa","Inizierà fra 10 anni"], a:0 },
  pastperf:{ q:"«When I arrived, the robot had already started»: cosa è successo prima?", o:["Il robot è partito","Io sono arrivato","Sono successi insieme"], a:0 },
  passive:{ q:"«The bridge was inspected by a drone»: chi ha fatto l'ispezione?", o:["Il drone","Il ponte","Non si sa"], a:0 },
  cond:{ q:"«A robot would help us»: è un fatto o un'ipotesi?", o:["Un'ipotesi: aiuterebbe","Un fatto: ci aiuta","Un ordine: aiutaci"], a:0 },
  if:{ q:"Quale frase è corretta?", o:["If it rains, we will stop the drone","If it will rain, we stop the drone","If it would rain, we will stop"], a:0 },
  going:{ q:"«We're going to test it next week»: che cosa esprime?", o:["Un'intenzione già decisa","Una decisione presa adesso","Un'abitudine"], a:0 },
  will:{ q:"«OK, I'll call the client»: quando è stata presa la decisione?", o:["In questo momento","Settimane fa, è un piano","Non c'è decisione"], a:0 },
  deduz:{ q:"«That must be the new sensor»: che cosa significa must qui?", o:["Sono quasi sicuro che sia","È obbligatorio che sia","Forse è"], a:0 },
  oblig:{ q:"«You don't have to come»: che cosa significa?", o:["Non è necessario che tu venga","Non devi venire, è vietato","Devi venire per forza"], a:0 },
  poss:{ q:"«It might rain tomorrow»: quanto è probabile?", o:["Possibile, non sicuro","Sicuro","Impossibile"], a:0 },
  can:{ q:"«Could you send me the report?»: che cos'è could qui?", o:["Una richiesta cortese","Un passato: potevi","Un obbligo"], a:0 },
  usedto:{ q:"«We used to inspect bridges by hand»: lo fanno ancora a mano?", o:["No, era un'abitudine del passato","Sì, sempre","Non l'hanno mai fatto"], a:0 },
  pastcont:{ q:"«I was walking when the robot fell»: che cosa era in corso?", o:["Io stavo camminando","Il robot stava cadendo","Niente, sono due fatti brevi"], a:0 },
  prescont:{ q:"«We're testing a new robot this month»: che cosa esprime?", o:["Un'azione in corso in questo periodo","Un'abitudine di sempre","Un fatto concluso"], a:0 },
  rel:{ q:"«The engineer who designed it»: a chi si riferisce who?", o:["All'ingegnere","Al progetto","A chi parla"], a:0 },
  comp:{ q:"Quale frase è corretta?", o:["This robot is faster than the old one","This robot is more fast than the old one","This robot is fastest than the old one"], a:0 },
  ger:{ q:"Quale frase è corretta?", o:["We're thinking about using drones","We're thinking about use drones","We're thinking about to use drones"], a:0 },
  modpast:{ q:"«They should have tested it»: l'hanno testato?", o:["No: avrebbero dovuto, ma non l'hanno fatto","Sì, l'hanno testato","Lo testeranno"], a:0 }
};
const gramOf = k => GRAM.find(g=>g.k===k);
const markStruct = (en,a,z) => `${esc(en.slice(0,a))}<mark class="gm">${esc(en.slice(a,z))}</mark>${esc(en.slice(z))}`;
function gramPlan(u,k){
  const all=[]; for(const id of blockIds(u,k)){ const m=gramMatch(SENT[id].en); if(m) all.push({ id, ...m }); }
  const by={}; all.forEach(e=>(by[e.g.k]||(by[e.g.k]=[])).push(e));
  const prio=k2=>GRAM.findIndex(g=>g.k===k2);
  // le strutture più presenti nel pezzo; a parità, la più avanzata
  const keys=Object.keys(by).sort((p,q)=>by[q].length-by[p].length || prio(p)-prio(q)).slice(0,4);
  const work=SLIST();
  return keys.map(key=>{ const ex=by[key], g=gramOf(key);
    const shadow = ex.slice().sort((p,q)=>SENT[p.id].en.length-SENT[q.id].en.length)[Math.floor((ex.length-1)/2)];
    const test = ex.find(e=>e.id!==shadow.id) || shadow;
    const w = work.filter(s=>s.it && g.re.test(s.en)).sort((p,q)=>(q.unit===u)-(p.unit===u))[0] || null;
    return { k:key, g, ex:ex.slice(0,3), shadow, test, work:w };
  });
}
let G=null;
function vGram(uid){
  const u=UNITS[unitIdx(uid)]; if(!u || !u.full){ go("path"); return; }
  const k=tedState(u).k;
  if(!G || G.u!==u || G.k!==k) G={ u, k, plan:gramPlan(u,k), i:0, step:0, ok:0, tot:0, wrong:{}, ans:null, shown:false };
  CUM={ u, k };
  renderG();
}
const G_STEPS=["🔎 Scopri","🔁 Ripeti","💼 Usala","✍ Prova"];
function gItem(){ if(!G) return null; const m=G.plan[G.i]; if(!m) return null;
  if(G.step===1) return SENT[m.shadow.id];
  if(G.step===2 && m.work) return m.work;
  return null; }
function renderG(){
  stopAll();
  const { u, k, plan }=G, back=`<p class="small"><a href="#" data-act="go" data-to="unit/${u.id}">← ${esc(u.title.split(" · ")[0])}</a> · Grammatica del pezzo ${k+1}</p>`;
  if(!plan.length){ $("#app").innerHTML=`${back}<div class="card"><p>Nessuna struttura riconosciuta in questo pezzo.</p><a class="btn pri" href="#" data-act="go" data-to="cloze/${u.id}">✍ Avanti: comprensione</a></div>`; return; }
  if(G.i>=plan.length) return gSummary(back);
  const m=plan[G.i], g=m.g;
  const dots=`<div class="gsteps">${plan.map((p,i)=>`<span class="gdot ${i<G.i?"done":i===G.i?"now":""}">${i+1}</span>`).join("")}<span class="small muted" style="margin-left:6px">struttura ${G.i+1} di ${plan.length}</span></div>
    <div class="gtabs">${G_STEPS.map((s,i)=>`<span class="${i<G.step?"done":i===G.step?"now":""}">${s}</span>`).join("")}</div>`;
  const head=`<div class="gform"><div class="small" style="opacity:.85">${esc(g.name)}</div><div class="gf">${esc(GFORM[m.k]||"")}</div></div>`;
  let body="";
  if(G.step===0){ const q=GQ[m.k];
    body=`${head}<p class="small muted" style="margin:6px 0 2px">Nel talk (tocca ▶ e ascolta come suona):</p>
      ${m.ex.map(e=>{ const x=SENT[e.id]; return `<div class="gex"><button class="mini" data-act="gsay" data-id="${e.id}">▶</button><div><div class="gen">${markStruct(x.en,e.a,e.z)}</div><div class="small muted">${esc(x.it||"")}</div></div></div>`; }).join("")}
      <div class="note small"><b>Che cosa fa:</b> ${esc(g.why)}</div>
      ${q?`<h3 style="margin:14px 0 6px">${esc(q.q)}</h3><div class="qopts">${seedShuffle(q.o.length,q.q).map(o=>`<button class="qopt ${G.ans==null?"":o===q.a?"on-ok":o===G.ans?"on-bad":""}" data-act="gq" data-o="${o}" ${G.ans!=null?"disabled":""}>${esc(q.o[o])}</button>`).join("")}</div>`:""}
      ${!q||G.ans!=null?`<div class="row" style="margin-top:12px"><button class="pri" data-act="gnext">🔁 Avanti: ripetila</button></div>`:""}`;
  } else if(G.step===1){ const x=SENT[m.shadow.id];
    body=`${head}<p class="muted" style="margin:8px 0 4px">Ripeti la frase del talk con la voce originale. Spingi le parole evidenziate: sono la struttura.</p>
      <div id="en-text" class="big">${markStruct(x.en,m.shadow.a,m.shadow.z)}</div><div class="it" id="it-text" hidden>${esc(x.it||"")}</div>
      ${controls(true)}<div class="row" style="margin-top:10px"><button class="pri" data-act="gnext">${m.work?"💼 Avanti: usala al lavoro":"✍ Avanti: prova"}</button></div>`;
  } else if(G.step===2){ const w=m.work, mm=w.en.match(g.re);
    body=`${head}<p class="muted" style="margin:8px 0 4px">Ora tocca a te, in una frase di lavoro con la stessa struttura.</p>
      <div class="it-big">🇮🇹 ${esc(w.it)}</div>
      ${G.shown?`<div id="en-text" class="big">${mm?markStruct(w.en,mm.index,mm.index+mm[0].length):esc(w.en)}</div><div class="it" id="it-text" hidden>${esc(w.it)}</div>${controls(true)}
        <div class="row" style="margin-top:10px"><button class="pri" data-act="gnext">✍ Avanti: prova</button></div>`
      :`<p class="small muted">Dilla in inglese ad alta voce usando <b>${esc(GFORM[m.k]||g.name)}</b>, poi controlla.</p><button class="pri" data-act="greveal">Mostra e ascolta</button>`}`;
  } else { const e=m.test, x=SENT[e.id], want=x.en.slice(e.a,e.z);
    body=`${head}<p class="muted" style="margin:8px 0 4px">Un'altra frase del pezzo: ascoltala e scrivi la struttura che manca.</p>
      <p class="czs" style="margin:8px 0">${esc(x.en.slice(0,e.a))}<input class="czin gin" id="gin" size="${Math.max(6,want.length+1)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${esc(x.en.slice(e.z))}</p>
      <div class="small muted">Aiuto: <code>${esc(hintOf(want))}</code></div>
      <div class="row" style="margin-top:8px"><button class="mini" data-act="gsay" data-id="${e.id}">▶ Originale</button><button class="mini" data-act="gsayslow" data-id="${e.id}">🐢 Lenta</button><button class="pri" data-act="gtest">Controlla</button></div><div id="gtout"></div>`;
  }
  $("#app").innerHTML=`${back}${dots}<div class="card gcard">${body}</div>`;
}
function gSummary(back){
  const { u, k, plan, ok, tot, wrong }=G, pct=tot?Math.round(ok/tot*100):0, f=fullOf(u.id);
  f[k]=Object.assign(f[k]||{}, { gram:pct, gramWrong:wrong }); markActivity(); save();
  const w=Object.keys(wrong);
  $("#app").innerHTML=`${back}<div class="card daily"><h1>Grammatica fatta</h1>
    <p><b>${pct}%</b> giuste (${ok} su ${tot}) su ${plan.length} strutture: ${plan.map(p=>esc(p.g.name)).join(" · ")}.</p>
    ${w.length?`<p class="small">Da rivedere: ${w.map(esc).join(", ")}. Le frasi restano nei ripassi.</p>`:`<p class="small">Tutte a posto. Usane una oggi in una mail.</p>`}
    <div class="row"><a class="btn pri" href="#" data-act="go" data-to="cloze/${u.id}">✍ Avanti: comprensione</a><button data-act="grestart">↺ Rifai</button></div></div>`;
}

/* ----- Sessione di apprendimento ----- */
function vLearnStart(arg){
  if(!arg && L && L.drill){ renderLearn(); return; }
  if(arg && arg.startsWith("yt:")){ const y=item(arg.slice(3)); if(!y){ go("yt"); return; } L={ ids:[y.id], idx:0, back:"yt" }; }
  else if(arg && arg.includes("@")){ const [uid,kk]=arg.split("@"), u=UNITS[unitIdx(uid)], k=+kk; if(!u || !u.full){ go("path"); return; }
    const ids=blockIds(u,k), first=ids.findIndex(id=>!shadowed(id)); if(!ids.length){ go("cum/"+u.id); return; }
    L={ ids, idx:first<0?0:first, unit:u, block:k, back:`unit/${u.id}` }; }
  else{ const u=UNITS[unitIdx(arg)]; if(!u || !unitUnlocked(unitIdx(arg))){ go("path"); return; }
    if(u.full){ go("unit/"+u.id); return; }
    const ids=unitIds(u), first=ids.findIndex(id=>!S.cards[id]);
    L={ ids:[...ids, ...S.yt.filter(y=>y.unitId===u.id && !S.cards[y.id]).map(y=>y.id)], idx:first<0?0:first, unit:u, back:`unit/${u.id}` }; }
  renderLearn();
}
function controls(noDict){
  return `  <div id="turn" class="turn idle" aria-live="polite"><span class="ti">●</span><span class="tl">${judgeOn()?"Premi «Shadowing»: ti dico io quando ascoltare e quando parlare":"Premi «Shadowing» per iniziare"}</span><span class="tm"><i></i></span></div>
  <div class="row">
    <button data-act="listen">▶ Ascolta</button>
    <button data-act="slow">🐢 Lento</button>
    <button class="pri" data-act="shadow">🔁 Shadowing ×${S.settings.reps}</button>
    <button data-act="stop">■ Stop</button>
    <button data-act="blind">👁 Testo</button>
    <button data-act="ita">🇮🇹 Traduzione</button>
  </div>
  ${micNote()}
  ${noDict?"":`<div class="row" style="margin-top:8px"><button data-act="dict">✍ Dettato</button></div>`}
  <div id="dict-box" hidden>
    <label for="dict-in">Scrivi quello che senti (numeri in cifre; puoi riascoltare quante volte vuoi)</label>
    <textarea id="dict-in" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
    <div class="row" style="margin-top:6px"><button class="pri" data-act="dictcheck">Correggi</button></div>
    <div id="dict-out"></div>
  </div>
  <div id="phase" class="phase"></div><div id="votes" class="votes"></div><div id="pron"></div>`;
}
/* Stato del turno, ben visibile: ASCOLTA (non parlare) / PARLA ORA (microfono acceso, barra del volume) / fine. */
let turnTimer=null;
function setTurn(kind, label, ms){
  const t=$("#turn"); if(!t) return;
  t.className="turn "+kind; t.querySelector(".tl").textContent=label;
  t.querySelector(".ti").textContent = kind==="speak" ? "🎙" : kind==="listen" ? "🔊" : "●";
  clearInterval(turnTimer);
  if(ms){ const end=Date.now()+ms; const upd=()=>{ const r=Math.max(0,Math.ceil((end-Date.now())/1000)); const l=t.querySelector(".tl"); if(l) l.textContent=`${label} · ${r}s`; if(r<=0) clearInterval(turnTimer); }; upd(); turnTimer=setInterval(upd,250); }
  micBadge();
}
function setLevel(v){ const i=document.querySelector("#turn .tm i"); if(i) i.style.width=Math.min(100,Math.round(v*400))+"%"; }
function micBadge(){ const b=document.getElementById("micbadge"); if(!b) return; const on=!!(micStream && micStream.getTracks().some(t=>t.readyState==="live")); b.hidden=!on; }
function beep(freq=880, ms=120){ try{ const c=audioCtx(); const o=c.createOscillator(), g=c.createGain(); o.frequency.value=freq; g.gain.value=0.08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime+ms/1000); }catch(e){} if(navigator.vibrate) try{ navigator.vibrate(60); }catch(e){} }
function itemCard(it, showEn=true){
  return `<div class="tag">${it.unit?`<span class="lvl ${it.unit.level}">${it.unit.level}</span> ${esc(it.unit.title)}`:"Frase personale"}</div>
    ${showEn?`<div id="en-text" class="big${it.tech&&showEn==="hide"?" blind":""}">${esc(it.en)}</div>`:""}`;
}
function renderLearn(){
  L.t0=Date.now();
  stopAll(); if(recUrl){ URL.revokeObjectURL(recUrl); recUrl=null; }
  const it=item(L.ids[L.idx]), learned=shadowed(it.id), last=L.idx===L.ids.length-1;
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="${L.back}">← Esci</a> · Frase ${L.idx+1}/${L.ids.length}</p>
  <div class="card">
    ${L.drill?`<p class="small muted">Allenamento mirato: frasi dove hai avuto difficoltà. Ascolta, fai il dettato, poi shadowing.</p>`:""}
    ${it.tech && !L.drill?`<p class="small muted">Prima ascolta senza leggere e prova a capire. Poi tocca “👁 Testo”, leggi le note e fai lo shadowing.</p>`:""}
    ${itemCard(it, (it.tech && !learned) || L.drill ? "hide" : true)}
    <div id="it-text" class="it-big" hidden>🇮🇹 ${esc(it.it)}</div>
    ${it.note && !((it.tech && !learned) || L.drill)?`<div class="note"><b>${it.tech?"Contesto":"Significato e struttura"}:</b> ${esc(it.note)}</div>`:""}
    ${controls()}
    <div id="comp-box" hidden><p class="small" style="margin:10px 0 4px"><b>Al primo ascolto quanto avevi capito?</b></p>
      <div class="row"><button data-act="comp" data-v="2">Quasi tutto</button><button data-act="comp" data-v="1">Metà</button><button data-act="comp" data-v="0">Poco o niente</button></div></div>
    <div id="tech-box" ${(it.tech && !learned) || L.drill?"hidden":""}>${techBox(it)}</div>
  </div>
  <div class="row">
    <button data-act="prev" ${L.idx?"":"disabled"}>← Precedente</button>
    <button class="pri" data-act="done">${learned?"Avanti →": it.unit && it.unit.track==="ted" && it.x && !it.x.key ? "Fatto, frase successiva →" : "Acquisita, programma i richiami →"}</button>
    ${learned?`<span class="small muted">${S.cards[it.id]?"già nei ripassi":"già fatta"}</span>`:""}
    ${L.block!=null?`<span class="small muted">Pezzo ${L.block+1}: frase ${L.idx+1} di ${L.ids.length}</span>`:""}
  </div>`;
  prefetch(it);
  if((it.type==="yt" || it.tech && it.start!=null) && HAS_YT) ensurePlayer().then(p=>p.cueVideoById({ videoId:it.videoId, startSeconds:it.start })).catch(()=>{});
}
function learnDone(){
  const id=L.ids[L.idx];
  { const ev=evOf(id); ev.ms=(ev.ms||0)+Math.min(Date.now()-(L.t0||Date.now()), 600000); }
  const itx=SENT[id];
  if(itx && itx.unit.track==="ted" && itx.x && !itx.x.key){ const ev=evOf(id); if(!ev.sh){ ev.sh=1; markActivity(); save(); } }
  else if(!S.cards[id]){ S.cards[id]=newCard(); markActivity(); save(); }
  if(L.idx<L.ids.length-1){ L.idx++; renderLearn(); return; }
  stopAll();
  const u=L.unit, nu=nextUnit(u?trackOf(u):"grammar");
  if(L.drill){ L=null; $("#app").innerHTML=`<div class="card"><h1>Allenamento completato</h1><p>I risultati dei dettati aggiornano le tue difficoltà.</p><div class="row"><a class="btn pri" href="#" data-act="go" data-to="stats">Difficoltà</a><a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div></div>`; return; }
  if(u && L.block!=null){
    $("#app").innerHTML=`<div class="card"><h1>Frasi del pezzo ${L.block+1} studiate</h1>
      <p>Ora la grammatica del pezzo, la comprensione e il riascolto dall'inizio.</p>
      <div class="row"><a class="btn pri" href="#" data-act="go" data-to="gram/${u.id}">📘 Grammatica del pezzo</a><a class="btn" href="#" data-act="cumgo" data-u="${u.id}">🎧 Riascolta dall'inizio</a></div></div>`;
    $("#due-badge").textContent=dueIds().length||""; return;
  }
  if(u && (u.track==="ted"||u.track==="tech")){
    $("#app").innerHTML=`<div class="card"><h1>Shadowing completato</h1>
      <p>Adesso la parte che allena la comprensione vera: ascolta lo speech originale, com'è, senza testo.</p>
      <div class="row"><a class="btn pri" href="#" data-act="go" data-to="full/${u.id}">🎧 Ascolta lo speech completo</a><a class="btn" href="#" data-act="go" data-to="home">Più tardi</a></div>
      <p class="small muted">Le frasi tornano domani nel ripasso.</p></div>`;
    $("#due-badge").textContent=dueIds().length||""; return;
  }
  $("#app").innerHTML=`<div class="card"><h1>${u?"Unità completata":"Spezzone acquisito"}</h1>
    <p>Le frasi tornano domani nel ripasso, poi a intervalli crescenti.</p>
    <div class="row">${nu?`<a class="btn pri" href="#" data-act="go" data-to="unit/${nu.id}">Prossima: ${esc(nu.title)}</a>`:""}<a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div>
    <p class="small muted">Consiglio: non aprire la prossima unità oggi se hai già fatto 2 unità nuove.</p></div>`;
  $("#due-badge").textContent=dueIds().length||"";
}

/* ----- Sessione di ripasso: dall'italiano all'inglese ----- */
function vReviewStart(){ R={ q:dueIds(), idx:0, shown:false, done:0 }; renderReview(); }
function renderReview(){
  stopAll(); if(recUrl){ URL.revokeObjectURL(recUrl); recUrl=null; }
  if(R.idx>=R.q.length){
    $("#app").innerHTML=`<div class="card"><h1>${R.done?"Ripasso completato":"Nessun ripasso in scadenza"}</h1>
      <p>${R.done?`${R.done} richiami fatti.`:"Torna domani, oppure apri una nuova unità."}</p>
      <div class="row">${nextUnit()?`<a class="btn pri" href="#" data-act="go" data-to="unit/${nextUnit().id}">Nuova unità</a>`:""}<a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div></div>${relistenHTML()}`;
    $("#due-badge").textContent=dueIds().length||""; return;
  }
  const it=item(R.q[R.idx]), c=S.cards[it.id]||newCard();
  const grades=[["Di nuovo","1 g · ricomincia",1],["Difficile",fmtDays(schedule(c,2).interval),2],["Bene",fmtDays(schedule(c,3).interval),3],["Facile",fmtDays(schedule(c,4).interval),4]];
  $("#app").innerHTML=`
  <p class="small"><a href="#" data-act="go" data-to="home">← Esci</a> · ${R.idx+1}/${R.q.length}${UNITS.some(u=>u.full&&progOf(u).b>0)?` · <a href="#" data-act="relisten">🎧 Riascolta i talk</a>`:""}</p>
  <div class="card">
    ${itemCard(it, R.shown)}
    <div class="it-big">🇮🇹 ${esc(it.it)}</div>
    ${R.shown ? `${it.note?`<div class="note">${esc(it.note)}</div>`:""}${controls()}${techBox(it)}
      <h3>Quanto bene l'hai detta prima di vederla?</h3>
      <div class="grades">${grades.map(g=>`<button class="g${g[2]}" data-act="grade" data-g="${g[2]}">${g[0]}<small>${g[1]}</small></button>`).join("")}</div>`
    : `<p class="muted">Dilla in inglese ad alta voce, poi controlla.</p><button class="pri" data-act="reveal">Mostra e ascolta</button>`}
  </div>`;
  prefetch(it);
  if((it.type==="yt" || it.tech && it.start!=null) && HAS_YT) ensurePlayer().then(p=>p.cueVideoById({ videoId:it.videoId, startSeconds:it.start })).catch(()=>{});
}
function grade(g){
  const id=R.q[R.idx]; S.cards[id]=schedule(S.cards[id]||newCard(), g); markActivity(); save(); R.done++;
  if(g===1) R.q.push(id); // torna in fondo alla sessione di oggi
  R.idx++; R.shown=false; renderReview();
}

/* ----- Spezzoni YouTube ----- */
function vYT(unitPre){
  if(!HAS_YT){
    $("#app").innerHTML=`<h1>Fonti</h1>
    <p class="muted">Solo fonti con audio ufficiale, trascrizione e licenza che permette l'uso a fini di studio. I talk TED sono già nel percorso con la voce originale; le altre sono per l'ascolto libero.</p>
    <div class="card">${SOURCES.map(s=>`<div class="sent"><a target="_blank" rel="noopener" href="${esc(s.url)}">${esc(s.name)}</a><div class="small muted">${esc(s.note)}</div></div>`).join("")}</div>
    <p class="small muted">Esclusi YouTube e i podcast senza licenza aperta: pubblicità inserite e minuti non sincronizzabili.</p>`;
    return;
  }
  const opts=UNITS.map(u=>`<option value="${u.id}" ${u.id===unitPre?"selected":""}>${u.id.toUpperCase()} · ${esc(u.title)}</option>`).join("");
  $("#app").innerHTML=`
  <h1>Spezzoni da YouTube</h1>
  <p class="muted small">Il video viene riprodotto con il player ufficiale incorporato: nessun download. Scegli 1-2 frasi (3-8 secondi), trascrivile, aggiungi traduzione e nota: lo spezzone entra nello shadowing e nei richiami.</p>
  <div class="card">
    <label>Link YouTube</label>
    <div class="row"><input type="text" id="f-url" placeholder="https://www.youtube.com/watch?v=..." style="flex:1"><button data-act="ytload">Carica</button></div>
    <div class="yt-wrap"><div id="yt-player"></div></div>
    <div class="two">
      <div><label>Inizio (m:ss)</label><div class="row"><input type="text" id="f-start" placeholder="1:23.5" style="flex:1"><button data-act="ytA">⟵ ora</button></div></div>
      <div><label>Fine (m:ss)</label><div class="row"><input type="text" id="f-end" placeholder="1:29" style="flex:1"><button data-act="ytB">⟵ ora</button></div></div>
    </div>
    <div class="row" style="margin-top:8px"><button data-act="yttry">▶ Prova spezzone</button><button data-act="stop">■ Stop</button></div>
    <div id="phase" class="phase"></div>
    <label>Unità di riferimento</label><select id="f-unit">${opts}</select>
    <label>Testo inglese (trascrizione esatta)</label><textarea id="f-en"></textarea>
    <label>Traduzione italiana</label><textarea id="f-it"></textarea>
    <label>Significato e struttura (facoltativo)</label><input type="text" id="f-note">
    <div class="row" style="margin-top:12px"><button class="pri" data-act="ytsave">Salva spezzone</button></div>
  </div>
  <h2>I miei spezzoni (${S.yt.length})</h2>
  ${S.yt.length? S.yt.map(y=>`<div class="card"><div class="tag">${esc(y.unitId.toUpperCase())} · ${mmss(y.start)}–${mmss(y.end)} ${S.cards[y.id]?"· nei ripassi":""}</div>
     <div class="en"><b>${esc(y.en)}</b></div><div class="muted">${esc(y.it)}</div>
     <div class="row" style="margin-top:8px"><a class="btn" href="#" data-act="go" data-to="learn/yt:${y.id}">Shadowing</a><button data-act="ytdel" data-id="${y.id}">Elimina</button></div></div>`).join("")
   : `<p class="muted">Nessuno spezzone salvato.</p>`}
  <h2>Fonti consigliate</h2>
  ${SOURCES.map(s=>`<div class="sent"><a target="_blank" rel="noopener" href="${ytSearch(s.q)}">${esc(s.name)}</a> <span class="small muted">— ${esc(s.note)}</span></div>`).join("")}`;
}
async function ytFormLoad(){
  const url=$("#f-url").value, id=ytId(url); if(!id){ toast("Link YouTube non valido."); return; }
  try{ const p=await ensurePlayer(); const st=ytStart(url)||0; p.loadVideoById({ videoId:id, startSeconds:st }); if(st) $("#f-start").value=mmss(st); }
  catch(e){ toast("YouTube non raggiungibile."); }
}
function ytNow(field){ if(!ytPlayer||!ytPlayer.getCurrentTime){ toast("Carica prima il video."); return; } $(field).value=mmss(ytPlayer.getCurrentTime()); }
function ytForm(){
  const videoId=ytId($("#f-url").value), start=parseTime($("#f-start").value), end=parseTime($("#f-end").value);
  if(!videoId) return [null,"Link YouTube non valido."];
  if(!(start>=0) || !(end>start)) return [null,"Indica inizio e fine (fine dopo l'inizio)."];
  if(end-start>30) return [null,"Spezzone troppo lungo: massimo 30 secondi (ideale 3-8)."];
  return [{ videoId, start, end }, null];
}
async function ytTry(){ const [seg,err]=ytForm(); if(err){ toast(err); return; } stopAll(); const my=runId; setPhase("Riproduzione spezzone…"); await playSegment(seg,1,my); if(my===runId) setPhase(""); }
function ytSave(){
  const [seg,err]=ytForm(); if(err){ toast(err); return; }
  const en=$("#f-en").value.trim(), it=$("#f-it").value.trim();
  if(!en||!it){ toast("Inserisci trascrizione e traduzione."); return; }
  S.yt.push({ id:"y"+Date.now().toString(36), ...seg, unitId:$("#f-unit").value, en, it, note:$("#f-note").value.trim(), url:$("#f-url").value.trim() });
  save(); toast("Spezzone salvato."); vYT($("#f-unit").value);
}

/* ----- Impostazioni ----- */
function vSettings(){
  const st=S.settings;
  $("#app").innerHTML=`
  <h1>Impostazioni</h1>
  <div class="card">
    ${HAS_NEURAL?`<label><input type="checkbox" id="s-neural" ${st.neural?"checked":""}> Voce neurale americana (consigliata; ${neuralBroken?"non caricata in questa vista, uso la voce di sistema":"funziona anche offline una volta caricata"})</label>`:""}
    <label>Voce di sistema (usata solo se la voce neurale è disattivata o manca)</label>
    <select id="s-voice"><option value="">Automatica (preferenza en-GB)</option>${voices.map(v=>`<option value="${esc(v.voiceURI)}" ${v.voiceURI===st.voice?"selected":""}>${esc(v.name)} · ${esc(v.lang)}</option>`).join("")}</select>
    <label>Velocità di base: <b id="s-rate-v">${st.rate}</b> <span class="small">(sotto 0.85 la voce neurale usa la versione lenta registrata, sopra la versione normale)</span></label><input type="range" id="s-rate" min="0.6" max="1.2" step="0.05" value="${st.rate}">
    <div class="two">
      <div><label>Ripetizioni per ciclo</label><input type="number" id="s-reps" min="1" max="8" value="${st.reps}"></div>
      <div><label>Pausa per ripetere (× durata frase)</label><input type="number" id="s-gap" min="0.5" max="3" step="0.1" value="${st.gap}"></div>
    </div>
    <label><input type="checkbox" id="s-blind" ${st.blindLast?"checked":""}> Ultimo giro senza testo</label>
    ${HAS_MIC?`<label><input type="checkbox" id="s-judge" ${st.judge?"checked":""}> Voto automatico della mia voce durante lo shadowing (nessuna registrazione salvata)</label>
    ${SR?`<label><input type="checkbox" id="s-words" ${wordsOn()?"checked":""}> Riconosci anche le parole che dico${IS_IOS?" (su iPhone nell'ultimo giro di ogni frase; se interrompe l'audio si spegne da solo)":""}</label>`:""}
    <div class="row" style="margin:6px 0"><button data-act="mictest">🎙 Prova il microfono</button><button data-act="copydiag">📋 Copia diagnosi per Claude</button></div><div id="mictest-out" class="small"></div><textarea id="diagbox" hidden readonly style="font-size:12px;min-height:120px"></textarea>`:`<p class="small muted">Il voto della voce funziona nella versione sul telefono (GitHub Pages), non dentro claude.ai.</p>`}
    ${HAS_YT?`<label><input type="checkbox" id="s-orig" ${st.original?"checked":""}> Voci tech: usa l'audio originale di YouTube (altrimenti voce sintetica americana)</label>`:""}
    <label><input type="checkbox" id="s-unlock" ${st.unlockAll?"checked":""}> Sblocca tutte le unità (sconsigliato)</label>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="ssave">Salva</button><button data-act="stest">▶ Prova voce</button></div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Promemoria quotidiano</h3>
    <p class="small muted">Il browser non può avvisarti ad app chiusa. Scarica un evento ricorrente per il tuo calendario (iPhone, Google, Outlook).</p>
    <div class="row"><input type="time" id="s-time" value="${st.remindTime}" style="max-width:140px"><button data-act="ics">Scarica promemoria .ics</button></div>
  </div>
  ${HOST!=="artifact"?`<div class="card">
    <h3 style="margin-top:0">Sincronizzazione con GitHub</h3>
    <p class="small muted">Salva i progressi nel tuo repository privato, così il programma giornaliero li legge e si adatta a te. Il token resta solo su questo telefono.</p>
    ${ghToken()?"":`<ol class="steps small">
      <li><a target="_blank" rel="noopener" href="https://github.com/new?name=inglese-dati&visibility=private&description=Progressi%20app%20shadowing">Crea il repository «inglese-dati»</a>: controlla che sia <b>Private</b> e tocca <b>Create repository</b>.</li>
      <li><a target="_blank" rel="noopener" href="https://github.com/settings/personal-access-tokens/new?name=shadowing&description=App%20shadowing&expires_in=365">Crea il token</a>: in <b>Repository access</b> scegli <b>Only select repositories</b> → inglese-dati; in <b>Permissions</b> → <b>Contents</b>: <b>Read and write</b>; poi <b>Generate token</b> e copialo.</li>
      <li>Torna qui, incolla il token qui sotto e tocca <b>Collega</b>.</li>
    </ol>`}
    <label for="s-ghrepo">Repository privato dei dati (utente/nome)</label><input type="text" id="s-ghrepo" value="${esc(ghRepo()||"GiovacchinoRosati/inglese-dati")}" autocapitalize="off" autocomplete="off" spellcheck="false">
    <label for="s-ghtoken">Token GitHub (fine-grained, solo quel repository, Contents: Read and write)</label><input type="password" id="s-ghtoken" placeholder="${ghToken()?"•••••••• salvato":"github_pat_…"}" autocomplete="off">
    <div class="row" style="margin-top:10px"><button class="pri" data-act="ghsave">Collega</button>${ghToken()?`<button data-act="ghoff">Scollega</button>`:""}<span class="small muted">${esc(SYNC.status)}</span></div>
  </div>`:""}
  <div class="card">
    <h3 style="margin-top:0">Dati</h3>
    <p class="small muted">${HOST==="artifact"?"I progressi si sincronizzano con il tuo account.":"Senza sincronizzazione i progressi restano solo in questo browser."} Il backup serve per spostarli tra la versione claude.ai e quella GitHub.</p>
    <div class="row"><button class="pri" data-act="backupnow">💾 Salva backup</button><label class="btn" style="margin:0">Importa backup<input type="file" id="s-import" accept="application/json" hidden></label><button data-act="reset">Azzera tutto</button></div>
  </div>`;
  $("#s-rate").oninput=e=>$("#s-rate-v").textContent=e.target.value;
  $("#s-import").onchange=importData;
}
function saveSettings(){ const st0=S.settings;
  Object.assign(S.settings,{ neural: $("#s-neural") ? $("#s-neural").checked : st0.neural, voice:$("#s-voice").value, rate:+$("#s-rate").value, reps:Math.min(8,Math.max(1,+$("#s-reps").value||3)),
    gap:Math.min(3,Math.max(0.5,+$("#s-gap").value||1.3)), blindLast:$("#s-blind").checked, judge: $("#s-judge") ? $("#s-judge").checked : st0.judge, words: $("#s-words") ? ($("#s-words").checked ? (st0.words===true?true:null) : false) : st0.words, original: $("#s-orig") ? $("#s-orig").checked : st0.original, unlockAll:$("#s-unlock").checked });
  save(); toast("Impostazioni salvate.");
}
async function download(name, text, type){
  if(HOST==="artifact"){
    const dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
    if(!dl){ toast("Download non disponibile in questa vista."); return; }
    try{ await dl.save({ filename:name, data:new Blob([text],{type}) }); }catch(e){ if(e && e.code!=="cancelled") toast("Download non riuscito."); }
    return;
  }
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function ics(){
  const t=$("#s-time").value||"19:00"; S.settings.remindTime=t; save();
  const d=new Date(), p=n=>String(n).padStart(2,"0"), [hh,mi]=t.split(":");
  const day=`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}`, stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const link=location.href.split("#")[0];
  download("promemoria-inglese.ics",[ "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Shadowing EN//IT","BEGIN:VEVENT",
    `UID:shadowing-${Date.now()}@local`,`DTSTAMP:${stamp}`,`DTSTART:${day}T${hh}${mi}00`,"DURATION:PT20M","RRULE:FREQ=DAILY",
    "SUMMARY:Inglese: ripasso shadowing (20 min)",`DESCRIPTION:Ripasso del giorno + una nuova unità. ${link}`,
    "BEGIN:VALARM","TRIGGER:PT0M","ACTION:DISPLAY","DESCRIPTION:Ripasso inglese","END:VALARM","END:VEVENT","END:VCALENDAR" ].join("\r\n"),"text/calendar");
}
function importData(e){
  const f=e.target.files[0]; if(!f) return;
  f.text().then(t=>{ const d=JSON.parse(t); if(!d.cards||!d.settings) throw 0; S={ ...clone(DEFAULTS), ...d, settings:{ ...DEFAULTS.settings, ...d.settings } }; save(); toast("Backup importato."); render(); })
   .catch(()=>toast("File non valido."));
}

/* ---------------- Azioni ---------------- */
function armed(b,label){
  if(b.dataset.armed){ return true; }
  const old=b.textContent; b.dataset.armed="1"; b.textContent=label; b.classList.add("on");
  setTimeout(()=>{ if(document.body.contains(b)){ delete b.dataset.armed; b.textContent=old; b.classList.remove("on"); } },4000);
  return false;
}
function cur(){ const v=view(); return v==="speakgo" ? speakItem() : v==="gram" ? gItem() : (v==="sentgo"||v==="nwordgo") ? pCur() : v==="review" ? item(R.q[R.idx]) : item(L.ids[L.idx]); }
const ACTS={
  listen:()=>{ stopAll(); const my=runId; setPhase("Ascolto…"); play(cur(), +S.settings.rate, my).then(()=>{ if(my===runId) setPhase(""); }); },
  slow:()=>{ track(cur(),"slow"); stopAll(); const my=runId; setPhase("Ascolto lento…"); play(cur(), 0.7, my).then(()=>{ if(my===runId) setPhase(""); }); },
  copydiag:()=>copyDiag(),
  shadow:()=>{ track(cur(),"shadows"); if(judgeOn()){ captureCtx(); mic().catch(()=>{}); } shadowLoop(cur()); },
  mictest:()=>micTest(),
  stop:()=>stopAll(),
  ita:()=>{ const t=$("#it-text"); if(t){ t.hidden=!t.hidden; if(!t.hidden && cur() && SENT[cur().id]){ const ev=evOf(cur().id); ev.ita=(ev.ita||0)+1; } } },
  blind:()=>{ const e=$("#en-text"); if(e){ const on=!e.classList.contains("blind"); if(!on) revealed(cur()); e.classList.toggle("blind",on); if(!on){ const tb=$("#tech-box"); if(tb) tb.hidden=false; const it=cur(); const cb=$("#comp-box"); if(cb && it && it.tech && S.comp[it.id]==null) cb.hidden=false; } } },
  dict:()=>{ const b=$("#dict-box"); if(b){ b.hidden=!b.hidden; if(!b.hidden) $("#dict-in").focus(); } },
  dictcheck:()=>checkDict(cur()),
  comp:b=>{ const it=cur(); S.comp[it.id]=+b.dataset.v; save(); const cb=$("#comp-box"); if(cb) cb.innerHTML=`<p class="small muted">Registrato. Lo uso per scegliere i talk dei prossimi giorni.</p>`; },
  sayreuse:()=>{ const it=cur(); if(it&&it.x){ stopAll(); say(it.id+"r", it.x.reuse, +S.settings.rate, true); } },
  synth:()=>{ const it=cur(); stopAll(); const my=runId; setPhase("Voce sintetica…"); say(it.id, it.en, +S.settings.rate, true).then(()=>{ if(my===runId) setPhase(""); }); },
  rec:()=>toggleRecord(),
  me:()=>{ stopAll(); playMe(); },
  cmp:()=>compare(cur()),
  pron:()=>checkPron(cur()),
  prev:()=>{ if(L.idx>0){ L.idx--; renderLearn(); } },
  done:()=>learnDone(),
  preveal:async()=>{ P.shown=true; P.sub="main"; renderP(); const it=pCur(); if(!it) return; const my=runId;
    await play(it, +S.settings.rate, my);
    // parola senza clip della voce chiara (es. difficile per te, presa dallo shadowing): si sente anche nella frase del talk, voce originale
    if(P.kind==="w" && !(HAS_NEURAL && AUDIO[it.id]) && my===runId){ const ex=wordEx(wordData(P.q[P.idx])); if(ex){ await sleep(350); if(my===runId) play(ex, +S.settings.rate, my); } } },
  psub:b=>{ P.sub=b.dataset.s; renderP(); const it=pCur(); if(it) play(it, +S.settings.rate, runId); },
  pgrade:b=>{ const key=P.q[P.idx], g=+b.dataset.g, cards=P.kind==="s"?(S.scards||(S.scards={})):(S.wcards||(S.wcards={})); cards[key]=schedule(cards[key]||newCard(), g); markActivity(); save(); P.done++;
    if(g===1) P.q.push(key); P.idx++; P.shown=false; P.sub="main"; renderP(); },
  saysent:b=>{ const x=SLIST().find(s=>s.id===b.dataset.id); if(x){ stopAll(); say(x.id, x.en, +S.settings.rate, true); } },
  sayw:b=>{ stopAll(); sayWord(b.dataset.w); },
  sayuse:()=>{ const w=wordData(P.q[P.idx]); if(w.use){ stopAll(); say("wu:"+w.w, w.use, +S.settings.rate, true); } },
  reveal:()=>{ R.shown=true; renderReview(); const my=runId; play(cur(), +S.settings.rate, my); },
  grade:b=>grade(+b.dataset.g),
  ytload:()=>ytFormLoad(), ytA:()=>ytNow("#f-start"), ytB:()=>ytNow("#f-end"), yttry:()=>ytTry(), ytsave:()=>ytSave(),
  ytdel:b=>{ if(!armed(b,"Tocca di nuovo per eliminare")) return; S.yt=S.yt.filter(y=>y.id!==b.dataset.id); delete S.cards[b.dataset.id]; save(); vYT(); },
  ssave:()=>saveSettings(),
  stest:()=>{ saveSettings(); stopAll(); say("b2-03-1", "If I had known, I would have told you.", S.settings.rate, true); },
  ics:()=>ics(),
  backupnow:()=>backupNow(),
  export:()=>download(`shadowing-backup-${dayKey()}.json`, JSON.stringify(S,null,1), "application/json"),
  reset:b=>{ if(!armed(b,"Confermi? Tocca di nuovo per cancellare tutto")) return; S=clone(DEFAULTS); save(); render(); toast("Progressi azzerati."); },
  go:b=>go(b.dataset.to),
  ghsave:async()=>{ const repo=$("#s-ghrepo").value.trim(), tok=$("#s-ghtoken").value.trim();
    if(!/^[\w.-]+\/[\w.-]+$/.test(repo)){ toast("Scrivi il repository come utente/nome."); return; }
    lsSet("gh-repo",repo); if(tok) lsSet("gh-token",tok);
    if(!ghToken()){ toast("Incolla il token."); return; }
    await initSync(); toast(SYNC.gh?"Collegato a GitHub.":"Collegamento non riuscito: controlla nome del repository e permessi del token."); vSettings(); },
  ghoff:()=>{ lsSet("gh-token",""); SYNC.gh=false; syncLabel("Solo su questo dispositivo"); vSettings(); toast("Token rimosso da questo telefono."); },
  cumplay:b=>cumPlay(+b.dataset.from),
  cumplaytx:b=>{ const x=$("#cum-tx"), bt=document.querySelector('[data-act="cumtx"]'); if(x){ x.hidden=false; if(bt) bt.textContent="📄 Nascondi la trascrizione"; if(CUM && !CUM.first){ const f=fullOf(CUM.u.id); f["peek"+CUM.k]=true; } } ltLast=null; cumPlay(+b.dataset.from); },
  ltjump:b=>{ if(!CUM) return; ltLast=null; cumPlay(Math.max(0,+b.dataset.a-0.15)); },
  firstrate:b=>{ if(!CUM) return; const f=fullOf(CUM.u.id); f[CUM.k]=Object.assign(f[CUM.k]||{}, { r0:+b.dataset.v, at0:Date.now() }); markActivity(); save(); stopAll(); const u=CUM.u, k=CUM.k; if(quizOf(u,k).length) go(`quiz/${u.id}@${k}@0`); else { toast("Registrato. Ora lo shadowing delle frasi."); go("unit/"+u.id); } },
  czplay:b=>{ const it=CUM.cloze[+b.dataset.n], x=SENT[it.id]; stopAll(); playSentMedia(CUM.u, x, runId); },
  czslow:b=>{ const it=CUM.cloze[+b.dataset.n], x=SENT[it.id]; stopAll(); say(x.id, x.en, 0.7, true); },
  czcheck:()=>clozeCheck(),
  gsay:b=>{ const x=SENT[b.dataset.id]; if(!x) return; stopAll(); play(x, 1, runId); },
  gsayslow:b=>{ const x=SENT[b.dataset.id]; if(!x) return; stopAll(); say(x.id, x.en, 0.7, true); },
  gq:b=>{ if(!G || G.ans!=null) return; const m=G.plan[G.i], q=GQ[m.k]; G.ans=+b.dataset.o; G.tot++; if(G.ans===q.a) G.ok++; else G.wrong[m.g.name]=1; markActivity(); save(); renderG(); },
  gnext:()=>{ if(!G) return; const m=G.plan[G.i]; G.step++; if(G.step===2 && !m.work) G.step=3; if(G.step>3){ G.i++; G.step=0; G.ans=null; } G.shown=false; renderG(); window.scrollTo(0,0); },
  greveal:()=>{ if(!G) return; G.shown=true; renderG(); const it=gItem(); if(it) play(it, +S.settings.rate, runId); },
  gtest:()=>{ if(!G) return; const m=G.plan[G.i], e=m.test, want=SENT[e.id].en.slice(e.a,e.z), inp=$("#gin"); if(!inp || inp.disabled) return;
    const n2=v=>v.toLowerCase().replace(/[’]/g,"'").replace(/[^a-z' ]/g," ").replace(/\s+/g," ").trim();
    const good = n2(inp.value)===n2(want) || (n2(want).length>=8 && lev(n2(inp.value),n2(want))<=1);
    G.tot++; if(good) G.ok++; else { G.wrong[m.g.name]=1; S.cards[e.id]=S.cards[e.id]||Object.assign(newCard(),{ due:Date.now() }); }
    inp.classList.toggle("ok",good); inp.classList.toggle("bad",!good); inp.disabled=true; if(!good) inp.insertAdjacentHTML("afterend",` <span class="czfix">${esc(want)}</span>`);
    markActivity(); save();
    $("#gtout").innerHTML=`<div class="note small">${good?"✓ Giusto.":"✗ La struttura giusta è in verde."} ${G.i+1<G.plan.length?"":"Era l'ultima."}</div><div class="row"><button class="pri" data-act="gnext">${G.i+1<G.plan.length?"➜ Prossima struttura":"🏁 Risultato"}</button></div>`; },
  grestart:()=>{ if(!G) return; const u=G.u; G=null; vGram(u.id); },
  gplay:b=>{ const e=CUM.gram[+b.dataset.n], x=SENT[e.id]; stopAll(); playSentMedia(CUM.u, x, runId); },
  cumgo:b=>{ go("cum/"+b.dataset.u); if(CUM) cumPlay(CUM.u.full[0][2]); },
  cumresume:()=>{ if(!CUM) return; const a0=CUM.a0 ?? CUM.u.full[0][2]; cumPlay(CUM.pos>a0+1 ? Math.max(a0,CUM.pos-2) : a0); },
  cumtx:b=>{ const x=$("#cum-tx"); x.hidden=!x.hidden; b.textContent=x.hidden?"📄 Mostra la trascrizione":"📄 Nascondi la trascrizione"; if(!x.hidden && CUM && !CUM.first){ const f=fullOf(CUM.u.id); f["peek"+CUM.k]=true; } if(!x.hidden && CUM) ltFollow(CUM.pos||0); },
  cumrate:b=>{ if(!CUM || CUM.replay) return; const { u, k }=CUM, f=fullOf(u.id), st=tedState(u);
    f[k]=Object.assign(f[k]||{}, { r:+b.dataset.v, at:Date.now(), peek: !!f["peek"+k] });
    if(!st.done && st.p.b===k){ st.p.b=k+1; st.p.day=dayKey(); }
    markActivity(); save(); stopAll();
    if(quizOf(u,k).length) go(`quiz/${u.id}@${k}@1`); else cumDone(u,k); },
  qpick:b=>{ if(!CUM || !CUM.quiz || b.disabled) return; CUM.sel[+b.dataset.n]=+b.dataset.o; b.parentElement.querySelectorAll(".qopt").forEach(x=>x.classList.toggle("sel", x===b)); },
  qcheck:()=>quizCheck(),
  qdone:()=>{ if(CUM) cumDone(CUM.u, CUM.k); },
  gslow:b=>{ const e=CUM.gram[+b.dataset.n], x=SENT[e.id]; stopAll(); say(x.id, x.en, 0.7, true); },
  gita:b=>{ const t=document.getElementById("gita-"+b.dataset.n); if(t) t.hidden=!t.hidden; },
  setdone:b=>{ const u=UNITS[unitIdx(b.dataset.u)], n=+b.dataset.n; progOf(u).b=n; progOf(u).day=null; save(); toast(n?`Segnato: ${n===u.full.length?"talk completato":`pezzi 1–${n} fatti`}.`:"Ripartito da capo."); vTedUnit(u); },
  setprev:b=>{ const u=UNITS[unitIdx(b.dataset.u)], T=UNITS.filter(x=>x.full); for(const x of T.slice(0,T.indexOf(u))) progOf(x).b=x.full.length; save(); toast("Talk precedenti segnati come completati."); vTedUnit(u); },
  tedforce:b=>{ const u=UNITS[unitIdx(b.dataset.u)]; progOf(u).force=dayKey(); save(); vTedUnit(u); },
  frate:b=>{ const f=fullOf(b.dataset.u), k=b.dataset.k, tx=$("#ftx-"+k); f[k]={ r:+b.dataset.v, at:Date.now(), peek: !!(tx && !tx.hidden) || !!(f[k]&&f[k].peek) }; markActivity(); save();
    b.parentElement.querySelectorAll("button").forEach(x=>x.classList.toggle("on-ok", x===b)); toast("Registrato."); },
  ftx:b=>{ const x=$("#ftx-"+b.dataset.k); if(x){ x.hidden=!x.hidden; b.textContent=x.hidden?"📄 Trascrizione":"📄 Nascondi"; } },
  fplay:async b=>{ const u=UNITS[unitIdx(b.dataset.u)], k=+b.dataset.k, a=u.full[k][0], z=u.full[k+1]?u.full[k+1][0]:a+90; stopAll(); const my=runId; setPhase("Ascolto del blocco…"); await playSegment({ videoId:u.src.yt, start:a, end:z }, 1, my); if(my===runId) setPhase(""); },
  tr:b=>{ const all=document.querySelectorAll(".tr"); const show=[...all].some(x=>x.hidden); all.forEach(x=>x.hidden=!show); b.textContent=show?"🇮🇹 Nascondi traduzioni":"🇮🇹 Mostra traduzioni"; },
  relisten:()=>go("relisten"),
  copysum:()=>copySummary(),
  coachrev:b=>{ const u=UNITS[unitIdx(b.dataset.u)], f=fullOf(u.id); (f.rev||(f.rev={}))[b.dataset.k]=dayKey(); save(); go(`learn/${u.id}@${b.dataset.k}`); },
  coachskip:b=>{ const u=UNITS[unitIdx(b.dataset.u)], f=fullOf(u.id); (f.rev||(f.rev={}))[b.dataset.k]="skip"; save(); render(); },
  drill:()=>{ const ids=aggregates().hardIds.slice(0,10); if(!ids.length) return; NAV={ v:"learn", arg:null }; L={ ids, idx:0, back:"stats", drill:true }; render(); }
};
if(typeof SPEAK_ACTS!=="undefined") Object.assign(ACTS, SPEAK_ACTS);

/* iPhone: l'audio parte solo se il contesto è stato attivato dentro un tocco. Ogni tocco lo riattiva con un campione muto,
   così anche il primo «Mostra e ascolta» o 🔊 di Da ricordare suona (prima il contesto nasceva dopo il download e restava muto). */
function unlockAudio(){ try{ const c=audioCtx(); if(!c || (c.state==="running" && unlockAudio.ok)) return; const s=c.createBufferSource(); s.buffer=c.createBuffer(1,1,22050); s.connect(c.destination); s.start(0); unlockAudio.ok=true; }catch(e){} }
document.addEventListener("touchend", unlockAudio, {passive:true});
document.addEventListener("click", e=>{ unlockAudio(); const b=e.target.closest("[data-act]"); if(!b||b.disabled) return; const f=ACTS[b.dataset.act]; if(f){ e.preventDefault(); f(b); } });

render();
initSync();
