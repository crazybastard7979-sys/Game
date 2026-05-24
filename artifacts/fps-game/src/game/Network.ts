import { io, Socket } from "socket.io-client";

export interface PlayerState {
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

export interface RoomData {
  id: string;
  hostId: string;
  started: boolean;
  players: PlayerState[];
}

export interface ScoreEntry {
  id: string;
  name: string;
  kills: number;
  deaths: number;
}

type EventCallback<T = void> = (data: T) => void;

export class NetworkManager {
  private socket: Socket;
  private handlers: Map<string, EventCallback<any>[]> = new Map();

  constructor() {
    this.socket = io(window.location.origin, {
      path: "/api/socket.io",
      transports: ["websocket", "polling"],
      reconnection: true,
    });

    this.socket.on("connect", () => this.emit("connected", undefined));
    this.socket.on("disconnect", () => this.emit("disconnected", undefined));
    this.socket.on("error", (data: { message: string }) => this.emit("error", data));
    this.socket.on("room_created", (data: any) => this.emit("room_created", data));
    this.socket.on("room_joined", (data: any) => this.emit("room_joined", data));
    this.socket.on("room_updated", (data: any) => this.emit("room_updated", data));
    this.socket.on("game_started", (data: any) => this.emit("game_started", data));
    this.socket.on("world_state", (data: any) => this.emit("world_state", data));
    this.socket.on("player_hit", (data: any) => this.emit("player_hit", data));
    this.socket.on("player_killed", (data: any) => this.emit("player_killed", data));
    this.socket.on("player_respawned", (data: any) => this.emit("player_respawned", data));
    this.socket.on("shot_fired", (data: any) => this.emit("shot_fired", data));
    this.socket.on("player_left", (data: any) => this.emit("player_left", data));
  }

  get id(): string {
    return this.socket.id ?? "";
  }

  get connected(): boolean {
    return this.socket.connected;
  }

  on<T>(event: string, cb: EventCallback<T>): () => void {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event)!.push(cb);
    return () => {
      const arr = this.handlers.get(event);
      if (arr) {
        const idx = arr.indexOf(cb);
        if (idx !== -1) arr.splice(idx, 1);
      }
    };
  }

  private emit<T>(event: string, data: T): void {
    const arr = this.handlers.get(event);
    if (arr) arr.forEach((cb) => cb(data));
  }

  createRoom(name: string): void {
    this.socket.emit("create_room", { name });
  }

  joinRoom(roomId: string, name: string): void {
    this.socket.emit("join_room", { roomId, name });
  }

  startGame(roomId: string): void {
    this.socket.emit("start_game", { roomId });
  }

  sendMove(roomId: string, x: number, y: number, z: number, rotY: number, pitchX: number): void {
    this.socket.emit("player_move", { roomId, x, y, z, rotY, pitchX });
  }

  sendShoot(roomId: string, targetId: string, hitPoint?: { x: number; y: number; z: number }): void {
    this.socket.emit("player_shoot", { roomId, targetId, hitPoint });
  }

  disconnect(): void {
    this.socket.disconnect();
  }
}

export const network = new NetworkManager();
