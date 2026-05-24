import { useState, useEffect, useRef, useCallback } from "react";
import "./index.css";
import { network, type RoomData, type ScoreEntry } from "./game/Network";
import { Game } from "./game/Game";

type Screen = "lobby" | "waiting" | "game";

interface KillEntry {
  id: number;
  msg: string;
}

let killIdCounter = 0;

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
  const [prevHealth, setPrevHealth] = useState(100);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);

  useEffect(() => {
    const url = network.on("connected", () => setConnected(true));
    const url2 = network.on("disconnected", () => setConnected(false));
    setConnected(network.connected);
    return () => { url(); url2(); };
  }, []);

  useEffect(() => {
    const u1 = network.on<{ roomId: string; room: RoomData }>("room_created", ({ room }) => {
      setRoom(room);
      setScreen("waiting");
      setError("");
    });
    const u2 = network.on<{ roomId: string; room: RoomData }>("room_joined", ({ room }) => {
      setRoom(room);
      setScreen("waiting");
      setError("");
    });
    const u3 = network.on<{ room: RoomData }>("room_updated", ({ room }) => {
      setRoom({ ...room });
    });
    const u4 = network.on<{ room: RoomData }>("game_started", ({ room }) => {
      setRoom({ ...room });
      setScreen("game");
    });
    const u5 = network.on<{ message: string }>("error", ({ message }) => {
      setError(message);
    });
    return () => { u1(); u2(); u3(); u4(); u5(); };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (screen === "game" && e.code === "Tab") {
        e.preventDefault();
        setShowScore(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Tab") setShowScore(false);
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("keyup", handleKeyUp);
    return () => { window.removeEventListener("keydown", handleKey); window.removeEventListener("keyup", handleKeyUp); };
  }, [screen]);

  useEffect(() => {
    if (screen !== "game" || !canvasRef.current) return;
    if (gameRef.current) return;

    const myName = playerName || "Ghost";
    const roomId = room?.id ?? "";

    const game = new Game(canvasRef.current, roomId, myName, {
      onHealthChange: (hp) => {
        setPrevHealth((prev) => {
          if (hp < prev) setShowDamageFlash(true);
          return hp;
        });
        setHealth(hp);
        setTimeout(() => setShowDamageFlash(false), 350);
      },
      onKillFeed: (msg) => {
        const id = ++killIdCounter;
        setKills((prev) => [...prev.slice(-4), { id, msg }]);
        setTimeout(() => setKills((prev) => prev.filter((k) => k.id !== id)), 4000);
      },
      onDeath: () => setIsDead(true),
      onRespawn: () => {
        setIsDead(false);
        setHealth(100);
        setShowClickToPlay(true);
      },
      onScoreUpdate: (s) => setScores(s),
      onLockChange: (locked) => setShowClickToPlay(!locked),
    });

    gameRef.current = game;

    return () => {
      gameRef.current?.dispose();
      gameRef.current = null;
    };
  }, [screen]);

  const handleCreate = () => {
    if (!playerName.trim()) { setError("Enter your callsign first"); return; }
    setError("");
    network.createRoom(playerName.trim());
  };

  const handleJoin = () => {
    if (!playerName.trim()) { setError("Enter your callsign first"); return; }
    if (!joinRoomId.trim()) { setError("Enter a room code"); return; }
    setError("");
    network.joinRoom(joinRoomId.trim().toUpperCase().replace(/-/g, "").substring(0, 8), playerName.trim());
  };

  const handleStart = () => {
    if (!room) return;
    network.startGame(room.id);
  };

  const handleCopy = () => {
    const url = `${window.location.origin}?room=${room?.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleClickToPlay = () => {
    gameRef.current?.requestLock();
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get("room");
    if (roomId) setJoinRoomId(roomId);
  }, []);

  const hpColor = health > 60 ? "#00ff88" : health > 30 ? "#ffaa00" : "#ff3355";

  if (screen === "lobby") {
    return (
      <>
        <div className="scan-line" />
        <div className="lobby">
          <h1 className="game-title">NEXUS FPS</h1>
          <p className="game-subtitle">// Multiplayer Arena Combat //</p>

          <div className="glass-card">
            <div className="card-label">Player Identity</div>

            <div className="input-group">
              <label className="input-label">Callsign</label>
              <input
                className="neon-input"
                type="text"
                placeholder="Enter your name"
                value={playerName}
                maxLength={16}
                onChange={(e) => setPlayerName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              />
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
              <input
                className="neon-input"
                type="text"
                placeholder="Enter room code"
                value={joinRoomId}
                maxLength={8}
                onChange={(e) => setJoinRoomId(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              />
            </div>

            <button className="btn btn-secondary" onClick={handleJoin} disabled={!connected || !joinRoomId.trim()}>
              Join Room
            </button>

            {error && <div className="error-msg">⚠ {error}</div>}
          </div>
        </div>
      </>
    );
  }

  if (screen === "waiting") {
    const isHost = room?.hostId === network.id;
    const canStart = (room?.players.length ?? 0) >= 2;

    return (
      <>
        <div className="scan-line" />
        <div className="lobby">
          <h1 className="game-title">NEXUS FPS</h1>
          <p className="game-subtitle">// Waiting Room //</p>

          <div className="glass-card">
            <div className="card-label">Room {room?.id}</div>

            <div className="room-url" onClick={handleCopy} title="Click to copy invite link">
              <span className="room-url-text">
                {window.location.origin}?room={room?.id}
              </span>
              <span className="copy-icon">{copied ? "✓ Copied" : "⎘ Copy"}</span>
            </div>

            <div className="input-label" style={{ marginBottom: "0.75rem" }}>
              Players ({room?.players.length}/8)
            </div>

            <ul className="player-list">
              {room?.players.map((p) => (
                <li className="player-item" key={p.id}>
                  <div className="player-dot" />
                  <span>{p.name}</span>
                  {p.id === room.hostId && (
                    <span className="player-host-tag">HOST</span>
                  )}
                </li>
              ))}
            </ul>

            {!canStart && (
              <div className="waiting-msg">
                Waiting for players<span className="dot-anim" />
                <br />
                <span style={{ opacity: 0.6 }}>Need at least 2 players to start</span>
              </div>
            )}

            {isHost ? (
              <button className="btn btn-success" onClick={handleStart} disabled={!canStart}>
                Start Match
              </button>
            ) : (
              <div className="waiting-msg" style={{ textAlign: "center" }}>
                Waiting for host to start<span className="dot-anim" />
              </div>
            )}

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
        {/* Crosshair */}
        {!isDead && (
          <div className="crosshair">
            <div className="crosshair-line h left" />
            <div className="crosshair-line h right" />
            <div className="crosshair-line v top" />
            <div className="crosshair-line v bottom" />
            <div className="crosshair-dot" />
          </div>
        )}

        {/* Health */}
        <div className="health-bar-container">
          <div className="health-label">HEALTH</div>
          <div className="health-number" style={{ color: hpColor }}>
            {health}
          </div>
          <div className="health-track">
            <div
              className="health-fill"
              style={{ width: `${health}%`, background: hpColor, boxShadow: `0 0 8px ${hpColor}` }}
            />
          </div>
        </div>

        {/* Kill feed */}
        <div className="kill-feed">
          {kills.map((k) => (
            <div className="kill-entry" key={k.id}>{k.msg}</div>
          ))}
        </div>

        {/* Corner info */}
        <div className="corner-info">
          <div>ROOM <span className="highlight">{room?.id}</span></div>
          <div>PLAYERS <span className="highlight">{room?.players.length}</span></div>
        </div>

        {/* Controls hint */}
        <div className="controls-hint">
          <div>WASD — Move</div>
          <div>MOUSE — Look</div>
          <div>SPACE — Jump</div>
          <div>CLICK — Shoot</div>
          <div>TAB — Scoreboard</div>
        </div>

        {/* Damage flash */}
        {showDamageFlash && <div className="damage-flash" key={Date.now()} />}

        {/* Death screen */}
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

        {/* Scoreboard (Tab) */}
        {showScore && scores.length > 0 && (
          <div className="scoreboard">
            <div className="scoreboard-title">— Scoreboard —</div>
            {scores
              .sort((a, b) => b.kills - a.kills)
              .map((s) => (
                <div className="score-row" key={s.id}>
                  <span className="score-name" style={{ color: s.id === network.id ? "var(--cyan)" : "white" }}>
                    {s.id === network.id ? "▶ " : "  "}{s.name}
                  </span>
                  <span className="score-kd">{s.kills}K / {s.deaths}D</span>
                </div>
              ))}
          </div>
        )}

        {/* Click to play */}
        {!isDead && showClickToPlay && (
          <div className="click-to-play" onClick={handleClickToPlay}>
            <div className="click-to-play-inner">
              <div className="click-title">Click to Play</div>
              <div className="click-subtitle">Mouse will be captured — ESC to release</div>
            </div>
          </div>
        )}
      </div>

      <div className="scan-line" />
    </div>
  );
}
