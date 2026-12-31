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
/* Altri errori tipici (italiano → inglese): preposizioni, false friends, tempi, ordine. */
GERR.push(
  [/^\s*(is|was)\s+(important|necessary|possible|difficult|easy|clear|true|normal|fundamental|essential|useful|interesting)\b/gim, (m,v,a)=>`It ${v.toLowerCase()} ${a}`, "In inglese il soggetto non si omette: «It is important…», non «Is important…»."],
  [/(?:,|\band|\bbecause|\bso|\bbut)\s+(is|was)\s+(important|necessary|possible|difficult|easy|clear|true|fundamental|essential|useful)\b/gi, (m,v,a)=>m.replace(new RegExp(v+"\\s+"+a,"i"),`it ${v} ${a}`), "Soggetto obbligatorio: «because it is important», non «because is important»."],
  [/\bthere\s+is\s+(many|a lot of|lots of|several|some|two|three|four|five|many|few)\s+(\w+s)\b/gi, (m,q,n)=>`there are ${q} ${n}`, "Con un plurale: there are."],
  [/\b(if|when|as soon as|unless|before|after)\s+(i|we|they|you|he|she|it)\s+will\b/gi, (m,c,s)=>`${c} ${s}`, "Dopo if/when (futuro) si usa il presente: «if we invest», non «if we will invest»."],
  [/\bmore\s+(easy|cheap|fast|big|small|high|low|strong|safe|quick|hard|large|young|old|long|short)\b/gi, (m,a)=>({easy:"easier",cheap:"cheaper",fast:"faster",big:"bigger",small:"smaller",high:"higher",low:"lower",strong:"stronger",safe:"safer",quick:"quicker",hard:"harder",large:"larger",young:"younger",old:"older",long:"longer",short:"shorter"})[a.toLowerCase()], "Aggettivi corti: comparativo con -er (easier, cheaper), non more."],
  [/\b(doesn'?t|does\s+not|didn'?t|did\s+not)\s+(\w+?)(s|ed)\b(?<!\b(?:focus|process|access|discuss|address|express|pass|miss|cross|guess|stress|press|boss|bus|need|succeed|proceed|exceed|feed|speed|embed|shed|bless|dress))/gi, (m,a,v,s)=>`${a} ${v}`, "Dopo does/did il verbo va alla forma base: «it doesn't work», «we didn't stop»."],
  [/\b(didn'?t|did\s+not)\s+(went|came|saw|made|took|gave|got|had|knew|thought|said|told|bought|built|won|spent|began|became|felt|left|lost|paid|sold|wrote)\b/gi, (m,a,v)=>`${a} ${({went:"go",came:"come",saw:"see",made:"make",took:"take",gave:"give",got:"get",had:"have",knew:"know",thought:"think",said:"say",told:"tell",bought:"buy",built:"build",won:"win",spent:"spend",began:"begin",became:"become",felt:"feel",left:"leave",lost:"lose",paid:"pay",sold:"sell",wrote:"write"})[v.toLowerCase()]}`, "Dopo didn't il verbo va alla forma base: «we didn't go»."],
  [/\b(has|have)\s+(went|came|saw|took|gave|wrote|began|did|ate|spoke|knew|grew|drove|chose|broke)\b/gi, (m,h,v)=>`${h} ${({went:"gone",came:"come",saw:"seen",took:"taken",gave:"given",wrote:"written",began:"begun",did:"done",ate:"eaten",spoke:"spoken",knew:"known",grew:"grown",drove:"driven",chose:"chosen",broke:"broken"})[v.toLowerCase()]}`, "Present perfect = have + participio (gone, taken, given), non il passato."],
  [/\b(less)\s+(people|companies|engineers|projects|workers|clients|robots|errors|mistakes|accidents|problems)\b/gi, (m,l,n)=>`fewer ${n}`, "Con i plurali numerabili: fewer (fewer people), less con i non numerabili (less time)."],
  [/\bmuch\s+(people|companies|engineers|projects|workers|clients|robots|problems|things)\b/gi, (m,n)=>`many ${n}`, "Con i plurali numerabili: many (o a lot of)."],
  [/\ba lot of people is\b/gi, ()=>"a lot of people are", "People è plurale: a lot of people are."],
  [/\bthe\s+same\s+of\b/gi, ()=>"the same as", "Uguale a = the same as."],
  [/\bdifferent\s+(of|than)\b/gi, ()=>"different from", "Diverso da = different from."],
  [/\binterested\s+(to|for|on)\b/gi, ()=>"interested in", "Interessato a = interested in."],
  [/\b(good|bad|better|best|expert|skilled)\s+in\s+(\w+ing)\b/gi, (m,a,v)=>`${a} at ${v}`, "Bravo a fare qualcosa = good at doing."],
  [/\bthink\s+to\s+(?!be\b)(\w+)/gi, (m,v)=>`think about ${v}ing`, "Pensare a = think about/of (+ -ing), non think to."],
  [/\barriv(e|ed|es|ing)\s+to\b/gi, (m,s)=>`arriv${s} at/in`, "Arrivare a = arrive at (luogo preciso) / arrive in (città, paese)."],
  [/\b(enter|entered|entering)\s+in(to)?\s+(the|a|our|this)\b/gi, (m,v,i,d)=>`${v} ${d}`, "Enter non vuole in: «enter the market»."],
  [/\breturn\s+back\b/gi, ()=>"return (o go back)", "Return significa già tornare: niente back."],
  [/\bgo(es|ing)?\s+to\s+home\b/gi, (m,s)=>`go${s||""} home`, "Home senza to: go home."],
  [/\bsay\s+to\s+(me|us|him|her|them)\b/gi, (m,p)=>`tell ${p}`, "Dire a qualcuno = tell someone."],
  [/\baccording\s+to\s+me\b/gi, ()=>"in my opinion / in my view", "«According to me» non si usa: in my opinion, in my view, I'd argue that."],
  [/\bin\s+my\s+opinion,?\s+i\s+think\b/gi, ()=>"in my opinion / I think", "Ridondante: o «in my opinion» o «I think», non entrambi."],
  [/\bin\s+the\s+last\s+years\b/gi, ()=>"in recent years / over the last few years", "Negli ultimi anni = in recent years / over the last few years."],
  [/\bi\s+(?:am|'m)\s+used\s+to\s+(work|do|make|go|travel|manage|lead|speak|deal)\b/gi, (m,v)=>`I'm used to ${v.replace(/e$/,"")}ing`, "Essere abituato a = be used to + -ing."],
  [/\bevery\s+(\w+(?<!s)s)\b(?<!\bevery\s(?:business|process|access|class|address|analysis|basis|crisis|bus))/gi, (m,n)=>`every ${n.replace(/s$/,"")}`, "Every vuole il singolare: every project."],
  [/\b(differents|importants|others\s+\w+s|news\s+\w+s)\b/gi, m=>m.replace(/^(different|important|other|new)s/i,"$1"), "Gli aggettivi non hanno plurale in inglese: different projects, other companies."],
  [/\b(win|won|winning)\s+(money|a salary|more money)\b/gi, (m,v,o)=>`${({win:"earn",won:"earned",winning:"earning"})[v.toLowerCase()]} ${o}`, "Guadagnare = earn (win = vincere)."],
  [/\b(sensible)\b/gi, null, "Attenzione: sensible = ragionevole, assennato. Sensibile = sensitive."],
  [/\b(pretend|pretended)\b/gi, null, "Attenzione: pretend = fingere. Pretendere = expect / demand."],
  [/\b(argument)\b(?=[^.?!]*\b(talk|discuss|about|topic|interesting)\b)/gi, null, "Attenzione: argument = discussione/lite. Argomento = topic, subject."],
  [/\bcontrol\s+(the\s+)?(quality|documents?|data|results?|numbers?)\b/gi, (m,t,o)=>`check ${t||""}${o}`, "Controllare (verificare) = check; control = tenere sotto controllo, comandare."],
  [/\b(realize|realise|realized|realised)\s+(a|the|this|our)\s+(project|bridge|road|tunnel|building|plan|work)\b/gi, (m,v,d,o)=>`${/d$/.test(v)?"carried out":"carry out"} ${d} ${o}`, "Realizzare un progetto = carry out / deliver / build. Realize = rendersi conto."],
  [/\b(possibility)\s+to\b/gi, ()=>"opportunity to / chance to", "Possibilità di fare = opportunity/chance to (possibility of + -ing)."],
  [/\bfor\s+to\s+\w+/gi, m=>m.replace(/^for\s+/i,""), "Per fare = to + verbo (non for to)."],
  [/\bi\s+(?:am|'m)\s+(?:working|living|leading|managing)\s+(?:here\s+|there\s+|in\s+\w+\s+)?(?:for|since)\b/gi, m=>m.replace(/\bi\s+(?:am|'m)\s+(\w+)/i,"I've been $1"), "Azione iniziata nel passato che continua: present perfect continuous (I've been working here since…)."],
  [/\b(the)\s+(robots|engineers|companies|clients|investors|people|drones)\s+are\s+(important|useful|expensive|essential|necessary|dangerous)\b/gi, (m,t,n,...r)=>m.replace(/^the\s+/i,""), "Parlando in generale niente the: «Robots are useful», non «The robots are useful»."],
  [/\b(\w+)\s+\1\b(?<!\b(?:that|had|very|bye|so|no|yeah|bla)\s\w+)/gi, (m,w)=>w, "Parola ripetuta di seguito: indica un'esitazione. Riparti con calma dalla frase."]
);
const CONNECT = ["however","therefore","although","whereas","moreover","furthermore","in addition","on the other hand","for example","for instance","as a result","that's why","instead","while","unless","despite","in fact","in my experience","above all","first of all","in the end","overall","in other words","so that","even though","as long as","which means","consequently","nevertheless","on top of that","to sum up","that said","in short","as well as","rather than","not only","such as","given that","provided that","in terms of","in particular","at the same time","to be honest","the point is","what matters is","as a matter of fact"];
const ADV = new Set(["leverage","scalable","sustainable","predictive","stakeholder","stakeholders","outcome","outcomes","bottleneck","deploy","deployment","asset","assets","revenue","margin","margins","investment","procurement","tender","tenders","reliable","reliability","efficiency","efficient","competitive","advantage","strategy","strategic","framework","priority","prioritise","prioritize","maintenance","monitoring","infrastructure","workforce","benchmark","roadmap","feasible","feasibility","incentive","incentives","regulation","regulatory","compliance","acquisition","integration","retention","valuation","forecast","trade-off","accountable","accountability","robust","seamless","seamlessly","streamline","optimize","optimise","insight","insights","overcome","tackle","drive","driven","shift","adoption","resilient","resilience","budget","capital","productivity","automation","autonomous","significant","significantly","crucial","essential","challenge","challenges","opportunity","opportunities","differentiate","proposition","core","scale","scaling","lifecycle","predictability","mitigate","allocate","sustainability","profitability","profitable","viable","leverage","constraint","constraints","underlying","overall","substantial","considerable","ultimately","arguably","primarily","crucially"]);
const FILLERS = /\b(uh+|um+|erm|ehm+|eh+|mmm+|hmm+)\b/gi;
/* Parole generiche → alternative più precise (lessico C1). */
const WEAK = { "very important":"crucial, essential, critical", "very big":"huge, massive, large-scale", "very good":"excellent, outstanding", "very bad":"poor, terrible", "very difficult":"challenging, tough", "very expensive":"costly, prohibitive", "very fast":"rapid", "very interesting":"fascinating", "very small":"tiny, marginal",
  thing:"aspect, issue, factor, element", things:"aspects, issues, factors", good:"effective, solid, valuable", bad:"poor, harmful, weak", big:"significant, major, substantial", get:"obtain, gain, achieve, secure", got:"obtained, gained, secured", "a lot of":"significant, considerable, a great deal of", "lots of":"plenty of, numerous", problem:"issue, challenge, bottleneck", problems:"issues, challenges", important:"key, critical, vital", nice:"valuable, positive", stuff:"material, equipment, work", make:"create, build, generate, drive", do:"carry out, perform, handle", help:"support, enable", change:"shift, transform", say:"state, point out, argue", think:"believe, would argue, my view is", very:"(togli «very» e usa un aggettivo più forte)", really:"genuinely, truly (o toglilo)", so:"therefore, as a result (all'inizio frase)" };
const WEAK_MAX = { thing:0, things:0, stuff:0, nice:0, "very important":0, "very big":0, "very good":0, "very bad":0, "very difficult":0, "very expensive":0, "very fast":0, "very interesting":0, "very small":0, very:1, really:1, good:1, bad:1, big:1, get:1, got:1, "a lot of":1, "lots of":1, problem:1, problems:1, important:1, make:2, do:2, help:2, change:2, say:1, think:2, so:3 };
/* Pronuncia: parole difficili per chi parla italiano, con l'accento giusto (sillaba in MAIUSCOLO). */
const PRON = { comfortable:"KUMF-ter-bul (3 sillabe)", develop:"di-VEL-up", development:"di-VEL-up-ment", focus:"FOH-kus", industry:"IN-dus-tri (accento sulla prima)", company:"KUM-pa-ni", companies:"KUM-pa-niz", data:"DEI-ta", purpose:"PUR-pus", determine:"di-TUR-min", event:"i-VENT", career:"ka-RIIR", technology:"tek-NOL-o-dji", technical:"TEK-ni-kal", infrastructure:"IN-fra-struk-cer", analysis:"a-NAL-i-sis", analyse:"AN-a-laiz", analyze:"AN-a-laiz", engineer:"en-dji-NIIR", engineering:"en-dji-NIIR-ing", women:"UI-min", image:"IM-idj", manager:"MAN-a-djer", management:"MAN-idj-ment", colleague:"KOL-iig", budget:"BAG-it (la u è una a breve)", available:"a-VEI-la-bul", specific:"spe-SIF-ik", economy:"i-KON-o-mi", economic:"ii-ko-NOM-ik", percent:"per-SENT", strategy:"STRAT-e-dji", strategic:"stra-TII-djik", climate:"KLAI-mit", private:"PRAI-vit", major:"MEI-djor", area:"EE-ria", challenge:"CIAL-indj", results:"ri-ZALTS", result:"ri-ZALT", robot:"ROU-bot", robots:"ROU-bots", robotics:"rou-BOT-iks", maintenance:"MEIN-te-nans (3 sillabe)", vehicle:"VII-i-kul (la h non si sente)", question:"KUES-cion", architecture:"AR-ki-tek-cer", schedule:"SKED-jul / SCED-jul", business:"BIZ-nis (2 sillabe)", interesting:"IN-tres-ting (3 sillabe)", hour:"AU-er (h muta)", honest:"ON-ist (h muta)", law:"LOO", work:"UERK (non come walk)", walk:"UOOK (la l non si sente)", said:"SED", says:"SEZ", busy:"BIZ-i", process:"PROU-ses", produce:"pro-DIUS (verbo)", product:"PROD-akt", project:"PROJ-ekt (nome)", increase:"in-KRIIS (verbo) / IN-kriis (nome)", record:"RE-kord (nome) / ri-KORD (verbo)", effort:"EF-ert", efficient:"i-FISH-ent", sustainable:"sus-TEI-na-bul", investment:"in-VEST-ment", investor:"in-VES-ter", inspection:"in-SPEK-shon", monitoring:"MON-i-te-ring", digital:"DIDJ-i-tal", twin:"TUIN", safety:"SEIF-ti", safe:"SEIF", site:"SAIT", sites:"SAITS", decision:"di-SIZH-on", innovation:"in-o-VEI-shon", competitive:"kom-PET-i-tiv", opportunity:"op-or-TIU-ni-ti", automation:"oo-to-MEI-shon", autonomous:"oo-TON-o-mus", sensor:"SEN-ser", sensors:"SEN-serz", bridge:"BRIDJ", tunnel:"TAN-el", worker:"UER-ker", workers:"UER-kerz", think:"THINK (lingua tra i denti, non «tink»)", three:"THRII (lingua tra i denti)", through:"THRUU", thought:"THOOT", the:"DHE (lingua tra i denti, non «de»)", this:"DHIS", that:"DHAT", they:"DHEI", other:"A-dher", whether:"UE-dher", growth:"GROUTH", worth:"UERTH", truth:"TRUUTH" };
const STRUCT = [
  ["Posizione", /\b(i think|i believe|in my (?:opinion|view|experience)|my view is|i'd say|i would say|personally|i'm convinced|i am convinced|i'd argue|i would argue|from my point of view|for me|i feel)\b/i, "Dichiara la tua posizione all'inizio: «In my view…», «I'd argue that…»."],
  ["Motivo", /\b(because|since|as a result|due to|the reason|that's why|this is why|so that|given that|which means|therefore)\b/i, "Spiega il perché: «because…», «the reason is that…»."],
  ["Esempio", /\b(for example|for instance|such as|like when|in our case|in my company|at eagle|last year|a few years ago|one of our|in practice|take for example|imagine|let\'s say)\b/i, "Porta un esempio concreto: «For example, in our company…»."],
  ["Contrasto", /\b(however|but|although|on the other hand|whereas|while|even though|that said|nevertheless|despite|at the same time)\b/i, "Mostra l'altro lato: «However…», «On the other hand…», «That said…»."],
  ["Conclusione", /\b(so|overall|in the end|to sum up|in short|ultimately|that's why|this is why|the bottom line|in conclusion|all in all)\b[^.?!]*[.?!]?\s*$/i, "Chiudi con una sintesi: «So, overall…», «Ultimately…»."]
];
const SUBORD = /\b(which|who|whom|whose|that|because|although|though|unless|whereas|while|if|when|whenever|once|until|since|so that|even though|as long as|provided|whether)\b/gi;
const PERFECT = /\b(have|has|had|'ve|'s|'d)\s+(?:(?:already|just|never|ever|recently|always|also|not|finally)\s+)?(been|\w+ed|done|made|seen|built|taken|given|gone|grown|known|shown|become|chosen|won|met|spent|led|brought|bought|kept|left|found|lost|paid|sold|told|thought|understood|written)\b/gi;
const PASSIVE = /\b(is|are|was|were|be|been|being|get|gets|got)\s+(\w+ed|built|done|made|seen|taken|given|known|shown|chosen|paid|sold|told|written|held|kept|led|run|set)\b/gi;
const COND = /\b(would|could|might|should|if)\b|'d\s+(?:say|argue|like|prefer|expect|suggest|need|be|have)\b/gi;
const PHRASAL = /\b(take|took|taken|set|carry|carried|come|came|bring|brought|figure|point|turn|turned|find|found|look|looked|put|run|ran|break|broke|cut|work|worked|move|moved|scale|scaled|roll|rolled|step|stepped|give|gave|keep|kept|end|ended|pay|paid|sort|build|built)\s+(up|out|off|over|on|down|back|in|away|through|forward|ahead)\b/gi;
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
function sTokens(t){ return (t.toLowerCase().replace(/[’]/g,"'").match(/[a-z][a-z'-]*/g)||[]); }
const STOP = new Set("the a an and or but of to in on at for with by from as is are was were be been being it its this that these those i you he she we they me him her us them my your his our their what which who how why when where do does did have has had will would can could should might may must not no so if than then there here just also very really more most some any all each about into over after before up out".split(" "));
function grammarIssues(text){
  const out=[]; for(const [re, fix, why] of GERR){ re.lastIndex=0; let m;
    while((m=re.exec(text))){ const s=m[0]; if(!s){ re.lastIndex++; continue; } out.push({ a:m.index, z:m.index+s.length, s, fix: typeof fix==="function" ? fix(...m) : fix, why, warn: !fix }); if(!re.global) break; } }
  return out.sort((p,q)=>p.a-q.a).filter((e,i,a)=>!i || e.a>=a[i-1].z);
}
/* Allineamento parola per parola fra ciò che Safari ha capito e il testo corretto da te: le parole cambiate sono quelle pronunciate in modo poco chiaro. */
function misheard(raw, fixed){
  const a=sTokens(raw), b=sTokens(fixed); if(!a.length || !b.length) return { words:[], n:a.length };
  const n=a.length, m=b.length, L=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n-1;i>=0;i--) for(let j=m-1;j>=0;j--) L[i][j] = a[i]===b[j] ? L[i+1][j+1]+1 : Math.max(L[i+1][j], L[i][j+1]);
  const words=[]; let i=0,j=0, ga=[], gb=[];
  const flush=()=>{ if(gb.length) words.push({ heard:ga.join(" "), said:gb.join(" ") }); ga=[]; gb=[]; };
  while(i<n && j<m){ if(a[i]===b[j]){ flush(); i++; j++; } else if(L[i+1][j]>=L[i][j+1]){ ga.push(a[i++]); } else { gb.push(b[j++]); } }
  while(i<n) ga.push(a[i++]); while(j<m) gb.push(b[j++]); flush();
  return { words: words.filter(w=>w.said && w.said.length>1), n:m };
}
function mattr(toks, w=25){ if(toks.length<=w) return toks.length ? new Set(toks).size/toks.length : 0; let s=0,c=0; for(let i=0;i+w<=toks.length;i++){ s+=new Set(toks.slice(i,i+w)).size/w; c++; } return s/c; }
function speakEval(text, meta, q){
  const toks=sTokens(text), n=toks.length, low=" "+text.toLowerCase().replace(/[’]/g,"'").replace(/[^a-z0-9' ]+/g," ").replace(/\s+/g," ")+" ";
  const count=re=>{ re.lastIndex=0; return (text.match(re)||[]).length; };
  const target = q.follow ? 35 : 55;
  /* 1. Grammatica: errori ogni 100 parole */
  const issues=grammarIssues(text), errs=issues.filter(x=>!x.warn), warns=issues.filter(x=>x.warn);
  const epc = n ? errs.length/n*100 : 0;
  const gram = n<6 ? null : clamp(100 - epc*9 - warns.length*3);
  /* 2. Lessico: varietà (MATTR), parole ricercate fuori dalle 2500 più comuni, parole generiche abusate */
  const content=toks.filter(w=>!STOP.has(w) && w.length>2), rare=[...new Set(content.filter(w=>!w.includes("'") && typeof COMMON_EN!=="undefined" && !COMMON_EN.has(w) && !COMMON_EN.has(w.replace(/(ies)$/,"y").replace(/(es|s|ed|ing|ly)$/,""))))];
  const adv=[...new Set(toks.filter(w=>ADV.has(w)))], conn=CONNECT.filter(c=>low.includes(" "+c+" "));
  const weak=[]; for(const [w,alt] of Object.entries(WEAK)){ const c=(low.match(new RegExp(" "+w.replace(/ /g," ")+" ","g"))||[]).length; if(c>(WEAK_MAX[w]??1)) weak.push({ w, c, alt }); }
  const mt=mattr(toks), rarePct = content.length ? rare.length/content.length*100 : 0;
  const lex = n<6 ? null : clamp(Math.min(1,(mt-0.55)/0.30)*40 + Math.min(1, rarePct/22)*35 + Math.min(adv.length,4)*4 + 9 - weak.reduce((s,x)=>s+Math.min(3,x.c-(WEAK_MAX[x.w]??1))*3,0));
  /* 3. Complessità: subordinate, tempi perfetti, passivi, condizionali, phrasal verbs, lunghezza delle idee */
  const sub=count(SUBORD), perf=count(PERFECT), pas=count(PASSIVE), cond=count(COND), phr=count(PHRASAL);
  const sents=text.split(/[.?!]+/).map(s=>sTokens(s).length).filter(x=>x>0), msl = sents.length>1 ? n/sents.length : null;
  const per100=x=> n ? x/n*100 : 0;
  const cx = n<6 ? null : clamp(Math.min(1, per100(sub)/6)*40 + (perf?12:0) + (pas?10:0) + (cond?10:0) + (phr?8:0) + Math.min(1,n/target)*20);
  /* 4. Struttura e coerenza: posizione, motivo, esempio, contrasto, conclusione */
  const tail=text.slice(Math.floor(text.length*0.6));
  const st=STRUCT.map(([name,re,tip])=>({ name, ok: name==="Conclusione" ? n>=25 && /\b(so|overall|in the end|to sum up|in short|ultimately|that's why|this is why|the bottom line|in conclusion|all in all|for this reason)\b/i.test(tail) : re.test(text), tip }));
  const stOk=st.filter(x=>x.ok).length, struct = n<6 ? null : clamp(stOk*16 + Math.min(conn.length,4)*5);
  /* 5. Pertinenza: concetti attesi + parole della domanda + lunghezza */
  const keys=q.keys||[], hit=keys.filter(k=>low.includes(k)), qWords=[...new Set(sTokens(q.qtext||"").filter(w=>!STOP.has(w)&&w.length>3))], qHit=qWords.filter(w=>low.includes(" "+w.slice(0,Math.max(4,w.length-2))));
  const rel = n<3 ? 0 : clamp(Math.min(1, hit.length/3)*55 + Math.min(1, qHit.length/2)*15 + Math.min(1, n/target)*30);
  /* 6. Fluidità: velocità, pause, lunghezza dei tratti senza pause, esitazioni */
  let flu=null, wpm=null, pauses=null, longest=0, mlr=null, rep=issues.filter(x=>/ripetuta/.test(x.why)).length, fillers=count(FILLERS);
  if(meta && meta.voice && meta.t1>meta.t0 && n>=4){ const min=(meta.t1-meta.t0)/60000; wpm=Math.round(n/Math.max(min,0.05)); pauses=meta.pauses||0; longest=Math.round((meta.longest||0)/100)/10; mlr=Math.round(n/(pauses+1));
    const sp = wpm>=120&&wpm<=165 ? 100 : wpm<120 ? 100-(120-wpm)*1.2 : 100-(wpm-165)*0.8;
    const ppc = per100(pauses);
    flu=clamp(sp*0.55 + Math.min(1, mlr/14)*30 + 15 - ppc*2.5 - Math.max(0,longest-3)*3 - fillers*4 - rep*4); }
  /* 7. Pronuncia: parole che il riconoscimento ha capito male (corrette da te) + sicurezza del riconoscimento */
  let pron=null, mis=meta&&meta.raw ? misheard(meta.raw, text) : { words:[], n };
  const risky=[...new Set(toks.filter(w=>PRON[w]))].slice(0,8);
  if(meta && meta.voice && n>=4){ const misN=mis.words.reduce((s,w)=>s+Math.max(1,sTokens(w.said).length),0), misPct=misN/n*100;
    const confPart = meta.conf>0 ? meta.conf*100 : null;
    const base = clamp(100 - misPct*5);
    pron = confPart!=null ? clamp(base*0.7 + confPart*0.3) : base; }
  const W={flu:1.2, pron:1.0, gram:1.3, lex:1.0, cx:0.9, struct:0.8, rel:0.8}, vals={flu,pron,gram,lex,cx,struct,rel};
  let sw=0, sv=0; for(const k in W) if(vals[k]!=null){ sw+=W[k]; sv+=vals[k]*W[k]; }
  const all = sw ? Math.round(sv/sw) : 0;
  const level = all>=88?"C1+":all>=80?"C1":all>=70?"B2+":all>=60?"B2":all>=48?"B1+":"B1";
  /* Cosa migliorare: prima i KPI più bassi, ognuno con un'azione concreta */
  const tips=[];
  const T={
    flu: ()=> flu==null ? "Rispondi a voce per misurare fluidità e pronuncia: con la tastiera non posso sentire ritmo e pause." :
      wpm<120 ? `Ritmo ${wpm} parole/min (obiettivo 120-160). Parla a blocchi di 5-7 parole senza tradurre dall'italiano; usa frasi-ponte come «the point is», «what I mean is».` :
      wpm>175 ? `Ritmo ${wpm} parole/min: troppo veloce, rischi di mangiare le parole. Rallenta e fai pause brevi alle virgole.` :
      pauses>2 ? `${pauses} pause oltre 2 secondi (la più lunga ${longest}s), in media ${mlr} parole tra una pausa e l'altra (obiettivo 12+). Riempi l'attesa con «let me think», «well», «the thing is».` :
      fillers||rep ? `${fillers} «ehm» e ${rep} ripetizioni: prima di parlare decidi la prima frase, poi lascia scorrere.` : "Fluidità buona: mantieni questo ritmo anche nelle frasi lunghe.",
    pron: ()=> pron==null ? null : mis.words.length ? `Safari ha frainteso ${mis.words.length} ${mis.words.length>1?"punti":"punto"}: ${mis.words.slice(0,4).map(w=>`«${w.said}» (capito «${w.heard||"niente"}»)`).join(", ")}. Le parole sono state aggiunte a 🔤 Words per lo shadowing.` : "Nessuna parola fraintesa dal riconoscimento: pronuncia chiara. Per verificarlo davvero correggi sempre il testo con ciò che hai detto.",
    gram: ()=> gram==null ? null : errs.length ? `${errs.length} ${errs.length>1?"errori":"errore"} su ${n} parole (${epc.toFixed(1)} ogni 100; per il C1 servono meno di 2). Rileggi le correzioni qui sopra e ripeti ad alta voce la frase corretta.` : "Nessun errore tra quelli che controllo: bene. Il riconoscimento però tende a «correggere» la grammatica, quindi conferma con Claude.",
    lex: ()=> lex==null ? null : weak.length ? `Parole generiche: ${weak.slice(0,3).map(x=>`«${x.w}» ×${x.c} → ${x.alt}`).join("; ")}.` : rarePct<12 ? `Lessico semplice: solo ${Math.round(rarePct)}% di parole meno comuni (obiettivo 20%+). Usa termini precisi del tuo lavoro: asset, bottleneck, roll out, cost-effective.` : "Lessico vario e preciso.",
    cx: ()=> cx==null ? null : sub<2 ? "Frasi troppo semplici: collega le idee con which, although, unless, so that." : !perf&&!cond ? "Aggiungi tempi più ricchi: present perfect (we've seen…), condizionale (it would allow…), passivo (it was built…)." : !phr ? "Usa qualche phrasal verb naturale: roll out, carry out, scale up, figure out." : "Buona varietà di strutture.",
    struct: ()=> struct==null ? null : stOk<4 ? `Struttura: manca ${st.filter(x=>!x.ok).map(x=>x.name.toLowerCase()).join(", ")}. ${st.find(x=>!x.ok).tip}` : "Risposta ben costruita: posizione, motivi, esempio e sintesi.",
    rel: ()=> n<target*0.6 ? `Risposta corta (${n} parole): per questo tipo di domanda punta a ${target}+ parole.` : hit.length<2 ? `Poco centrata sulla domanda: concetti attesi qui sono ${keys.slice(0,5).join(", ")}…` : "Risposta pertinente alla domanda."
  };
  for(const k of Object.keys(W).sort((a,b)=>(vals[a]??-1)-(vals[b]??-1))){ if(vals[k]!=null && vals[k]>=85) continue; const s=T[k](); if(s) tips.push({ k, s, v:vals[k] }); }
  if(!tips.length) tips.push({ k:"all", s:"Risposta da C1 su tutti i KPI. Prossimo passo: stessa qualità con risposte più lunghe e ritmo più alto.", v:null });
  return { n, wpm, pauses, longest, mlr, fillers, rep, flu, pron, gram, lex, cx, struct, rel, all, level, issues, errs, warns, conn, adv, hit, keys, rare, rarePct:Math.round(rarePct), mt:Math.round(mt*100), weak, sub, perf, pas, cond, phr, msl, st, mis:mis.words, risky, tips, target };
}

/* Riconoscimento della risposta (Safari): trascrizione continua, pause misurate dai tempi in cui il testo cresce. */
let ANS=null;
function answerStart(){
  if(!SR){ answerFallback("Questo browser non ha il riconoscimento vocale."); return; }
  stopAll();
  const r=new SR(); r.lang="en-US"; r.continuous=true; r.interimResults=true; r.maxAlternatives=1;
  ANS={ r, finals:[], interim:"", conf:[], t0:0, t1:0, last:0, pauses:0, longest:0, on:true, started:Date.now() };
  r.onresult=e=>{ const now=Date.now(); let inter="";
    for(let i=e.resultIndex;i<e.results.length;i++){ const x=e.results[i]; if(x.isFinal){ ANS.finals.push(x[0].transcript.trim()); if(x[0].confidence>0) ANS.conf.push(x[0].confidence); } else inter+=x[0].transcript; }
    ANS.interim=inter; if(!ANS.t0) ANS.t0=now; else { const g=now-ANS.last; if(g>2000) ANS.pauses++; if(g>ANS.longest) ANS.longest=g; } ANS.last=now; ANS.t1=now; answerShow(); };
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
function answerStopped(){ if(!C || C.phase!=="ask") return; const t=answerText(); if(ANS) ANS.raw=t; const ta=$("#ans-text"); if(ta && t) ta.value=t;
  const b=$("#ans-rec"); if(b){ b.textContent="🎙 Rispondi a voce"; b.dataset.act="ansrec"; b.classList.remove("on"); }
  const st=$("#ans-state"); if(st) st.textContent = t ? "Ora correggi il testo con ESATTAMENTE ciò che hai detto (anche i tuoi errori): le parole che Safari ha capito male misurano la pronuncia. Poi premi «Valuta»." : "Non ho sentito parole: riprova, oppure usa il microfono della tastiera.";
}
function answerFallback(msg){ if(ANS){ ANS.on=false; clearInterval(ANS.timer); } const st=$("#ans-state"); if(st) st.innerHTML=`<b>${esc(msg)}</b> Tocca il riquadro qui sotto e usa il 🎤 della tastiera dell'iPhone per dettare la risposta, poi premi «Valuta».`;
  const b=$("#ans-rec"); if(b){ b.textContent="🎙 Rispondi a voce"; b.dataset.act="ansrec"; b.classList.remove("on"); } const ta=$("#ans-text"); if(ta) ta.focus(); }

/* ----- Sessione ----- */
let C=null;
const SPEAK_KPI=[["Fluidità","flu"],["Pronuncia","pron"],["Grammatica","gram"],["Lessico","lex"],["Complessità","cx"],["Struttura","struct"],["Pertinenza","rel"]];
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
    <p class="small muted" style="margin:.5em 0 0">Voto medio delle risposte per giorno · ${hist.length} risposte in tutto.</p>
    <table class="kpit small"><tr><th></th><th>prima</th><th>ultima</th><th></th></tr>${SPEAK_KPI.map(([l,k])=>{ const dv=dk.map(d=>{ const a=hist.filter(h=>new Date(h.at).toISOString().slice(0,10)===d && h.s[k]!=null).map(h=>h.s[k]); return a.length?avg(a):null; }).filter(x=>x!=null); if(!dv.length) return `<tr><td>${l}</td><td>–</td><td>–</td><td></td></tr>`; const f=dv[0], z=dv[dv.length-1], dlt=z-f; return `<tr><td>${l}</td><td>${f}</td><td><b>${z}</b></td><td class="${dlt>0?"up":dlt<0?"down":""}">${dv.length>1?(dlt>0?"▲ +"+dlt:dlt<0?"▼ "+dlt:"="):""}</td></tr>`; }).join("")}</table></div>`:""}`;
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
  const r=C.cur, e=r.e;
  const KP=[["flu","Fluidità",e.wpm!=null?`${e.wpm} parole/min · ${e.pauses} pause >2s · pausa più lunga ${e.longest}s · ${e.mlr} parole per tratto${e.fillers?` · ${e.fillers} «ehm»`:""}`:"rispondi a voce per misurarla"],
    ["pron","Pronuncia",e.pron!=null?`${e.mis.length} punti fraintesi dal riconoscimento su ${e.n} parole`:"rispondi a voce per misurarla"],
    ["gram","Grammatica",`${e.errs.length} errori · ${e.warns.length} false friends/attenzioni · ${e.n?(e.errs.length/e.n*100).toFixed(1):0} errori ogni 100 parole`],
    ["lex","Lessico",`varietà ${e.mt}% · ${e.rarePct}% parole non comuni · ${e.adv.length} termini business · ${e.weak.length} parole generiche`],
    ["cx","Complessità",`${e.sub} subordinate · ${e.perf} perfect · ${e.pas} passivi · ${e.cond} condizionali · ${e.phr} phrasal verbs`],
    ["struct","Struttura",`${e.st.filter(x=>x.ok).length}/5 elementi · ${e.conn.length} connettivi`],
    ["rel","Pertinenza",`${e.hit.length} concetti chiave · ${e.n} parole (obiettivo ${e.target}+)`]];
  const col=v=>v==null?"":v>=80?"ok":v<55?"low":"";
  let txt=r.text, html="", pos=0; for(const x of e.issues){ html+=esc(txt.slice(pos,x.a))+`<mark class="${x.warn?"gwarn":"gerr"}">${esc(txt.slice(x.a,x.z))}</mark>`; pos=x.z; } html+=esc(txt.slice(pos));
  const next = C.turn<2 ? `💬 Approfondimento ${C.turn+1}` : "🎧 Risposta modello";
  const wbtn=w=>`<button class="mini" data-act="spword" data-w="${esc(w)}">🔊 ${esc(w)}</button>`;
  $("#app").innerHTML=`${speakHead()}<div class="card gcard">
    <div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">Voto ${e.all}</h2><span class="tag" style="margin:0">livello stimato ${e.level}</span></div>
    <div class="spbars">${KP.map(([k,l,d])=>{ const v=e[k]; return `<div class="spbar ${col(v)}"><div class="row" style="justify-content:space-between"><b>${l}</b><b>${v==null?"–":v}</b></div><div class="bar"><i style="width:${v||0}%"></i></div><div class="small muted">${d}</div></div>`; }).join("")}</div>
    <h3>Cosa migliorare, in ordine di priorità</h3><ol class="tips small">${e.tips.map(x=>`<li><b>${(KP.find(k=>k[0]===x.k)||[0,"Complessivo"])[1]}${x.v!=null?` (${x.v})`:""}:</b> ${esc(x.s)}</li>`).join("")}</ol>
    <h3>La tua risposta</h3><div class="ftx">${html||"<i>vuota</i>"}</div>
    ${e.errs.length?`<h3>✏️ Grammatica</h3><ul class="tips small">${e.errs.map(x=>`<li><s>${esc(x.s)}</s> → <b>${esc(x.fix)}</b><br><span class="muted">${esc(x.why)}</span></li>`).join("")}</ul>`:""}
    ${e.warns.length?`<h3>⚠️ Attenzione al significato</h3><ul class="tips small">${e.warns.map(x=>`<li><b>${esc(x.s)}</b> — ${esc(x.why)}</li>`).join("")}</ul>`:""}
    ${e.pron!=null||e.risky.length?`<h3>🗣 Pronuncia</h3>
      ${e.mis.length?`<p class="small">Parole che Safari non ha capito come le hai dette: ascoltale e ripetile.</p><ul class="tips small">${e.mis.map(w=>`<li>hai detto <b>${esc(w.said)}</b>, ha capito <s>${esc(w.heard||"—")}</s> ${sTokens(w.said).slice(0,2).map(wbtn).join(" ")}${PRON[sTokens(w.said)[0]]?` <span class="muted">${esc(PRON[sTokens(w.said)[0]])}</span>`:""}</li>`).join("")}</ul>`:e.pron!=null?`<p class="small">Nessuna parola fraintesa.</p>`:""}
      ${e.risky.length?`<p class="small">Parole difficili per chi parla italiano che hai usato: controlla l'accento (sillaba in maiuscolo).</p><ul class="tips small">${e.risky.map(w=>`<li>${wbtn(w)} <b>${esc(PRON[w])}</b></li>`).join("")}</ul>`:""}`:""}
    ${e.weak.length||e.rare.length?`<h3>📚 Lessico</h3>
      ${e.weak.length?`<ul class="tips small">${e.weak.map(x=>`<li><b>${esc(x.w)}</b> ×${x.c} → prova <i>${esc(x.alt)}</i></li>`).join("")}</ul>`:""}
      ${e.rare.length?`<p class="small">Parole ricercate che hai usato: ${e.rare.slice(0,12).map(w=>`<span class="tag" style="margin:2px">${esc(w)}</span>`).join("")}</p>`:""}
      <p class="small muted">Connettivi usati: ${e.conn.length?esc(e.conn.join(", ")):"nessuno"}.</p>`:""}
    <h3>🧱 Struttura</h3><div class="row small">${e.st.map(x=>`<span class="tag" style="margin:2px;${x.ok?"":"opacity:.55;text-decoration:line-through"}">${x.ok?"✓":"✗"} ${x.name}</span>`).join("")}</div>
    <p class="small muted">Valutazione sul telefono, basata su regole: ${GERR.length} controlli di grammatica sugli errori tipici degli italiani, ritmo e pause misurati mentre parli, parole che Safari ha frainteso (dopo la tua correzione), lessico confrontato con le 2500 parole inglesi più comuni. Non coglie tutte le sfumature: per il giudizio da insegnante premi qui sotto.</p>
    <div class="row"><a class="btn" href="${esc(speakClaudeLink(r))}" target="_blank" rel="noopener">🤖 Chiedi a Claude la valutazione completa</a></div>
    <div class="row" style="margin-top:10px"><button class="pri" data-act="spnext">${C.end>Date.now()?next:"🏁 Riepilogo"}</button><button class="mini" data-act="spretry">↺ Rispondi di nuovo</button></div></div>`;
}
function speakClaudeLink(r){
  const e=r.e, f=v=>v==null?"n.d.":v;
  const p=`Sei un esaminatore di inglese severo e preciso (stile IELTS Speaking / Cambridge C1). Io sono italiano, livello attuale B1-B2, obiettivo C1; sono CEO di una società di ingegneria, robotica e digital twin.
Domanda: "${r.q}"
La mia risposta parlata (trascritta dal riconoscimento vocale di Safari e corretta da me; ${r.voice?"risposta a voce":"risposta dettata o scritta"}): "${r.text}"
Misure raccolte dall'app: ${e.n} parole${e.wpm!=null?`, ${e.wpm} parole/min, ${e.pauses} pause oltre 2 s (la più lunga ${e.longest} s), ${e.mlr} parole in media tra due pause`:""}${e.mis.length?`, parole fraintese dal riconoscimento (indizio di pronuncia poco chiara): ${e.mis.map(w=>`"${w.said}" capito come "${w.heard}"`).join("; ")}`:""}. Punteggi dell'app (0-100): fluidità ${f(e.flu)}, pronuncia ${f(e.pron)}, grammatica ${f(e.gram)}, lessico ${f(e.lex)}, complessità ${f(e.cx)}, struttura ${f(e.struct)}, pertinenza ${f(e.rel)}.
Valutami in italiano, senza indulgenza:
1) Livello CEFR stimato e voto 0-9 per: Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation (deducila dalle parole fraintese e dalla struttura delle frasi, dicendo che è una stima).
2) TUTTI gli errori di grammatica, uno per uno: frase sbagliata → frase corretta → regola in breve.
3) Lessico: parole generiche o calchi dall'italiano da sostituire, con 2 alternative più precise ciascuna; collocazioni più naturali.
4) Semantica e coerenza: ho risposto davvero alla domanda? Il ragionamento è chiaro e ben collegato? Cosa manca?
5) Pronuncia: per le parole fraintese e quelle a rischio per un italiano, indica l'accento e il suono corretto.
6) La mia risposta riscritta a livello C1 (massimo 90 parole), mantenendo le mie idee.
7) Le 3 cose più importanti su cui lavorare.
Poi fammi una domanda di approfondimento in inglese e aspetta la mia risposta, valutando ogni risposta allo stesso modo.`;
  return SPEAK_URL_CLAUDE+encodeURIComponent(p);
}
function speakSummary(){
  clearInterval(C.tick);
  const rs=C.res, avg=k=>{ const a=rs.map(r=>r.e[k]).filter(x=>x!=null); return a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):null; };
  const all=avg("all"), lv= all==null?"–":all>=88?"C1+":all>=80?"C1":all>=70?"B2+":all>=60?"B2":all>=48?"B1+":"B1";
  const misW=[...new Set(rs.flatMap(r=>r.e.mis.map(w=>w.said)))], weakW={}; rs.forEach(r=>r.e.weak.forEach(x=>{ weakW[x.w]=(weakW[x.w]||0)+x.c; }));
  const errs={}; rs.forEach(r=>r.e.errs.forEach(x=>{ errs[x.why]=(errs[x.why]||0)+1; }));
  const mins=Math.round((Date.now()-C.started)/60000);
  $("#app").innerHTML=`<div class="card daily"><h1>Conversazione finita</h1>
    <p><b>${rs.length}</b> risposte in ${mins} minuti · voto medio <b>${all??"–"}</b> · livello stimato <b>${lv}</b></p>
    <div class="spbars">${SPEAK_KPI.map(([l,k])=>{ const v=avg(k); return `<div class="spbar"><div class="row" style="justify-content:space-between"><b>${l}</b><b>${v??"–"}</b></div><div class="bar"><i style="width:${v||0}%"></i></div></div>`; }).join("")}</div>
    ${Object.keys(errs).length?`<h3>Errori che ritornano</h3><ul class="tips small">${Object.entries(errs).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,c])=>`<li>${esc(w)} <b>×${c}</b></li>`).join("")}</ul>`:""}
    ${misW.length?`<h3>Parole da pronunciare meglio</h3><p class="small">${misW.map(w=>`<button class="mini" data-act="spword" data-w="${esc(w)}">🔊 ${esc(w)}</button>`).join(" ")}</p><p class="small muted">Sono già in 🔤 Words per lo shadowing.</p>`:""}
    ${Object.keys(weakW).length?`<h3>Parole generiche che usi spesso</h3><ul class="tips small">${Object.entries(weakW).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,c])=>`<li><b>${esc(w)}</b> ×${c} → ${esc(WEAK[w])}</li>`).join("")}</ul>`:""}
    <div class="row"><a class="btn pri" href="#" data-act="go" data-to="speak">🎤 Speak</a><a class="btn" href="#" data-act="go" data-to="home">Oggi</a></div></div>`;
  C=null;
}
function speakRecord(e, text, q, turnQ, voice){
  const r={ q:turnQ.en, text, e, voice }; C.cur=r; C.res.push(r);
  (S.conv||(S.conv=[])).push({ at:Date.now(), q:q.id, t:C.turn, n:e.n, wpm:e.wpm, s:{ all:e.all, flu:e.flu, pron:e.pron, gram:e.gram, lex:e.lex, cx:e.cx, struct:e.struct, rel:e.rel } });
  for(const w of e.mis){ for(const x of sTokens(w.said)) if(x.length>2 && !STOP.has(x) && !(typeof tooEasy==="function" && tooEasy(x))){ const m=(S.wmiss||(S.wmiss={}))[x]||(S.wmiss[x]={ n:0 }); m.n++; m.at=Date.now(); m.src="speak"; } }
  if(S.conv.length>400) S.conv.splice(0, S.conv.length-400);
  markActivity(); save();
}
const SPEAK_ACTS = {
  spword:b=>{ const w=b.dataset.w; stopAll(); say("w:"+w, w, 0.85, true); },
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
    const meta = voice ? { voice:true, t0:ANS.started+600, t1:ANS.t1, pauses:ANS.pauses, longest:ANS.longest, raw:ANS.raw||answerText(), conf: ANS.conf.length ? ANS.conf.reduce((a,b)=>a+b,0)/ANS.conf.length : 0 } : null;
    const keysQ = { keys:q.keys, qtext:tq.en, follow:C.turn>0 };
    const e=speakEval(text, meta, keysQ); ANS=null; speakRecord(e, text, q, tq, voice); C.phase="eval"; renderC(); window.scrollTo(0,0); },
  spskip:()=>{ ANS=null; if(C.turn<2){ C.turn++; } else { C.phase="model"; C.mi=0; } C.phase = C.phase==="model" ? "model" : "ask"; renderC(); },
  spretry:()=>{ C.phase="ask"; ANS=null; renderC(); },
  spnext:()=>{ if(C.end<=Date.now()){ C.phase="summary"; renderC(); return; } if(C.turn<2){ C.turn++; C.phase="ask"; } else { C.phase="model"; C.mi=0; } renderC(); window.scrollTo(0,0); },
  spmnext:()=>{ C.mi++; renderC(); },
  spmprev:()=>{ C.mi=Math.max(0,C.mi-1); renderC(); },
  spnextq:()=>{ if(C.end<=Date.now()){ C.phase="summary"; renderC(); return; } C.qi++; C.turn=0; C.phase="ask"; C.showQ=false; if(C.qi>=C.queue.length){ C.queue=speakQueue(S.speakAreas); C.qi=0; } renderC(); window.scrollTo(0,0); },
  spend:()=>{ if(ANS && ANS.on) answerStop(); C.phase="summary"; renderC(); }
};
