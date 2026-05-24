import * as THREE from "three";
import { buildArena, buildColliders } from "./Arena";
import { LocalPlayer } from "./Player";
import { RemotePlayer } from "./RemotePlayer";
import { EffectsManager } from "./Effects";
import { network, type PlayerState } from "./Network";

const SHOOT_COOLDOWN = 200;

export interface GameCallbacks {
  onHealthChange: (hp: number) => void;
  onKillFeed: (msg: string) => void;
  onDeath: () => void;
  onRespawn: () => void;
  onScoreUpdate: (scores: Array<{ id: string; name: string; kills: number; deaths: number }>) => void;
  onLockChange: (locked: boolean) => void;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private player: LocalPlayer;
  private remotePlayers: Map<string, RemotePlayer> = new Map();
  private colliders: THREE.Box3[] = [];
  private effects: EffectsManager;
  private animId: number = 0;
  private lastTime = performance.now();
  private lastShot = 0;
  private roomId: string;
  private callbacks: GameCallbacks;
  private unsubscribers: Array<() => void> = [];
  private moveTimer = 0;
  private remoteObjects: THREE.Object3D[] = [];

  constructor(canvas: HTMLCanvasElement, roomId: string, _myName: string, callbacks: GameCallbacks) {
    this.roomId = roomId;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.8;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x010108);
    this.scene.fog = new THREE.FogExp2(0x010108, 0.013);

    this.setupLights();
    const objects = buildArena(this.scene);
    this.colliders = buildColliders(objects);

    this.player = new LocalPlayer(document.body, canvas);
    this.player.setPosition(0, 1.7, 5);
    this.player.setLockChangeCallback(() => {
      callbacks.onLockChange(this.player.isLocked());
    });

    this.effects = new EffectsManager(this.scene);
    this.setupNetworkHandlers();
    this.setupShootHandler(canvas);

    window.addEventListener("resize", this.handleResize);
    this.loop();
  }

  private setupLights(): void {
    const ambient = new THREE.AmbientLight(0x080820, 0.8);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0x3355ff, 1.0);
    sun.position.set(10, 30, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 150;
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xff0055, 0.4);
    fill.position.set(-10, 5, -10);
    this.scene.add(fill);

    const hemisphere = new THREE.HemisphereLight(0x0022ff, 0x000008, 0.5);
    this.scene.add(hemisphere);
  }

  private setupNetworkHandlers(): void {
    const u1 = network.on<{ players: PlayerState[]; ts: number }>("world_state", ({ players }) => {
      for (const state of players) {
        if (state.id === network.id) continue;
        if (this.remotePlayers.has(state.id)) {
          this.remotePlayers.get(state.id)!.updateState(state);
        } else {
          const rp = new RemotePlayer(state, this.scene);
          this.remotePlayers.set(state.id, rp);
          this.updateRemoteObjects();
        }
      }
    });

    const u2 = network.on<{ targetId: string; health: number }>("player_hit", ({ targetId, health }) => {
      if (targetId === network.id) {
        this.player.health = health;
        this.callbacks.onHealthChange(health);
      }
    });

    const u3 = network.on<{
      killerId: string;
      killerName: string;
      victimId: string;
      victimName: string;
      scores: any[];
    }>("player_killed", ({ killerName, victimId, victimName, scores }) => {
      this.callbacks.onKillFeed(`${killerName} ✕ ${victimName}`);
      this.callbacks.onScoreUpdate(scores);
      if (victimId === network.id) {
        this.player.alive = false;
        this.callbacks.onDeath();
        this.player.unlock();
      }
    });

    const u4 = network.on<{ playerId: string; x: number; y: number; z: number }>(
      "player_respawned",
      ({ playerId, x, y, z }) => {
        if (playerId === network.id) {
          this.player.alive = true;
          this.player.health = 100;
          this.player.setPosition(x, y, z);
          this.callbacks.onHealthChange(100);
          this.callbacks.onRespawn();
        }
      }
    );

    const u5 = network.on<{ playerId: string }>("player_left", ({ playerId }) => {
      const rp = this.remotePlayers.get(playerId);
      if (rp) {
        rp.dispose(this.scene);
        this.remotePlayers.delete(playerId);
        this.updateRemoteObjects();
      }
    });

    const u6 = network.on<{ shooterId: string; hitPoint?: { x: number; y: number; z: number } }>(
      "shot_fired",
      ({ shooterId, hitPoint }) => {
        if (shooterId === network.id) return;
        const rp = this.remotePlayers.get(shooterId);
        if (rp && hitPoint) {
          const from = rp.group.position.clone().add(new THREE.Vector3(0, 0.9, 0));
          this.effects.fireLaser(from, new THREE.Vector3(hitPoint.x, hitPoint.y, hitPoint.z));
          this.effects.hitEffect(new THREE.Vector3(hitPoint.x, hitPoint.y, hitPoint.z));
        }
      }
    );

    this.unsubscribers.push(u1, u2, u3, u4, u5, u6);
  }

  private setupShootHandler(canvas: HTMLCanvasElement): void {
    canvas.addEventListener("mousedown", (e) => {
      if (!this.player.isLocked() || !this.player.alive) return;
      if (e.button !== 0) return;
      this.doShoot();
    });
  }

  doShoot(): void {
    if (!this.player.alive) return;
    const now = performance.now();
    if (now - this.lastShot < SHOOT_COOLDOWN) return;
    this.lastShot = now;

    const { targetId, hitPoint, laserEnd } = this.player.shoot(this.scene, this.remoteObjects);
    const from = this.player.camera.position.clone();
    this.effects.fireLaser(from, laserEnd);
    if (hitPoint) this.effects.hitEffect(hitPoint);

    network.sendShoot(
      this.roomId,
      targetId,
      hitPoint ? { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z } : undefined
    );
  }

  setMobileMove(x: number, z: number): void {
    this.player.setMobileMove(x, z);
  }

  applyMobileLook(dx: number, dy: number): void {
    this.player.applyMobileLook(dx, dy);
  }

  triggerJump(): void {
    this.player.triggerJump();
  }

  private updateRemoteObjects(): void {
    this.remoteObjects = [];
    for (const rp of this.remotePlayers.values()) {
      this.remoteObjects.push(...rp.getObjects());
    }
  }

  private handleResize = (): void => {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.player.camera.aspect = window.innerWidth / window.innerHeight;
    this.player.camera.updateProjectionMatrix();
  };

  private loop = (): void => {
    this.animId = requestAnimationFrame(this.loop);
    const now = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.player.update(delta, this.colliders);
    for (const rp of this.remotePlayers.values()) rp.update();
    this.effects.update(delta);

    this.moveTimer += delta;
    if (this.moveTimer >= 0.05) {
      this.moveTimer = 0;
      const pos = this.player.camera.position;
      network.sendMove(this.roomId, pos.x, pos.y, pos.z, this.player.rotY, this.player.pitchX);
    }

    this.renderer.render(this.scene, this.player.camera);
  };

  requestLock(): void {
    this.player.lock();
  }

  dispose(): void {
    cancelAnimationFrame(this.animId);
    this.unsubscribers.forEach((u) => u());
    this.player.dispose();
    this.effects.dispose();
    for (const rp of this.remotePlayers.values()) rp.dispose(this.scene);
    this.remotePlayers.clear();
    this.renderer.dispose();
    window.removeEventListener("resize", this.handleResize);
  }
}
