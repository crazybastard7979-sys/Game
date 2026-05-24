import { Server as SocketServer, Socket } from "socket.io";
import { Server as HttpServer } from "http";
import { v4 as uuidv4 } from "uuid";
import { logger } from "../lib/logger";

const TICK_RATE = 20;
const MAX_HEALTH = 100;
const RESPAWN_DELAY = 3000;

interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  pitchX: number;
  health: number;
  kills: number;
  deaths: number;
  alive: boolean;
}

interface Room {
  id: string;
  hostId: string;
  players: Map<string, PlayerState>;
  started: boolean;
  startTime: number | null;
}

const rooms = new Map<string, Room>();

function getRoom(roomId: string): Room | undefined {
  return rooms.get(roomId);
}

function createRoom(hostId: string, hostName: string): Room {
  const roomId = uuidv4().substring(0, 8);
  const room: Room = {
    id: roomId,
    hostId,
    players: new Map(),
    started: false,
    startTime: null,
  };
  const spawn = randomSpawn();
  room.players.set(hostId, {
    id: hostId,
    name: hostName,
    x: spawn.x,
    y: 1.7,
    z: spawn.z,
    rotY: 0,
    pitchX: 0,
    health: MAX_HEALTH,
    kills: 0,
    deaths: 0,
    alive: true,
  });
  rooms.set(roomId, room);
  return room;
}

function randomSpawn(): { x: number; z: number } {
  const spawns = [
    { x: -20, z: -20 },
    { x: 20, z: -20 },
    { x: -20, z: 20 },
    { x: 20, z: 20 },
    { x: 0, z: -30 },
    { x: 0, z: 30 },
    { x: -30, z: 0 },
    { x: 30, z: 0 },
  ];
  return spawns[Math.floor(Math.random() * spawns.length)];
}

function roomToPublic(room: Room) {
  return {
    id: room.id,
    hostId: room.hostId,
    started: room.started,
    players: Array.from(room.players.values()),
  };
}

export function initSocketServer(httpServer: HttpServer): void {
  const io = new SocketServer(httpServer, {
    path: "/api/socket.io",
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket: Socket) => {
    logger.info({ socketId: socket.id }, "Socket connected");

    socket.on("create_room", ({ name }: { name: string }) => {
      const room = createRoom(socket.id, name || "Player");
      socket.join(room.id);
      socket.emit("room_created", { roomId: room.id, room: roomToPublic(room) });
      logger.info({ roomId: room.id, host: socket.id }, "Room created");
    });

    socket.on("join_room", ({ roomId, name }: { roomId: string; name: string }) => {
      const room = getRoom(roomId);
      if (!room) {
        socket.emit("error", { message: "Room not found" });
        return;
      }
      if (room.started) {
        socket.emit("error", { message: "Game already started" });
        return;
      }
      if (room.players.size >= 8) {
        socket.emit("error", { message: "Room is full" });
        return;
      }
      const spawn = randomSpawn();
      room.players.set(socket.id, {
        id: socket.id,
        name: name || "Player",
        x: spawn.x,
        y: 1.7,
        z: spawn.z,
        rotY: 0,
        pitchX: 0,
        health: MAX_HEALTH,
        kills: 0,
        deaths: 0,
        alive: true,
      });
      socket.join(roomId);
      socket.emit("room_joined", { roomId, room: roomToPublic(room) });
      io.to(roomId).emit("room_updated", { room: roomToPublic(room) });
      logger.info({ roomId, playerId: socket.id }, "Player joined room");
    });

    socket.on("start_game", ({ roomId }: { roomId: string }) => {
      const room = getRoom(roomId);
      if (!room || room.hostId !== socket.id) return;
      if (room.players.size < 2) {
        socket.emit("error", { message: "Need at least 2 players to start" });
        return;
      }
      room.started = true;
      room.startTime = Date.now();
      io.to(roomId).emit("game_started", { room: roomToPublic(room) });
      logger.info({ roomId }, "Game started");
    });

    socket.on(
      "player_move",
      ({
        roomId,
        x,
        y,
        z,
        rotY,
        pitchX,
      }: {
        roomId: string;
        x: number;
        y: number;
        z: number;
        rotY: number;
        pitchX: number;
      }) => {
        const room = getRoom(roomId);
        if (!room) return;
        const player = room.players.get(socket.id);
        if (!player || !player.alive) return;
        player.x = x;
        player.y = y;
        player.z = z;
        player.rotY = rotY;
        player.pitchX = pitchX;
      }
    );

    socket.on(
      "player_shoot",
      ({
        roomId,
        targetId,
        hitPoint,
      }: {
        roomId: string;
        targetId: string;
        hitPoint?: { x: number; y: number; z: number };
      }) => {
        const room = getRoom(roomId);
        if (!room) return;
        const shooter = room.players.get(socket.id);
        if (!shooter || !shooter.alive) return;

        io.to(roomId).emit("shot_fired", {
          shooterId: socket.id,
          hitPoint,
        });

        if (targetId) {
          const target = room.players.get(targetId);
          if (!target || !target.alive) return;

          target.health -= 25;

          if (target.health <= 0) {
            target.health = 0;
            target.alive = false;
            target.deaths += 1;
            shooter.kills += 1;

            io.to(roomId).emit("player_killed", {
              killerId: socket.id,
              killerName: shooter.name,
              victimId: targetId,
              victimName: target.name,
              scores: Array.from(room.players.values()).map((p) => ({
                id: p.id,
                name: p.name,
                kills: p.kills,
                deaths: p.deaths,
              })),
            });

            setTimeout(() => {
              const r = getRoom(roomId);
              if (!r) return;
              const p = r.players.get(targetId);
              if (!p) return;
              const spawn = randomSpawn();
              p.x = spawn.x;
              p.y = 1.7;
              p.z = spawn.z;
              p.health = MAX_HEALTH;
              p.alive = true;
              io.to(roomId).emit("player_respawned", { playerId: targetId, x: p.x, y: p.y, z: p.z });
            }, RESPAWN_DELAY);
          } else {
            io.to(roomId).emit("player_hit", {
              targetId,
              health: target.health,
              shooterId: socket.id,
            });
          }
        }
      }
    );

    const tickInterval = setInterval(() => {
      for (const [roomId, room] of rooms) {
        if (!room.started) continue;
        const sockets = Array.from(room.players.keys());
        if (sockets.length === 0) continue;
        const states = Array.from(room.players.values());
        io.to(roomId).emit("world_state", { players: states, ts: Date.now() });
      }
    }, 1000 / TICK_RATE);

    socket.on("disconnect", () => {
      logger.info({ socketId: socket.id }, "Socket disconnected");
      clearInterval(tickInterval);

      for (const [roomId, room] of rooms) {
        if (room.players.has(socket.id)) {
          room.players.delete(socket.id);
          if (room.players.size === 0) {
            rooms.delete(roomId);
            logger.info({ roomId }, "Room deleted (empty)");
          } else {
            if (room.hostId === socket.id) {
              room.hostId = room.players.keys().next().value!;
            }
            io.to(roomId).emit("room_updated", { room: roomToPublic(room) });
            io.to(roomId).emit("player_left", { playerId: socket.id });
          }
        }
      }
    });
  });

  logger.info("Socket.io game server initialized");
}
