
let ACtx;
function ctx(){ if(!ACtx){ const A=window.AudioContext||window.webkitAudioContext; ACtx=new A(); } return ACtx; }
function envNode(ac, attack=0.001, decay=0.12, sustain=0.0){ const g=ac.createGain(); const t=ac.currentTime; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.7, t+attack); g.gain.exponentialRampToValueAtTime(Math.max(0.0001,sustain), t+attack+decay); return g; }
function woodClick(freq=320){ const ac=ctx(); const o=ac.createOscillator(); o.type="triangle"; o.frequency.value=freq; const bpf=ac.createBiquadFilter(); bpf.type="bandpass"; bpf.frequency.value=1200; bpf.Q.value=8; const env=envNode(ac,0.001,0.09,0.0001); o.connect(bpf).connect(env).connect(ac.destination); o.start(); o.stop(ac.currentTime+0.12); }
function thock(){ const ac=ctx(); const o=ac.createOscillator(); o.type="square"; o.frequency.value=180; const lp=ac.createBiquadFilter(); lp.type="lowpass"; lp.frequency.value=900; lp.Q.value=0.7; const env=envNode(ac,0.002,0.14,0.0001); o.connect(lp).connect(env).connect(ac.destination); o.start(); o.stop(ac.currentTime+0.16); }
function bell(){ const ac=ctx(); const o=ac.createOscillator(); o.type="sine"; o.frequency.value=880; const o2=ac.createOscillator(); o2.type="sine"; o2.frequency.value=1320; const g=envNode(ac,0.002,0.25,0.0001); o.connect(g); o2.connect(g); g.connect(ac.destination); o.start(); o2.start(); o.stop(ac.currentTime+0.28); o2.stop(ac.currentTime+0.28); }
function lose(){ const ac=ctx(); const o=ac.createOscillator(); o.type="sawtooth"; const g=envNode(ac,0.005,0.7,0.0001); o.connect(g).connect(ac.destination); o.frequency.setValueAtTime(600, ac.currentTime); o.frequency.exponentialRampToValueAtTime(90, ac.currentTime+0.7); o.start(); o.stop(ac.currentTime+0.72); }
export function sMove(){ woodClick(300); }
export function sCapture(){ thock(); }
export function sCheck(){ bell(); }
export function sMateLose(){ lose(); }
