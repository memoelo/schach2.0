
import { Chess } from "chess.js";
export const PIECE_VALUE = { p:100, n:320, b:330, r:500, q:900, k:0 };
const PST = {
  p:[0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,27,27,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0],
  n:[-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
  b:[-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
  r:[0,0,0,5,5,0,0,0,-5,10,10,10,10,10,10,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,5,10,10,10,10,10,10,5,0,0,0,0,0,0,0,0],
  q:[-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
  k:[-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20]
};
export function isValidFen(fen){ try{ const g=new Chess(fen); return !!g && typeof g.fen()==="string"; }catch{ return false; } }
export function moveIfLegal(fen, from, to, promotion="q"){ try{ const g=new Chess(fen); const mv=g.move({from,to,promotion}); if(!mv) return {ok:false}; return {ok:true,newFen:g.fen(),move:mv,history:g.history(), san: mv.san}; }catch{ return {ok:false}; } }
export function evaluateFenCP(fen){
  try{ const g=new Chess(fen); if(g.isCheckmate()) return g.turn()==="w"?-9999:9999; if(g.isDraw()) return 0;
    let score=0; const b=g.board();
    for(let r=0;r<8;r++){ for(let c=0;c<8;c++){ const sq=b[r][c]; if(!sq) continue;
      const idx=r*8+c, base=PIECE_VALUE[sq.type]||0, pst=PST[sq.type]?PST[sq.type][sq.color==="w"?idx:63-idx]:0;
      score += sq.color==="w"? (base+pst): -(base+pst);
    }}
    const mobility=g.moves().length;
    score += (g.turn()==="w"?1:-1)*0.5*mobility;
    return Math.round(score);
  }catch{ return 0; }
}
export function evalToPercent(cp){ const x=Math.max(-2000,Math.min(2000,cp??0)); return 50 + (Math.atan(x/350)*(100/Math.PI)); }
