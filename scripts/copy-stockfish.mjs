
import { promises as fs } from "fs";
import path from "path";
const root=process.cwd();
const nm=path.join(root,"node_modules","stockfish","src");
const out=path.join(root,"public","engine");
async function ensure(p){ try{ await fs.mkdir(p,{recursive:true}); }catch{} }
function pick(files){ const pref=[/stockfish-nnue-.*-lite-single-.*\.js$/i, /stockfish-nnue-.*-lite-.*\.js$/i, /stockfish-nnue-.*-single-.*\.js$/i, /stockfish-nnue-.*\.js$/i]; for(const r of pref){ const f=files.find(x=>r.test(x)); if(f) return f; } return files[0]; }
async function run(){ await ensure(out); let files=await fs.readdir(nm); files=files.filter(f=>f.endsWith(".js")); if(!files.length){ console.warn("[copy-stockfish] no JS files in",nm); return; } const js=pick(files); const wasm=js.replace(/\.js$/i,".wasm"); await fs.copyFile(path.join(nm,js), path.join(out,js)); try{ await fs.copyFile(path.join(nm,wasm), path.join(out,wasm)); } catch(e){ const ws=(await fs.readdir(nm)).filter(f=>f.endsWith(".wasm")); if(ws[0]) await fs.copyFile(path.join(nm,ws[0]), path.join(out,ws[0])); } await fs.writeFile(path.join(out,"manifest.json"), JSON.stringify({js, wasm}, null, 2)); console.log("[copy-stockfish] copied", js, "and", wasm); }
run().catch(e=>{ console.error("[copy-stockfish] failed", e); process.exit(0); });
