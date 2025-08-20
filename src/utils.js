
export function clamp(n, a, b){ return Math.min(b, Math.max(a, n)); }
export function fmtEval(cp){ if (cp > 3000) return "+M"; if (cp < -3000) return "-M"; return (cp/100).toFixed(2); }
export function sideToStr(t){ return t==='w'?'Weiß':'Schwarz'; }
