
# Modern Chess Pro – Deploy & Usage

## Lokal (Entwicklung)
```bash
npm install           # kopiert NNUE-Engine (postinstall)
npm run dev           # startet Server + Vite
# Client: http://localhost:5173
# Server: http://localhost:3001
```

## Produktion (ein Prozess)
```bash
npm install
npm run build
npm start
# Öffne http://localhost:3001
```

## Render Deploy (Blueprint)
1. Push dieses Projekt in ein GitHub-Repo.
2. Render Dashboard → **New** → **Blueprint** → wähle dein Repo.
3. Render liest `render.yaml`, führt `npm install` (inkl. postinstall) und `npm run build` aus.
4. Nach dem Start bekommst du eine URL, z. B. `https://chess-pro.onrender.com`

## Online-Räume
- Erstelle im UI einen **Raum** → kopiere den Link (`?room=ABC123`) und schicke ihn deinem Freund.
- Räume werden auf dem Server persistiert (JSON-Datei).

## Engine
- Browser-Stockfish (NNUE) wird per npm geladen und beim Install nach `public/engine/` kopiert.
- Einstellungen im UI: **Skill**, **Threads**, **Hash**, **LimitStrength/Elo**, **MoveTime**.
- Eval-Bar kann Engine- oder Heuristik-basierend laufen (Schalter links).

## Game Review
- Click **Game Review**: Engine vergleicht jeden Zug mit Bestmove, berechnet Eval-Loss, taggt (Best/Excellent/Good/Inaccuracy/Mistake/Blunder) und zeigt Empfehlungen.
- Accuracy ≈ `100 - 0.5 * ACPL` (vereinfachte Näherung).

## Hinweise
- Falls `npm install` auf macOS wegen Linux-only Paketen meckert: nutze `npm install --no-optional`.
- Auf Render läuft alles im Linux-Container – kein Problem.
