import express from "express";
import http from "http";
import { Server as IOServer } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import { Chess } from "chess.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new IOServer(server, { cors: { origin: ["http://localhost:5173","http://127.0.0.1:5173"], methods: ["GET","POST"] } });

const PORT = process.env.PORT || 3001;
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const ROOMS_FILE = path.join(__dirname, "rooms.json");
let rooms = {}; try { if (fs.existsSync(ROOMS_FILE)) rooms = JSON.parse(fs.readFileSync(ROOMS_FILE,"utf8")) || {}; } catch {}
const saveRooms = () => { try { fs.writeFileSync(ROOMS_FILE, JSON.stringify(rooms,null,2)); } catch {} };

const ensureRoom = id => rooms[id] ||= { fen: START_FEN, historySAN: [], fens: [START_FEN], players: { white:null, black:null }, createdAt: Date.now(), lastActivity: Date.now() };
const assignColor = (room, wish) => { if (wish==="white" && !room.players.white) return "white"; if (wish==="black" && !room.players.black) return "black"; if (!room.players.white) return "white"; if (!room.players.black) return "black"; return "spectator"; };

io.on("connection", (socket) => {
  let joined=null, myColor="spectator";
  socket.on("join", ({ roomId, color }) => {
    if (!roomId) return;
    const room = ensureRoom(roomId);
    const assigned = assignColor(room, color);
    myColor = assigned;
    if (assigned !== "spectator") room.players[assigned] = socket.id;
    room.lastActivity = Date.now();
    joined = roomId;
    socket.join(roomId);
    saveRooms();
    socket.emit("welcome", { roomId, color: assigned, fen: room.fen, historySAN: room.historySAN });
    socket.to(roomId).emit("presence", { type: "join", color: assigned });
  });

  socket.on("move", ({ roomId, uci }) => {
    const room = rooms[roomId]; if (!room || !uci) return;
    const g = new Chess(room.fen);
    const from = uci.slice(0,2), to=uci.slice(2,4), promo = uci.slice(4,5) || "q";
    const mv = g.move({ from, to, promotion: promo }); if (!mv) return;
    room.fen = g.fen();
    room.historySAN = g.history(); // SAN
    room.fens = [START_FEN]; const gr = new Chess(START_FEN); room.historySAN.forEach(s=>{ gr.move(s); room.fens.push(gr.fen()); });
    room.lastActivity = Date.now(); saveRooms();
    io.to(roomId).emit("state", { fen: room.fen, historySAN: room.historySAN, lastMove:{ from: mv.from, to: mv.to, promotion: mv.promotion || null } });
  });

  socket.on("reset", ({ roomId }) => {
    const room = rooms[roomId]; if (!room) return;
    const g = new Chess(START_FEN); room.fen=g.fen(); room.historySAN=g.history(); room.fens=[START_FEN]; room.lastActivity=Date.now(); saveRooms();
    io.to(roomId).emit("state", { fen: room.fen, historySAN: room.historySAN });
  });

  socket.on("disconnect", () => {
    if (joined && rooms[joined]) {
      const room = rooms[joined];
      for (const c of ["white","black"]) if (room.players[c]===socket.id) room.players[c]=null;
      room.lastActivity = Date.now(); saveRooms();
      socket.to(joined).emit("presence", { type: "leave", color: myColor });
    }
  });
});

const distPath = path.join(__dirname, "..", "dist");
if (fs.existsSync(distPath)) { app.use(express.static(distPath)); app.get("*", (req,res)=>res.sendFile(path.join(distPath,"index.html"))); }
else { app.get("/", (req,res)=>res.type("text/plain").send("Dev: Vite auf http://localhost:5173   (nutze `npm run dev`)")); }

server.listen(PORT, ()=>console.log("Server listening on http://localhost:"+PORT));