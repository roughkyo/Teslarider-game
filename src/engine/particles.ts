import * as THREE from 'three';
import type { CourseThemeType } from '@/types/game';

interface SparkParticle {
  mesh: THREE.Object3D;
  mat: THREE.MeshBasicMaterial | THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
  baseScale: number;
  baseOpacity: number;
  swayPhase?: number;
  swayAmp?: number;
  theme?: CourseThemeType;
  kind: 'opening' | 'spark' | 'smoke' | 'ring' | 'vapor' | 'petal' | 'confetti' | 'snow' | 'firework';
}

export class ParticleSystem {
  private group: THREE.Group;
  private pool: SparkParticle[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.24);
  private smokeGeo = new THREE.SphereGeometry(0.18, 8, 8);
  private ringGeo = new THREE.RingGeometry(0.35, 0.56, 24);
  private confettiGeo = new THREE.PlaneGeometry(0.24, 0.13);
  private petalGeo = new THREE.CircleGeometry(0.14, 6);
  private cloudTex: THREE.CanvasTexture | null = null;
  private glowTex: THREE.CanvasTexture | null = null;
  private snowTex: THREE.CanvasTexture | null = null;
  private mats = new Map<string, THREE.MeshBasicMaterial>();
  private elapsed = 0;

  constructor(parent: THREE.Scene) {
    this.group = new THREE.Group();
    parent.add(this.group);
  }

