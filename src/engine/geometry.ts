import * as THREE from 'three';

export const SHARED_GEO = {
  cube: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 24, 18),
  piece: new THREE.SphereGeometry(1, 18, 14),
  disk: new THREE.CylinderGeometry(1, 1, 1, 32),
  cone: new THREE.ConeGeometry(1, 1, 10),
  plane: new THREE.PlaneGeometry(1, 1),
  hoop: new THREE.TorusGeometry(1, 0.08, 8, 24),
  torusThin: new THREE.TorusGeometry(0.28, 0.036, 8, 24),
};

const partCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

export function getMaterial(color: string | THREE.Material, lit = true): THREE.Material {
  if (typeof color !== 'string') return color;
  const key = `${color}_${lit ? 's' : 'b'}`;
  let m = matCache.get(key);
  if (!m) {
    m = lit
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 })
      : new THREE.MeshBasicMaterial({ color });
    matCache.set(key, m);
  }
  return m;
}

export function addMesh(
  root: THREE.Object3D,
  geo: THREE.BufferGeometry,
  color: string | THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, getMaterial(color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  root.add(m);
  return m;
}

export function addGroup(root: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  root.add(g);
  return g;
}

export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type SculptAddFn = (
  color: string,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rz?: number,
  geo?: THREE.BufferGeometry,
  rx?: number,
  ry?: number,
) => THREE.Mesh;

export type SculptLineFn = (color: string, points: [number, number, number][], radius: number) => void;

export function sculpt(key: string, draw: (o: SculptAddFn, line: SculptLineFn) => void): THREE.BufferGeometry {
  const cached = partCache.get(key);
  if (cached) return cached;

  const list: THREE.Mesh[] = [];
  const o: SculptAddFn = (c, x, y, z, sx, sy, sz, rz = 0, geo = SHARED_GEO.piece, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, rz);
    list.push(m);
    return m;
  };
  const line: SculptLineFn = (c, points, size) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, points.length * 4, size, 6, false);
    list.push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c })));
  };

  draw(o, line);

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  for (const obj of list) {
    obj.updateMatrix();
    normalMat.getNormalMatrix(obj.matrix);
    const g = obj.geometry;
    const base = positions.length / 3;
    const posAttr = g.attributes.position;
    const normAttr = g.attributes.normal;
    const colArr = (obj.material as THREE.MeshBasicMaterial).color.toArray();
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrix);
      positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
      normals.push(v.x, v.y, v.z);
      colors.push(colArr[0], colArr[1], colArr[2]);
    }
    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) indices.push(base + idxArr[i]);
    } else {
      for (let i = 0; i < posAttr.count; i++) indices.push(base + i);
    }
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  out.setIndex(indices);
  partCache.set(key, out);
  return out;
}

let cachedEnvMap: THREE.CubeTexture | null = null;
export function getStudioEnvMap(): THREE.CubeTexture {
  if (cachedEnvMap) return cachedEnvMap;
  const faces = Array.from({ length: 6 }, (_, j) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 128);
    const stops: [number, string][] = [
      [0, '#5a88d4'],
      [0.24, '#cbe6ff'],
      [0.34, '#ffffff'],
      [0.41, '#8eb8de'],
      [0.48, '#32507d'],
      [0.51, '#d8f3ff'],
      [0.54, '#111b2c'],
      [0.74, '#09101d'],
      [1, '#314466'],
    ];
    for (const [p, col] of stops) sky.addColorStop(p, col);
    g.fillStyle = j === 2 ? '#8bb3df' : j === 3 ? '#101f33' : sky;
    g.fillRect(0, 0, 128, 128);
    if (j !== 3) {
      g.fillStyle = '#ffffffdd';
      g.rotate(0.18);
      g.fillRect(j % 2 ? 70 : 28, -6, 11, 58);
      g.fillRect(j % 2 ? 86 : 44, -6, 4, 58);
    }
    return c;
  });
  const cube = new THREE.CubeTexture(faces);
  cube.colorSpace = THREE.SRGBColorSpace;
  cube.needsUpdate = true;
  cachedEnvMap = cube;
  return cube;
}
