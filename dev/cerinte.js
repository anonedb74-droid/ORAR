/* ==================================================================
   CERINȚE ȘI RECALCULARE (3.20.0)
   – cerințele se scriu în cuvinte; un interpretor fără AI (reguli) le
     transformă în restricții, iar utilizatorul confirmă „Am înțeles: …”;
   – recalcularea: același model ca dev/ilp.py, rezolvat cu HiGHS
     (WebAssembly) într-un Web Worker, fără internet;
   – orele de la Ghilea (state.externe) intră în calcul și în verificări.
   ================================================================== */
const CER_ZILE_N = {luni:"Luni", lunea:"Luni", marti:"Marți", martea:"Marți", miercuri:"Miercuri", miercurea:"Miercuri", joi:"Joi", joia:"Joi", vineri:"Vineri", vinerea:"Vineri"};
const CER_ORDIN = {prima:1, intai:1, doua:2, doi:2, treia:3, trei:3, patra:4, patru:4, cincea:5, cinci:5, sasea:6, sase:6, saptea:7, sapte:7};
const CER_NUMERE = {un:1, unu:1, una:1, o:1, doi:2, doua:2, trei:3, patru:4, cinci:5, sase:6};
const cerNorm = t => (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[„”"“]/g, " ");
const pad2 = n => String(n).padStart(2, "0");
/* disciplina „canonică”: aceeași materie scrisă diferit (ED. FIZICĂ / EDUCATIE FIZICA) */
function cheieDisc(d){
  const n = normDisc(d);
  if(/^(ED|EDUC|EDUCATIE)FIZIC/.test(n) || n === "EF" || n === "SPORT") return "EF";
  if(/ROMAN/.test(n) && n.length < 14) return "ROMANA";
  if(/ENGLEZ/.test(n)) return "ENGLEZA";
  if(/FRANCEZ/.test(n)) return "FRANCEZA";
  if(/^MATEMATIC|^MATE$/.test(n)) return "MATEMATICA";
  if(/^FIZIC/.test(n)) return "FIZICA";
  if(/^CO$|^C\.?O\.?$|CONSILIER|DIRIG/.test(n)) return "CO";
  if(/^TIC$|INFORMATIC/.test(n)) return "TIC";
  if(/^LOGIC/.test(n)) return "LOGICA";
  if(/^MUZIC/.test(n)) return "MUZICA";
  return n;
}
const CER_ALIAS_DISC = [
  [/\b(mate|matematica|matematicii)\b/, "MATEMATICA"], [/\b(romana|romanei|lb romana|limba romana)\b/, "ROMANA"],
  [/\b(engleza|englezei)\b/, "ENGLEZA"], [/\b(franceza|francezei)\b/, "FRANCEZA"],
  [/\b(educatie fizica|educatia fizica|educatiei fizice|ed\.? fizica|sport|ef)\b/, "EF"],
  [/(?<!educatie |educatia |ed\.? |ed )\bfizica\b/, "FIZICA"], [/\bchimie\b/, "CHIMIE"], [/\bbiologie\b/, "BIOLOGIE"], [/\bistorie\b/, "ISTORIE"],
  [/\bgeografie\b/, "GEOGRAFIE"], [/\breligie\b/, "RELIGIE"], [/\b(tic|informatica)\b/, "TIC"], [/\bpsihologie\b/, "PSIHOLOGIE"],
  [/\blogica\b/, "LOGICA"], [/\b(consiliere|dirigentie|dirigintie)\b/, "CO"], [/\beconomie\b/, "ECONOMIE"], [/\bmuzica\b/, "MUZICA"]
];
/* disciplinele din orar, pe clasă (nume exact, cum apar în celule) */
function cerDiscClasa(c){
  const S = new Set();
  for(const z of ZILE) for(const x of Object.values(state.orar[c]?.[z] || {})) if(x.disc && !x.rem) S.add(x.disc);
  return [...S].sort(ro);
}
function cerToateDisc(){ const S = new Map(); for(const cl of state.clase) for(const d of cerDiscClasa(cl.id)) if(!S.has(cheieDisc(d))) S.set(cheieDisc(d), d); return [...S.values()].sort(ro); }
const cerProfi = () => [...state.profesori].sort(ro);

/* ---------- tipurile de cerințe ---------- */
const listaOre = o => o.length === 1 ? "ora " + o[0] : "orele " + (o.length > 2 && o.every((h, i) => i === 0 || h === o[i-1] + 1) ? o[0] + "–" + o[o.length-1] : o.join(", "));
const listaZile = z => !z || !z.length || z.length === 5 ? "în toate zilele" : z.map(x => x.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " și $1");
const CER_TIPURI = {
  prof_liber:   {t:"Profesorul nu are ore (în zilele / la orele alese)", f:["prof","zile","oreOpt"],
                 d:p => `${p.prof} nu are ore ${listaZile(p.zile)}${p.ore?.length ? " la " + listaOre(p.ore) : " (toată ziua)"}.`},
  prof_doar:    {t:"Profesorul are ore doar la anumite ore", f:["prof","zile","ore"],
                 d:p => `${p.prof} poate avea ore ${listaZile(p.zile)} doar la ${listaOre(p.ore)}.`},
  prof_incepe:  {t:"Profesorul începe ziua de la prima oră", f:["prof","zile"],
                 d:p => `${p.prof} începe ${listaZile(p.zile)} de la ora 1 (în zilele în care are ore).`},
  prof_o_locatie:{t:"Profesorul stă într-o singură locație pe zi (de ex. nu are mașină)", f:["prof"],
                 d:p => `${p.prof} stă într-o singură locație pe zi, cât se poate (cu prioritate mare).`},
  prof_fara_locatie:{t:"Profesorul nu merge într-o locație", f:["prof","zile","loc"],
                 d:p => `${p.prof} nu are ore la ${p.loc} ${listaZile(p.zile)}.`},
  prof_fixa:    {t:"Orele profesorului rămân unde sunt", f:["prof","zile"],
                 d:p => `Orele lui ${p.prof} rămân pe loc ${listaZile(p.zile)}.`},
  prof_nu_clasa:{t:"Profesorul nu predă la o clasă în anumite zile", f:["prof","clasa","zile"],
                 d:p => `${p.prof} nu are ore la ${p.clasa} ${listaZile(p.zile)}.`},
  clasa_fixa:   {t:"Clasa rămâne cum e (nu se mută nimic)", f:["clasa","zile"],
                 d:p => `${p.clasa} rămâne cum e ${listaZile(p.zile)}.`},
  ora_fixa:     {t:"Anumite ore ale clasei rămân pe loc", f:["clasa","zi","ore"],
                 d:p => `La ${p.clasa}, ${p.zile[0].toLowerCase()}, ${listaOre(p.ore)} rămân pe loc.`},
  ora_pune:     {t:"O disciplină la clasă într-o zi, la orele alese", f:["clasa","disc","zi","ore"],
                 d:p => `La ${p.clasa}, ${p.disc} se face ${p.zile[0].toLowerCase()} la ${listaOre(p.ore)}.`},
  clasa_libera: {t:"Clasa nu are ore (ziua se termină mai devreme)", f:["clasa","zile","ore"],
                 d:p => `${p.clasa} nu are ore ${listaZile(p.zile)} la ${listaOre(p.ore)} (ziua se termină cel târziu la ora ${Math.min(...p.ore) - 1}).`},
  grup_liberi:  {t:"Din mai mulți profesori, cel puțin câțiva sunt liberi la o oră", f:["profi","zile","ore","n","loc"],
                 d:p => `Din ${p.profi.map(scurt).join(", ")}: cel puțin ${p.n} liberi ${listaZile(p.zile)} la ${listaOre(p.ore)}, ca să poată fi la ${p.loc}.`},
  disc_max_zi:  {t:"La o disciplină, o clasă are cel mult N ore pe zi", f:["disc","n"],
                 d:p => `La ${p.disc}, o clasă are cel mult ${p.n} ${p.n === 1 ? "oră" : "ore"} pe zi.`}
};
const cerDescrie = c => { try{ return CER_TIPURI[c.tip].d(c.p); }catch(e){ return "Cerință incompletă."; } };

/* ---------- interpretorul (fără AI): text → {tip, p} ---------- */
function cerGasesteProfi(n){
  const rez = [];
  for(const p of state.profesori){
    const w = cerNorm(p).split(/\s+/);
    if(!new RegExp("\\b" + w[0] + "\\b").test(n)) continue;
    const extra = w.slice(1).filter(x => x.length > 2 && new RegExp("\\b" + x + "\\b").test(n)).length;
    rez.push({p, extra, poz: n.search(new RegExp("\\b" + w[0] + "\\b"))});
  }
  // același nume de familie (ex. Dohotariu): păstrăm doar pe cei cu prenumele scris, dacă există
  const fam = {}; rez.forEach(r => (fam[cerNorm(r.p).split(" ")[0]] ??= []).push(r));
  const out = [];
  for(const L of Object.values(fam)){ const m = Math.max(...L.map(r => r.extra)); out.push(...L.filter(r => r.extra === m)); }
  return out.sort((a, b) => a.poz - b.poz).map(r => r.p);
}
function cerGasesteClase(n){
  const out = []; const re = /\b(xii|xi|ix|x)\s*-?\s*([a-l])\b/g; let m;
  while((m = re.exec(n))){ const id = m[1].toUpperCase() + " " + m[2].toUpperCase(); if(clasa(id) && !out.includes(id)) out.push(id); }
  return out;
}
function cerGasesteZile(n){
  if(/\b(in fiecare zi|toate zilele|zilnic|toata saptamana|in orice zi)\b/.test(n)) return [...ZILE];
  const out = [];
  for(const w of n.split(/[^a-z]+/)) if(CER_ZILE_N[w] && !out.includes(CER_ZILE_N[w])) out.push(CER_ZILE_N[w]);
  return ZILE.filter(z => out.includes(z));
}
function cerGasesteOre(n){
  const S = new Set();
  const nr = s => { s = s.replace(/^a\s+/, "").replace(/-?a$/, ""); return /^\d+$/.test(s) ? +s : CER_ORDIN[s]; };
  let m;
  // „prima oră”, „primele 2 ore”, „ultimele 2 ore”
  if(/\bprima ora\b/.test(n) && !/de la prima ora/.test(n)) S.add(1);
  if((m = /\bprimele (\d|doua|trei|patru) ore\b/.exec(n))){ const k = +m[1] || CER_NUMERE[m[1]]; for(let h = 1; h <= k; h++) S.add(h); }
  if((m = /\bdupa ora (\d)\b/.exec(n))) for(let h = +m[1] + 1; h <= 7; h++) S.add(h);
  if((m = /\binainte de ora (\d)\b/.exec(n))) for(let h = 1; h < +m[1]; h++) S.add(h);
  n = n.replace(/\b(dupa|inainte de) ora \d\b/g, " ");
  // „ora 1”, „ora a 2-a”, „orele 4-5”, „orele 6 si 7”, „de la ora 3 la ora 5”
  const re = /\bor(?:a|ele)\s+((?:a\s+)?(?:\d|prima|doua|treia|patra|cincea|sasea|saptea)(?:-a)?(?:\s*(?:-|–|si|,|la|pana la)\s*(?:ora\s+)?(?:a\s+)?(?:\d|doua|treia|patra|cincea|sasea|saptea)(?:-a)?)*)/g;
  while((m = re.exec(n))){
    const s = m[1];
    const parti = s.split(/\s*(?:,|si)\s*/);
    for(const pt of parti){
      const r = pt.split(/\s*(?:-(?!a\b)|–|la|pana la)\s*(?:ora\s+)?/).map(x => nr(x.trim())).filter(x => x >= 1 && x <= 7);
      if(r.length === 2 && /(-(?!a\b)|–|\bla\b|pana la)/.test(pt)) for(let h = Math.min(...r); h <= Math.max(...r); h++) S.add(h);
      else r.forEach(h => S.add(h));
    }
  }
  if((m = /\bde la ora (\d)\s+(?:la|pana la)\s+(?:ora\s+)?(\d)\b/.exec(n))) for(let h = +m[1]; h <= +m[2]; h++) S.add(h);
  return [...S].sort((a, b) => a - b);
}
function cerGasesteDisc(n, c){
  let chei = CER_ALIAS_DISC.filter(([re]) => re.test(n)).map(([, k]) => k);
  const L = c ? cerDiscClasa(c) : cerToateDisc();
  for(const k of chei){ const d = L.find(x => cheieDisc(x) === k); if(d) return d; }
  // altfel: un cuvânt din text care începe un cuvânt din numele disciplinei (cel puțin 5 litere)
  const cuv = n.split(/[^a-z]+/).filter(w => w.length >= 5 && !CER_ZILE_N[w]);
  for(const d of L){ const dw = cerNorm(d).split(/[^a-z]+/); if(cuv.some(w => dw.some(x => x.length >= 5 && x.startsWith(w.slice(0, 6))))) return d; }
  return chei.length ? chei[0] : null;
}
function cerGasesteLoc(n){ const d = /\bdorohoi\b/.test(n), s = /\bsendriceni\b/.test(n); return d && !s ? "Dorohoi" : s && !d ? "Șendriceni" : null; }
function cerGasesteNr(n){
  const m = /\b(?:cel putin|minim|macar|cel mult|maxim)\s+(\d|un|una|o|doi|doua|trei|patru|cinci)\b/.exec(n);
  return m ? (+m[1] || CER_NUMERE[m[1]]) : null;
}
function cerInterpreteaza(text){
  const n = " " + cerNorm(text).replace(/[.;!?()]/g, " ").replace(/\s+/g, " ") + " ";
  const profi = cerGasesteProfi(n), clase = cerGasesteClase(n), zile = cerGasesteZile(n), ore = cerGasesteOre(n);
  const loc = cerGasesteLoc(n), nr = cerGasesteNr(n);
  const prof = profi[0], c = clase[0];
  const disc = cerGasesteDisc(n, c);
  const zileSau = zile.length ? zile : [...ZILE];
  const nega = /\b(nu|fara|sa nu|n-are|n-aiba)\b/.test(n);
  // 1. grup de profesori liberi
  if(profi.length >= 2 && /\bliber/.test(n))
    return {tip:"grup_liberi", p:{profi, zile:zileSau, ore: ore.length ? ore : [6], n: nr || Math.ceil(profi.length / 2), loc: loc || "Șendriceni"}};
  // 2. cel mult N ore pe zi dintr-o disciplină
  if(disc && !prof && /\b(pe zi|in aceeasi zi|intr-o zi|pe aceeasi zi)\b/.test(n) && /\bor(a|e)\b/.test(n)){
    let k = nr || 1;
    if(/\b(doua ore|2 ore)\b/.test(n) && nega) k = 1;
    else if(/\b(o singura ora|o ora|o oara|cel mult o)\b/.test(n)) k = 1;
    return {tip:"disc_max_zi", p:{disc, n:k}};
  }
  if(prof){
    if(/\b(o singura locatie|nu are masina|n-are masina|fara masina|intr-o singura locatie|nu face naveta|sa nu circule|fara drumuri|o locatie pe zi)\b/.test(n))
      return {tip:"prof_o_locatie", p:{prof}};
    if(loc && (/\bdoar (la|in) (dorohoi|sendriceni)\b/.test(n) || /\bnumai (la|in) (dorohoi|sendriceni)\b/.test(n)))
      return {tip:"prof_fara_locatie", p:{prof, zile:zileSau, loc: loc === "Dorohoi" ? "Șendriceni" : "Dorohoi"}};
    if(loc && nega && /\b(merge|vine|ajunge|ore|mearga|vina)\b/.test(n))
      return {tip:"prof_fara_locatie", p:{prof, zile:zileSau, loc}};
    if(/\b(de la prima ora|de la ora 1|incepe cu ora 1|incepe cu prima ora|sa inceapa (cu|de la) (prima ora|ora 1)|incepe la prima ora|de dimineata)\b/.test(n))
      return {tip:"prof_incepe", p:{prof, zile:zileSau}};
    if(c && nega && /\b(preda|intra|are ore|aiba ore|mai predea|predea)\b/.test(n) && !ore.length)
      return {tip:"prof_nu_clasa", p:{prof, clasa:c, zile:zileSau}};
    if(/\b(raman|ramane|sa ramana|nu se (muta|schimba)|neschimbat|neschimbate|pe loc|cum sunt|cum e)\b/.test(n))
      return {tip:"prof_fixa", p:{prof, zile:zileSau}};
    if(/\b(doar|numai)\b/.test(n) && ore.length)
      return {tip:"prof_doar", p:{prof, zile:zileSau, ore}};
    if(nega || /\b(liber|libera)\b/.test(n))
      if(zile.length || ore.length) return {tip:"prof_liber", p:{prof, zile:zileSau, ore}};
  }
  if(c){
    if(/\b(ramane|raman|sa ramana|nu se (muta|schimba)|neschimbat|neschimbata|pe loc|cum e|cum este|asa cum)\b/.test(n))
      return ore.length && zile.length === 1 ? {tip:"ora_fixa", p:{clasa:c, zile, ore}} : {tip:"clasa_fixa", p:{clasa:c, zile:zileSau}};
    if((nega && /\bore\b/.test(n) || /\b(libera|liber|libere)\b/.test(n)) && ore.length && !(disc && !/\b(libera|liber|libere|fara ore)\b/.test(n)))
      return {tip:"clasa_libera", p:{clasa:c, zile:zileSau, ore}};
    if(disc && zile.length === 1 && ore.length)
      return {tip:"ora_pune", p:{clasa:c, disc, zile, ore}};
  }
  return null;
}
/* completează ce lipsește, ca formularul să fie valid */
function cerCompleteaza(tip, p = {}){
  const q = {...p};
  const F = CER_TIPURI[tip].f;
  if(F.includes("prof") && !q.prof) q.prof = cerProfi()[0];
  if(F.includes("profi") && !q.profi) q.profi = [];
  if((F.includes("zile") || F.includes("zi")) && !q.zile?.length) q.zile = F.includes("zi") ? ["Luni"] : [...ZILE];
  if(F.includes("zi")) q.zile = q.zile.slice(0, 1);
  if(F.includes("ore") && !q.ore?.length) q.ore = [1];
  if(F.includes("oreOpt") && !q.ore) q.ore = [];
  if(F.includes("clasa") && !q.clasa) q.clasa = state.clase[0].id;
  if(F.includes("disc") && !q.disc) q.disc = (q.clasa ? cerDiscClasa(q.clasa) : cerToateDisc())[0];
  if(F.includes("disc") && q.clasa && !cerDiscClasa(q.clasa).includes(q.disc)){ const d = cerDiscClasa(q.clasa).find(x => cheieDisc(x) === cheieDisc(q.disc)); if(d) q.disc = d; }
  if(F.includes("n") && !q.n) q.n = 1;
  if(F.includes("loc") && !q.loc) q.loc = "Șendriceni";
  return q;
}

/* ---------- datele: cerințe și ore externe (Ghilea) ---------- */
const GHILEA_INITIAL = /*__GHILEA__*/null;
function cerInit(s){
  s.cerinte ??= [];
  s.externe ??= {sursa:"Ghilea", activ:true, ore:{}};
  s.meta.recalc ??= {nivel:"zi", clase:[], zileFixe:true, schimbari:"putin", timp:120};
}
const cerId = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
CORECTURI.push({id:"2026-12-13-cerinte-ghilea", text:"Tab nou „Cerințe și recalculare”: am trecut cerințele stabilite până acum (Gheorghiescu, remedialul, Scripcaru, XI K, IX J, Oprița, Asaftei, X B / X F, Botezatu, Fedor, educația fizică) și orele de la Ghilea, pentru verificarea suprapunerilor.",
  f: s => {
    cerInit(s);
    if(s.an !== "2026-2027") return;
    if(GHILEA_INITIAL && !Object.keys(s.externe.ore).length) s.externe.ore = clone(GHILEA_INITIAL);
    if(s.cerinte.length) return;
    const P = n => s.profesori.find(x => x.startsWith(n)) || n;
    const REM = ["Gheorghiescu", "Salabina", "Teoanu", "Ciocan", "Oprita", "Gradinaru"].map(P);
    const grig = z => Object.keys(s.orar["X B"]?.[z] || {}).length; // doar ca să existe clasa
    const oreGrig = c => Object.entries(s.orar[c]?.Miercuri || {}).filter(([h, x]) => (x.prof || []).some(q => q.p.startsWith("Grigoras"))).map(([h]) => +h);
    const L = [
      ["prof_doar", {prof:P("Gheorghiescu"), zile:["Joi"], ore:[1]}, "Gheorghiescu: joi doar ora 1"],
      ["grup_liberi", {profi:REM, zile:["Miercuri"], ore:[6, 7], n:3, loc:"Șendriceni"}, "Remedial miercuri: cel puțin 3 din cei 6 liberi la orele 6 și 7"],
      ["grup_liberi", {profi:REM.slice(1), zile:["Joi"], ore:[6, 7], n:3, loc:"Șendriceni"}, "Remedial joi: cel puțin 3 liberi la orele 6 și 7 (Gheorghiescu joi doar la ora 1)"],
      ["prof_o_locatie", {prof:P("Scripcaru")}, "Scripcaru nu are mașină"],
      ["clasa_fixa", {clasa:"XI K", zile:["Luni", "Miercuri"]}, "XI K: luni și miercuri aplicații la agenți economici + ora 7 Fabricare"],
      ["ora_pune", {clasa:"IX J", disc:(Object.values(s.orar["IX J"]?.Joi || {}).find(x => /MATEMATIC/.test(normDisc(x.disc))) || {}).disc || "MATEMATICA", zile:["Joi"], ore:[4, 5]}, "IX J nu are transport: matematica joi orele 4–5"],
      ["prof_fara_locatie", {prof:P("Oprita"), zile:["Marți"], loc:"Șendriceni"}, "Oprița nu are mașină: marți doar la Dorohoi"],
      ["prof_liber", {prof:P("Asaftei"), zile:["Miercuri"], ore:[]}, "Asaftei nu are ore miercuri"],
      ["ora_fixa", {clasa:"X B", zile:["Miercuri"], ore:oreGrig("X B")}, "X B: psihologia de miercuri (Grigoraș) rămâne"],
      ["ora_fixa", {clasa:"X F", zile:["Miercuri"], ore:oreGrig("X F")}, "X F: psihologia de miercuri (Grigoraș) rămâne"],
      ["prof_incepe", {prof:P("Botezatu"), zile:["Joi", "Vineri"]}, "Botezatu: joi și vineri de la prima oră"],
      ["prof_liber", {prof:P("Fedor"), zile:["Luni"], ore:[7]}, "Fedor fără ora 7 luni"],
      ["disc_max_zi", {disc:"EDUCATIE FIZICA", n:1}, "R24: o singură oră de educație fizică pe zi la o clasă"]
    ];
    for(const [tip, p, text] of L){ if(p.ore && tip === "ora_fixa" && !p.ore.length) continue; s.cerinte.push({id:cerId(), tip, p, text, activ:true, data:"2026-12-13"}); }
  }});

/* ---------- verificarea Ghilea (suprapuneri și drum) ---------- */
const minT = t => (+t.slice(0, 2)) * 60 + (+t.slice(3, 5));
function intervalOra(loc, z, h){
  if(loc === "Ghilea") return [8 * 60 + (h - 1) * 60, 8 * 60 + (h - 1) * 60 + 50];
  const t = state.clopot[loc]?.[z]?.[h]; return t ? [minT(t.slice(0, 5)), minT(t.slice(6))] : null;
}
const pragDrum = (a, b) => a === b ? 0 : (new Set([a, b]).has("Ghilea") && new Set([a, b]).has("Șendriceni")) ? 5 : 15;
function ghileaConflicte(orar = state.orar){
  const E = state.externe; if(!E || !E.ore) return [];
  const out = [];
  const loc = {}; state.clase.forEach(c => loc[c.id] = c.locatie);
  const pe = {};
  for(const c of Object.keys(orar)) for(const z of ZILE) for(const [h, x] of Object.entries(orar[c]?.[z] || {}))
    for(const q of (x.prof || [])) if(E.ore[q.p]) ((pe[q.p] ??= {})[z] ??= []).push({h:+h, loc:loc[c], c});
  for(const [p, L] of Object.entries(E.ore)){
    for(const [z, h, cg] of L){
      const [s1, e1] = intervalOra("Ghilea", z, h);
      for(const o of pe[p]?.[z] || []){
        const iv = intervalOra(o.loc, z, o.h); if(!iv) continue;
        const [s2, e2] = iv, prag = pragDrum("Ghilea", o.loc);
        const lipsa = s1 < s2 ? s2 - e1 : s1 - e2;
        if(lipsa < prag) out.push({p, z, hG:h, cG:cg, h:o.h, c:o.c, loc:o.loc, text:`${p}: ${z}, Ghilea ora ${h} (${cg}) și ${o.c} ora ${o.h} (${o.loc}) – ${lipsa < 0 ? "se suprapun" : "doar " + lipsa + " minute de drum (trebuie " + prag + ")"}.`});
      }
    }
  }
  return out;
}

/* ---------- verificarea cerințelor pe un orar ---------- */
function cerOreProf(orar){
  const loc = {}; state.clase.forEach(c => loc[c.id] = c.locatie);
  const P = {};
  for(const c of Object.keys(orar)) for(const z of ZILE) for(const [h, x] of Object.entries(orar[c]?.[z] || {}))
    for(const q of (x.prof || [])) ((P[q.p] ??= {})[z] ??= []).push({h:+h, c, loc:loc[c], disc:x.disc});
  return P;
}
function cerVerifica(cer, orar = state.orar, P = cerOreProf(orar)){
  const p = cer.p, pr = P[p.prof] || {};
  const zile = p.zile?.length ? p.zile : ZILE;
  const rau = [];
  switch(cer.tip){
    case "prof_liber": for(const z of zile) for(const o of pr[z] || []) if(!p.ore?.length || p.ore.includes(o.h)) rau.push(`${z} ora ${o.h} (${o.c})`); break;
    case "prof_doar": for(const z of zile) for(const o of pr[z] || []) if(!p.ore.includes(o.h)) rau.push(`${z} ora ${o.h} (${o.c})`); break;
    case "prof_incepe": for(const z of zile) if((pr[z] || []).length && !pr[z].some(o => o.h === 1)) rau.push(`${z} începe la ora ${Math.min(...pr[z].map(o => o.h))}`); break;
    case "prof_o_locatie": { const d = ZILE.filter(z => new Set((pr[z] || []).map(o => o.loc)).size > 1); return {ok: d.length ? "cat" : true, text: d.length ? d.join(", ") + " în două locații (cât se poate)" : "respectată"}; }
    case "prof_fara_locatie": for(const z of zile) for(const o of pr[z] || []) if(o.loc === p.loc) rau.push(`${z} ora ${o.h} (${o.c})`); break;
    case "prof_nu_clasa": for(const z of zile) for(const o of pr[z] || []) if(o.c === p.clasa) rau.push(`${z} ora ${o.h}`); break;
    case "ora_pune": { const z = p.zile[0]; for(const h of p.ore){ const x = orar[p.clasa]?.[z]?.[h]; if(!x || cheieDisc(x.disc) !== cheieDisc(p.disc)) rau.push(`ora ${h}: ${x ? x.disc : "liber"}`); } break; }
    case "clasa_libera": for(const z of zile) for(const h of p.ore){ const x = orar[p.clasa]?.[z]?.[h]; if(areContinut(x) && !x.rem) rau.push(`${z} ora ${h}`); } break;
    case "grup_liberi": for(const z of zile) for(const h of p.ore){
      const liberi = p.profi.filter(q => cerPoateFi(q, z, h, p.loc, P)).length;
      if(liberi < p.n) rau.push(`${z} ora ${h}: doar ${liberi} liberi`);
    } break;
    case "disc_max_zi": for(const c of Object.keys(orar)) for(const z of ZILE){
      const k = Object.values(orar[c]?.[z] || {}).filter(x => x.disc && cheieDisc(x.disc) === cheieDisc(p.disc)).length;
      if(k > p.n) rau.push(`${c} ${z}: ${k} ore`);
    } break;
    case "prof_fixa": case "clasa_fixa": case "ora_fixa": return {ok:null, text:"se respectă la recalculare (orele nu se mută)"};
  }
  return {ok: !rau.length, text: rau.length ? rau.slice(0, 4).join("; ") + (rau.length > 4 ? ` … (${rau.length})` : "") : "respectată"};
}
/* profesorul poate fi la ora h în locația L: nu are oră atunci și are timp de drum (Ghilea inclusă) */
function cerPoateFi(prof, z, h, L, P){
  const iv = intervalOra(L, z, h); if(!iv) return false;
  const ore = [...(P[prof]?.[z] || []).map(o => ({h:o.h, loc:o.loc})), ...(state.externe?.ore?.[prof] || []).filter(e => e[0] === z).map(e => ({h:e[1], loc:"Ghilea"}))];
  for(const o of ore){
    if(o.loc === L && o.h === h) return false;
    if(o.loc === L) continue;
    const [s, e] = intervalOra(o.loc, z, o.h) || [0, 0];
    const lipsa = s < iv[0] ? iv[0] - e : s - iv[1];
    if(lipsa < pragDrum(o.loc, L)) return false;
  }
  return true;
}

/* ==================================================================
   MODELUL DE CALCUL – portarea lui dev/ilp.py (ruleaza)
   ================================================================== */
const RECALC_SCH = {putin:{t:"cât mai puține mutări", w:2}, echilibrat:{t:"echilibrat", w:0.3}, liber:{t:"orar cât mai bun (mută mai mult)", w:0.05}};
function cerModel(o){
  const Z = ZILE, orar = state.orar, maxo = state.locatiiMaxOre, erori = [], note = [];
  const W_DS = 3, W_R2 = 12, W_F = 1, W_SCH = RECALC_SCH[o.schimbari]?.w ?? 2, W_ZI = 8;
  const loc = {}; state.clase.forEach(c => loc[c.id] = c.locatie);
  const clop = clone(state.clopot); clop.Ghilea = {};
  for(const z of Z){ clop.Ghilea[z] = {}; for(let k = 1; k <= 7; k++) clop.Ghilea[z][k] = pad2(7 + k) + ":00-" + pad2(7 + k) + ":50"; }
  const K = (...a) => a.join("§");
  const cheie = x => (x.prof || []).map(p => p.p + ":" + p.per).sort().join("|");
  const tipk = x => JSON.stringify({d:x.disc || "", p:(x.prof || []).map(p => [p.p, p.per]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)});
  // ---- cerințele → restricții
  const ban = new Set(), banloc = new Set(), banc = new Set(), fixcel = new Set(), inghet = new Set(), liberi = [], incepe = [], pune = [], libere = new Set(o.nivel === "clase" ? o.clase : []), plafon = {}, maxDiscOv = [], greuR2 = {};
  for(const c of o.cerinte){
    const p = c.p, zile = p.zile?.length ? p.zile : Z;
    switch(c.tip){
      case "prof_liber": for(const z of zile) for(let h = 1; h <= 7; h++) if(!p.ore?.length || p.ore.includes(h)) ban.add(K(p.prof, z, h)); break;
      case "prof_doar": for(const z of zile) for(let h = 1; h <= 7; h++) if(!p.ore.includes(h)) ban.add(K(p.prof, z, h)); break;
      case "prof_incepe": for(const z of zile) incepe.push([p.prof, z]); break;
      case "prof_o_locatie": greuR2[p.prof] = 10; break;
      case "prof_fara_locatie": for(const z of zile) banloc.add(K(p.prof, z, "*", p.loc)); break;
      case "prof_nu_clasa": for(const z of zile) banc.add(K(p.clasa, p.prof, z)); break;
      case "prof_fixa": for(const cl of state.clase) for(const z of zile) for(const [h, x] of Object.entries(orar[cl.id]?.[z] || {})) if((x.prof || []).some(q => q.p === p.prof)) fixcel.add(K(cl.id, z, +h)); break;
      case "clasa_fixa": if(zile.length === 5) inghet.add(p.clasa); else for(const z of zile) for(let h = 1; h <= 8; h++) fixcel.add(K(p.clasa, z, h)); break;
      case "ora_fixa": for(const h of p.ore) fixcel.add(K(p.clasa, p.zile[0], h)); break;
      case "ora_pune": pune.push(p); if(o.nivel !== "tot" && cerVerifica(c).ok !== true) libere.add(p.clasa); break; // între zile doar dacă trebuie mutată
      case "clasa_libera": for(const z of zile){ const k = K(p.clasa, z); plafon[k] = Math.min(plafon[k] ?? 99, Math.min(...p.ore) - 1); } if(o.nivel !== "tot" && cerVerifica(c).ok !== true) libere.add(p.clasa); break;
      case "grup_liberi": for(const z of zile) for(const h of p.ore) liberi.push([p.profi, z, h, p.n, p.loc]); break;
      case "disc_max_zi": maxDiscOv.push([cheieDisc(p.disc), p.n]); break;
    }
  }
  const ZF = c => o.nivel !== "tot" && !libere.has(c);
  // ---- orarul de plecare
  const G0 = {}, FIX = {}, lmin = {};
  for(const cl of state.clase){
    const c = cl.id; G0[c] = {}; FIX[c] = {}; let mn = 99;
    for(const z of Z){
      const zi = orar[c]?.[z] || {};
      const ore = Object.keys(zi).filter(h => areContinut(zi[h])).map(Number).sort((a, b) => a - b);
      if(ore.some((h, i) => h !== i + 1)) erori.push(`${c}, ${z}: orele nu sunt la rând de la ora 1 (${ore.join(", ")}). Rezolvă întâi în Puzzle sau în Verificări.`);
      const L = ore.map(h => zi[h]); G0[c][z] = L;
      const f = L.map(() => false);
      for(let i = 0; i < L.length;){
        let j = i;
        while(j + 1 < L.length && cheie(L[i]) && cheie(L[j + 1]) === cheie(L[i])) j++;
        if(j - i + 1 >= 3) for(let k = i; k <= j; k++) f[k] = true; // pachetele de 3+ ore (practica) rămân
        i = j + 1;
      }
      if(inghet.has(c)) f.fill(true);
      L.forEach((x, i) => { if(x.rem || fixcel.has(K(c, z, i + 1))) f[i] = true; });
      FIX[c][z] = f; if(L.length) mn = Math.min(mn, L.length);
    }
    lmin[c] = mn;
  }
  if(erori.length) return {erori};
  const zileProf = {};
  for(const c in G0) for(const z of Z) for(const x of G0[c][z]) for(const p of x.prof || []) (zileProf[p.p] ??= new Set()).add(z);
  const tipuri = {}, exemplu = {}, cnt = {}, cntz = {};
  for(const c in G0){
    cnt[c] = {};
    for(const z of Z){
      cntz[K(c, z)] = {};
      G0[c][z].forEach((x, i) => { if(!FIX[c][z][i]){ const k = tipk(x); cnt[c][k] = (cnt[c][k] || 0) + 1; cntz[K(c, z)][k] = (cntz[K(c, z)][k] || 0) + 1; exemplu[k] = x; } });
    }
    tipuri[c] = Object.keys(cnt[c]);
  }
  const maxDisc = {};
  const tipPC = {}; state.incadrare.forEach(r => { if(r.inOrar) (tipPC[r.p + "|" + r.clasa] ??= new Set()).add(r.tip); });
  for(const c in G0){
    maxDisc[c] = {};
    for(const z of Z){
      const n = {}; G0[c][z].forEach(x => { if(x.disc){ const k = normDisc(x.disc); n[k] = (n[k] || 0) + 1; } });
      for(const [k, v] of Object.entries(n)) maxDisc[c][k] = Math.max(maxDisc[c][k] ?? 2, v);
      for(const x of G0[c][z]){
        const t = new Set(); (x.prof || []).forEach(p => (tipPC[p.p + "|" + c] || []).forEach(v => t.add(v)));
        if(x.disc && t.size && [...t].every(v => ["CG", "O-CO", "O-DIRIG"].includes(v))) maxDisc[c][normDisc(x.disc)] = 2; // R14
      }
    }
  }
  const limDisc = (c, k) => maxDisc[c][k] ?? 2;
  const H = (c, z) => Math.min(maxo[loc[c]]?.[z] ?? 7, plafon[K(c, z)] ?? 99);
  // ---- variabile
  const lb = [], ub = [], obj = [], integ = [];
  const vr = (lo = 0, hi = 1, cost = 0, intg = 1) => { lb.push(lo); ub.push(hi); obj.push(cost); integ.push(intg); return lb.length - 1; };
  const X = new Map(), W = new Map(), fixP = new Map();
  const pushM = (m, k, v) => { if(!m.has(k)) m.set(k, []); m.get(k).push(v); };
  loc.GHILEA = "Ghilea";
  if(o.externe) for(const [p, L] of Object.entries(o.externe)) for(const [z, h] of L) pushM(fixP, K(p, z, h), ["GHILEA", "T"]);
  const Xby = new Map(); // (c,z,h) -> [[k, var]]
  for(const c in G0) for(const z of Z){
    const n0 = G0[c][z].length;
    for(let h = 1; h <= H(c, z); h++){
      const i = h - 1;
      if(i < n0 && FIX[c][z][i]){
        W.set(K(c, z, h), {k:1});
        for(const p of G0[c][z][i].prof || []) pushM(fixP, K(p.p, z, h), [c, p.per]);
        continue;
      }
      W.set(K(c, z, h), ZF(c) ? {k: h <= n0 ? 1 : 0} : vr());
      if(ZF(c) && h > n0) continue;
      for(const k of tipuri[c]){
        const x = exemplu[k], pr = x.prof || [];
        if(ZF(c) && !cntz[K(c, z)][k]) continue;
        if(pr.some(p => ban.has(K(p.p, z, h)))) continue;
        if(pr.some(p => banloc.has(K(p.p, z, "*", loc[c])))) continue;
        if(pr.some(p => banc.has(K(c, p.p, z)))) continue;
        if(!o.zileNoi && pr.some(p => !zileProf[p.p]?.has(z))) continue;
        const orig = i < n0 && !FIX[c][z][i] && tipk(G0[c][z][i]) === k;
        const v = vr(0, 1, orig ? 0 : W_SCH); X.set(K(c, k, z, h), v); pushM(Xby, K(c, z, h), [k, v]);
        if(o.zileNoi && pr.some(p => !zileProf[p.p]?.has(z))) obj[v] += W_ZI / 4;
      }
    }
  }
  // ---- restricții
  const R = []; // [terms, lo, hi]
  const con = (terms, lo, hi) => {
    let k = 0; const T = [];
    for(const [v, a] of terms){ if(v === null || v === undefined) continue; if(typeof v === "object") k += a * v.k; else T.push([v, a]); }
    const lo2 = lo === null ? null : lo - k, hi2 = hi === null ? null : hi - k;
    if(!T.length){ if(!((lo2 === null || lo2 <= 1e-9) && (hi2 === null || hi2 >= -1e-9))) note.push("restricție imposibilă"); return; }
    R.push([T, lo2, hi2]);
  };
  for(const c in G0){
    for(const z of Z){
      for(let h = 2; h <= H(c, z); h++) con([[W.get(K(c, z, h)), 1], [W.get(K(c, z, h - 1)), -1]], null, 0);
      for(let h = 1; h <= H(c, z); h++){
        const i = h - 1; if(i < G0[c][z].length && FIX[c][z][i]) continue;
        const xs = (Xby.get(K(c, z, h)) || []).map(([, v]) => [v, 1]);
        con([...xs, [W.get(K(c, z, h)), -1]], 0, 0);
      }
      const ws = []; for(let h = 1; h <= H(c, z); h++) ws.push([W.get(K(c, z, h)), 1]);
      con(ws, Math.min(lmin[c], H(c, z)), null);
      // disciplină pe zi (R14 și cerințele „cel mult N pe zi”)
      const disc = {}, fixd = {}, discC = {}, fixC = {};
      G0[c][z].forEach((x, i) => { if(FIX[c][z][i] && x.disc){ fixd[normDisc(x.disc)] = (fixd[normDisc(x.disc)] || 0) + 1; fixC[cheieDisc(x.disc)] = (fixC[cheieDisc(x.disc)] || 0) + 1; } });
      for(let h = 1; h <= H(c, z); h++) for(const [k, v] of Xby.get(K(c, z, h)) || []){
        const d = exemplu[k].disc; if(!d) continue;
        (disc[normDisc(d)] ??= []).push([v, 1]); (discC[cheieDisc(d)] ??= []).push([v, 1]);
      }
      for(const [dd, L] of Object.entries(disc)) con(L, null, limDisc(c, dd) - (fixd[dd] || 0));
      for(const [kc, n] of maxDiscOv) if(discC[kc]) con(discC[kc], null, Math.max(0, n - (fixC[kc] || 0)));
    }
    for(const k of tipuri[c]){
      if(ZF(c)){
        for(const z of Z){ const xs = []; for(let h = 1; h <= H(c, z); h++){ const v = X.get(K(c, k, z, h)); if(v !== undefined) xs.push([v, 1]); } if(xs.length || cntz[K(c, z)][k]) con(xs, cntz[K(c, z)][k] || 0, cntz[K(c, z)][k] || 0); }
      } else {
        const xs = []; for(const z of Z) for(let h = 1; h <= H(c, z); h++){ const v = X.get(K(c, k, z, h)); if(v !== undefined) xs.push([v, 1]); }
        con(xs, cnt[c][k], cnt[c][k]);
      }
    }
  }
  // ora_pune: disciplina la orele cerute
  for(const p of pune){
    const z = p.zile[0], c = p.clasa;
    for(const h of p.ore){
      const i = h - 1;
      if(h > H(c, z)){ erori.push(`${c}, ${z}: ora ${h} depășește maximul de ore pe zi.`); continue; }
      if(i < G0[c][z].length && FIX[c][z][i]){ if(cheieDisc(G0[c][z][i].disc) !== cheieDisc(p.disc)) erori.push(`${c}, ${z}, ora ${h}: e o oră care nu se mută (${G0[c][z][i].disc}).`); continue; }
      const xs = (Xby.get(K(c, z, h)) || []).filter(([k]) => cheieDisc(exemplu[k].disc) === cheieDisc(p.disc)).map(([, v]) => [v, 1]);
      if(!xs.length){ erori.push(`${c}: ${p.disc} nu poate fi pusă ${z.toLowerCase()} la ora ${h} (profesorul nu vine în acea zi sau are interdicție).`); continue; }
      con(xs, 1, 1);
    }
  }
  // profesori
  const prez = new Map(); // (p,z,h) -> [[v, per, c]]
  for(const [key, v] of X){ const [c, k, z, h] = key.split("§"); for(const p of exemplu[k].prof || []) pushM(prez, K(p.p, z, h), [v, p.per, c]); }
  const profi = new Set(); for(const key of [...prez.keys(), ...fixP.keys()]) profi.add(key.split("§")[0]);
  const Y = new Map();
  for(const p of profi){
    for(const z of Z){
      let any_ = false;
      for(let h = 1; h <= 7; h++){
        const L = prez.get(K(p, z, h)) || [], Fx = fixP.get(K(p, z, h)) || [];
        if(!L.length && !Fx.length){ Y.set(K(p, z, h), null); continue; }
        any_ = true;
        const fT = Fx.filter(([, per]) => per !== "P1" && per !== "P2").length, f1 = Fx.filter(([, per]) => per === "P1").length, f2 = Fx.filter(([, per]) => per === "P2").length;
        const t = L.filter(([, per]) => per !== "P1" && per !== "P2").map(([v]) => [v, 1]), a1 = L.filter(([, per]) => per === "P1").map(([v]) => [v, 1]), a2 = L.filter(([, per]) => per === "P2").map(([v]) => [v, 1]);
        if(t.length || a1.length) con([...t, ...a1], null, 1 - fT - f1);
        if(t.length || a2.length) con([...t, ...a2], null, 1 - fT - f2);
        if(Fx.length){ Y.set(K(p, z, h), {k:1}); if(fT + f1 > 1 || fT + f2 > 1) erori.push(`${p}: ${z}, ora ${h} – două ore fixe în același timp (orar sau Ghilea).`); }
        else { const y = vr(); Y.set(K(p, z, h), y); for(const [v] of L) con([[y, 1], [v, -1]], 0, null); con([[y, 1], ...L.map(([v]) => [v, -1])], null, 0); }
      }
      if(!any_) continue;
      // ferestre
      const A = [], B = []; for(let h = 1; h <= 7; h++){ A.push(vr()); B.push(vr()); }
      for(let h = 1; h <= 7; h++){
        const y = Y.get(K(p, z, h)); if(y === null) continue;
        if(typeof y === "object"){ con([[A[h-1], 1]], 1, null); con([[B[h-1], 1]], 1, null); }
        else { con([[A[h-1], 1], [y, -1]], 0, null); con([[B[h-1], 1], [y, -1]], 0, null); }
      }
      for(let i = 1; i < 7; i++){ con([[A[i], 1], [A[i-1], -1]], 0, null); con([[B[i], 1], [B[i-1], -1]], null, 0); }
      for(let h = 1; h <= 7; h++){
        const g = vr(0, 1, W_F, 0), y = Y.get(K(p, z, h));
        const terms = [[g, 1], [A[h-1], -1], [B[h-1], -1]]; if(y !== null) terms.push([y, 1]);
        con(terms, -1, null);
      }
      // R2: locațiile zilei
      const locs = {Dorohoi:[], "Șendriceni":[]}, fixloc = new Set();
      for(let h = 1; h <= 7; h++){
        for(const [v, , c] of prez.get(K(p, z, h)) || []) (locs[loc[c]] ??= []).push(v);
        for(const [c] of fixP.get(K(p, z, h)) || []) fixloc.add(loc[c]);
      }
      const Ls = {};
      for(const l of ["Dorohoi", "Șendriceni"]){
        if(fixloc.has(l)) Ls[l] = {k:1};
        else if(locs[l].length){ const u = vr(); Ls[l] = u; for(const v of locs[l]) con([[u, 1], [v, -1]], 0, null); }
        else Ls[l] = {k:0};
      }
      // R15 (o singură mutare pe zi) și R17 (întâi Șendriceni, apoi Dorohoi)
      if(Object.values(Ls).every(u => !(typeof u === "object" && u.k === 0))){
        const dr = vr(); const tt = []; for(let h = 1; h <= 7; h++) tt.push(vr());
        for(let i = 1; i < 7; i++) con([[tt[i], 1], [tt[i-1], -1]], 0, null);
        for(let h = 1; h <= 7; h++){
          const ti = tt[h-1];
          for(const [v, , c] of prez.get(K(p, z, h)) || []){
            if(loc[c] === "Dorohoi"){ con([[ti, 1], [v, 1], [dr, 1]], null, 2); con([[ti, -1], [v, 1], [dr, -1]], null, 0); }
            else if(loc[c] === "Șendriceni"){ con([[ti, -1], [v, 1], [dr, 1]], null, 1); con([[ti, 1], [v, 1], [dr, -1]], null, 1); }
          }
          for(const [c] of fixP.get(K(p, z, h)) || []){
            if(loc[c] === "Dorohoi"){ con([[ti, 1], [dr, 1]], null, 1); con([[ti, -1], [dr, -1]], null, -1); }
            else if(loc[c] === "Șendriceni"){ con([[ti, -1], [dr, 1]], null, 0); con([[ti, 1], [dr, -1]], null, 0); }
          }
        }
        obj[dr] = W_DS;
      }
      // R16: timp de drum (15 minute; Ghilea–Șendriceni 5)
      for(let h1 = 1; h1 <= 7; h1++) for(let h2 = h1 + 1; h2 <= 7; h2++){
        const A1 = [...(prez.get(K(p, z, h1)) || []).map(([v, , c]) => [v, loc[c], 0]), ...(fixP.get(K(p, z, h1)) || []).map(([c]) => [null, loc[c], 1])];
        const A2 = [...(prez.get(K(p, z, h2)) || []).map(([v, , c]) => [v, loc[c], 0]), ...(fixP.get(K(p, z, h2)) || []).map(([c]) => [null, loc[c], 1])];
        for(const [v1, l1, f1] of A1) for(const [v2, l2, f2] of A2){
          if(l1 === l2) continue;
          const a = clop[l1]?.[z]?.[h1], b = clop[l2]?.[z]?.[h2]; if(!a || !b) continue;
          if(minT(b.slice(0, 5)) - minT(a.slice(6)) >= pragDrum(l1, l2)) continue;
          if(f1 && f2){ erori.push(`${p}: ${z}, ora ${h1} (${l1}) și ora ${h2} (${l2}) – fixe amândouă, fără timp de drum.`); continue; }
          con([v1, v2].filter(v => v !== null).map(v => [v, 1]), null, 1 - f1 - f2);
        }
      }
      const r = vr(0, 1, W_R2 * (greuR2[p] || 1));
      con([[r, 1], ...Object.values(Ls).map(u => [u, -1])], -1, null);
    }
  }
  // începe de la prima oră
  for(const [p, z] of incepe){
    if(!zileProf[p]?.has(z)) continue;
    const y = Y.get(K(p, z, 1));
    if(y === null || y === undefined) erori.push(`${p} nu poate avea ora 1 ${z.toLowerCase()} (nicio oră a lui nu poate fi pusă atunci).`);
    else if(typeof y !== "object") lb[y] = 1;
  }
  // grupuri de profesori liberi (ex. remedialul)
  for(const [grup, z, h, kmin, lt] of liberi){
    const fs = [];
    const a0 = clop[lt]?.[z]?.[h]; if(!a0){ erori.push(`${lt}, ${z}: nu există ora ${h}.`); continue; }
    for(const p of grup){
      if((fixP.get(K(p, z, h)) || []).length) continue;
      const f = vr(); let ok = true;
      for(const [v] of prez.get(K(p, z, h)) || []) con([[f, 1], [v, 1]], null, 1);
      for(let h2 = 1; h2 <= 7; h2++){
        if(h2 === h) continue;
        const A2 = [...(prez.get(K(p, z, h2)) || []).map(([v, , c]) => [v, loc[c], 0]), ...(fixP.get(K(p, z, h2)) || []).map(([c]) => [null, loc[c], 1])];
        for(const [v2, l2, fx] of A2){
          if(l2 === lt) continue;
          const b0 = clop[l2]?.[z]?.[h2]; if(!b0) continue;
          const gap = h2 < h ? minT(a0.slice(0, 5)) - minT(b0.slice(6)) : minT(b0.slice(0, 5)) - minT(a0.slice(6));
          if(gap >= pragDrum(l2, lt)) continue;
          if(fx) ok = false; else con([[f, 1], [v2, 1]], null, 1);
        }
      }
      if(!ok) ub[f] = 0;
      fs.push([f, 1]);
    }
    if(fs.length < kmin) erori.push(`${z}, ora ${h}: din grup pot fi liberi cel mult ${fs.length}, dar se cer ${kmin}.`);
    else con(fs, kmin, null);
  }
  return {erori, note, lb, ub, obj, integ, R, X, exemplu, G0, FIX, H, libere:[...libere]};
}
/* modelul → text LP (formatul citit de HiGHS) */
function cerLP(M){
  const out = ["min", " obj:"];
  let line = ""; let any = false;
  M.obj.forEach((c, i) => { if(c){ line += (c >= 0 ? " +" : " ") + c + " x" + i; any = true; if(line.length > 200){ out.push(line); line = ""; } } });
  if(!any) line = " 0 x0"; out.push(line);
  out.push("st");
  let r = 0;
  const rand = (T, op, v) => {
    let s = " r" + (r++) + ":";
    for(const [i, a] of T){ s += (a >= 0 ? " +" : " ") + a + " x" + i; if(s.length > 200){ out.push(s); s = ""; } }
    out.push(s + " " + op + " " + v);
  };
  for(const [T, lo, hi] of M.R){
    if(lo !== null && hi !== null && Math.abs(lo - hi) < 1e-12) rand(T, "=", lo);
    else { if(lo !== null) rand(T, ">=", lo); if(hi !== null) rand(T, "<=", hi); }
  }
  out.push("bounds");
  M.lb.forEach((l, i) => out.push(l === M.ub[i] ? ` x${i} = ${l}` : ` ${l} <= x${i} <= ${M.ub[i]}`));
  out.push("gen");
  M.integ.forEach((g, i) => { if(g) out.push(" x" + i); });
  out.push("end");
  return out.join("\n");
}
function cerDecodeaza(M, val){
  const nou = {};
  for(const c in M.G0){
    nou[c] = {};
    for(const z of ZILE){
      const zi = {};
      for(let h = 1; h <= M.H(c, z); h++){
        const i = h - 1;
        if(i < M.G0[c][z].length && M.FIX[c][z][i]){ zi[h] = clone(M.G0[c][z][i]); continue; }
      }
      nou[c][z] = zi;
    }
  }
  for(const [key, v] of M.X){ if(val[v] > 0.5){ const [c, k, z, h] = key.split("§"); nou[c][z][h] = clone(M.exemplu[k]); } }
  for(const c of Object.keys(state.orar)) if(!nou[c]) nou[c] = clone(state.orar[c]);
  return nou;
}

/* ---------- rularea în Web Worker ---------- */
let recalc = null; // {stare:'ruleaza'|'gata'|'eroare', start, timp, rez, ...}
function cerPornesteRecalc(){
  const o = state.meta.recalc;
  const cer = state.cerinte.filter(c => c.activ);
  const t0 = Date.now();
  const M = cerModel({nivel:o.nivel, clase:o.clase, zileNoi:!o.zileFixe, schimbari:o.schimbari, cerinte:cer, externe: state.externe?.activ ? state.externe.ore : null});
  if(M.erori.length){ recalc = {stare:"eroare", erori:M.erori}; render(); return; }
  const lp = cerLP(M);
  let w;
  try{ w = new Worker("solver-worker.js"); }catch(e){ recalc = {stare:"eroare", erori:["Calculul nu poate porni în acest browser (" + e.message + "). Deschide aplicația de la adresa ei de pe internet (GitHub Pages), nu din fișier."]}; render(); return; }
  recalc = {stare:"ruleaza", start:Date.now(), timp:o.timp, nv:M.lb.length, nr:M.R.length, w, M, info:"Pregătesc calculul…", libere:M.libere, tPrep:Date.now() - t0};
  const tick = setInterval(() => { if(recalc?.stare !== "ruleaza"){ clearInterval(tick); return; } const e = $("#recalcTimp"); if(e) e.textContent = Math.round((Date.now() - recalc.start) / 1000) + " s din cel mult " + recalc.timp + " s"; const b = $("#recalcBara"); if(b) b.style.width = Math.min(100, (Date.now() - recalc.start) / 10 / recalc.timp) + "%"; }, 500);
  w.onmessage = e => {
    const m = e.data;
    if(m.log){ const i = $("#recalcInfo"); if(i) i.textContent = m.log; recalc.info = m.log; return; }
    clearInterval(tick); w.terminate();
    if(!m.ok){ recalc = {stare:"eroare", erori:["Calculul s-a oprit: " + m.err]}; render(); return; }
    if(!m.val){ recalc = {stare:"eroare", erori:[m.status === "Infeasible" ? "Cerințele nu pot fi îndeplinite toate deodată. Încearcă: debifează cerința nouă, alege „și între zile” la clasele implicate sau lasă profesorii să vină și în alte zile." : "Nu am găsit niciun orar în timpul dat (" + m.status + "). Mărește timpul maxim sau alege „aceeași zi”."]}; render(); return; }
    const nou = cerDecodeaza(recalc.M, m.val);
    recalc = {stare:"gata", nou, status:m.status, sec:Math.round((Date.now() - recalc.start) / 1000), libere:recalc.libere, eval: cerEvalueaza(nou)};
    render();
  };
  w.onerror = e => { clearInterval(tick); recalc = {stare:"eroare", erori:["Calculul nu a pornit: " + (e.message || "fișierul solver-worker.js lipsește")]}; render(); };
  w.postMessage({lp, opt:{time_limit:o.timp, mip_rel_gap:1e-4, presolve:"on"}});
  render();
}
function cerOpresteRecalc(){ if(recalc?.w) recalc.w.terminate(); recalc = null; render(); toast("Am oprit calculul."); }
function cerIndicatori(orar){
  const vechi = state.orar; state.orar = orar; cacheVer = null;
  const r = {err: nrVer("eroare"), r2: nrVer("avertisment", x => x.regula === "R2"), fer: verifica().filter(x => x.regula === "R13").reduce((s, x) => s + x.ferestre, 0)};
  state.orar = vechi; cacheVer = null;
  r.ghilea = ghileaConflicte(orar).length;
  return r;
}
function cerEvalueaza(nou){
  const P = cerOreProf(nou);
  return {inainte: cerIndicatori(state.orar), dupa: cerIndicatori(nou), dif: diffOrar(state.orar, nou), cer: state.cerinte.filter(c => c.activ).map(c => ({c, v: cerVerifica(c, nou, P)}))};
}
function cerAplicaRecalc(){
  if(recalc?.stare !== "gata") return;
  const v = salveazaVersiune("Înainte de recalculare (" + new Date().toLocaleString("ro-RO", {dateStyle:"short", timeStyle:"short"}) + ")");
  pushUndo(); state.orar = recalc.nou; state.meta.puzzle = null; state.meta.comparaVersiune = v.id;
  saveState(); cacheVer = null; recalc = {stare:"aplicat", n: diffOrar(v.orar, state.orar).length}; render();
  toast("Am aplicat orarul recalculat. Schimbările sunt galbene; versiunea de dinainte e salvată.");
}

/* ---------- Excel cu modificările ---------- */
function cerTextProf(x, p){ return `${p.c} – ${x.disc || "?"}`; }
async function excelModificari(){
  const v = versiuneCompara() || (state.meta.versiuni || []).slice(-1)[0];
  if(!v){ toast("Nu există o versiune salvată cu care să compar."); return; }
  const D = diffOrar(v.orar, state.orar);
  const B = t => ({v:t, s:4});
  const azi = new Date().toLocaleDateString("ro-RO");
  const rez = [[{v:"MODIFICĂRI ÎN ORAR – " + azi, s:10}], [], ["Față de versiunea:", v.nume], ["Celule schimbate:", D.length],
    ["Clase afectate:", [...new Set(D.map(x => x.c))].sort(ro).join(", ")]];
  const P0 = cerOreProf(v.orar), P1 = cerOreProf(state.orar);
  const profi = [...new Set([...D.flatMap(x => (x.v?.prof || []).map(q => q.p)), ...D.flatMap(x => (x.n?.prof || []).map(q => q.p))])].sort(ro);
  rez.push(["Profesori afectați:", profi.length + " – " + profi.map(scurt).join(", ")]);
  const i0 = cerIndicatori(v.orar), i1 = cerIndicatori(state.orar);
  rez.push([], [B("Indicator"), B("Înainte"), B("Acum")], ["Erori în Verificări", i0.err, i1.err], ["Zile în două locații (R2)", i0.r2, i1.r2], ["Ferestre la profesori (R13)", i0.fer, i1.fer], ["Suprapuneri / drum prea scurt cu Ghilea", i0.ghilea, i1.ghilea]);
  const act = state.cerinte.filter(c => c.activ);
  if(act.length){ rez.push([], [B("Cerințe active"), B("Respectată acum")]); const Pc = cerOreProf(state.orar); act.forEach(c => { const r = cerVerifica(c, state.orar, Pc); rez.push([cerDescrie(c), r.ok === null ? "nu se mută" : r.ok === "cat" ? "cât se poate – " + r.text : r.ok ? "da" : "NU – " + r.text]); }); }
  const cls = [[B("Clasa"), B("Ziua"), B("Ora"), B("Înainte"), B("Acum")], ...D.map(x => [x.c, x.z, x.h, txtCel(x.v), txtCel(x.n)])];
  const pp = [[B("Profesor"), B("Ziua"), B("Ora"), B("Înainte"), B("Acum")]];
  for(const p of profi) for(const z of ZILE){
    const ore = new Set([...(P0[p]?.[z] || []), ...(P1[p]?.[z] || [])].map(o => o.h));
    for(const h of [...ore].sort((a, b) => a - b)){
      const a = (P0[p]?.[z] || []).filter(o => o.h === h).map(o => `${o.c} – ${o.disc}`).join("; "), b = (P1[p]?.[z] || []).filter(o => o.h === h).map(o => `${o.c} – ${o.disc}`).join("; ");
      if(a !== b) pp.push([p, z, h, a || "liber", b || "liber"]);
    }
  }
  try{ await trimiteFisier(xlsx([{name:"Rezumat", rows:rez, widths:[44, 60, 14]}, {name:"Pe clasă", rows:cls, widths:[9, 11, 6, 50, 50]}, {name:"Pe profesor", rows:pp, widths:[28, 11, 6, 45, 45]}]), `Modificari orar ${dataFis()}.xlsx`); }
  catch(e){ toast("Exportul nu a reușit: " + e.message); }
}

/* ---------- TAB: Cerințe și recalculare ---------- */
let cerUI = {text:"", prop:null, neinteles:false, edit:null};
function cerInterpreteazaUI(){
  const t = ($("#cerText")?.value || "").trim(); cerUI.text = t;
  if(!t){ toast("Scrie întâi cerința."); return; }
  const r = cerInterpreteaza(t);
  if(r){ cerUI.prop = {tip:r.tip, p:cerCompleteaza(r.tip, r.p)}; cerUI.neinteles = false; }
  else { cerUI.prop = {tip:"prof_liber", p:cerCompleteaza("prof_liber", {})}; cerUI.neinteles = true; }
  cerUI.edit = null; render();
  setTimeout(() => $("#cerProp")?.scrollIntoView({behavior:"smooth", block:"nearest"}), 50);
}
function cerSchimbaTip(t){ cerUI.prop = {tip:t, p:cerCompleteaza(t, cerUI.prop?.p || {})}; render(); }
function cerSetP(k, v){ const p = cerUI.prop.p; p[k] = v; if(k === "clasa" && CER_TIPURI[cerUI.prop.tip].f.includes("disc")) cerUI.prop.p = cerCompleteaza(cerUI.prop.tip, p); render(); }
function cerComuta(k, v, on){ const p = cerUI.prop.p; const L = new Set(p[k] || []); on ? L.add(v) : L.delete(v);
  p[k] = k === "ore" || k === "oreOpt" ? [...L].sort((a, b) => a - b) : k === "zile" ? ZILE.filter(z => L.has(z)) : [...L].sort(ro);
  if(CER_TIPURI[cerUI.prop.tip].f.includes("zi") && k === "zile") p.zile = on ? [v] : p.zile; render(); }
function cerConfirma(){
  const pr = cerUI.prop; if(!pr) return;
  const p = pr.p, F = CER_TIPURI[pr.tip].f;
  if(F.includes("ore") && !p.ore?.length){ toast("Alege cel puțin o oră."); return; }
  if(F.includes("profi") && p.profi.length < 2){ toast("Alege cel puțin doi profesori."); return; }
  if((F.includes("zile") || F.includes("zi")) && !p.zile?.length){ toast("Alege cel puțin o zi."); return; }
  if(cerUI.edit){ const c = state.cerinte.find(x => x.id === cerUI.edit); Object.assign(c, {tip:pr.tip, p:clone(p)}); }
  else state.cerinte.push({id:cerId(), tip:pr.tip, p:clone(p), text:cerUI.text || "", activ:true, data:new Date().toISOString().slice(0, 10)});
  cerUI = {text:"", prop:null, neinteles:false, edit:null}; saveState(); render(); toast("Am adăugat cerința.");
}
function cerEditeaza(id){ const c = state.cerinte.find(x => x.id === id); cerUI = {text:c.text, prop:{tip:c.tip, p:clone(c.p)}, neinteles:false, edit:id}; render(); setTimeout(() => $("#cerProp")?.scrollIntoView({behavior:"smooth"}), 50); }
function cerSterge(id){ if(!confirm("Ștergi această cerință?")) return; state.cerinte = state.cerinte.filter(x => x.id !== id); saveState(); render(); }
function cerActiv(id, on){ const c = state.cerinte.find(x => x.id === id); c.activ = on; saveState(); render(); }
function cerSetRecalc(k, v){ state.meta.recalc[k] = v; saveState(); render(); }
function cerComutaClasa(c, on){ const L = new Set(state.meta.recalc.clase); on ? L.add(c) : L.delete(c); state.meta.recalc.clase = state.clase.map(x => x.id).filter(x => L.has(x)); saveState(); render(); }
function cerFormular(pr){
  const p = pr.p, F = CER_TIPURI[pr.tip].f;
  const sel = (k, opts, val) => `<select onchange="cerSetP('${k}', this.value)">${opts.map(o => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  const chk = (k, opts, vals, lab = x => x) => `<span class="row" style="gap:6px">${opts.map(o => `<label style="display:flex;gap:3px;align-items:center;margin:0;font-size:13px"><input type="checkbox" ${vals.includes(o) ? "checked" : ""} onchange="cerComuta('${k}', ${typeof o === "number" ? o : `'${esc(o)}'`}, this.checked)">${esc(lab(o))}</label>`).join("")}</span>`;
  const rows = [];
  rows.push(["Tipul", `<select onchange="cerSchimbaTip(this.value)">${Object.entries(CER_TIPURI).map(([k, t]) => `<option value="${k}" ${k === pr.tip ? "selected" : ""}>${esc(t.t)}</option>`).join("")}</select>`]);
  for(const f of F){
    if(f === "prof") rows.push(["Profesorul", sel("prof", cerProfi(), p.prof)]);
    if(f === "profi") rows.push(["Profesorii", `<div style="max-height:150px;overflow:auto;border:1px solid var(--border);border-radius:6px;padding:4px 6px">${chk("profi", cerProfi(), p.profi)}</div>`]);
    if(f === "clasa") rows.push(["Clasa", sel("clasa", state.clase.map(c => c.id), p.clasa)]);
    if(f === "disc") rows.push(["Disciplina", sel("disc", p.clasa ? cerDiscClasa(p.clasa) : cerToateDisc(), p.disc)]);
    if(f === "zile") rows.push(["Zilele", chk("zile", ZILE, p.zile)]);
    if(f === "zi") rows.push(["Ziua", `<select onchange="cerSetP('zile', [this.value])">${ZILE.map(z => `<option ${p.zile[0] === z ? "selected" : ""}>${z}</option>`).join("")}</select>`]);
    if(f === "ore") rows.push(["Orele", chk("ore", [1, 2, 3, 4, 5, 6, 7], p.ore)]);
    if(f === "oreOpt") rows.push(["Orele", chk("ore", [1, 2, 3, 4, 5, 6, 7], p.ore) + ` <span class="muted" style="font-size:12px">(nimic bifat = toată ziua)</span>`]);
    if(f === "n") rows.push(["Numărul", `<input type="number" min="1" max="7" value="${p.n}" style="width:70px" onchange="cerSetP('n', Math.max(1, +this.value || 1))">`]);
    if(f === "loc") rows.push(["Locația", sel("loc", ["Șendriceni", "Dorohoi"], p.loc)]);
  }
  return `<table style="width:auto">${rows.map(([a, b]) => `<tr><td class="muted" style="padding:4px 10px 4px 0;white-space:nowrap">${a}</td><td style="padding:4px 0">${b}</td></tr>`).join("")}</table>`;
}
function vCer(){
  cerInit(state);
  const o = state.meta.recalc, P = cerOreProf(state.orar);
  const ghC = ghileaConflicte(), nGh = Object.values(state.externe.ore || {}).reduce((s, L) => s + L.length, 0), nGhP = Object.keys(state.externe.ore || {}).length;
  const pr = cerUI.prop;
  let h = `<h2>Cerințe și recalculare</h2>
  <p class="muted">Scrii cerințele în cuvinte; aplicația spune ce a înțeles, iar tu confirmi. Apoi „Recalculează” caută singur un orar care le respectă pe toate, mutând cât mai puține ore. Totul merge fără internet și fără AI.</p>
  <div class="card"><h3>✍️ Scrie o cerință</h3>
    <div class="row"><input id="cerText" class="grow" style="min-width:240px;padding:8px" placeholder="de exemplu: Asaftei nu are ore miercuri" value="${esc(cerUI.text)}" onkeydown="if(event.key==='Enter')cerInterpreteazaUI()">
    <button class="btn" onclick="cerInterpreteazaUI()">Interpretează</button>
    <button class="btn sec" onclick="cerUI={text:'',prop:{tip:'prof_liber',p:cerCompleteaza('prof_liber',{})},neinteles:false,edit:null};render()">Aleg din liste</button></div>
    <details style="margin-top:6px"><summary class="muted" style="font-size:13px">Exemple de cerințe pe care le înțelege</summary><div class="muted" style="font-size:13px;line-height:1.7">
      „Asaftei nu are ore miercuri” · „Gheorghiescu joi doar ora 1” · „Fedor fără ora 7 luni” · „Botezatu joi și vineri de la prima oră” · „Scripcaru nu are mașină” · „Oprița marți doar la Dorohoi” · „Lungu nu merge la Dorohoi vineri” · „IX J matematica joi orele 4-5” · „X B rămâne cum e” · „XI K luni și miercuri rămâne” · „IX F miercuri ora 5 rămâne” · „IX F vineri liberă la ora 6” · „Țeoanu nu predă la XI J marți” · „la educație fizică o singură oră pe zi” · „cel puțin 3 din Gheorghiescu, Salabina, Țeoanu, Ciocan, Oprița, Grădinaru liberi miercuri orele 6-7 la Șendriceni”.</div></details>
    ${pr ? `<div id="cerProp" class="${cerUI.neinteles ? "banner" : "banda"}" style="display:block;margin-top:10px;padding:10px">
      ${cerUI.neinteles ? `<b>Nu am înțeles cerința.</b> Alege tipul și completează din liste:` : `<b>${cerUI.edit ? "Modifici:" : "Am înțeles:"}</b> ${esc(cerDescrie(pr))}`}
      <div style="margin-top:8px">${cerFormular(pr)}</div>
      ${!cerUI.neinteles ? `<div class="muted" style="font-size:12px;margin-top:4px">Dacă nu e ce ai vrut, corectează în liste – textul de sus se schimbă singur.</div>` : `<div style="font-size:13px;margin-top:4px">Se va adăuga: <b>${esc(cerDescrie(pr))}</b></div>`}
      <div class="row" style="margin-top:8px"><button class="btn" onclick="cerConfirma()">✓ ${cerUI.edit ? "Salvează" : "Da, adaug-o"}</button><button class="btn sec" onclick="cerUI.prop=null;cerUI.edit=null;render()">Renunță</button>
      <span class="muted" style="font-size:13px">Pe orarul de acum: ${(r => r.ok === null ? "– " + r.text : r.ok === "cat" ? "⚠ " + esc(r.text) : r.ok ? "✓ e deja respectată" : "✗ nu e respectată (" + esc(r.text) + ")")(cerVerifica(pr, state.orar, P))}</span></div>
    </div>` : ""}
  </div>`;
  const act = state.cerinte.filter(c => c.activ).length;
  h += `<div class="card"><h3>📋 Cerințele orarului <span class="muted">(${act} active din ${state.cerinte.length})</span></h3>
    ${state.cerinte.length ? state.cerinte.map(c => { const r = cerVerifica(c, state.orar, P); return `<div class="item" style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--border)">
      <input type="checkbox" ${c.activ ? "checked" : ""} title="activă" onchange="cerActiv('${c.id}', this.checked)" style="margin-top:3px">
      <div class="grow" style="${c.activ ? "" : "opacity:.5"}"><div>${esc(cerDescrie(c))}</div>${c.text ? `<div class="muted" style="font-size:12px">scris: „${esc(c.text)}”</div>` : ""}
        <div style="font-size:12px" class="${r.ok === false ? "rau" : r.ok === true ? "ok" : "muted"}">${r.ok === null ? "• " + r.text : r.ok === "cat" ? "⚠ " + esc(r.text) : r.ok ? "✓ respectată acum" : "✗ nerespectată acum: " + esc(r.text)}</div></div>
      <button class="btn sec mic" onclick="cerEditeaza('${c.id}')">✎</button><button class="btn sec mic" onclick="cerSterge('${c.id}')">✕</button></div>`; }).join("") : `<p class="muted">Încă nicio cerință.</p>`}
    <p class="muted" style="font-size:12px;margin-bottom:0">Mereu respectate la recalculare, fără să le scrii: ora 1 și fără ferestre la clase (R7), maximul de ore pe zi, fără suprapuneri, cel mult 2 ore pe zi din aceeași disciplină de cultură generală (R14), o singură mutare între locații pe zi (R15), timp de drum (R16; Ghilea–Șendriceni 5 minute), pachetele de 3+ ore (practica) și orele remediale nu se mută. Se urmăresc cât se poate: cât mai puține zile în două locații (R2), întâi Șendriceni apoi Dorohoi (R17), cât mai puține ferestre (R13).</p></div>`;
  h += `<div class="card"><h3>🏫 Orele de la Ghilea</h3>
    <p style="margin:4px 0">${nGh} ore la Ghilea, ${nGhP} profesori comuni. ${nGh ? (ghC.length ? `<b class="rau">✗ ${ghC.length} probleme pe orarul de acum:</b>` : `<b class="ok">✓ Pe orarul de acum: nicio suprapunere, timp de drum suficient.</b>`) : `<span class="muted">Nu sunt trecute.</span>`}</p>
    ${ghC.map(x => `<div class="rau" style="font-size:13px">${esc(x.text)}</div>`).join("")}
    <label style="display:flex;gap:6px;align-items:center;margin:6px 0 0"><input type="checkbox" ${state.externe.activ ? "checked" : ""} onchange="state.externe.activ=this.checked;saveState();render()"> folosește orele de la Ghilea la recalculare și în Verificări</label>
    <details><summary class="muted" style="font-size:13px">Vezi orele de la Ghilea pe profesori</summary><div style="font-size:13px">${Object.entries(state.externe.ore || {}).sort((a, b) => ro(a[0], b[0])).map(([p, L]) => `<div><b>${esc(p)}</b>: ${ZILE.map(z => { const o = L.filter(e => e[0] === z).map(e => e[1]).sort((a, b) => a - b); return o.length ? z.slice(0, 2) + " " + o.join(",") : ""; }).filter(Boolean).join(" · ")}</div>`).join("")}</div></details></div>`;
  // recalcularea
  const niv = [["zi", "Doar în aceeași zi (rapid, ~1 minut)"], ["clase", "Și dintr-o zi în alta, la clasele alese"], ["tot", "Tot orarul, între zile (lent – cel mai bun rezultat găsit în timpul dat)"]];
  h += `<div class="card"><h3>⚙️ Recalculează orarul</h3>
    <div style="margin:4px 0"><b style="font-size:13px">Ce se poate muta</b>${niv.map(([k, t]) => `<label style="display:flex;gap:6px;align-items:center;margin:3px 0"><input type="radio" name="niv" ${o.nivel === k ? "checked" : ""} onchange="cerSetRecalc('nivel','${k}')"> ${t}</label>`).join("")}</div>
    ${o.nivel === "clase" ? `<div class="row" style="gap:8px;margin:4px 0 8px 22px">${state.clase.map(c => `<label style="display:flex;gap:3px;align-items:center;margin:0;font-size:13px"><input type="checkbox" ${o.clase.includes(c.id) ? "checked" : ""} onchange="cerComutaClasa('${c.id}', this.checked)">${c.id}</label>`).join("")}</div>` : ""}
    <div class="row" style="margin:6px 0">
      <label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" ${o.zileFixe ? "checked" : ""} onchange="cerSetRecalc('zileFixe', this.checked)"> profesorii vin în aceleași zile ca acum</label>
      <label style="margin:0">Schimbări: <select onchange="cerSetRecalc('schimbari', this.value)">${Object.entries(RECALC_SCH).map(([k, v]) => `<option value="${k}" ${o.schimbari === k ? "selected" : ""}>${v.t}</option>`).join("")}</select></label>
      <label style="margin:0">Timp maxim: <select onchange="cerSetRecalc('timp', +this.value)">${[60, 120, 300, 600, 1200].map(s => `<option value="${s}" ${o.timp === s ? "selected" : ""}>${s < 120 ? s + " secunde" : s / 60 + " minute"}</option>`).join("")}</select></label>
    </div>`;
  if(!recalc || recalc.stare === "aplicat"){
    h += `<button class="btn" onclick="cerPornesteRecalc()">▶ Recalculează</button> <span class="muted" style="font-size:13px">${act} cerințe active${state.externe.activ ? " + orele de la Ghilea" : ""}</span>`;
    if(recalc?.stare === "aplicat") h += `<div class="banda" style="margin-top:10px">✓ Am aplicat orarul recalculat (${recalc.n} celule schimbate, galbene în orar). Versiunea de dinainte e în „Date și setări”. <button class="btn mic" onclick="excelModificari()">📊 Excel cu modificările</button></div>`;
  } else if(recalc.stare === "ruleaza"){
    h += `<div style="margin-top:8px"><b>Calculez…</b> <span id="recalcTimp">${Math.round((Date.now() - recalc.start) / 1000)} s</span> <span class="muted" style="font-size:12px">(${recalc.nv} variabile, ${recalc.nr} restricții)</span>
      <div style="height:8px;background:#eee;border-radius:4px;margin:6px 0;overflow:hidden"><div id="recalcBara" style="height:8px;width:0;background:var(--infield)"></div></div>
      <div id="recalcInfo" class="muted" style="font-size:12px;font-family:monospace;white-space:pre;overflow:hidden">${esc(recalc.info)}</div>
      <button class="btn sec mic" onclick="cerOpresteRecalc()">Oprește</button></div>`;
  } else if(recalc.stare === "eroare"){
    h += `<div class="banner" style="display:block;margin-top:8px"><b>Nu se poate calcula:</b>${recalc.erori.slice(0, 12).map(e => `<div style="font-size:13px">• ${esc(e)}</div>`).join("")}</div><button class="btn" onclick="cerPornesteRecalc()">▶ Încearcă din nou</button> <button class="btn sec" onclick="recalc=null;render()">Închide</button>`;
  } else if(recalc.stare === "gata"){
    const E = recalc.eval, a = E.inainte, b = E.dupa, rel = (x, y) => y < x ? `<b class="ok">${y}</b>` : y > x ? `<b class="rau">${y}</b>` : `${y}`;
    const nec = E.cer.filter(x => x.v.ok === false);
    h += `<div class="banda" style="display:block;margin-top:10px;padding:10px">
      <b>Rezultat (${recalc.sec} s${recalc.status === "Optimal" ? ", cel mai bun posibil" : ", cel mai bun găsit în timpul dat"}):</b> ${E.dif.length} celule schimbate.${recalc.libere.length && o.nivel === "zi" ? ` <span class="muted">Între zile s-au putut muta orele la: ${recalc.libere.join(", ")} (din cerințe).</span>` : ""}
      <table style="width:auto;margin:6px 0"><tr><th></th><th>Acum</th><th>După</th></tr>
      <tr><td>Erori în Verificări</td><td>${a.err}</td><td>${rel(a.err, b.err)}</td></tr><tr><td>Zile în două locații (R2)</td><td>${a.r2}</td><td>${rel(a.r2, b.r2)}</td></tr>
      <tr><td>Ferestre la profesori (R13)</td><td>${a.fer}</td><td>${rel(a.fer, b.fer)}</td></tr><tr><td>Probleme cu Ghilea</td><td>${a.ghilea}</td><td>${rel(a.ghilea, b.ghilea)}</td></tr></table>
      <div style="font-size:13px">${nec.length ? `<b class="rau">Cerințe nerespectate:</b> ${nec.map(x => esc(cerDescrie(x.c)) + " (" + esc(x.v.text) + ")").join("; ")}` : `<span class="ok">✓ Toate cerințele active sunt respectate.</span>`}</div>
      <details style="margin-top:6px"><summary style="font-size:13px">Lista schimbărilor (${E.dif.length})</summary>${E.dif.map(x => `<div style="font-size:12px">${esc(x.c)} · ${x.z}, ora ${x.h}: ${esc(txtCel(x.v))} → <b>${esc(txtCel(x.n))}</b></div>`).join("")}</details>
      <div class="row" style="margin-top:8px"><button class="btn" onclick="cerAplicaRecalc()" ${E.dif.length ? "" : "disabled"}>✓ Aplică în orar</button><button class="btn sec" onclick="recalc=null;render()">Renunță</button>
      <span class="muted" style="font-size:12px">La „Aplică”, orarul de acum se salvează întâi ca versiune (poți reveni).</span></div></div>`;
  }
  h += `<p class="muted" style="font-size:12px;margin:8px 0 0">„Doar în aceeași zi” păstrează câte ore are fiecare clasă în fiecare zi; e cel mai sigur și cel mai rapid. Celelalte variante pot muta orele între zile și pot dura mai mult – se oprește la timpul maxim, cu cel mai bun orar găsit până atunci.</p>
    <div style="margin-top:8px"><button class="btn sec mic" onclick="excelModificari()">📊 Excel cu modificările față de versiunea comparată</button></div></div>`;
  return h;
}
