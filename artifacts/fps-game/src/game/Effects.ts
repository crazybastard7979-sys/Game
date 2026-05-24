import * as THREE from "three";

export class EffectsManager {
  private scene: THREE.Scene;
  private lasers: Array<{ line: THREE.Line; born: number }> = [];
  private hitParticles: Array<{ group: THREE.Group; born: number; vel: THREE.Vector3[] }> = [];
  private muzzleFlash: THREE.PointLight;
  private muzzleFlashTimer = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.muzzleFlash = new THREE.PointLight(0x00ffff, 0, 4);
    scene.add(this.muzzleFlash);
  }

  fireLaser(from: THREE.Vector3, to: THREE.Vector3): void {
    const points = [from.clone(), to.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      linewidth: 2,
      transparent: true,
      opacity: 1,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.lasers.push({ line, born: performance.now() });

    this.muzzleFlash.position.copy(from);
    this.muzzleFlash.intensity = 8;
    this.muzzleFlashTimer = 80;
  }

  hitEffect(point: THREE.Vector3): void {
    const group = new THREE.Group();
    const vels: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      const geo = new THREE.SphereGeometry(0.05, 4, 4);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff3300,
        emissive: 0xff3300,
        emissiveIntensity: 2,
      });
      const spark = new THREE.Mesh(geo, mat);
      spark.position.copy(point);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 5 + 1,
        (Math.random() - 0.5) * 6
      );
      vels.push(vel);
      group.add(spark);
    }
    this.scene.add(group);
    this.hitParticles.push({ group, born: performance.now(), vel: vels });
  }

  update(delta: number): void {
    const now = performance.now();

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= delta * 1000;
      if (this.muzzleFlashTimer <= 0) this.muzzleFlash.intensity = 0;
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const { line, born } = this.lasers[i];
      const age = now - born;
      const mat = line.material as THREE.LineBasicMaterial;
      mat.opacity = Math.max(0, 1 - age / 150);
      if (age > 150) {
        this.scene.remove(line);
        line.geometry.dispose();
        mat.dispose();
        this.lasers.splice(i, 1);
      }
    }

    for (let i = this.hitParticles.length - 1; i >= 0; i--) {
      const { group, born, vel } = this.hitParticles[i];
      const age = now - born;
      const t = age / 600;
      group.children.forEach((child, idx) => {
        child.position.x += vel[idx].x * delta;
        child.position.y += vel[idx].y * delta - 10 * delta * delta;
        child.position.z += vel[idx].z * delta;
        (child as THREE.Mesh).material = new THREE.MeshStandardMaterial({
          color: 0xff3300,
          emissive: 0xff3300,
          emissiveIntensity: 2 * (1 - t),
          transparent: true,
          opacity: Math.max(0, 1 - t),
        });
      });
      if (age > 600) {
        group.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            (c.material as THREE.Material).dispose();
          }
        });
        this.scene.remove(group);
        this.hitParticles.splice(i, 1);
      }
    }
  }

  dispose(): void {
    this.scene.remove(this.muzzleFlash);
  }
}
