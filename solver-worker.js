// ORAR – calculul orarului cu HiGHS (WebAssembly), fără internet. Primește modelul în format LP.
importScripts("highs.js");
self.onmessage = async e => {
  try{
    let ultim = 0;
    const highs = await Module({
      locateFile: f => f,
      print: s => { const t = Date.now(); if(t - ultim > 700 && s && s.trim()){ ultim = t; self.postMessage({log: s.trim().slice(0, 140)}); } },
      printErr: () => {}
    });
    const r = highs.solve(e.data.lp, Object.assign({output_flag: true, log_to_console: true}, e.data.opt));
    let val = null;
    if(r.Columns && r.Status !== "Infeasible"){
      const n = Object.keys(r.Columns).length; val = new Float64Array(n); let ok = false;
      for(const k in r.Columns){ const p = r.Columns[k].Primal; if(p !== undefined && p !== null){ val[+k.slice(1)] = p; ok = true; } }
      if(!ok) val = null;
    }
    self.postMessage({ok: true, status: r.Status, obj: r.ObjectiveValue, val});
  }catch(err){ self.postMessage({ok: false, err: String(err && err.message || err)}); }
};
