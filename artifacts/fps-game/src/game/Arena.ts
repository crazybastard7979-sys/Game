import * as THREE from "three";

export interface ArenaObject {
  mesh: THREE.Mesh;
  collider: THREE.Box3;
}

export function buildArena(scene: THREE.Scene): THREE.Object3D[] {
  const objects: THREE.Object3D[] = [];

  const floorGeo = new THREE.PlaneGeometry(100, 100);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0d0d1a,
    roughness: 0.9,
    metalness: 0.1,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const gridHelper = new THREE.GridHelper(100, 50, 0x00ffff, 0x003333);
  (gridHelper.material as THREE.Material).opacity = 0.15;
  (gridHelper.material as THREE.Material).transparent = true;
  scene.add(gridHelper);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x111122,
    roughness: 0.7,
    metalness: 0.4,
    emissive: 0x0a0a1a,
  });

  const edgeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x00ffff,
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.9,
  });

  const wallConfigs = [
    { pos: [0, 5, -50] as const, size: [100, 10, 1] as const },
    { pos: [0, 5, 50] as const, size: [100, 10, 1] as const },
    { pos: [-50, 5, 0] as const, size: [1, 10, 100] as const },
    { pos: [50, 5, 0] as const, size: [1, 10, 100] as const },
  ];

  for (const cfg of wallConfigs) {
    const geo = new THREE.BoxGeometry(...cfg.size);
    const wall = new THREE.Mesh(geo, wallMat);
    wall.position.set(...cfg.pos);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    objects.push(wall);

    const glowGeo = new THREE.BoxGeometry(cfg.size[0] + 0.05, 0.1, cfg.size[2] + 0.05);
    const glowEdge = new THREE.Mesh(glowGeo, edgeGlowMat);
    glowEdge.position.set(cfg.pos[0], 0.05, cfg.pos[2]);
    scene.add(glowEdge);
  }

  const platforms = [
    { pos: [-15, 2, -15] as const, size: [8, 4, 8] as const },
    { pos: [15, 2, -15] as const, size: [8, 4, 8] as const },
    { pos: [-15, 2, 15] as const, size: [8, 4, 8] as const },
    { pos: [15, 2, 15] as const, size: [8, 4, 8] as const },
    { pos: [0, 1, 0] as const, size: [12, 2, 12] as const },
    { pos: [-28, 3, 0] as const, size: [6, 6, 6] as const },
    { pos: [28, 3, 0] as const, size: [6, 6, 6] as const },
    { pos: [0, 3, -28] as const, size: [6, 6, 6] as const },
    { pos: [0, 3, 28] as const, size: [6, 6, 6] as const },
  ];

  const platMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a2e,
    roughness: 0.5,
    metalness: 0.6,
    emissive: 0x050510,
  });

  for (const p of platforms) {
    const geo = new THREE.BoxGeometry(...p.size);
    const mesh = new THREE.Mesh(geo, platMat);
    mesh.position.set(...p.pos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    objects.push(mesh);

    const topGlowGeo = new THREE.BoxGeometry(p.size[0] + 0.1, 0.05, p.size[2] + 0.1);
    const topGlow = new THREE.Mesh(topGlowGeo, edgeGlowMat.clone());
    (topGlow.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.4;
    topGlow.position.set(p.pos[0], p.pos[1] + p.size[1] / 2 + 0.025, p.pos[2]);
    scene.add(topGlow);
  }

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f0f20,
    roughness: 0.4,
    metalness: 0.8,
    emissive: 0x050510,
  });

  const pillarPositions = [
    [-8, 0, -8], [8, 0, -8], [-8, 0, 8], [8, 0, 8],
    [-20, 0, 0], [20, 0, 0], [0, 0, -20], [0, 0, 20],
  ];

  for (const [px, , pz] of pillarPositions) {
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 6, 8);
    const pillar = new THREE.Mesh(geo, pillarMat);
    pillar.position.set(px, 3, pz);
    pillar.castShadow = true;
    scene.add(pillar);
    objects.push(pillar);

    const ringGeo = new THREE.TorusGeometry(0.65, 0.05, 8, 16);
    const ring = new THREE.Mesh(ringGeo, edgeGlowMat.clone());
    (ring.material as THREE.MeshStandardMaterial).color.setHex(0xff00ff);
    (ring.material as THREE.MeshStandardMaterial).emissive.setHex(0xff00ff);
    ring.position.set(px, 5.5, pz);
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);
  }

  const neonLightPositions: [number, number, number, number][] = [
    [-45, 0.1, -45, 0x00ffff],
    [45, 0.1, -45, 0xff00ff],
    [-45, 0.1, 45, 0xff00ff],
    [45, 0.1, 45, 0x00ffff],
    [0, 0.1, -45, 0x0080ff],
    [0, 0.1, 45, 0x0080ff],
    [-45, 0.1, 0, 0x0080ff],
    [45, 0.1, 0, 0x0080ff],
  ];

  for (const [nx, ny, nz, color] of neonLightPositions) {
    const lightMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.5,
    });
    const geo = new THREE.BoxGeometry(0.2, 0.1, 4);
    const bar = new THREE.Mesh(geo, lightMat);
    bar.position.set(nx, ny, nz);
    scene.add(bar);

    const pointLight = new THREE.PointLight(color, 1.5, 20);
    pointLight.position.set(nx, ny + 0.5, nz);
    scene.add(pointLight);
  }

  return objects;
}

export function buildColliders(objects: THREE.Object3D[]): THREE.Box3[] {
  return objects.map((obj) => new THREE.Box3().setFromObject(obj));
}