  private getSnowTex(): THREE.CanvasTexture {
    if (this.snowTex) return this.snowTex;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(220,248,255,0.85)');
    g.addColorStop(1, 'rgba(180,235,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    // Crisp 6-pointed crystalline snowflake arms
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24);
      for (const side of [-1, 1]) {
        ctx.moveTo(32 + Math.cos(a) * 14, 32 + Math.sin(a) * 14);
        ctx.lineTo(32 + Math.cos(a + side * 0.32) * 21, 32 + Math.sin(a + side * 0.32) * 21);
      }
      ctx.stroke();
    }
    this.snowTex = new THREE.CanvasTexture(c);
    this.snowTex.colorSpace = THREE.SRGBColorSpace;
    return this.snowTex;
  }

  private getCloudTex(): THREE.CanvasTexture {
    if (this.cloudTex) return this.cloudTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    // Multi-lobe billowing SpaceX cold-gas vapor puff texture!
    const lobes: [number, number, number, number][] = [
      [64, 64, 56, 0.85],
      [44, 58, 36, 0.55],
      [84, 58, 36, 0.55],
      [62, 44, 34, 0.52],
      [66, 82, 34, 0.48],
    ];
    for (const [cx, cy, r, a] of lobes) {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.45, `rgba(232,247,255,${a * 0.72})`);
      g.addColorStop(0.78, `rgba(198,232,250,${a * 0.25})`);
      g.addColorStop(1, 'rgba(180,220,245,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    this.cloudTex = new THREE.CanvasTexture(c);
    this.cloudTex.colorSpace = THREE.SRGBColorSpace;
    return this.cloudTex;
  }

  private getGlowTex(): THREE.CanvasTexture {
    if (this.glowTex) return this.glowTex;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,155,130,0.85)');
    g.addColorStop(0.68, 'rgba(255,55,45,0.32)');
    g.addColorStop(1, 'rgba(255,30,30,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    this.glowTex = new THREE.CanvasTexture(c);
    this.glowTex.colorSpace = THREE.SRGBColorSpace;
    return this.glowTex;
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
      p.mat.dispose();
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
    if (this.pool.length > 420) return;
    const mat = this.getMat(color, kind === 'spark');
    const geo = kind === 'spark' ? this.sparkGeo : this.smokeGeo;
    for (let i = 0; i < count; i++) {
      const m = mat.clone();
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() * 0.7 + 0.2) * speed;
      const horiz = (Math.random() * 0.75 + 0.35) * speed;
      const maxLife = kind === 'spark' ? 0.28 + Math.random() * 0.24 : 0.45 + Math.random() * 0.32;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat: m,
        vx: Math.cos(a) * horiz,
        vy: elev,
        vz: Math.sin(a) * horiz,
        life: maxLife,
        maxLife,
        gravity: kind === 'spark' ? 16 : -1.8,
        spin: (Math.random() - 0.5) * 14,
        baseScale: kind === 'spark' ? 0.8 + Math.random() * 0.7 : 0.7 + Math.random() * 0.9,
        baseOpacity: kind === 'spark' ? 0.95 : 0.36,
        kind,
      });
    }
  }

  public emitShockwave(pos: THREE.Vector3, color: string) {
    if (this.pool.length > 440) return;
    const m = this.getMat(color, true).clone();
    const mesh = new THREE.Mesh(this.ringGeo, m);
    mesh.position.copy(pos);
    mesh.position.y += 0.28;
    mesh.rotation.x = -Math.PI / 2;
    this.group.add(mesh);
    this.pool.push({
      mesh,
      mat: m,
      vx: 0,
      vy: 0.4,
      vz: 0,
      life: 0.38,
      maxLife: 0.38,
      gravity: 0,
      spin: 0,
      baseScale: 1.1,
      baseOpacity: 0.9,
      kind: 'ring',
    });
  }

  public emitDirectionalSparks(pos: THREE.Vector3, dirX: number, dirZ: number, color: string, count = 4) {
    if (this.pool.length > 420) return;
    const mat = this.getMat(color, true);
    for (let i = 0; i < count; i++) {
      const m = mat.clone();
      const mesh = new THREE.Mesh(this.sparkGeo, m);
      mesh.position.copy(pos);
      const spread = (Math.random() - 0.5) * 2.2;
      const maxLife = 0.16 + Math.random() * 0.18;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat: m,
        vx: dirX * (2.8 + Math.random() * 3.5) + spread,
        vy: 1.6 + Math.random() * 2.8,
        vz: dirZ * (2.5 + Math.random() * 3.2) + (Math.random() - 0.5) * 1.4,
        life: maxLife,
        maxLife,
        gravity: 15,
        spin: (Math.random() - 0.5) * 16,
        baseScale: 0.75 + Math.random() * 0.5,
        baseOpacity: 0.95,
        kind: 'spark',
      });
    }
  }

  // SpaceX Cold-Gas Ground Impact Plume: Thick billowing cool-white tarmac smoke cloud + backlit red/white core glow!
  public emitThrusterCloud(groundPos: THREE.Vector3, count = 12, spread = 5.4, withBacklight = true) {
    if (this.pool.length > 430) return;
    const cloudTex = this.getCloudTex();
    for (let i = 0; i < count; i++) {
      const isMistTint = i % 4 === 0;
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: isMistTint ? '#d4f2ff' : '#f7fbff',
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const ang = Math.random() * Math.PI * 2;
      const r0 = Math.random() * 1.1;
      sprite.position.set(
        groundPos.x + Math.cos(ang) * r0,
        groundPos.y + 0.18 + Math.random() * 0.42,
        groundPos.z + Math.sin(ang) * r0,
      );
      const outSpd = (0.55 + Math.random() * 0.95) * spread;
      const maxLife = 0.55 + Math.random() * 0.42;
      const baseScale = 1.25 + Math.random() * 1.35;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        vx: Math.cos(ang) * outSpd,
        vy: 0.55 + Math.random() * 1.65,
        vz: Math.sin(ang) * outSpd,
        life: maxLife,
        maxLife,
        gravity: -0.75,
        spin: (Math.random() - 0.5) * 2.5,
        baseScale,
        baseOpacity: 0.82,
        kind: 'vapor',
      });
    }

    // Dramatic warm crimson-white backlit glow inside the billowing smoke (matches SpaceX demo aesthetic!)
    if (withBacklight && this.pool.length < 440) {
      const glowTex = this.getGlowTex();
      const glowCount = Math.min(2, Math.max(1, Math.floor(count / 8)));
      for (let g = 0; g < glowCount; g++) {
        const gMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: '#ff6e54',
          transparent: true,
          opacity: 0.58,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const spr = new THREE.Sprite(gMat);
        spr.position.set(
          groundPos.x + (Math.random() - 0.5) * 1.1,
          groundPos.y + 0.55 + Math.random() * 0.6,
          groundPos.z + (Math.random() - 0.5) * 1.1,
        );
        const maxLife = 0.34 + Math.random() * 0.2;
        const baseScale = 1.45 + Math.random() * 0.8;
        spr.scale.setScalar(baseScale);
        this.group.add(spr);
        this.pool.push({
          mesh: spr,
          mat: gMat,
          vx: (Math.random() - 0.5) * 1.2,
          vy: 0.9 + Math.random() * 0.9,
          vz: (Math.random() - 0.5) * 1.2,
          life: maxLife,
          maxLife,
          gravity: -0.4,
          spin: 0,
          baseScale,
          baseOpacity: 0.58,
          kind: 'vapor',
        });
      }
    }
  }

  // SpaceX Vertical Thruster Column Downwash Vapor (rushing from underbody nozzles straight into tarmac!)
  public emitVerticalColumnVapor(carPos: THREE.Vector3, groundY: number, count = 4) {
    if (this.pool.length > 430) return;
    const cloudTex = this.getCloudTex();
    const height = Math.max(0.4, carPos.y - groundY);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: i % 2 === 0 ? '#ffffff' : '#d6f4ff',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const frac = Math.random();
      const spreadR = 0.25 + (1 - frac) * 0.55;
      const ang = Math.random() * Math.PI * 2;
      sprite.position.set(
        carPos.x + Math.cos(ang) * spreadR,
        groundY + frac * height,
        carPos.z + Math.sin(ang) * spreadR,
      );
      const maxLife = 0.24 + Math.random() * 0.16;
      const baseScale = 0.72 + (1 - frac) * 0.85;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        vx: Math.cos(ang) * (0.8 + (1 - frac) * 2.4),
        vy: -(5.5 + Math.random() * 4.5),
        vz: Math.sin(ang) * (0.8 + (1 - frac) * 2.4),
        life: maxLife,
        maxLife,
        gravity: 0,
        spin: 0,
        baseScale,
        baseOpacity: 0.72,
        kind: 'vapor',
      });
    }
  }

  // SpaceX Rear-Flank Horizontal Attitude-Control Cold-Gas Vapor Trail in mid-air!
  public emitSideGasJet(pos: THREE.Vector3, dirX: number, dirZ: number, count = 4) {
    if (this.pool.length > 430) return;
    const cloudTex = this.getCloudTex();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: i % 3 === 0 ? '#d8f4ff' : '#f7fcff',
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        pos.x + dirX * (i * 0.28),
        pos.y + (Math.random() - 0.5) * 0.16,
        pos.z + dirZ * (i * 0.28),
      );
      const spd = 6.2 + Math.random() * 4.6;
      const maxLife = 0.36 + Math.random() * 0.24;
      const baseScale = 0.62 + Math.random() * 0.58;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        vx: dirX * spd + (Math.random() - 0.5) * 0.9,
        vy: (Math.random() - 0.5) * 0.55 + 0.25,
        vz: dirZ * spd + (Math.random() - 0.5) * 0.9,
        life: maxLife,
        maxLife,
        gravity: -0.35,
        spin: (Math.random() - 0.5) * 3,
        baseScale,
        baseOpacity: 0.74,
        kind: 'vapor',
      });
    }
  }

  // Realistic Flat-Tire Puncture Smoke + Pressurized Air Escape Puff + Shredded Black Rubber Bits!
  public emitFlatTireSmoke(
    wheelPos: THREE.Vector3,
    outDirX: number,
    outDirZ: number,
    count = 4,
    burst = false,
  ) {
    if (this.pool.length > 520) return;
    const cloudTex = this.getCloudTex();
    const tones = ['#f2f5f8', '#d8dfe6', '#b8c1cc', '#e6ecf2'];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex,
        color: tones[i % tones.length],
        transparent: true,
        opacity: burst ? 0.84 : 0.72,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const jitter = burst ? 0.35 : 0.22;
      sprite.position.set(
        wheelPos.x + (Math.random() - 0.5) * jitter,
        wheelPos.y + 0.08 + Math.random() * 0.28,
        wheelPos.z + (Math.random() - 0.5) * jitter,
      );
      const outSpd = burst ? 2.4 + Math.random() * 3.8 : 0.9 + Math.random() * 1.9;
      const maxLife = burst ? 0.65 + Math.random() * 0.45 : 0.52 + Math.random() * 0.36;
      const baseScale = burst ? 0.85 + Math.random() * 0.95 : 0.62 + Math.random() * 0.72;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        vx: outDirX * outSpd + (Math.random() - 0.5) * 1.4,
        vy: (burst ? 1.1 : 0.85) + Math.random() * 1.45,
        vz: outDirZ * outSpd + (Math.random() - 0.5) * 1.4,
        life: maxLife,
        maxLife,
        gravity: -0.65,
        spin: (Math.random() - 0.5) * 2.5,
        baseScale,
        baseOpacity: burst ? 0.84 : 0.72,
        kind: 'vapor',
      });
    }

    // Shredded black rubber fragments kicking off the deflated sidewall on blowout / dragging!
    if (burst || Math.random() < 0.38) {
      const bitCount = burst ? 10 : 2;
      const rubberMat = this.getMat('#1b1f26', false);
      for (let i = 0; i < bitCount; i++) {
        const m = rubberMat.clone();
        const mesh = new THREE.Mesh(this.sparkGeo, m);
        mesh.position.copy(wheelPos);
        const maxLife = 0.35 + Math.random() * 0.28;
        this.group.add(mesh);
        this.pool.push({
          mesh,
          mat: m,
          vx: outDirX * (2.2 + Math.random() * 3.5) + (Math.random() - 0.5) * 2.6,
          vy: 1.8 + Math.random() * 3.2,
          vz: outDirZ * (2.2 + Math.random() * 3.5) + (Math.random() - 0.5) * 2.6,
          life: maxLife,
          maxLife,
          gravity: 16,
          spin: (Math.random() - 0.5) * 22,
          baseScale: 0.7 + Math.random() * 0.55,
          baseOpacity: 0.95,
          kind: 'spark',
        });
      }
    }
  }

  // Glacial Ice-Spray / Frost Shards kicking up during slippery ice drifts!
  public emitIceSpray(pos: THREE.Vector3, dirX: number, dirZ: number, count = 3) {
    if (this.pool.length > 420) return;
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
        mat,
        vx: dirX * (2.4 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.8,
        vy: 1.2 + Math.random() * 2.1,
        vz: dirZ * (2.2 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.5,
        life: maxLife,
        maxLife,
        gravity: isShard ? 14 : 3.5,
        spin: (Math.random() - 0.5) * 16,
        baseScale: isShard ? 0.65 + Math.random() * 0.45 : 0.48 + Math.random() * 0.45,
        baseOpacity: isShard ? 0.85 : 0.42,
        kind: isShard ? 'spark' : 'smoke',
      });
    }
  }

  // High-Speed Wind-Gust / Tornado Swirling Air Ribbons in Final Sector!
  public emitWindStreak(pos: THREE.Vector3, vx: number, vy: number, vz: number, color = '#d6f8ff') {
    if (this.pool.length > 420) return;
    const mat = this.getMat(color, true).clone();
    mat.opacity = 0.58;
    const mesh = new THREE.Mesh(this.sparkGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.set(0.55, 0.55, 2.8);
    const maxLife = 0.32 + Math.random() * 0.22;
    this.group.add(mesh);
    this.pool.push({
      mesh,
      mat,
      vx,
      vy,
      vz,
      life: maxLife,
      maxLife,
      gravity: 0,
      spin: 2,
      baseScale: 1.15,
      baseOpacity: 0.58,
      kind: 'spark',
    });
  }

  // Theme-Specific 3D Celebration Emitters: Petals (꽃가루), Confetti (종이가루), Snowflakes (눈송이), Fireworks (폭죽)!
  private startMaps = new Map<CourseThemeType, THREE.CanvasTexture>();

  private startTexture(theme: CourseThemeType) {
    const cached = this.startMaps.get(theme);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    // The forward tip is at the bottom of the sprite. The trail fades toward the top.
    if (theme === 'cosmic' || theme === 'grandprix') {
      const beam = g.createLinearGradient(0, 0, 0, 118);
      beam.addColorStop(0, '#ffffff00');
      beam.addColorStop(0.78, '#ffffffdd');
      beam.addColorStop(1, '#ffffff');
      g.strokeStyle = beam;
      g.shadowColor = '#ffffff';
      g.shadowBlur = 10;
      g.lineWidth = theme === 'cosmic' ? 5 : 12;
      g.beginPath(); g.moveTo(64, 1); g.lineTo(64, 114); g.stroke();
      if (theme === 'cosmic') {
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(64, 112, 10, 0, Math.PI * 2); g.fill();
      }
    } else if (theme === 'desert') {
      g.fillStyle = '#fff';
      for (let k = 0; k < 19; k++) {
        const a = k * 2.4;
        g.fillRect(60 + Math.cos(a) * k * 3, 60 + Math.sin(a) * k * 1.6, 9 - k * 0.25, 5);
      }
    } else {
      const lava = theme === 'volcano';
      const glow = g.createRadialGradient(64, 79, 2, 64, 79, 48);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(0.27, lava ? '#fff18d' : '#befffa');
      glow.addColorStop(0.54, lava ? '#ff6a09' : '#42f2cb');
      glow.addColorStop(1, lava ? '#f91d0000' : '#772bff00');
      g.fillStyle = glow; g.fillRect(0, 0, 128, 128);
      const tail = g.createLinearGradient(0, 8, 0, 81);
      tail.addColorStop(0, lava ? '#ff310000' : '#6c42ff00');
      tail.addColorStop(1, lava ? '#ffce52' : '#d6fff4');
      g.fillStyle = tail;
      g.beginPath(); g.moveTo(44, 77); g.bezierCurveTo(21, 52, 89, 34, 57, 1);
      g.bezierCurveTo(103, 48, 71, 47, 83, 78); g.closePath(); g.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    this.startMaps.set(theme, map);
    return map;
  }

  public emitStart(theme: CourseThemeType, pos: THREE.Vector3, burst: boolean, yaw: number) {
    if (this.pool.length >= 470) return;
    if (theme === 'village') return this.emitPetals(pos, ['#ff82ad', '#ffe4ef', '#ffb2cd'], burst ? 23 : 6, 13);
    if (theme === 'jungle') return this.emitConfetti3D(pos, ['#ffb408', '#ef435c', '#11dec2', '#7fff46'], burst ? 32 : 8, 14, burst ? 4.3 : 2);
    if (theme === 'ice') return this.emitSnowflakes(pos, burst ? 24 : 8, 14);
    const neon = theme === 'grandprix';
    const meteor = theme === 'cosmic';
    const sand = theme === 'desert';
    const fire = theme === 'volcano';
    const count = (burst ? 3 : 1) * (sand ? 5 : neon ? 4 : 2);
    for (let j = 0; j < count; j++) {
      const side = j % 2 ? -1 : 1;
      const r = Math.random();
      const tint = sand ? '#ffc254' : meteor ? (j % 2 ? '#97efff' : '#ffce83') : neon ? (j % 2 ? '#ff308c' : '#00f6ff') : '#ffffff';
      const mat = new THREE.SpriteMaterial({ map: this.startTexture(theme), color: tint, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      const x = side * (2.4 + 4.3 * r);
      const s = (Math.random() - 0.4) * 8;
      const y = meteor ? 4 + r * 3 : fire ? 0.45 : sand ? 0.2 + r * 1.5 : 0.6 + r * 3;
      sprite.position.copy(pos);
      sprite.position.x += x * Math.cos(yaw) + s * Math.sin(yaw);
      sprite.position.z += s * Math.cos(yaw) - x * Math.sin(yaw);
      sprite.position.y += y;
      const lateral = meteor ? -5 : sand ? 4.4 : side * (fire ? -1.1 : 0.32);
      const rise = neon ? 7 : meteor ? -6 : fire ? 4.7 + r * 3.2 : sand ? 0.65 : 1.05;
      const life = meteor || neon ? 1.04 : fire ? 1.5 : 2;
      const size = meteor ? 2.25 : neon ? 1.48 : (sand ? 1.35 : 0.84) * (0.7 + r * 0.6);
      sprite.scale.setScalar(size);
      mat.rotation = meteor ? -0.69 : neon ? Math.PI : 0;
      this.group.add(sprite);
      this.pool.push({ mesh: sprite, mat, vx: lateral * Math.cos(yaw), vy: rise, vz: -lateral * Math.sin(yaw),
        life, maxLife: life, gravity: fire ? 9.8 : 0, spin: r * 6, baseScale: size, baseOpacity: sand ? 0.87 : 1,
        kind: 'opening', theme });
    }
  }

  public emitPetals(pos: THREE.Vector3, palette: string[], count = 6, spread = 4.5) {
    if (this.pool.length > 540) return;
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.petalGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        pos.y + Math.random() * 2.4,
        pos.z + (Math.random() - 0.5) * spread,
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const maxLife = 2.6 + Math.random() * 1.8;
      const baseScale = 0.9 + Math.random() * 0.95;
      mesh.scale.set(baseScale, baseScale * 1.45, 1);
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 0.8 + Math.random() * 1.8,
        vz: (Math.random() - 0.5) * 2.2,
        life: maxLife,
        maxLife,
        gravity: 1.45,
        spin: (Math.random() - 0.5) * 6.5,
        baseScale,
        baseOpacity: 0.94,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 1.6 + Math.random() * 1.4,
        kind: 'petal',
      });
    }
  }

  public emitConfetti3D(pos: THREE.Vector3, palette: string[], count = 10, spread = 4.8, burstUp = 4.6) {
    if (this.pool.length > 540) return;
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        pos.y + Math.random() * 1.6,
        pos.z + (Math.random() - 0.5) * spread,
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const maxLife = 2.2 + Math.random() * 1.6;
      const baseScale = 0.95 + Math.random() * 0.9;
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        vx: (Math.random() - 0.5) * 4.4,
        vy: burstUp * (0.45 + Math.random() * 0.75),
        vz: (Math.random() - 0.5) * 4.4,
        life: maxLife,
        maxLife,
        gravity: 3.1,
        spin: (Math.random() - 0.5) * 12,
        baseScale,
        baseOpacity: 0.96,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 1.4 + Math.random() * 1.2,
        kind: 'confetti',
      });
    }
  }

  public emitSnowflakes(pos: THREE.Vector3, count = 7, spread = 8.5) {
    if (this.pool.length > 540) return;
    const snowTex = this.getSnowTex();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: snowTex,
        color: i % 3 === 0 ? '#ccf6ff' : '#ffffff',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        pos.x + (Math.random() - 0.5) * spread,
        pos.y + Math.random() * 3.5,
        pos.z + (Math.random() - 0.5) * spread,
      );
      const maxLife = 2.8 + Math.random() * 2.0;
      const baseScale = 0.42 + Math.random() * 0.48;
      sprite.scale.setScalar(baseScale);
      this.group.add(sprite);
      this.pool.push({
        mesh: sprite,
        mat,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(1.2 + Math.random() * 1.4),
        vz: (Math.random() - 0.5) * 1.4,
        life: maxLife,
        maxLife,
        gravity: 0.35,
        spin: 0,
        baseScale,
        baseOpacity: 0.92,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 1.5 + Math.random() * 1.2,
        kind: 'snow',
      });
    }
  }

  public emitFirework(burstPos: THREE.Vector3, palette: string[]) {
    if (this.pool.length > 520) return;
    // Bright central firework detonation flash!
    const flashMat = new THREE.SpriteMaterial({
      map: this.getGlowTex(),
      color: palette[0] || '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.copy(burstPos);
    flash.scale.setScalar(3.2);
    this.group.add(flash);
    this.pool.push({
      mesh: flash,
      mat: flashMat,
      vx: 0,
      vy: 0.2,
      vz: 0,
      life: 0.36,
      maxLife: 0.36,
      gravity: 0,
      spin: 0,
      baseScale: 3.2,
      baseOpacity: 0.95,
      kind: 'vapor',
    });

    // 22 radial 3D starburst firework trails blooming outward in a crisp sphere!
    const count = 22;
    const primaryCol = palette[Math.floor(Math.random() * palette.length)];
    const secondaryCol = palette[(Math.floor(Math.random() * palette.length) + 1) % palette.length];
    for (let i = 0; i < count; i++) {
      const col = i % 3 === 0 ? secondaryCol : primaryCol;
      const mat = this.getMat(col, true).clone();
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(burstPos);
      // Fibonacci-like 3D spherical burst distribution
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + Math.random() * 0.25;
      const spd = 6.2 + Math.random() * 3.8;
      const maxLife = 0.95 + Math.random() * 0.55;
      const baseScale = 1.45 + Math.random() * 0.85;
      mesh.scale.set(baseScale * 0.85, baseScale * 0.85, baseScale * 2.1);
      this.group.add(mesh);
      this.pool.push({
        mesh,
        mat,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 1.4,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        life: maxLife,
        maxLife,
        gravity: 6.2,
        spin: 9.0,
        baseScale,
        baseOpacity: 1.0,
        kind: 'firework',
      });
    }
  }

  public update(dt: number) {
    this.elapsed += dt;
    for (let i = this.pool.length - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        p.mat.dispose();
        this.pool.splice(i, 1);
        continue;
      }
      const u = 1 - p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      if (p.kind === 'petal' || p.kind === 'confetti' || p.kind === 'snow') {
        const sway = Math.sin(this.elapsed * 3.4 + (p.swayPhase || 0)) * (p.swayAmp || 1.2);
        p.mesh.position.x += (p.vx + sway) * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += (p.vz + sway * 0.6) * dt;
        // Air drag terminal fall speed so petals, confetti & snowflakes float gracefully!
        p.vx *= Math.exp(-1.1 * dt);
        p.vz *= Math.exp(-1.1 * dt);
        if (p.vy < -2.6) p.vy = -2.6;
        if (p.kind !== 'snow') {
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.y += p.spin * 0.7 * dt;
          p.mesh.rotation.z += p.spin * 0.5 * dt;
        }
        p.mat.opacity = u > 0.78 ? ((1 - u) / 0.22) * p.baseOpacity : p.baseOpacity;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.kind === 'opening') {
        if (p.theme === 'haunted') {
          p.mesh.position.x += Math.sin(this.elapsed * 4 + p.spin) * dt;
          p.mesh.scale.setScalar(p.baseScale * (1 + 0.17 * Math.sin(this.elapsed * 7 + p.spin)));
        } else if (p.theme === 'volcano') {
          if (p.mat instanceof THREE.SpriteMaterial) p.mat.rotation = p.vy * 0.32;
          p.mesh.scale.setScalar(p.baseScale * (1 - u * 0.44));
        }
        p.mat.opacity = p.baseOpacity * Math.min(1, (1 - u) * 3);
      } else if (p.kind === 'ring') {
        const s = p.baseScale * (0.7 + u * 4.8);
        p.mesh.scale.set(s, s, 1);
        p.mat.opacity = (1 - u) * p.baseOpacity;
      } else if (p.kind === 'vapor') {
        // Billow out smoothly while decelerating across the tarmac!
        p.vx *= Math.exp(-2.2 * dt);
        p.vz *= Math.exp(-2.2 * dt);
        const s = p.baseScale * (0.85 + u * 1.75);
        p.mesh.scale.setScalar(s);
        const fadeIn = Math.min(1, u * 6);
        p.mat.opacity = fadeIn * (1 - u * u) * p.baseOpacity;
      } else if (p.kind === 'firework') {
        p.vx *= Math.exp(-1.35 * dt);
        p.vz *= Math.exp(-1.35 * dt);
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
        const s = p.baseScale * (1 - u * 0.55);
        p.mesh.scale.set(s * 0.85, s * 0.85, s * 2.0);
        // Subtle glittering twinkle as firework trails fade!
        const twinkle = u > 0.55 ? 0.65 + 0.35 * Math.sin(this.elapsed * 38 + i) : 1;
        p.mat.opacity = (1 - u * u) * p.baseOpacity * twinkle;
      } else if (p.kind === 'smoke') {
        const s = p.baseScale * (0.65 + u * 1.65);
        p.mesh.scale.setScalar(s);
        p.mat.opacity = (1 - u) * p.baseOpacity;
      } else {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
        p.mesh.scale.setScalar(p.baseScale * (1 - u * 0.65));
        p.mat.opacity = (1 - u * u) * p.baseOpacity;
      }
    }
  }
}
