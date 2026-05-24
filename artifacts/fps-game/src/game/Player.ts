import * as THREE from "three";

const PLAYER_HEIGHT = 1.7;
const PLAYER_SPEED = 12;
const JUMP_FORCE = 8;
const GRAVITY = -20;
const SENSITIVITY = 0.002;
const MOBILE_LOOK_SENSITIVITY = 0.004;

export class LocalPlayer {
  camera: THREE.PerspectiveCamera;
  private velocity: THREE.Vector3 = new THREE.Vector3();
  private onGround = true;
  private keys: Set<string> = new Set();
  private euler: THREE.Euler = new THREE.Euler(0, 0, 0, "YXZ");
  private locked = false;
  private canvas: HTMLCanvasElement;

  public health = 100;
  public alive = true;

  private onLockChange: (() => void) | null = null;

  private mobileMove: { x: number; z: number } = { x: 0, z: 0 };
  private pendingJump = false;

  constructor(_container: HTMLElement, canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, PLAYER_HEIGHT, 0);
    this.setupControls();
  }

  private setupControls(): void {
    document.addEventListener("keydown", (e) => this.keys.add(e.code));
    document.addEventListener("keyup", (e) => this.keys.delete(e.code));

    this.canvas.addEventListener("click", () => {
      if (!this.locked) this.canvas.requestPointerLock();
    });

    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.onLockChange?.();
    });

    document.addEventListener("mousemove", (e) => {
      if (!this.locked || !this.alive) return;
      this.euler.setFromQuaternion(this.camera.quaternion);
      this.euler.y -= e.movementX * SENSITIVITY;
      this.euler.x -= e.movementY * SENSITIVITY;
      this.euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.euler.x));
      this.camera.quaternion.setFromEuler(this.euler);
    });

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });
  }

  setLockChangeCallback(cb: () => void): void {
    this.onLockChange = cb;
  }

  isLocked(): boolean {
    return this.locked;
  }

  unlock(): void {
    document.exitPointerLock();
  }

  lock(): void {
    this.canvas.requestPointerLock();
  }

  setPosition(x: number, y: number, z: number): void {
    this.camera.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
  }

  setMobileMove(x: number, z: number): void {
    this.mobileMove.x = x;
    this.mobileMove.z = z;
  }

  applyMobileLook(dx: number, dy: number): void {
    if (!this.alive) return;
    this.euler.setFromQuaternion(this.camera.quaternion);
    this.euler.y -= dx * MOBILE_LOOK_SENSITIVITY;
    this.euler.x -= dy * MOBILE_LOOK_SENSITIVITY;
    this.euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.euler.x));
    this.camera.quaternion.setFromEuler(this.euler);
  }

  triggerJump(): void {
    this.pendingJump = true;
  }

  get rotY(): number {
    this.euler.setFromQuaternion(this.camera.quaternion);
    return this.euler.y;
  }

  get pitchX(): number {
    this.euler.setFromQuaternion(this.camera.quaternion);
    return this.euler.x;
  }

  update(delta: number, colliders: THREE.Box3[]): void {
    if (!this.alive) return;

    const dir = new THREE.Vector3();
    const right = new THREE.Vector3();
    const cameraDir = new THREE.Vector3();
    this.camera.getWorldDirection(cameraDir);
    cameraDir.y = 0;
    cameraDir.normalize();
    right.crossVectors(cameraDir, new THREE.Vector3(0, 1, 0)).normalize();

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) dir.add(cameraDir);
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) dir.sub(cameraDir);
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) dir.sub(right);
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) dir.add(right);

    if (this.mobileMove.x !== 0 || this.mobileMove.z !== 0) {
      dir.add(cameraDir.clone().multiplyScalar(-this.mobileMove.z));
      dir.add(right.clone().multiplyScalar(this.mobileMove.x));
    }

    if (dir.length() > 0) dir.normalize();

    this.velocity.x = dir.x * PLAYER_SPEED;
    this.velocity.z = dir.z * PLAYER_SPEED;

    const wantJump = this.keys.has("Space") || this.keys.has("KeyF") || this.pendingJump;
    this.pendingJump = false;
    if (wantJump && this.onGround) {
      this.velocity.y = JUMP_FORCE;
      this.onGround = false;
    }

    if (!this.onGround) {
      this.velocity.y += GRAVITY * delta;
    }

    const newPos = this.camera.position.clone();
    newPos.x += this.velocity.x * delta;
    newPos.z += this.velocity.z * delta;
    newPos.y += this.velocity.y * delta;

    const playerBox = new THREE.Box3(
      new THREE.Vector3(newPos.x - 0.3, newPos.y - PLAYER_HEIGHT, newPos.z - 0.3),
      new THREE.Vector3(newPos.x + 0.3, newPos.y + 0.2, newPos.z + 0.3)
    );

    let blocked = false;
    for (const col of colliders) {
      if (playerBox.intersectsBox(col)) {
        blocked = true;
        break;
      }
    }

    if (!blocked) {
      this.camera.position.copy(newPos);
    } else {
      this.velocity.y = 0;
    }

    if (this.camera.position.y < PLAYER_HEIGHT) {
      this.camera.position.y = PLAYER_HEIGHT;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      const groundBox = new THREE.Box3(
        new THREE.Vector3(this.camera.position.x - 0.3, this.camera.position.y - PLAYER_HEIGHT - 0.1, this.camera.position.z - 0.3),
        new THREE.Vector3(this.camera.position.x + 0.3, this.camera.position.y - PLAYER_HEIGHT, this.camera.position.z + 0.3)
      );
      this.onGround = false;
      for (const col of colliders) {
        if (groundBox.intersectsBox(col)) {
          this.onGround = true;
          if (this.velocity.y < 0) this.velocity.y = 0;
          break;
        }
      }
    }

    const boundary = 49;
    this.camera.position.x = Math.max(-boundary, Math.min(boundary, this.camera.position.x));
    this.camera.position.z = Math.max(-boundary, Math.min(boundary, this.camera.position.z));
  }

  shoot(scene: THREE.Scene, remoteObjects: THREE.Object3D[]): {
    targetId: string;
    hitPoint?: THREE.Vector3;
    laserEnd: THREE.Vector3;
  } {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = raycaster.intersectObjects(remoteObjects, true);
    let laserEnd = this.camera.position.clone().add(
      this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(80)
    );
    if (hits.length > 0) {
      const hit = hits[0];
      laserEnd = hit.point.clone();
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (obj.userData["playerId"]) {
          return { targetId: obj.userData["playerId"], hitPoint: hit.point, laserEnd };
        }
        obj = obj.parent;
      }
    }
    return { targetId: "", laserEnd };
  }

  dispose(): void {
    document.exitPointerLock();
  }
}
