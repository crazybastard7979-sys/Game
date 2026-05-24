import * as THREE from "three";
import type { PlayerState } from "./Network";

const LERP_FACTOR = 0.15;

export class RemotePlayer {
  group: THREE.Group;
  private targetPos: THREE.Vector3;
  private targetRotY: number = 0;
  private nameLabel: THREE.Sprite;
  playerId: string;

  constructor(state: PlayerState, scene: THREE.Scene) {
    this.playerId = state.id;
    this.group = new THREE.Group();
    this.group.userData["playerId"] = state.id;

    const bodyGeo = new THREE.CapsuleGeometry(0.4, 1.0, 4, 8);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xff3366,
      emissive: 0x440011,
      roughness: 0.3,
      metalness: 0.7,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0;
    body.castShadow = true;
    body.userData["playerId"] = state.id;
    this.group.add(body);

    const headGeo = new THREE.SphereGeometry(0.28, 12, 8);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xff5588,
      emissive: 0x330011,
      roughness: 0.2,
      metalness: 0.6,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 0.9;
    head.castShadow = true;
    head.userData["playerId"] = state.id;
    this.group.add(head);

    const faceGeo = new THREE.PlaneGeometry(0.2, 0.05);
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 1.5,
    });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, 0.92, 0.29);
    face.userData["playerId"] = state.id;
    this.group.add(face);

    const glowLight = new THREE.PointLight(0xff3366, 0.8, 3);
    glowLight.position.y = 0.5;
    this.group.add(glowLight);

    this.nameLabel = this.createNameLabel(state.name);
    this.nameLabel.position.y = 1.5;
    this.group.add(this.nameLabel);

    this.group.position.set(state.x, state.y - 0.85, state.z);
    this.targetPos = new THREE.Vector3(state.x, state.y - 0.85, state.z);

    scene.add(this.group);
  }

  private createNameLabel(name: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = "rgba(0, 255, 255, 0.8)";
    ctx.font = "bold 28px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 128, 32);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2, 0.5, 1);
    return sprite;
  }

  updateState(state: PlayerState): void {
    this.targetPos.set(state.x, state.y - 0.85, state.z);
    this.targetRotY = state.rotY;
    this.group.visible = state.alive;
  }

  update(): void {
    this.group.position.lerp(this.targetPos, LERP_FACTOR);
    const currentY = this.group.rotation.y;
    let diff = this.targetRotY - currentY;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    this.group.rotation.y += diff * LERP_FACTOR;
  }

  getObjects(): THREE.Object3D[] {
    return [this.group];
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
  }
}
