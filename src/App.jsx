
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { evaluateFenCP, evalToPercent, isValidFen, moveIfLegal } from "./evaluator";
import { sMove, sCapture, sCheck, sMateLose } from "./sound";
import { io } from "socket.io-client";
import { clamp, fmtEval, sideToStr } from "./utils";

const START_FEN="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function randomRoomId(len = 6) { const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s=""; for(let i=0;i<len;i++) s+=chars[Math.floor(Math.random()*chars.length)]; return s; }

export default function App(){
  // Core state
  const [fen, setFen] = useState(START_FEN);
  const [fens, setFens] = useState([START_FEN]); // FEN stack for undo/redo
  const [history, setHistory] = useState([]);     // SAN history
  const [orientation, setOrientation] = useState("white");
  const [lastMoveSquares, setLastMoveSquares] = useState({});
  const [moveSquares, setMoveSquares] = useState({});
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [cpHeuristic, setCpHeuristic] = useState(0);
  const [evalFromEngine, setEvalFromEngine] = useState(true);
  const [boardWidth, setBoardWidth] = useState(560);

  // Modes
  const [mode, setMode] = useState("engine"); // engine | friend | room
  const [botElo, setBotElo] = useState(1200);

  // Online room
  const [roomId, setRoomId] = useState(() => new URLSearchParams(location.search).get("room") || "");
  const [roomRole, setRoomRole] = useState("spectator");
  const [roomLink, setRoomLink] = useState("");
  const socketRef = useRef(null);

  // Engine worker & settings
  const sfRef = useRef(null);
  const [sfReady, setSfReady] = useState(false);
  const [engineCfg, setEngineCfg] = useState({ skill: 8, threads: 1, hash: 64, limitStrength: true, elo: 1200, moveTime: 500 });

  // Analysis state
  const [review, setReview] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  // Layout sizing
  useEffect(()=>{
    function compute(){
      const evalCol=64, pad=24*2, toolbar=64;
      const W = Math.max(340, window.innerWidth - pad - evalCol);
      const H = Math.max(340, window.innerHeight - pad - toolbar - 120);
      setBoardWidth(Math.floor(Math.min(W,H)));
    }
    compute(); window.addEventListener("resize", compute);
    return ()=>window.removeEventListener("resize", compute);
  },[]);

  // Heuristic eval fallback
  useEffect(()=>{
    try { const v = evaluateFenCP(fen); setCpHeuristic(Number.isFinite(v)?v:0); } catch { setCpHeuristic(0); }
  },[fen]);

  // Engine worker
  useEffect(()=>{
    try {
      const w = new Worker('/engine/stockfish-worker.js');
      sfRef.current = w;
      w.onmessage = (e)=>{
        const d=e.data||{};
        if (d.type==='ready'){ setSfReady(true); w.postMessage({ type:'config', options: engineCfg }); }
      };
      w.postMessage({ type:'init' });
      return ()=>w.terminate();
    } catch {}
  },[]);

  // Apply engine config on change
  useEffect(()=>{
    if (!sfReady || !sfRef.current) return;
    sfRef.current.postMessage({ type:'config', options: engineCfg });
  },[engineCfg, sfReady]);

  // Engine eval for bar (optional)
  const [cpEngine, setCpEngine] = useState(0);
  useEffect(()=>{
    if (!evalFromEngine || !sfReady || !sfRef.current) { setCpEngine(cpHeuristic); return; }
    const w = sfRef.current;
    let last = 0;
    const handler=(e)=>{ const d=e.data||{}; if (d.type==='eval'){ last=d.cp; setCpEngine(d.cp); } };
    w.addEventListener('message', handler);
    w.postMessage({ type:'analyze', fen, movetime: clamp(engineCfg.moveTime, 200, 1500) });
    const t = setTimeout(()=>{ w.removeEventListener('message', handler); }, clamp(engineCfg.moveTime+1500, 500, 4000));
    return ()=>{ w.removeEventListener('message', handler); clearTimeout(t); };
  },[fen, evalFromEngine, sfReady, engineCfg.moveTime]);

  const cp = evalFromEngine && sfReady ? cpEngine : cpHeuristic;
  const percent = useMemo(()=> evalToPercent(cp), [cp]);
  const sideToMove = useMemo(()=>{ try{ return new Chess(fen).turn(); } catch { return 'w'; } }, [fen]);

  // Helpers
  const pushMove = (res)=>{
    const newFen = res.newFen;
    const newSAN = res.san;
    setFen(newFen);
    setHistory(h => [...h, newSAN]);
    setFens(F => [...F, newFen]);
    setSelectedSquare(null); setMoveSquares({});
    setLastMoveSquares({
      [res.move.from]: { background: "radial-gradient(circle, rgba(0,0,0,0.3) 18%, transparent 18%)", borderRadius: "50%" },
      [res.move.to]:   { background: "radial-gradient(circle, rgba(0,0,0,0.3) 18%, transparent 18%)", borderRadius: "50%" }
    });
  };

  const playSounds = (before, after, mv)=>{
    try { if (mv && mv.san && mv.san.includes("x")) sCapture(); else sMove(); if (after.isCheckmate()) sMateLose(); else if (after.isCheck()) sCheck(); } catch {}
  };

  // Moves
  const onDrop = (from, to) => {
    if (mode==='room' && socketRef.current && roomRole!=='spectator'){
      const g=new Chess(fen); const my=roomRole==='white'?'w':'b'; if(g.turn()!==my) return false;
    }
    const res = moveIfLegal(fen, from, to, "q"); if (!res.ok) return false;
    const gBefore=new Chess(fen), gAfter=new Chess(res.newFen); playSounds(gBefore,gAfter,res.move);
    pushMove(res);
    if (mode==='room' && socketRef.current && roomId){ const uci=res.move.from+res.move.to+(res.move.promotion||""); socketRef.current.emit("move",{roomId, uci}); }
    return true;
  };

  const onSquareClick = (sq) => {
    const g=new Chess(fen); const p=g.get(sq); const turn=g.turn();
    if (mode==='room' && roomRole!=='spectator'){ const my=roomRole==='white'?'w':'b'; if (turn!==my){ setSelectedSquare(null); setMoveSquares({}); return; } }
    if (p && p.color===turn){
      setSelectedSquare(sq);
      const legal=g.moves({square:sq, verbose:true});
      const m={ [sq]:{ background:"radial-gradient(circle, rgba(0,128,255,0.35) 60%, transparent 62%)", borderRadius:"50%" } };
      legal.forEach(mv=>{ m[mv.to] = { background:"radial-gradient(circle, rgba(0,0,0,0.25) 18%, transparent 20%)", borderRadius:"50%", boxShadow: mv.flags.includes('c') ? "inset 0 0 0 3px rgba(220,38,38,0.8)" : "none" }; });
      setMoveSquares(m);
      return;
    }
    if (selectedSquare){
      if (sq===selectedSquare){ setSelectedSquare(null); setMoveSquares({}); return; }
      const res=moveIfLegal(fen, selectedSquare, sq, "q"); if (res.ok){ const gBefore=new Chess(fen), gAfter=new Chess(res.newFen); playSounds(gBefore,gAfter,res.move); pushMove(res); return; }
      setSelectedSquare(null); setMoveSquares({}); return;
    }
    setSelectedSquare(null); setMoveSquares({});
  };

  const reset = () => { setFen(START_FEN); setFens([START_FEN]); setHistory([]); setLastMoveSquares({}); setMoveSquares({}); setSelectedSquare(null); };

  const undo = () => {
    // In engine mode: undo until it's *again* the human's turn (so two plies if bot already moved)
    const human = orientation==='white' ? 'w' : 'b';
    setFens(F => {
      let nf = [...F];
      if (nf.length <= 1) return nf;
      // always remove one ply
      nf.pop();
      if (mode==='engine'){
        const g = new Chess(nf[nf.length-1]);
        if (g.turn() !== human && nf.length > 1) nf.pop();
      }
      const newFen = nf[nf.length-1];
      setFen(newFen);
      // rebuild SAN from FEN list
      const g2 = new Chess(START_FEN); const list=[]; for (let i=1;i<nf.length;i++){ const prev=g2.fen(); const moves=g2.moves({ verbose:true }); const nextFen = nf[i]; // find which move produced nextFen
        let applied=null; for (const m of moves){ g2.move(m); if (g2.fen()===nextFen){ applied=m.san; applied && list.push(applied); break; } g2.undo(); }
      }
      setHistory(list);
      setSelectedSquare(null); setMoveSquares({}); setLastMoveSquares({});
      return nf;
    });
  };

  // Engine bot
  useEffect(()=>{
    if (mode!=='engine') return;
    const g = new Chess(fen); if (g.isGameOver()) return;
    const human = orientation==='white' ? 'w' : 'b';
    const bot = human === 'w' ? 'b' : 'w';
    if (g.turn() !== bot) return;
    const t = setTimeout(async () => {
      let uci = null;
      if (sfReady && sfRef.current){
        const w = sfRef.current;
        uci = await new Promise(resolve => {
          const handler=(e)=>{ const d=e.data||{}; if (d.type==='best'){ w.removeEventListener('message', handler); resolve(d.uci); } };
          w.addEventListener('message', handler);
          w.postMessage({ type:'best', fen, movetime: clamp(engineCfg.moveTime, 200, 2000) });
          setTimeout(()=>{ w.removeEventListener('message', handler); resolve(null); }, clamp(engineCfg.moveTime+1500, 500, 4000));
        });
      }
      if (!uci){
        // fallback: choose a random legal with mild preferences
        const moves = g.moves({ verbose:true });
        moves.sort((a,b)=> (b.flags.includes('c')?1:0) - (a.flags.includes('c')?1:0));
        const pick = moves[Math.floor(Math.random()*Math.min(moves.length, 4))];
        uci = pick.from + pick.to + (pick.promotion||"");
      }
      const from=uci.slice(0,2), to=uci.slice(2,4), promo=uci.slice(4,5)||"q";
      const res = moveIfLegal(fen, from, to, promo);
      if (res.ok){ const gBefore=new Chess(fen), gAfter=new Chess(res.newFen); playSounds(gBefore,gAfter,res.move); pushMove(res); }
    }, 300);
    return ()=>clearTimeout(t);
  },[fen, mode, orientation, sfReady, engineCfg.moveTime]);

  // Rooms
  useEffect(()=>{
    if (mode!=="room") return;
    const dev=location.port==="5173"; const url=dev?"http://localhost:3001":undefined;
    const s = io(url, { transports:["websocket"] });
    socketRef.current = s;
    const join=()=>{ if (!roomId) return; const desired=(roomRole==="white"||roomRole==="black")?roomRole:undefined; s.emit("join",{ roomId, color: desired }); };
    s.on("welcome", ({ color, fen:f, historySAN }) => { setRoomRole(color); setOrientation(color==="white"?"white":"black"); setFen(f); setHistory(historySAN||[]); const g=new Chess(START_FEN); const fstack=[START_FEN]; historySAN.forEach(san=>{ g.move(san); fstack.push(g.fen()); }); setFens(fstack); });
    s.on("state", ({ fen:f, historySAN, lastMove }) => { if (isValidFen(f)){ setFen(f); setHistory(historySAN||[]); const g=new Chess(START_FEN); const fstack=[START_FEN]; historySAN.forEach(san=>{ g.move(san); fstack.push(g.fen()); }); setFens(fstack);
      if (lastMove) setLastMoveSquares({ [lastMove.from]: { background: "radial-gradient(circle, rgba(0,0,0,0.3) 18%, transparent 18%)", borderRadius: "50%" }, [lastMove.to]: { background: "radial-gradient(circle, rgba(0,0,0,0.3) 18%, transparent 18%)", borderRadius: "50%" } });
    }});
    s.on("connect", join);
    return ()=>{ s.disconnect(); socketRef.current=null; };
  },[mode, roomId]);

  useEffect(()=>{
    if (mode!=="room") return;
    const url = new URL(location.href);
    if (roomId) url.searchParams.set("room", roomId); else url.searchParams.delete("room");
    setRoomLink(url.toString());
    window.history.replaceState({}, "", url);
  },[roomId, mode]);

  const createRoom=(pref="white")=>{ const id=randomRoomId(); setRoomId(id); setRoomRole(pref); setOrientation(pref==="white"?"white":"black"); };

  // Game Review (uses engine if available)
  const doReview = async () => {
    setReviewBusy(true); setReview(null);
    const g = new Chess(START_FEN);
    const items = [];
    const w = sfReady ? sfRef.current : null;
    let whiteLoss=0, blackLoss=0, whiteMoves=0, blackMoves=0;

    async function bestAt(f) {
      if (!w) return { cp: evaluateFenCP(f), uci: null, pv: "" };
      return await new Promise(resolve => {
        let lastEval=0, lastPV="";
        const handler=(e)=>{ const d=e.data||{}; if (d.type==='best'){ w.removeEventListener('message', handler); resolve({ cp: d.cp, uci: d.uci, pv: d.pv }); } if (d.type==='eval'){ lastEval=d.cp; lastPV=d.pv; } };
        w.addEventListener('message', handler);
        w.postMessage({ type:'best', fen: f, movetime: clamp(engineCfg.moveTime, 300, 1200) });
        setTimeout(()=>{ w.removeEventListener('message', handler); resolve({ cp:lastEval, uci:null, pv:lastPV }); }, clamp(engineCfg.moveTime+1500, 800, 4000));
      });
    }

    for (let i=0;i<history.length;i++){
      const before = g.fen();
      const side = g.turn(); // side to move
      const best = await bestAt(before); // engine's best eval from before
      const san = history[i];
      g.move(san);
      const after = g.fen();
      const afterEval = sfReady ? (await bestAt(after)).cp : evaluateFenCP(after);
      const loss = side==='w' ? (best.cp - afterEval) : (afterEval - best.cp); // positive = got worse for mover
      const absLoss = Math.max(-2000, Math.min(2000, loss));
      let tag="Best";
      if (absLoss >= 300) tag="Blunder"; else if (absLoss >= 100) tag="Mistake"; else if (absLoss >= 50) tag="Inaccuracy"; else if (absLoss >= 15) tag="Good"; else tag="Excellent";
      items.push({ moveNo: Math.floor(i/2)+1, side, san, loss: Math.round(absLoss), tag, bestmove: best.uci, pv: best.pv });

      if (side==='w'){ whiteMoves++; whiteLoss += Math.max(0, absLoss); } else { blackMoves++; blackLoss += Math.max(0, absLoss); }
    }
    const acplW = whiteMoves ? Math.round(whiteLoss/whiteMoves) : 0;
    const acplB = blackMoves ? Math.round(blackLoss/blackMoves) : 0;
    const accW = Math.max(0, Math.min(100, 100 - 0.5*acplW));
    const accB = Math.max(0, Math.min(100, 100 - 0.5*acplB));
    setReview({ items, acplW, acplB, accW, accB });
    setReviewBusy(false);
  };

  // UI
  return (<div className="page">
    <aside className="eval-col">
      <div className="eval-title">Eval</div>
      <div className="eval-bar">
        <div className="black" style={{ height: `${100-percent}%` }} />
        <div className="white" style={{ height: `${percent}%` }} />
      </div>
      <div className="eval-readout">{fmtEval(cp)}</div>
      <label className="engine-eval"><input type="checkbox" checked={evalFromEngine} onChange={e=>setEvalFromEngine(e.target.checked)} /> Engine</label>
    </aside>

    <main className="main">
      <div className="topbar">
        <div className="who">{sideToStr(sideToMove)} am Zug</div>
        <div className="spacer" />
        <div className="settings">
          <details>
            <summary>Engine-Settings ⚙️</summary>
            <div className="settings-grid">
              <label>Skill <input type="range" min="0" max="20" value={engineCfg.skill} onChange={e=>setEngineCfg(s=>({...s, skill: +e.target.value}))}/><span>{engineCfg.skill}</span></label>
              <label>Threads <input type="number" min="1" max="4" value={engineCfg.threads} onChange={e=>setEngineCfg(s=>({...s, threads: +e.target.value}))}/></label>
              <label>Hash (MB) <input type="number" min="16" max="512" step="16" value={engineCfg.hash} onChange={e=>setEngineCfg(s=>({...s, hash: +e.target.value}))}/></label>
              <label>LimitStrength <input type="checkbox" checked={engineCfg.limitStrength} onChange={e=>setEngineCfg(s=>({...s, limitStrength: e.target.checked}))}/></label>
              <label>Elo <input type="number" min="600" max="3000" step="50" value={engineCfg.elo} onChange={e=>setEngineCfg(s=>({...s, elo: +e.target.value}))}/></label>
              <label>MoveTime (ms) <input type="number" min="200" max="2000" step="50" value={engineCfg.moveTime} onChange={e=>setEngineCfg(s=>({...s, moveTime: +e.target.value}))}/></label>
            </div>
          </details>
        </div>
        <button onClick={()=>setOrientation(o=>o==='white'?'black':'white')}>Flip</button>
        <button onClick={undo} disabled={fens.length<=1}>{mode==='engine'?'Rückgängig (zu dir)':'Rückgängig'}</button>
        <button onClick={reset}>Neu</button>
      </div>

      <div className="board-row">
        <div className="board-wrap">
          <Chessboard
            position={isValidFen(fen)?fen:'start'}
            onPieceDrop={onDrop}
            onSquareClick={onSquareClick}
            boardOrientation={orientation}
            arePremovesAllowed
            showBoardNotation
            animationDuration={150}
            customBoardStyle={{ borderRadius: 16 }}
            customDarkSquareStyle={{ backgroundColor: "#769656" }}
            customLightSquareStyle={{ backgroundColor: "#eeeed2" }}
            customSquareStyles={{ ...lastMoveSquares, ...moveSquares }}
            boardWidth={boardWidth}
          />
        </div>
        <div className="sidebar">
          <div className="mode-box">
            <label>Modus:
              <select value={mode} onChange={e=>setMode(e.target.value)}>
                <option value="engine">Gegen Bot</option>
                <option value="friend">Gegen Freund (lokal)</option>
                <option value="room">Online-Raum</option>
              </select>
            </label>
            {mode==='room' && (<div className="room-box">
              {!roomId ? (<>
                <button onClick={()=>{ const id=randomRoomId(); setRoomId(id); setRoomRole('white'); setOrientation('white'); }}>Raum (du Weiß)</button>
                <button onClick={()=>{ const id=randomRoomId(); setRoomId(id); setRoomRole('black'); setOrientation('black'); }}>Raum (du Schwarz)</button>
              </>) : (<>
                <div>Raum: <code>{roomId}</code></div>
                <button onClick={()=>navigator.clipboard.writeText(roomLink)}>Link kopieren</button>
              </>)}
            </div>)}
            {mode==='engine' && (<label>Bot Stärke:
              <select value={botElo} onChange={e=>setBotElo(+e.target.value)}>
                <option value={900}>~900</option><option value={1000}>~1000</option><option value={1200}>~1200</option><option value={1400}>~1400</option><option value={1600}>~1600</option>
              </select>
            </label>)}
          </div>

          <div className="moves">
            <div className="title">Züge</div>
            <ol className="moves-list">
              {history.map((san, idx)=> <li key={idx}>{idx%2===0? Math.floor(idx/2)+1 + '. ': ''}{san}</li>)}
            </ol>
          </div>

          <div className="review-box">
            <button className="primary" disabled={reviewBusy || history.length===0} onClick={doReview}>{reviewBusy?'Analysiere…':'Game Review'}</button>
            {review && (<div className="review">
              <div className="acc">
                <div><strong>Accuracy Weiß:</strong> {review.accW.toFixed(1)}% (ACPL {review.acplW})</div>
                <div><strong>Accuracy Schwarz:</strong> {review.accB.toFixed(1)}% (ACPL {review.acplB})</div>
              </div>
              <div className="table">
                <div className="row head"><div>Zug</div><div>Seite</div><div>SAN</div><div>Eval Loss</div><div>Tag</div><div>Empfehlung</div></div>
                {review.items.map((it, i)=>(
                  <div key={i} className="row">
                    <div>{it.moveNo}</div>
                    <div>{sideToStr(it.side)}</div>
                    <div>{it.san}</div>
                    <div>{it.loss}</div>
                    <div className={`tag ${it.tag.toLowerCase()}`}>{it.tag}</div>
                    <div><code>{it.bestmove||''}</code></div>
                  </div>
                ))}
              </div>
            </div>)}
          </div>
        </div>
      </div>
    </main>
  </div>);
}
