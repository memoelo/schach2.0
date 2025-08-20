
let sf=null, ready=false;
let currentOptions = { skill: 8, threads: 1, hash: 64, limitStrength: true, elo: 1200 };

async function loadEngine(){
  try{
    const res = await fetch('/engine/manifest.json', { cache:'no-store' });
    if(!res.ok) throw new Error('manifest.json not found');
    const { js } = await res.json();
    importScripts('/engine/'+js);
    if (self.STOCKFISH) sf = self.STOCKFISH();
    if (!sf) throw new Error('Stockfish not initialized');
    sf.onmessage = (e)=>{};
    ready = true;
    postMessage({ type:'ready' });
  }catch(e){ postMessage({ type:'error', message: String(e.message||e) }); }
}

function parseScore(tokens){ const i=tokens.indexOf('score'); if(i>=0 && i+2<tokens.length){ if(tokens[i+1]==='cp') return parseInt(tokens[i+2],10); if(tokens[i+1]==='mate'){ const m=parseInt(tokens[i+2],10); return m>0?32767:-32767; } } return 0; }

function applyOptions(){
  if (!sf) return;
  sf.postMessage('uci');
  sf.postMessage('setoption name Skill Level value ' + (currentOptions.skill|0));
  sf.postMessage('setoption name Threads value ' + (currentOptions.threads|0));
  sf.postMessage('setoption name Hash value ' + (currentOptions.hash|0));
  sf.postMessage('setoption name UCI_LimitStrength value ' + (currentOptions.limitStrength ? 'true' : 'false'));
  if (currentOptions.limitStrength) sf.postMessage('setoption name UCI_Elo value ' + (currentOptions.elo|0));
}

self.onmessage=(msg)=>{
  const d=msg.data||{};
  if(d.type==='init'){ if(ready){ postMessage({type:'ready'}); return;} loadEngine(); return; }
  if(d.type==='config'){ currentOptions = { ...currentOptions, ...d.options }; if (ready) applyOptions(); return; }
  if(!ready){ postMessage({type:'error', message:'Engine not ready'}); return; }

  if(d.type==='go'){ const { fen, movetime=600 } = d; applyOptions(); sf.postMessage('ucinewgame'); sf.postMessage('position fen '+fen); sf.postMessage('go movetime '+movetime);
    const h=(e)=>{ const line=String(e.data||''); if(line.startsWith('bestmove')){ const uci=line.split(' ')[1]; postMessage({type:'bestmove', uci}); sf.removeEventListener('message',h);} }; sf.addEventListener('message',h); return; }

  if(d.type==='best'){ const { fen, movetime=600 } = d; applyOptions(); sf.postMessage('ucinewgame'); sf.postMessage('position fen '+fen); let lastEval=0, lastPV=''; sf.postMessage('go movetime '+movetime);
    const h=(e)=>{ const l=String(e.data||''); if(l.startsWith('info ')){ const tok=l.split(' '); const cp=parseScore(tok); if (!Number.isNaN(cp)) lastEval=cp; const pvIdx=tok.indexOf('pv'); if(pvIdx>=0) lastPV = tok.slice(pvIdx+1).join(' '); }
      if(l.startsWith('bestmove')){ const uci=l.split(' ')[1]; postMessage({type:'best', uci, cp:lastEval, pv:lastPV}); sf.removeEventListener('message',h); } }; sf.addEventListener('message',h); return; }

  if(d.type==='analyze'){ const { fen, movetime=600 } = d; applyOptions(); sf.postMessage('ucinewgame'); sf.postMessage('position fen '+fen); sf.postMessage('go movetime '+movetime);
    const h=(e)=>{ const l=String(e.data||''); if(l.startsWith('info ')){ const tok=l.split(' '); const cp=parseScore(tok); const pvIdx=tok.indexOf('pv'); const pv=pvIdx>=0?tok.slice(pvIdx+1).join(' '):''; postMessage({type:'eval', cp, pv}); } if(l.startsWith('bestmove')){ sf.removeEventListener('message',h);} }; sf.addEventListener('message',h); return; }
};
