import { useState, useEffect, useRef, useCallback } from "react";
import "./index.css";
import { network, type RoomData, type ScoreEntry } from "./game/Network";
import { Game } from "./game/Game";

type Screen = "lobby" | "waiting" | "game";

interface KillEntry { id: number; msg: string; }
let killIdCounter = 0;

const isMobile = () =>
  window.matchMedia("(max-width: 800px)").matches ||
  ("ontouchstart" in window && navigator.maxTouchPoints > 0);

const JOYSTICK_RADIUS = 55;

export default function App() {
  const [screen, setScreen] = useState<Screen>("lobby");
  const [playerName, setPlayerName] = useState("");
  const [joinRoomId, setJoinRoomId] = useState("");
  const [room, setRoom] = useState<RoomData | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  const [health, setHealth] = useState(100);
  const [isDead, setIsDead] = useState(false);
  const [kills, setKills] = useState<KillEntry[]>([]);
  const [scores, setScores] = useState<ScoreEntry[]>([]);
  const [showScore, setShowScore] = useState(false);
  const [showClickToPlay, setShowClickToPlay] = useState(true);
  const [showDamageFlash, setShowDamageFlash] = useState(false);
  const [mobile] = useState(isMobile);

  const [joystick, setJoystick] = useState({
    active: false, baseX: 0, baseY: 0, thumbX: 0, thumbY: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);

  const joyStateRef = useRef({ active: false, baseX: 0, baseY: 0, curX: 0, curY: 0, touchId: -1 });
  const lookStateRef = useRef({ active: false, lastX: 0, lastY: 0, touchId: -1 });

  useEffect(() => {
    const u1 = network.on("connected", () => setConnected(true));
    const u2 = network.on("disconnected", () => setConnected(false));
    setConnected(network.connected);
    return () => { u1(); u2(); };
  }, []);

  useEffect(() => {
    const u1 = network.on<{ room: RoomData }>("room_created", ({ room }) => { setRoom(room); setScreen("waiting"); setError(""); });
    const u2 = network.on<{ room: RoomData }>("room_joined",  ({ room }) => { setRoom(room); setScreen("waiting"); setError(""); });
    const u3 = network.on<{ room: RoomData }>("room_updated", ({ room }) => { setRoom({ ...room }); });
    const u4 = network.on<{ room: RoomData }>("game_started", ({ room }) => { setRoom({ ...room }); setScreen("game"); });
    const u5 = network.on<{ message: string }>("error", ({ message }) => setError(message));
    return () => { u1(); u2(); u3(); u4(); u5(); };
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (screen === "game" && e.code === "Tab") { e.preventDefault(); setShowScore(true); } };
    const up   = (e: KeyboardEvent) => { if (e.code === "Tab") setShowScore(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [screen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const r = params.get("room");
    if (r) setJoinRoomId(r);
  }, []);

  useEffect(() => {
    if (screen !== "game" || !canvasRef.current || gameRef.current) return;

    const game = new Game(canvasRef.current, room?.id ?? "", playerName || "Ghost", {
      onHealthChange: (hp) => {
        setHealth((prev) => { if (hp < prev) { setShowDamageFlash(true); setTimeout(() => setShowDamageFlash(false), 350); } return hp; });
      },
      onKillFeed: (msg) => {
        const id = ++killIdCounter;
        setKills((prev) => [...prev.slice(-4), { id, msg }]);
        setTimeout(() => setKills((prev) => prev.filter((k) => k.id !== id)), 4000);
      },
      onDeath:   () => setIsDead(true),
      onRespawn: () => { setIsDead(false); setHealth(100); if (!mobile) setShowClickToPlay(true); },
      onScoreUpdate: (s) => setScores(s),
      onLockChange:  (locked) => { if (!mobile) setShowClickToPlay(!locked); },
    });
    gameRef.current = game;

    if (mobile) {
      setShowClickToPlay(false);
    }

    return () => { gameRef.current?.dispose(); gameRef.current = null; };
  }, [screen]);

  const handleCreate = () => {
    if (!playerName.trim()) { setError("Enter your callsign first"); return; }
    setError(""); network.createRoom(playerName.trim());
  };
  const handleJoin = () => {
    if (!playerName.trim()) { setError("Enter your callsign first"); return; }
    if (!joinRoomId.trim()) { setError("Enter a room code"); return; }
    setError(""); network.joinRoom(joinRoomId.trim().toUpperCase().replace(/-/g, "").substring(0, 8), playerName.trim());
  };
  const handleStart = () => { if (room) network.startGame(room.id); };
  const handleCopy  = () => {
    navigator.clipboard.writeText(`${window.location.origin}?room=${room?.id}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const onJoyStart = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    const touch = e.changedTouches[0];
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const bx = touch.clientX - rect.left;
    const by = touch.clientY - rect.top;
    joyStateRef.current = { active: true, baseX: bx, baseY: by, curX: bx, curY: by, touchId: touch.identifier };
    setJoystick({ active: true, baseX: bx, baseY: by, thumbX: bx, thumbY: by });
  }, []);

  const onJoyMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    const s = joyStateRef.current;
    if (!s.active) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== s.touchId) continue;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const cx = t.clientX - rect.left;
      const cy = t.clientY - rect.top;
      const dx = cx - s.baseX;
      const dy = cy - s.baseY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const clamped = Math.min(dist, JOYSTICK_RADIUS);
      const angle = Math.atan2(dy, dx);
      const tx = s.baseX + Math.cos(angle) * clamped;
      const ty = s.baseY + Math.sin(angle) * clamped;
      const nx = clamped > 0 ? (Math.cos(angle) * clamped) / JOYSTICK_RADIUS : 0;
      const nz = clamped > 0 ? (Math.sin(angle) * clamped) / JOYSTICK_RADIUS : 0;
      joyStateRef.current.curX = cx; joyStateRef.current.curY = cy;
      setJoystick((prev) => ({ ...prev, thumbX: tx, thumbY: ty }));
      gameRef.current?.setMobileMove(nx, nz);
    }
  }, []);

  const onJoyEnd = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    joyStateRef.current.active = false;
    setJoystick((prev) => ({ ...prev, active: false }));
    gameRef.current?.setMobileMove(0, 0);
  }, []);

  const onLookStart = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    if (lookStateRef.current.active) return;
    const touch = e.changedTouches[0];
    lookStateRef.current = { active: true, lastX: touch.clientX, lastY: touch.clientY, touchId: touch.identifier };
  }, []);

  const onLookMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    const s = lookStateRef.current;
    if (!s.active) return;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier !== s.touchId) continue;
      const dx = t.clientX - s.lastX;
      const dy = t.clientY - s.lastY;
      s.lastX = t.clientX; s.lastY = t.clientY;
      gameRef.current?.applyMobileLook(dx, dy);
    }
  }, []);

  const onLookEnd = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === lookStateRef.current.touchId) {
        lookStateRef.current.active = false;
      }
    }
  }, []);

  const hpColor = health > 60 ? "#00ff88" : health > 30 ? "#ffaa00" : "#ff1144";

  if (screen === "lobby") return (
    <>
      <div className="scan-line" />
      <div className="lobby">
        <h1 className="game-title">EON ARENA</h1>
        <p className="game-subtitle">// Multiplayer Arena Combat //</p>
        <div className="glass-card">
          <div className="card-label">Player Identity</div>
          <div className="input-group">
            <label className="input-label">Callsign</label>
            <input className="neon-input" type="text" placeholder="Enter your name"
              value={playerName} maxLength={16}
              onChange={(e) => setPlayerName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()} />
          </div>
          <button className="btn btn-primary" onClick={handleCreate} disabled={!connected}>
            {connected ? "Create Private Room" : "Connecting..."}
          </button>
          <div className="divider">
            <div className="divider-line" />
            <span className="divider-text">or join</span>
            <div className="divider-line" />
          </div>
          <div className="input-group">
            <label className="input-label">Room Code</label>
            <input className="neon-input" type="text" placeholder="Enter room code"
              value={joinRoomId} maxLength={8}
              onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && handleJoin()} />
          </div>
          <button className="btn btn-secondary" onClick={handleJoin} disabled={!connected || !joinRoomId.trim()}>
            Join Room
          </button>
          {error && <div className="error-msg">⚠ {error}</div>}
        </div>
      </div>
    </>
  );

  if (screen === "waiting") {
    const isHost = room?.hostId === network.id;
    const canStart = (room?.players.length ?? 0) >= 2;
    return (
      <>
        <div className="scan-line" />
        <div className="lobby">
          <h1 className="game-title">EON ARENA</h1>
          <p className="game-subtitle">// Waiting Room //</p>
          <div className="glass-card">
            <div className="card-label">Room {room?.id}</div>
            <div className="room-url" onClick={handleCopy} title="Click to copy">
              <span className="room-url-text">{window.location.origin}?room={room?.id}</span>
              <span className="copy-icon">{copied ? "✓ Copied" : "⎘ Copy"}</span>
            </div>
            <div className="input-label" style={{ marginBottom: "0.75rem" }}>Players ({room?.players.length}/8)</div>
            <ul className="player-list">
              {room?.players.map((p) => (
                <li className="player-item" key={p.id}>
                  <div className="player-dot" />
                  <span>{p.name}</span>
                  {p.id === room.hostId && <span className="player-host-tag">HOST</span>}
                </li>
              ))}
            </ul>
            {!canStart && (
              <div className="waiting-msg">
                Waiting for players<span className="dot-anim" /><br />
                <span style={{ opacity: 0.6 }}>Need at least 2 players to start</span>
              </div>
            )}
            {isHost
              ? <button className="btn btn-success" onClick={handleStart} disabled={!canStart}>Launch Match</button>
              : <div className="waiting-msg" style={{ textAlign: "center" }}>Waiting for host to start<span className="dot-anim" /></div>
            }
            {error && <div className="error-msg">⚠ {error}</div>}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="game-container">
      <canvas ref={canvasRef} className="game-canvas" />

      <div className="hud">
        {!isDead && (
          <div className="crosshair">
            <div className="ch-line ch-h ch-left" />
            <div className="ch-line ch-h ch-right" />
            <div className="ch-line ch-v ch-top" />
            <div className="ch-line ch-v ch-bottom" />
            <div className="ch-dot" />
          </div>
        )}

        <div className="health-bar-container">
          <div className="health-label">HEALTH</div>
          <div className="health-number" style={{ color: hpColor }}>{health}</div>
          <div className="health-track">
            <div className="health-fill" style={{ width: `${health}%`, background: hpColor, boxShadow: `0 0 8px ${hpColor}` }} />
          </div>
        </div>

        <div className="kill-feed">
          {kills.map((k) => <div className="kill-entry" key={k.id}>{k.msg}</div>)}
        </div>

        <div className="corner-info">
          <div>ROOM <span className="hl">{room?.id}</span></div>
          <div>PLAYERS <span className="hl">{room?.players.length}</span></div>
        </div>

        {!mobile && (
          <div className="controls-hint">
            <div>WASD — Move</div>
            <div>MOUSE — Look</div>
            <div>SPACE — Jump</div>
            <div>CLICK — Shoot</div>
            <div>TAB — Scoreboard</div>
          </div>
        )}

        {showDamageFlash && <div className="damage-flash" key={Date.now()} />}

        {isDead && (
          <div className="death-screen">
            <div className="death-title">ELIMINATED</div>
            <div className="death-subtitle">Respawning in 3 seconds</div>
            <div className="respawn-bar-container">
              <div className="respawn-bar-track">
                <div className="respawn-bar-fill" key={Date.now()} />
              </div>
            </div>
          </div>
        )}

        {showScore && scores.length > 0 && (
          <div className="scoreboard">
            <div className="scoreboard-title">— Scoreboard —</div>
            {[...scores].sort((a, b) => b.kills - a.kills).map((s) => (
              <div className="score-row" key={s.id}>
                <span className="score-name" style={{ color: s.id === network.id ? "var(--cyan)" : "white" }}>
                  {s.id === network.id ? "▶ " : "  "}{s.name}
                </span>
                <span className="score-kd">{s.kills}K / {s.deaths}D</span>
              </div>
            ))}
          </div>
        )}

        {!mobile && !isDead && showClickToPlay && (
          <div className="click-to-play" onClick={() => gameRef.current?.requestLock()}>
            <div className="ctp-inner">
              <div className="ctp-title">Click to Play</div>
              <div className="ctp-sub">Mouse captured — ESC to release</div>
            </div>
          </div>
        )}
      </div>

      {mobile && !isDead && (
        <div className="mobile-controls">
          <div
            className="joystick-zone"
            onTouchStart={onJoyStart}
            onTouchMove={onJoyMove}
            onTouchEnd={onJoyEnd}
            onTouchCancel={onJoyEnd}
          >
            {joystick.active && (
              <>
                <div className="joystick-base" style={{ left: joystick.baseX, top: joystick.baseY }} />
                <div className="joystick-thumb" style={{ left: joystick.thumbX, top: joystick.thumbY }} />
              </>
            )}
          </div>

          <div
            className="look-zone"
            onTouchStart={onLookStart}
            onTouchMove={onLookMove}
            onTouchEnd={onLookEnd}
            onTouchCancel={onLookEnd}
          />
        </div>
      )}

      {mobile && !isDead && (
        <div className="action-buttons">
          <button
            className="touch-btn touch-btn-score"
            onTouchStart={(e) => { e.preventDefault(); setShowScore(true); }}
            onTouchEnd={(e) => { e.preventDefault(); setShowScore(false); }}
          >
            <div className="btn-icon">☰</div>
            <div>SCORE</div>
          </button>
          <button
            className="touch-btn touch-btn-jump"
            onTouchStart={(e) => { e.preventDefault(); gameRef.current?.triggerJump(); }}
          >
            <div className="btn-icon">↑</div>
            <div>JUMP</div>
          </button>
          <button
            className="touch-btn touch-btn-shoot"
            onTouchStart={(e) => { e.preventDefault(); gameRef.current?.doShoot(); }}
          >
            <div className="btn-icon">⊕</div>
            <div>FIRE</div>
          </button>
        </div>
      )}

      <div className="scan-line" />
    </div>
  );
}
