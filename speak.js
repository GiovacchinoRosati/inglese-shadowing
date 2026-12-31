/* ---------------- 🎤 Speak: botta e risposta su tecnologia, business ed economia ----------------
   Una sessione dura 15-30 minuti: domanda (voce chiara) → rispondi a voce (riconoscimento di Safari) oppure con la dettatura
   della tastiera → valutazione sul telefono (fluidità, grammatica, lessico, pertinenza, comprensibilità) → 2 domande di
   approfondimento → risposta modello da ripetere in shadowing → domanda nuova, finché scade il tempo.
   La valutazione sul telefono si basa su regole: per un giudizio completo la risposta si manda all'app Claude. */
"use strict";
const SPEAK_URL_CLAUDE = "https://claude.ai/new?q=";
/* Errori tipici di chi parla italiano: [regola, correzione (funzione o testo), spiegazione] */
const GERR = [
  [/\b(he|she|it|this|that|everyone|everybody|nobody|someone|the company|my company|our company|the client|my team)\s+(have|do|go|make|want|need|think|know|work|say|take|give|cost|mean|seem|look|feel|become|create|help|allow|require)\b/gi, (m,s,v)=>`${s} ${v==="have"?"has":v==="do"?"does":v==="go"?"goes":v+"s"}`, "Terza persona singolare: al presente il verbo prende -s (he has, it works)."],
  [/\b(he|she|it|this|that)\s+don'?t\b/gi, (m,s)=>`${s} doesn't`, "Con he/she/it la negazione è doesn't."],
  [/\b(we|they|you)\s+was\b/gi, (m,s)=>`${s} were`, "Con we/they/you il passato di be è were."],
  [/\bpeople\s+(is|has|was|does)\b/gi, (m,v)=>`people ${({is:"are",has:"have",was:"were",does:"do"})[v.toLowerCase()]}`, "People è plurale: people are / people have."],
  [/\b(i|we|they)\s*(?:am|'m|are|'re)\s+agree\b/gi, (m,s)=>`${s} agree`, "Agree è un verbo: I agree (non «I am agree»)."],
  [/\bexplain\s+(me|us|him|her|them)\b/gi, (m,p)=>`explain to ${p}`, "Explain vuole to: explain to me, explain it to them."],
  [/\b(say|said)\s+(me|us|him|her|them)\b/gi, (m,v,p)=>`${v==="say"?"tell":"told"} ${p}`, "Con la persona si usa tell: tell me, told them."],
  [/\b(?:since|from)\s+((?:\d+|two|three|four|five|six|seven|eight|nine|ten|many|several|a few)\s+(?:years|months|weeks|days))\b/gi, (m,d)=>`for ${d}`, "Durata = for (for five years), di solito con il present perfect: I've worked here for five years. Since solo con un punto d'inizio (since 2019)."],
  [/\b(informations|advices|equipments|feedbacks|researches|knowledges|softwares|furnitures|evidences)\b/gi, m=>m.toLowerCase().replace(/s$/,""), "Nome non numerabile: niente plurale (information, advice, feedback, research…)."],
  [/\b(?:a|an)\s+(information|advice|feedback|equipment|research|news|software)\b/gi, (m,n)=>`a piece of ${n}`, "Non numerabile: niente a/an (some information, a piece of advice)."],
  [/\bdepends?\s+from\b/gi, m=>m.replace(/from/i,"on"), "Depend on, non depend from."],
  [/\bit\s+depend\b|\bit'?s\s+depend\b/gi, ()=>"it depends", "It depends (on…), con la -s."],
  [/\bdiscuss\s+about\b/gi, ()=>"discuss", "Discuss non vuole about: discuss the project."],
  [/\bmore\s+(better|worse|bigger|cheaper|faster|easier|higher|lower|smaller|larger|stronger)\b/gi, (m,a)=>a, "Il comparativo -er non vuole more: better, cheaper."],
  [/\bI\s+have\s+(\d{2})\s+years\b/gi, (m,n)=>`I am ${n}`, "L'età si dice con be: I'm 50 (years old)."],
  [/\bmake\s+a\s+question\b/gi, ()=>"ask a question", "Domanda = ask a question."],
  [/\blisten\s+(?!to\b)(music|the|him|her|them|me|you|it|this|that|people|clients)\b/gi, (m,o)=>`listen to ${o}`, "Listen vuole to: listen to the client."],
  [/\bin\s+the\s+((?:19|20)\d\d)\b/gi, (m,y)=>`in ${y}`, "Con gli anni niente articolo: in 2020."],
  [/\b(can|could|should|must|will|would|might|may)\s+to\s+(\w+)/gi, (m,mo,v)=>`${mo} ${v}`, "Dopo un modale il verbo va senza to: we can do it."],
  [/\bdid\s+(\w+ed)\b/gi, (m,v)=>`did ${v.replace(/ied$/,"y").replace(/ed$/,"")}`, "Dopo did il verbo va alla forma base: did you work?"],
  [/\bmany\s+(money|information|time|work|advice|traffic|research|equipment)\b/gi, (m,n)=>`much ${n}`, "Con i non numerabili: much (o a lot of)."],
  [/\bthe\s+most\s+of\b/gi, ()=>"most of", "La maggior parte = most of (senza the)."],
  [/\bwhat\s+means\b/gi, ()=>"what does … mean", "Domanda: what does it mean?"],
  [/\bassist\s+(?:to|at)\b/gi, ()=>"attend", "Partecipare (a una riunione) = attend; assist = aiutare."],
  [/\bsuggest\s+(me|him|her|us|them|you)\s+to\b/gi, (m,p)=>`suggest that ${p==="me"?"I":p==="us"?"we":p==="him"?"he":p==="her"?"she":p==="them"?"they":"you"}`, "Suggest non vuole persona + to: I suggest that we wait / I suggest waiting."],
  [/\b(?:have|has|'ve)\s+(?:\w+ed|done|made|seen|been|had|gone|built|taken|met|spoken|signed|won)\b[^.?!]{0,40}?\b(yesterday|ago|last\s+(?:week|month|year)|in\s+(?:19|20)\d\d)\b/gi, null, "Con un tempo passato preciso (yesterday, last year, ago) si usa il past simple, non il present perfect."],
  [/\b(the)\s+(life|nature|society|money|people in general)\s+(is|are)\b/gi, (m,t,n,v)=>`${n} ${v}`, "In senso generale niente the: Life is…, Money is…"],
  [/\b(actually)\b(?=[^.?!]*\b(now|currently|at the moment)\b)/gi, null, "Attenzione: actually = in realtà, non «attualmente» (currently)."],
  [/\b(eventually)\b(?=[^.?!]*\b(if|maybe|possibly)\b)/gi, null, "Attenzione: eventually = alla fine, non «eventualmente» (possibly, if needed)."]
];
const CONNECT = ["however","therefore","although","whereas","moreover","furthermore","in addition","on the other hand","for example","for instance","as a result","that's why","instead","while","unless","despite","in fact","in my experience","above all","first of all","in the end","overall","in other words","so that","even though","as long as","which means"];
const ADV = new Set(["leverage","scalable","sustainable","predictive","stakeholder","stakeholders","outcome","outcomes","bottleneck","deploy","deployment","asset","assets","revenue","margin","margins","investment","procurement","tender","tenders","reliable","reliability","efficiency","efficient","competitive","advantage","strategy","strategic","framework","priority","prioritise","prioritize","maintenance","monitoring","infrastructure","workforce","benchmark","roadmap","feasible","feasibility","incentive","incentives","regulation","regulatory","compliance","acquisition","integration","retention","valuation","forecast","trade-off","accountable","accountability","robust","seamless","seamlessly","streamline","optimize","optimise","insight","insights","leverage","overcome","tackle","drive","driven","shift","adoption","resilient","resilience","budget","capital","productivity","automation","autonomous","reliable","significant","significantly","crucial","essential","challenge","challenges","opportunity","opportunities"]);
const FILLERS = /\b(uh+|um+|erm|ehm+|eh+|mmm+)\b/gi;

function sTokens(t){ return (t.toLowerCase().replace(/[’]/g,"'").match(/[a-z][a-z'-]*/g)||[]); }
function grammarIssues(text){
  const out=[]; for(const [re, fix, why] of GERR){ re.lastIndex=0; let m;
    while((m=re.exec(text))){ const s=m[0]; out.push({ a:m.index, z:m.index+s.length, s, fix: typeof fix==="function" ? fix(...m) : fix, why }); if(!re.global) break; } }
  return out.sort((p,q)=>p.a-q.a).filter((e,i,a)=>!i || e.a>=a[i-1].z);
}
function speakEval(text, meta, q){
  const toks=sTokens(text), n=toks.length, clamp=v=>Math.max(0,Math.min(100,Math.round(v)));
  const issues=grammarIssues(text);
  const per=Math.max(1, n/15), gram = n<5 ? null : clamp(100 - issues.length/per*40);
  const uniq=new Set(toks).size, ttr = n ? uniq/Math.sqrt(2*n) : 0; // indice di varietà corretto per la lunghezza
  const low=" "+text.toLowerCase()+" ", conn=CONNECT.filter(c=>low.includes(" "+c+" ")||low.includes(" "+c+",")), adv=[...new Set(toks.filter(w=>ADV.has(w)))];
  const lex = n<5 ? null : clamp(25 + Math.min(1, ttr/5.5)*45 + Math.min(conn.length,4)*5 + Math.min(adv.length,5)*2);
  const keys=q.keys||[], hit=keys.filter(k=>low.includes(k)), rel = n<3 ? 0 : clamp(Math.min(1, hit.length/3)*65 + Math.min(1, n/45)*35);
  let flu=null, wpm=null, pauses=null, fillers=(text.match(FILLERS)||[]).length;
  if(meta && meta.voice && meta.t1>meta.t0 && n>=4){ const min=(meta.t1-meta.t0)/60000; /* dall'inizio della registrazione all'ultima parola */ wpm=Math.round(n/Math.max(min,0.05)); pauses=meta.pauses||0;
    const sp = wpm>=110&&wpm<=160 ? 100 : wpm<110 ? 100-(110-wpm)*1.1 : 100-(wpm-160)*0.8;
    flu=clamp(sp - pauses*6 - fillers*4); }
  const pron = meta && meta.voice && meta.conf>0 ? clamp(meta.conf*100) : null;
  const parts=[flu,gram,lex,rel,pron].filter(x=>x!=null), all = parts.length ? Math.round(parts.reduce((a,b)=>a+b,0)/parts.length) : 0;
  const level = all>=85?"C1":all>=72?"B2+":all>=60?"B2":all>=48?"B1+":"B1";
  const tips=[];
  if(n<25) tips.push("Risposta breve: punta ad almeno 40-60 parole. Struttura: opinione → motivo → esempio → conclusione.");
  if(wpm!=null && wpm<95) tips.push(`Ritmo lento (${wpm} parole/min): parla a blocchi di 4-6 parole, senza tradurre parola per parola. L'obiettivo è 120-150.`);
  if(pauses>2) tips.push(`${pauses} pause lunghe: quando cerchi la parola usa un riempitivo inglese («let me think», «the point is») invece del silenzio.`);
  if(conn.length<2 && n>=25) tips.push("Pochi connettivi: aggiungi however, for example, that's why, on the other hand per collegare le idee.");
  if(hit.length<2 && n>=15) tips.push(`Resta più sul tema: parole che ci si aspetta qui sono ${keys.slice(0,4).join(", ")}…`);
  if(issues.length) tips.push(`${issues.length} ${issues.length>1?"errori":"errore"} di grammatica: le trovi evidenziate qui sopra, con la correzione.`);
  if(!tips.length) tips.push("Ottima risposta: chiara, pertinente e ben collegata. Ora prova a dirla più velocemente.");
  return { n, wpm, pauses, fillers, flu, gram, lex, rel, pron, all, level, issues, conn, adv, hit, tips };
}

/* Riconoscimento della risposta (Safari): trascrizione continua, pause misurate dai tempi in cui il testo cresce. */
let ANS=null;
function answerStart(){
  if(!SR){ answerFallback("Questo browser non ha il riconoscimento vocale."); return; }
  stopAll();
  const r=new SR(); r.lang="en-US"; r.continuous=true; r.interimResults=true; r.maxAlternatives=1;
  ANS={ r, finals:[], interim:"", conf:[], t0:0, t1:0, last:0, pauses:0, on:true, started:Date.now() };
  r.onresult=e=>{ const now=Date.now(); let inter="";
    for(let i=e.resultIndex;i<e.results.length;i++){ const x=e.results[i]; if(x.isFinal){ ANS.finals.push(x[0].transcript.trim()); if(x[0].confidence>0) ANS.conf.push(x[0].confidence); } else inter+=x[0].transcript; }
    ANS.interim=inter; if(!ANS.t0) ANS.t0=now; else if(now-ANS.last>2000) ANS.pauses++; ANS.last=now; ANS.t1=now; answerShow(); };
  r.onerror=e=>{ if(e.error==="no-speech") return; if(["not-allowed","service-not-allowed","audio-capture"].includes(e.error)){ ANS.on=false; answerFallback(e.error==="audio-capture"?"Il microfono è occupato.":"Il riconoscimento vocale non è consentito su questo iPhone."); } };
  r.onend=()=>{ if(ANS && ANS.on && Date.now()-ANS.started<120000){ try{ r.start(); return; }catch(e){} } if(ANS && ANS.on){ ANS.on=false; answerStopped(); } };
  try{ r.start(); }catch(e){ answerFallback("Il riconoscimento non è partito."); return; }
  const b=$("#ans-rec"); if(b){ b.textContent="■ Ho finito"; b.dataset.act="ansstop"; b.classList.add("on"); }
  const st=$("#ans-state"); if(st) st.innerHTML=`<span class="turn speak" style="display:inline-flex;margin:0;padding:6px 12px;font-size:15px">🎙 Ti ascolto… parla in inglese</span>`;
  ANS.timer=setInterval(()=>{ if(!ANS||!ANS.on){ clearInterval(ANS&&ANS.timer); return; } const s=Math.round((Date.now()-ANS.started)/1000), el=$("#ans-time"); if(el) el.textContent=`${s} s`; if(s>=120) answerStop(); }, 500);
}
const answerText = () => ANS ? (ANS.finals.join(" ")+" "+ANS.interim).replace(/\s+/g," ").trim() : "";
function answerShow(){ const t=$("#ans-text"); if(t){ t.value=answerText(); } }
function answerStop(){ if(!ANS) return; if(!ANS.stopAt) ANS.stopAt=Date.now(); ANS.on=false; clearInterval(ANS.timer); try{ ANS.r.stop(); }catch(e){} setTimeout(answerStopped, 700); }
function answerStopped(){ if(!C || C.phase!=="ask") return; const t=answerText(); const ta=$("#ans-text"); if(ta && t) ta.value=t;
  const b=$("#ans-rec"); if(b){ b.textContent="🎙 Rispondi a voce"; b.dataset.act="ansrec"; b.classList.remove("on"); }
  const st=$("#ans-state"); if(st) st.textContent = t ? "Controlla il testo (puoi correggere le parole capite male) e premi «Valuta»." : "Non ho sentito parole: riprova, oppure usa il microfono della tastiera.";
}
function answerFallback(msg){ if(ANS){ ANS.on=false; clearInterval(ANS.timer); } const st=$("#ans-state"); if(st) st.innerHTML=`<b>${esc(msg)}</b> Tocca il riquadro qui sotto e usa il 🎤 della tastiera dell'iPhone per dettare la risposta, poi premi «Valuta».`;
  const b=$("#ans-rec"); if(b){ b.textContent="🎙 Rispondi a voce"; b.dataset.act="ansrec"; b.classList.remove("on"); } const ta=$("#ans-text"); if(ta) ta.focus(); }

/* ----- Sessione ----- */
let C=null;
const convOf = id => CONV.find(q=>q.id===id);
function speakQueue(areas){
  const seen={}; for(const h of S.conv||[]) seen[h.q]=(seen[h.q]||0)+1;
  const pool=CONV.filter(q=>!areas || !areas.length || areas.includes(q.area));
  return pool.map(q=>[q.id, (seen[q.id]||0) + Math.random()*0.9]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
}
function curTurnQ(){ const q=convOf(C.queue[C.qi]); if(!q) return null; return C.turn===0 ? { key:"cq:"+q.id, en:q.q, it:q.it } : { key:`cf:${q.id}-${C.turn}`, en:q.f[C.turn-1].q, it:q.f[C.turn-1].it }; }
function speakItem(){ if(!C || C.phase!=="model") return null; const q=convOf(C.queue[C.qi]), m=q.m[C.mi]; return { id:`cm:${q.id}-${C.mi+1}`, en:m[0], it:m[1], type:"tts" }; }
const fmtLeft = ms => { const s=Math.max(0,Math.round(ms/1000)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`; };
function speakTimer(){ clearInterval(C && C.tick); if(!C) return; C.tick=setInterval(()=>{ const el=$("#sp-left"); if(!el || !C){ clearInterval(C&&C.tick); return; } const left=C.end-Date.now(); el.textContent=left>0?fmtLeft(left):"tempo finito"; el.classList.toggle("over", left<=0); }, 1000); }

function vSpeak(){
  const hist=S.conv||[], days={}; for(const h of hist){ const d=new Date(h.at).toISOString().slice(0,10); (days[d]||(days[d]=[])).push(h.s.all); }
  const dk=Object.keys(days).sort().slice(-10), avg=a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length);
  const areas=[...new Set(CONV.map(q=>q.area))], sel=S.speakAreas||[];
  const dur=S.speakDur||15;
  $("#app").innerHTML=`<h1>🎤 Speak</h1>
  <p class="muted">Botta e risposta in inglese su tecnologia, business ed economia. Ascolti la domanda, rispondi a voce come in una riunione, ricevi i voti e due domande di approfondimento; poi ripeti in shadowing una risposta modello. Le domande continuano finché scade il tempo.</p>
  <div class="card daily">
    <h3 style="margin-top:0">Quanto dura la conversazione?</h3>
    <div class="row">${[15,20,25,30].map(m=>`<button class="${dur===m?"pri":""}" data-act="spdur" data-m="${m}">${m} min</button>`).join("")}</div>
    <h3>Argomenti</h3>
    <div class="row">${areas.map(a=>`<button class="mini ${sel.includes(a)?"pri":""}" data-act="sparea" data-a="${esc(a)}">${esc(a)}</button>`).join("")}</div>
    <p class="small muted" style="margin:.4em 0 0">${sel.length?"Solo gli argomenti scelti.":"Nessuno scelto = tutti."} ${CONV.length} domande in tutto, prima quelle che non hai mai fatto.</p>
    <div class="row" style="margin-top:12px"><button class="pri" data-act="spstart">▶ Inizia (${dur} minuti)</button></div>
  </div>
  <div class="card"><h3 style="margin-top:0">Come rispondere dall'iPhone</h3>
    <ol class="steps small"><li>Premi <b>🎙 Rispondi a voce</b> e parla; premi <b>■ Ho finito</b> quando hai detto tutto.</li>
    <li>Se il riconoscimento non parte, tocca il riquadro di testo e usa il <b>🎤 della tastiera</b>: detta la risposta in inglese (imposta la tastiera inglese con il 🌐).</li>
    <li>Correggi le parole capite male, poi <b>Valuta</b>. Per un giudizio completo da insegnante premi <b>Chiedi a Claude</b>: si apre l'app Claude con la tua risposta.</li></ol></div>
  ${dk.length?`<h2>I tuoi progressi</h2><div class="card"><div class="vbars">${dk.map(d=>{ const v=avg(days[d]); return `<div class="vbar"><span>${v}</span><i class="${v>=72?"ok":v<55?"low":""}" style="height:${Math.max(6,v)}%"></i><small>${d.slice(8)}/${d.slice(5,7)}</small></div>`; }).join("")}</div>
    <p class="small muted" style="margin:.5em 0 0">Voto medio delle risposte per giorno · ${hist.length} risposte in tutto.</p></div>`:""}`;
}
function speakStart(){
  const dur=S.speakDur||15, queue=speakQueue(S.speakAreas);
  C={ end:Date.now()+dur*60000, dur, queue, qi:0, turn:0, phase:"ask", mi:0, res:[], started:Date.now() };
  go("speakgo");
}
function vSpeakGo(){ if(!C){ go("speak"); return; } renderC(); }
function speakHead(){ const q=convOf(C.queue[C.qi]); return `<div class="row" style="justify-content:space-between;margin-bottom:6px"><span class="small"><a href="#" data-act="spend">■ Termina</a> · domanda ${C.qi+1} · <span class="tag" style="margin:0">${esc(q.area)}</span></span><span class="sp-left" id="sp-left">${fmtLeft(C.end-Date.now())}</span></div>
  <div class="gtabs">${["Domanda","Approfondimento 1","Approfondimento 2","Risposta modello"].map((s,i)=>`<span class="${i<(C.phase==="model"?3:C.turn)?"done":i===(C.phase==="model"?3:C.turn)?"now":""}">${s}</span>`).join("")}</div>`; }
function renderC(){
  stopAll(); speakTimer();
  if(C.phase==="summary") return speakSummary();
  const q=convOf(C.queue[C.qi]); if(!q){ C.phase="summary"; return speakSummary(); }
  if(C.phase==="model"){ const it=speakItem();
    $("#app").innerHTML=`${speakHead()}<div class="card gcard"><div class="gform"><div class="small" style="opacity:.85">Risposta modello · frase ${C.mi+1} di ${q.m.length}</div><div class="gf" style="font-size:16px">Ripetila in shadowing: è il livello C1 a cui puntiamo.</div></div>
      <div id="en-text" class="big">${esc(it.en)}</div><div class="it" id="it-text" hidden>${esc(it.it)}</div>${controls(true)}
      <div class="row" style="margin-top:10px">${C.mi>0?`<button data-act="spmprev">← Frase prima</button>`:""}${C.mi<q.m.length-1?`<button class="pri" data-act="spmnext">Frase dopo →</button>`:`<button class="pri" data-act="spnextq">${C.end>Date.now()?"➜ Nuova domanda":"🏁 Riepilogo"}</button>`}</div>
      <details class="small" style="margin-top:10px"><summary>Tutta la risposta modello</summary>${q.m.map(m=>`<p style="margin:.4em 0">${esc(m[0])}<br><span class="muted">${esc(m[1])}</span></p>`).join("")}</details></div>`;
    return; }
  const tq=curTurnQ();
  if(C.phase==="ask"){
    $("#app").innerHTML=`${speakHead()}<div class="card gcard">
      <div class="row"><button class="pri" data-act="spsay">🔊 Ascolta la domanda</button><button class="mini" data-act="spshowq">👁 Testo</button><button class="mini" data-act="spita">🇮🇹</button></div>
      <div id="sp-q" class="big" style="font-size:21px" ${C.showQ?"":"hidden"}>${esc(tq.en)}</div><div id="sp-it" class="it" hidden>${esc(tq.it)}</div>
      <p class="small muted" style="margin:.6em 0">Prova a capirla solo ascoltando. Rispondi con 3-5 frasi: opinione, motivo, esempio.</p>
      <div class="row"><button class="pri" id="ans-rec" data-act="ansrec" style="--acc:#e11d48;--acc2:#f97316">🎙 Rispondi a voce</button><span id="ans-time" class="small muted"></span></div>
      <div id="ans-state" class="small" style="margin:8px 0"></div>
      <textarea id="ans-text" placeholder="La tua risposta compare qui. Oppure tocca qui e usa il 🎤 della tastiera per dettarla." style="min-height:110px;font-size:16px"></textarea>
      <div class="row" style="margin-top:8px"><button class="pri" data-act="speval">✓ Valuta</button><button class="mini" data-act="spskip">Salta</button></div></div>`;
    setTimeout(()=>say(tq.key, tq.en, 0.95, true), 150);
    return; }
  // valutazione
  const r=C.cur, e=r.e, bars=[["Fluidità",e.flu,e.wpm!=null?`${e.wpm} parole/min · ${e.pauses} pause`:"solo con risposta a voce"],["Grammatica",e.gram,`${e.issues.length} errori trovati`],["Lessico",e.lex,`${e.conn.length} connettivi · ${e.adv.length} parole avanzate`],["Pertinenza",e.rel,`${e.hit.length} concetti chiave · ${e.n} parole`],["Pronuncia",e.pron,e.pron!=null?"comprensibilità: quanto il riconoscimento è sicuro delle tue parole":"misurata solo con la risposta a voce"]];
  let txt=r.text, html="", pos=0; for(const x of e.issues){ html+=esc(txt.slice(pos,x.a))+`<mark class="gerr">${esc(txt.slice(x.a,x.z))}</mark>`; pos=x.z; } html+=esc(txt.slice(pos));
  const next = C.turn<2 ? `💬 Approfondimento ${C.turn+1}` : "🎧 Risposta modello";
  $("#app").innerHTML=`${speakHead()}<div class="card gcard">
    <div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">Voto ${e.all}</h2><span class="tag" style="margin:0">livello stimato ${e.level}</span></div>
    <div class="spbars">${bars.map(([l,v,d])=>`<div class="spbar"><div class="row" style="justify-content:space-between"><b>${l}</b><b>${v==null?"–":v}</b></div><div class="bar"><i style="width:${v||0}%"></i></div><div class="small muted">${d}</div></div>`).join("")}</div>
    <h3>La tua risposta</h3><div class="ftx">${html||"<i>vuota</i>"}</div>
    ${e.issues.length?`<ul class="tips small">${e.issues.map(x=>`<li><s>${esc(x.s)}</s>${x.fix?` → <b>${esc(x.fix)}</b>`:""} — ${esc(x.why)}</li>`).join("")}</ul>`:""}
    <h3>Cosa migliorare</h3><ul class="tips small">${e.tips.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>
    <p class="small muted">La valutazione sul telefono usa regole (errori tipici di chi parla italiano, ritmo, varietà, concetti chiave): non giudica il senso fine né l'accento. Per quello:</p>
    <div class="row"><a class="btn" href="${esc(speakClaudeLink(r))}" target="_blank" rel="noopener">🤖 Chiedi a Claude la valutazione completa</a></div>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="spnext">${C.end>Date.now()?next:"🏁 Riepilogo"}</button><button class="mini" data-act="spretry">↺ Rispondi di nuovo</button></div></div>`;
}
function speakClaudeLink(r){
  const p=`Sei il mio insegnante di inglese (io sono italiano, livello B1-B2, obiettivo C1, lavoro come CEO in ingegneria e robotica).
Domanda che mi è stata fatta: "${r.q}"
La mia risposta (trascritta dal riconoscimento vocale, può contenere parole capite male): "${r.text}"
${r.e.wpm!=null?`Velocità: ${r.e.wpm} parole al minuto, ${r.e.pauses} pause lunghe.\n`:""}Valutami in italiano: 1) livello CEFR stimato; 2) errori di grammatica con correzione; 3) lessico: parole più precise o più naturali; 4) pertinenza e chiarezza; 5) la mia risposta riscritta a livello C1 (massimo 80 parole); 6) tre consigli pratici. Poi fammi una domanda di approfondimento in inglese e aspetta la mia risposta.`;
  return SPEAK_URL_CLAUDE+encodeURIComponent(p);
}
function speakSummary(){
  clearInterval(C.tick);
  const rs=C.res, avg=k=>{ const a=rs.map(r=>r.e[k]).filter(x=>x!=null); return a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null; };
  const all=avg("all"), lv= all==null?"–":all>=85?"C1":all>=72?"B2+":all>=60?"B2":all>=48?"B1+":"B1";
  const errs={}; rs.forEach(r=>r.e.issues.forEach(x=>{ errs[x.why]=(errs[x.why]||0)+1; }));
  const mins=Math.round((Date.now()-C.started)/60000);
  $("#app").innerHTML=`<div class="card daily"><h1>Conversazione finita</h1>
    <p><b>${rs.length}</b> risposte in ${mins} minuti · voto medio <b>${all??"–"}</b> · livello stimato <b>${lv}</b></p>
    <div class="spbars">${[["Fluidità","flu"],["Grammatica","gram"],["Lessico","lex"],["Pertinenza","rel"],["Pronuncia","pron"]].map(([l,k])=>{ const v=avg(k); return `<div class="spbar"><div class="row" style="justify-content:space-between"><b>${l}</b><b>${v??"–"}</b></div><div class="bar"><i style="width:${v||0}%"></i></div></div>`; }).join("")}</div>
    ${Object.keys(errs).length?`<h3>Errori che ritornano</h3><ul class="tips small">${Object.entries(errs).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,c])=>`<li>${esc(w)} <b>×${c}</b></li>`).join("")}</ul>`:""}
    <div class="row"><a class="btn pri" href="#" data-act="go" data-to="speak">🎤 Speak</a><a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div></div>`;
  C=null;
}
function speakRecord(e, text, q, turnQ, voice){
  const r={ q:turnQ.en, text, e, voice }; C.cur=r; C.res.push(r);
  (S.conv||(S.conv=[])).push({ at:Date.now(), q:q.id, t:C.turn, n:e.n, s:{ all:e.all, flu:e.flu, gram:e.gram, lex:e.lex, rel:e.rel, pron:e.pron } });
  if(S.conv.length>400) S.conv.splice(0, S.conv.length-400);
  for(const x of e.issues){ const k="gerr:"+x.why.slice(0,40); S.miss[k]=(S.miss[k]||0)+0; }
  markActivity(); save();
}
const SPEAK_ACTS = {
  spdur:b=>{ S.speakDur=+b.dataset.m; save(); vSpeak(); },
  sparea:b=>{ const a=b.dataset.a, s=S.speakAreas||(S.speakAreas=[]); const i=s.indexOf(a); if(i>=0) s.splice(i,1); else s.push(a); save(); vSpeak(); },
  spstart:()=>speakStart(),
  spsay:()=>{ const tq=curTurnQ(); if(tq){ stopAll(); say(tq.key, tq.en, 0.95, true); } },
  spshowq:()=>{ C.showQ=!C.showQ; const q=$("#sp-q"); if(q) q.hidden=!C.showQ; },
  spita:()=>{ const t=$("#sp-it"); if(t) t.hidden=!t.hidden; },
  ansrec:()=>answerStart(),
  ansstop:()=>answerStop(),
  speval:()=>{ if(ANS && ANS.on) answerStop(); const ta=$("#ans-text"), text=(ta&&ta.value||"").trim(); if(sTokens(text).length<3){ toast("Rispondi con almeno qualche parola."); return; }
    const q=convOf(C.queue[C.qi]), tq=curTurnQ(), voice=!!(ANS && ANS.t0 && answerText() && text.length<=answerText().length+40);
    const meta = voice ? { voice:true, t0:ANS.started+600, t1:ANS.t1, pauses:ANS.pauses, conf: ANS.conf.length ? ANS.conf.reduce((a,b)=>a+b,0)/ANS.conf.length : 0 } : null;
    const keysQ = C.turn===0 ? q : { keys:q.keys };
    const e=speakEval(text, meta, keysQ); ANS=null; speakRecord(e, text, q, tq, voice); C.phase="eval"; renderC(); window.scrollTo(0,0); },
  spskip:()=>{ ANS=null; if(C.turn<2){ C.turn++; } else { C.phase="model"; C.mi=0; } C.phase = C.phase==="model" ? "model" : "ask"; renderC(); },
  spretry:()=>{ C.phase="ask"; ANS=null; renderC(); },
  spnext:()=>{ if(C.end<=Date.now()){ C.phase="summary"; renderC(); return; } if(C.turn<2){ C.turn++; C.phase="ask"; } else { C.phase="model"; C.mi=0; } renderC(); window.scrollTo(0,0); },
  spmnext:()=>{ C.mi++; renderC(); },
  spmprev:()=>{ C.mi=Math.max(0,C.mi-1); renderC(); },
  spnextq:()=>{ if(C.end<=Date.now()){ C.phase="summary"; renderC(); return; } C.qi++; C.turn=0; C.phase="ask"; C.showQ=false; if(C.qi>=C.queue.length){ C.queue=speakQueue(S.speakAreas); C.qi=0; } renderC(); window.scrollTo(0,0); },
  spend:()=>{ if(ANS && ANS.on) answerStop(); C.phase="summary"; renderC(); }
};
