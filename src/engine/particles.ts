import * as THREE from 'three';

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
  baseScale: number;
  kind: 'spark' | 'smoke' | 'ring';
}

export class ParticleSystem {
  private group: THREE.Group;
  private pool: SparkParticle[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.24);
  private smokeGeo = new THREE.SphereGeometry(0.18, 8, 8);
  private ringGeo = new THREE.RingGeometry(0.35, 0.56, 24);
  private mats = new Map<string, THREE.MeshBasicMaterial>();

  constructor(parent: THREE.Scene) {
    this.group = new THREE.Group();
    parent.add(this.group);
  }

  private getMat(color: string, additive = true): THREE.MeshBasicMaterial {
    const key = `${color}_${additive ? 1 : 0}`;
    let m = this.mats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        side: THREE.DoubleSide,
      });
      this.mats.set(key, m);
    }
    return m;
  }

  public clear() {
    for (const p of this.pool) {
      this.group.remove(p.mesh);
    }
    this.pool = [];
  }

  public emitBurst(
    pos: THREE.Vector3,
    color: string,
    count = 14,
    speed = 6.5,
    kind: 'spark' | 'smoke' = 'spark',
  ) {
    if (this.pool.length > 260) return;
    const mat = this.getMat(color, kind === 'spark');
    const geo = kind === 'spark' ? this.sparkGeo : this.smokeGeo;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() * 0.7 + 0.2) * speed;
      const horiz = (Math.random() * 0.75 + 0.35) * speed;
      const maxLife = kind === 'spark' ? 0.28 + Math.random() * 0.24 : 0.45 + Math.random() * 0.32;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: Math.cos(a) * horiz,
        vy: elev,
        vz: Math.sin(a) * horiz,
        life: maxLife,
        maxLife,
        gravity: kind === 'spark' ? 16 : -1.8,
        spin: (Math.random() - 0.5) * 14,
        baseScale: kind === 'spark' ? 0.8 + Math.random() * 0.7 : 0.7 + Math.random() * 0.9,
        kind,
      });
    }
  }

  public emitShockwave(pos: THREE.Vector3, color: string) {
    if (this.pool.length > 280) return;
    const mesh = new THREE.Mesh(this.ringGeo, this.getMat(color, true).clone());
    mesh.position.copy(pos);
    mesh.position.y += 0.28;
    mesh.rotation.x = -Math.PI / 2;
    this.group.add(mesh);
    this.pool.push({
      mesh,
      vx: 0,
      vy: 0.4,
      vz: 0,
      life: 0.36,
      maxLife: 0.36,
      gravity: 0,
      spin: 0,
      baseScale: 1,
      kind: 'ring',
    });
  }

  public emitDirectionalSparks(pos: THREE.Vector3, dirX: number, dirZ: number, color: string, count = 4) {
    if (this.pool.length > 260) return;
    const mat = this.getMat(color, true);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat.clone());
      mesh.position.copy(pos);
      const spread = (Math.random() - 0.5) * 2.2;
      const maxLife = 0.16 + Math.random() * 0.18;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: dirX * (2.8 + Math.random() * 3.5) + spread,
        vy: 1.6 + Math.random() * 2.8,
        vz: dirZ * (2.5 + Math.random() * 3.2) + (Math.random() - 0.5) * 1.4,
        life: maxLife,
        maxLife,
        gravity: 15,
        spin: (Math.random() - 0.5) * 16,
        baseScale: 0.75 + Math.random() * 0.5,
        kind: 'spark',
      });
    }
  }

  // SpaceX Cold-Gas Ground Plume: soft translucent white/ice-cyan vapor cloud (never opaque clutter!)
  public emitThrusterCloud(groundPos: THREE.Vector3, count = 7, spread = 4.0) {
    if (this.pool.length > 260) return;
    for (let i = 0; i < count; i++) {
      const col = i % 3 === 0 ? '#a8e6ff' : '#e6f6ff';
      const mat = this.getMat(col, true).clone();
      mat.opacity = 0.32;
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r0 = Math.random() * 0.65;
      mesh.position.set(
        groundPos.x + Math.cos(ang) * r0,
        groundPos.y + 0.12 + Math.random() * 0.25,
        groundPos.z + Math.sin(ang) * r0,
      );
      const outSpd = (0.45 + Math.random() * 0.85) * spread;
      const maxLife = 0.42 + Math.random() * 0.32;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: Math.cos(ang) * outSpd,
        vy: 0.4 + Math.random() * 1.15,
        vz: Math.sin(ang) * outSpd,
        life: maxLife,
        maxLife,
        gravity: -0.6,
        spin: (Math.random() - 0.5) * 4,
        baseScale: 0.78 + Math.random() * 0.9,
        kind: 'smoke',
      });
    }
  }

  // SpaceX Side Attitude-Control Cold-Gas Vapor Trail in mid-air!
  public emitSideGasJet(pos: THREE.Vector3, dirX: number, dirZ: number, count = 2) {
    if (this.pool.length > 260) return;
    for (let i = 0; i < count; i++) {
      const mat = this.getMat('#c4eeff', true).clone();
      mat.opacity = 0.28;
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.position.copy(pos);
      const spd = 4.5 + Math.random() * 3.5;
      const maxLife = 0.24 + Math.random() * 0.18;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: dirX * spd + (Math.random() - 0.5) * 0.8,
        vy: (Math.random() - 0.5) * 0.6,
        vz: dirZ * spd + (Math.random() - 0.5) * 0.8,
        life: maxLife,
        maxLife,
        gravity: -0.3,
        spin: (Math.random() - 0.5) * 5,
        baseScale: 0.5 + Math.random() * 0.55,
        kind: 'smoke',
      });
    }
  }

  // Glacial Ice-Spray / Frost Shards kicking up during slippery ice drifts!
  public emitIceSpray(pos: THREE.Vector3, dirX: number, dirZ: number, count = 3) {
    if (this.pool.length > 260) return;
    for (let i = 0; i < count; i++) {
      const isShard = i % 2 === 0;
      const mat = this.getMat(isShard ? '#d8f8ff' : '#8ce8ff', true).clone();
      mat.opacity = isShard ? 0.85 : 0.42;
      const mesh = new THREE.Mesh(isShard ? this.sparkGeo : this.smokeGeo, mat);
      mesh.position.copy(pos);
      const maxLife = isShard ? 0.24 + Math.random() * 0.16 : 0.34 + Math.random() * 0.22;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        vx: dirX * (2.4 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.8,
        vy: 1.2 + Math.random() * 2.1,
        vz: dirZ * (2.2 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.5,
        life: maxLife,
        maxLife,
        gravity: isShard ? 14 : 3.5,
        spin: (Math.random() - 0.5) * 16,
        baseScale: isShard ? 0.65 + Math.random() * 0.45 : 0.48 + Math.random() * 0.45,
        kind: isShard ? 'spark' : 'smoke',
      });
    }
  }

  public update(dt: number) {
    for (let i = this.pool.length - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.pool.splice(i, 1);
        continue;
      }
      const u = 1 - p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      if (p.kind === 'ring') {
        const s = 0.7 + u * 4.2;
        p.mesh.scale.set(s, s, 1);
        mat.opacity = (1 - u) * 0.85;
      } else if (p.kind === 'smoke') {
        const s = p.baseScale * (0.65 + u * 1.65);
        p.mesh.scale.setScalar(s);
        mat.opacity = (1 - u) * 0.32;
      } else {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
        p.mesh.scale.setScalar(p.baseScale * (1 - u * 0.65));
        mat.opacity = 1 - u * u;
      }
    }
  }
}
