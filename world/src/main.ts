import * as THREE from 'three';
import './style.css';

type Quality = 'HIGH' | 'BALANCED' | 'LOW';
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $('#game') as HTMLCanvasElement;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ab6bc);
scene.fog = new THREE.FogExp2(0xa9c0bf, 0.00145);

const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.1, 1450);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);

const hemi = new THREE.HemisphereLight(0xcfe7f1, 0x43513a, 1.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2bb, 3.25);
sun.position.set(-110, 175, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(1536, 1536);
sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 380;
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.025;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x9fc9da, 0.62);
fill.position.set(100, 45, -110); scene.add(fill);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
function hash(x: number, z: number) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, z: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), fx), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), fx), fz) * 2 - 1;
}
function fbm(x: number, z: number) {
  let v = 0, a = 0.52, f = 1;
  for (let i = 0; i < 6; i++) { v += noise(x * f, z * f) * a; f *= 2.02; a *= 0.49; }
  return v;
}
function heightAt(x: number, z: number) {
  const wx = x + fbm(x * 0.0017 + 19, z * 0.0017 - 7) * 34;
  const wz = z + fbm(x * 0.0017 - 31, z * 0.0017 + 11) * 34;
  const continent = fbm(wx * 0.00145 + 5, wz * 0.00145 - 13) * 39;
  const hills = fbm(wx * 0.0062, wz * 0.0062) * 13;
  const ridges = Math.pow(Math.max(0, 1 - Math.abs(fbm(wx * 0.0028 + 40, wz * 0.0028 + 9))), 2.1) * 31;
  return continent + hills + ridges + Math.max(0, fbm(wx * 0.004, wz * 0.004) - 0.15) * 12 - 13;
}
function rnd(x: number, z: number, salt: number) {
  return hash(Math.floor(x * 7.13) + salt * 101, Math.floor(z * 7.13) - salt * 71);
}

function makeGroundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#718d55'; ctx.fillRect(0, 0, 512, 512);
  let seed = 48271;
  const rand = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  const palette = ['rgba(35,61,34,.14)', 'rgba(210,194,132,.13)', 'rgba(221,231,185,.11)', 'rgba(24,42,27,.12)'];
  for (let i = 0; i < 23000; i++) {
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    const s = 0.4 + rand() * 1.7; ctx.fillRect(rand() * 512, rand() * 512, s, s);
  }
  for (let i = 0; i < 180; i++) {
    const x = rand() * 512, y = rand() * 512;
    ctx.strokeStyle = 'rgba(41,66,38,.18)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 12, y - 2 - rand() * 6); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const groundTexture = makeGroundTexture();
const terrainMat = new THREE.MeshStandardMaterial({ map: groundTexture, vertexColors: true, roughness: 0.98 });
const barkMat = new THREE.MeshStandardMaterial({ color: 0x594334, roughness: 1 });
const treeMats = [0x294d39, 0x355b3d, 0x456b45, 0x587b4b].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }));
const rockMat = new THREE.MeshStandardMaterial({ color: 0x85877e, roughness: 0.96 });
const grassMat = new THREE.MeshStandardMaterial({ color: 0x9bb66d, roughness: 1, side: THREE.DoubleSide });
const chunkSize = 112, resolution = 42, renderDistance = 2;
const chunks = new Map<string, THREE.Group>();
const trunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 3.2, 7);
const pineGeo = new THREE.ConeGeometry(1.7, 4.4, 8);
const broadGeo = new THREE.IcosahedronGeometry(1.5, 1);
const rockGeo = new THREE.DodecahedronGeometry(1, 1);
const bladeGeo = new THREE.BufferGeometry();
bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute([
  -0.055,0,0, 0.055,0,0, -0.016,0.48,0,
  -0.055,0,0, -0.016,0.48,0, -0.018,0.50,0.012,
  0.055,0,0, 0.018,0.50,-0.012, -0.016,0.48,0
], 3));
bladeGeo.computeVertexNormals();
const dummy = new THREE.Object3D();
let quality: Quality = 'HIGH';

function addCabin(group: THREE.Group, x: number, z: number, y: number, seed: number) {
  const cabin = new THREE.Group(); cabin.position.set(x, y, z); cabin.rotation.y = seed * Math.PI * 2;
  const wood = new THREE.MeshStandardMaterial({ color: 0x70543a, roughness: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x454b43, roughness: 0.96 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.32, 6), wood); floor.position.y = 0.3; floor.castShadow = true; cabin.add(floor);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.4, 5.5), wood); walls.position.y = 2.1; walls.castShadow = true; walls.receiveShadow = true; cabin.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 3.2, 4), roofMat); roof.position.y = 5.45; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.78); roof.castShadow = true; cabin.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 0.12), barkMat); door.position.set(0, 1.48, 2.82); cabin.add(door);
  const glass = new THREE.MeshStandardMaterial({ color: 0xe0bd77, emissive: 0x6b461e, emissiveIntensity: 0.3 });
  for (const sx of [-1.9, 1.9]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 0.13), glass); w.position.set(sx, 2.5, 2.83); cabin.add(w); }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 0.7), rockMat); chimney.position.set(1.5, 5.6, -1.2); cabin.add(chimney);
  group.add(cabin);
}
function buildChunk(cx: number, cz: number) {
  const group = new THREE.Group(); group.position.set(cx * chunkSize, 0, cz * chunkSize);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], indices: number[] = [];
  const color = new THREE.Color();
  for (let z = 0; z <= resolution; z++) for (let x = 0; x <= resolution; x++) {
    const lx = x / resolution * chunkSize, lz = z / resolution * chunkSize;
    const wx = cx * chunkSize + lx, wz = cz * chunkSize + lz, h = heightAt(wx, wz);
    pos.push(lx, h, lz); uv.push(x / resolution * 12, z / resolution * 12);
    const slope = Math.abs(heightAt(wx + 1.2, wz) - heightAt(wx - 1.2, wz)) + Math.abs(heightAt(wx, wz + 1.2) - heightAt(wx, wz - 1.2));
    if (h < -3) color.setHex(0xb5a77e);
    else if (slope > 5.4) color.setHex(0x85877d);
    else if (h > 54) color.setHex(0xb6b9b2);
    else if (h > 34) color.setHex(0x737e69);
    else if (h > 18) color.setHex(0x637e52);
    else color.setHex(0x78965b);
    color.multiplyScalar(0.92 + rnd(wx, wz, 7) * 0.16); col.push(color.r, color.g, color.b);
  }
  for (let z = 0; z < resolution; z++) for (let x = 0; x < resolution; x++) {
    const a = z * (resolution + 1) + x, b = a + 1, c = a + resolution + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, terrainMat); ground.receiveShadow = true; group.add(ground);

  const count = quality === 'LOW' ? 27 : quality === 'BALANCED' ? 44 : 64;
  const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, count);
  const pineLayers = [0,1,2].map(i => new THREE.InstancedMesh(pineGeo, treeMats[i + 1], count));
  const broad = new THREE.InstancedMesh(broadGeo, treeMats[2], Math.ceil(count * 0.25));
  let ti = 0, bi = 0;
  for (let i = 0; i < count * 5; i++) {
    const lx = rnd(cx * chunkSize + i * 3.7, cz * chunkSize + 4, 4) * chunkSize;
    const lz = rnd(cx * chunkSize + 5, cz * chunkSize + i * 4.1, 8) * chunkSize;
    const wx = cx * chunkSize + lx, wz = cz * chunkSize + lz, y = heightAt(wx, wz);
    const slope = Math.abs(heightAt(wx + 2, wz) - heightAt(wx - 2, wz));
    const trail = Math.abs(Math.sin((wx + wz * 0.42) * 0.009)) * 4.2;
    if (y < -1 || y > 61 || slope > 5.5 || trail < 0.8) continue;
    const scale = 0.68 + rnd(wx, wz, 3) * 0.9;
    const isBroad = rnd(wx, wz, 13) > 0.76;
    dummy.position.set(lx, y + 1.35 * scale, lz);
    dummy.rotation.set(0, rnd(wx, wz, 9) * Math.PI * 2, 0); dummy.scale.set(scale, scale, scale); dummy.updateMatrix();
    trunks.setMatrixAt(ti, dummy.matrix);
    if (isBroad && bi < broad.count) {
      dummy.position.y = y + 4.0 * scale; dummy.scale.set(1.35 * scale, 1.1 * scale, 1.25 * scale); dummy.updateMatrix(); broad.setMatrixAt(bi++, dummy.matrix);
      for (let layer = 0; layer < 3; layer++) {
        dummy.position.set(lx, y, lz); dummy.scale.setScalar(0); dummy.updateMatrix(); pineLayers[layer].setMatrixAt(ti, dummy.matrix);
      }
    } else {
      for (let layer = 0; layer < 3; layer++) {
        dummy.position.y = y + (3.2 + layer * 1.06) * scale;
        dummy.scale.set(scale * (1.1 - layer * 0.19), scale * (1.02 - layer * 0.08), scale * (1.1 - layer * 0.19));
        dummy.updateMatrix(); pineLayers[layer].setMatrixAt(ti, dummy.matrix);
      }
    }
    ti++; if (ti >= count) break;
  }
  trunks.count = ti; trunks.castShadow = quality !== 'LOW'; trunks.receiveShadow = true; group.add(trunks);
  for (const mesh of pineLayers) { mesh.count = ti; mesh.castShadow = quality !== 'LOW'; group.add(mesh); }
  broad.count = bi; broad.castShadow = quality !== 'LOW'; group.add(broad);

  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, quality === 'LOW' ? 8 : 17);
  for (let i = 0; i < rocks.count; i++) {
    const x = rnd(cx * chunkSize + i * 2, cz * chunkSize, 31) * chunkSize;
    const z = rnd(cx * chunkSize, cz * chunkSize + i * 2, 32) * chunkSize;
    const y = heightAt(cx * chunkSize + x, cz * chunkSize + z);
    const s = 0.3 + rnd(x, z, 4) * 1.8;
    dummy.position.set(x, y + 0.3, z); dummy.rotation.set(rnd(x,z,1), rnd(x,z,2) * 6, rnd(x,z,3));
    dummy.scale.set(s, s * (0.45 + rnd(x,z,5) * 0.5), s * 0.8); dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = quality !== 'LOW'; group.add(rocks);

  const grassCount = quality === 'LOW' ? 260 : quality === 'BALANCED' ? 850 : 1450;
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  const grassColor = new THREE.Color();
  for (let i = 0; i < grassCount; i++) {
    const x = rnd(cx * chunkSize + i * 0.17, cz * chunkSize + i, 80) * chunkSize;
    const z = rnd(cx * chunkSize - i, cz * chunkSize + i * 0.19, 81) * chunkSize;
    const wx = cx * chunkSize + x, wz = cz * chunkSize + z, y = heightAt(wx, wz);
    const s = y < -1 || y > 35 ? 0 : 0.48 + rnd(wx, wz, 82) * 1.2;
    dummy.position.set(x, y + 0.015, z); dummy.rotation.set(0, rnd(wx,wz,83) * Math.PI * 2, (rnd(wx,wz,84) - 0.5) * 0.2);
    dummy.scale.set(s, s, s); dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
    grassColor.setHSL(0.23 + rnd(wx,wz,85) * 0.045, 0.3, 0.34 + rnd(wx,wz,87) * 0.16); grass.setColorAt(i, grassColor);
  }
  group.add(grass);
  if (hash(cx + 300, cz - 500) > 0.94 && Math.abs(cx) + Math.abs(cz) > 2) {
    const x = 24 + hash(cx, cz) * 62, z = 22 + hash(cx + 5, cz - 9) * 65;
    addCabin(group, x, z, heightAt(cx * chunkSize + x, cz * chunkSize + z), hash(cx + 2, cz + 7));
  }
  return group;
}
function updateChunks(px: number, pz: number) {
  const cx = Math.floor(px / chunkSize), cz = Math.floor(pz / chunkSize);
  for (let z = -renderDistance; z <= renderDistance; z++) for (let x = -renderDistance; x <= renderDistance; x++) {
    const key = (cx + x) + ',' + (cz + z);
    if (!chunks.has(key)) { const g = buildChunk(cx + x, cz + z); chunks.set(key, g); scene.add(g); }
  }
  for (const [key, g] of chunks) {
    const p = key.split(',').map(Number);
    if (Math.abs(p[0] - cx) > renderDistance + 1 || Math.abs(p[1] - cz) > renderDistance + 1) {
      scene.remove(g);
      const ground = g.children[0];
      if (ground instanceof THREE.Mesh) ground.geometry.dispose();
      chunks.delete(key);
    }
  }
}

const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vSky; void main(){vSky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'varying vec3 vSky; void main(){float h=normalize(vSky).y;vec3 horizon=vec3(0.72,0.79,0.76);vec3 zenith=vec3(0.19,0.38,0.49);vec3 low=vec3(0.79,0.72,0.59);float t=smoothstep(-0.18,0.72,h);vec3 c=mix(low,horizon,smoothstep(-0.45,0.08,h));c=mix(c,zenith,t);float glow=pow(max(0.0,1.0-abs(h-0.025)*5.0),3.0);c+=vec3(0.16,0.13,0.08)*glow;gl_FragColor=vec4(c,1.0);}'
}));
sky.frustumCulled = false; scene.add(sky);
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 18), new THREE.MeshBasicMaterial({ color: 0xffe0ab }));
sunDisc.position.set(-275, 215, -430); scene.add(sunDisc);
const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 128;
const glowCtx = glowCanvas.getContext('2d')!;
const glow = glowCtx.createRadialGradient(64,64,2,64,64,64);
glow.addColorStop(0,'rgba(255,231,178,.6)'); glow.addColorStop(.22,'rgba(255,221,157,.24)'); glow.addColorStop(1,'rgba(255,221,157,0)');
glowCtx.fillStyle = glow; glowCtx.fillRect(0,0,128,128);
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, depthWrite: false }));
sunHalo.position.copy(sunDisc.position); sunHalo.scale.set(112,112,1); scene.add(sunHalo);

const clouds = new THREE.Group(); scene.add(clouds);
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf0eee2, roughness: 1, transparent: true, opacity: 0.78 });
for (let i = 0; i < 22; i++) {
  const cloud = new THREE.Group(), total = 4 + Math.floor(Math.random() * 4);
  for (let j = 0; j < total; j++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), cloudMat);
    puff.scale.set(8 + Math.random()*12, 2.5 + Math.random()*2.5, 5 + Math.random()*7);
    puff.position.set(j*7-total*2.8, Math.random()*1.8, Math.sin(j*1.6)*4); cloud.add(puff);
  }
  cloud.position.set((Math.random()-.5)*850, 90+Math.random()*76, (Math.random()-.5)*850); clouds.add(cloud);
}
const waterGeo = new THREE.PlaneGeometry(1900,1900); waterGeo.rotateX(-Math.PI/2);
const water = new THREE.Mesh(waterGeo, new THREE.MeshPhysicalMaterial({
  color: 0x477e83, roughness: 0.22, metalness: 0.08, clearcoat: 0.72, clearcoatRoughness: 0.2, transparent: true, opacity: 0.84
}));
water.position.y = -14; scene.add(water);

const player = new THREE.Group(); scene.add(player);
// A custom, reference-inspired frontier survivor: rugged layered clothing, field gear and a readable silhouette.
const skin = new THREE.MeshStandardMaterial({ color: 0xb97f5e, roughness: 0.82 });
const skinLight = new THREE.MeshStandardMaterial({ color: 0xc9906d, roughness: 0.8 });
const hair = new THREE.MeshStandardMaterial({ color: 0x302820, roughness: 0.96 });
const beardMat = new THREE.MeshStandardMaterial({ color: 0x40352c, roughness: 1 });
const vest = new THREE.MeshStandardMaterial({ color: 0x81735e, roughness: 0.96 });
const vestEdge = new THREE.MeshStandardMaterial({ color: 0xb2a184, roughness: 0.92 });
const hoodMat = new THREE.MeshStandardMaterial({ color: 0xb4aa98, roughness: 1 });
const trousers = new THREE.MeshStandardMaterial({ color: 0x55584d, roughness: 1 });
const trouserDark = new THREE.MeshStandardMaterial({ color: 0x393f39, roughness: 1 });
const leather = new THREE.MeshStandardMaterial({ color: 0x594332, roughness: 0.95 });
const leatherLight = new THREE.MeshStandardMaterial({ color: 0x8b6747, roughness: 0.9 });
const canvasMat = new THREE.MeshStandardMaterial({ color: 0x9a7951, roughness: 1 });
const metal = new THREE.MeshStandardMaterial({ color: 0x77796e, metalness: 0.55, roughness: 0.48 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb99a5e, metalness: 0.48, roughness: 0.48 });
const dark = new THREE.MeshStandardMaterial({ color: 0x252a27, roughness: 0.96 });
function part(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x:number,y:number,z:number, sx=1,sy=1,sz=1, rx=0,ry=0,rz=0) {
  const m = new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.scale.set(sx,sy,sz); m.rotation.set(rx,ry,rz); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function strap(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius:number, mat: THREE.Material) {
  const d=new THREE.Vector3().subVectors(b,a), mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,d.length(),8),mat);
  mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); mesh.castShadow=true; parent.add(mesh); return mesh;
}
// Body and exposed chest
const body = new THREE.Group(); player.add(body);
part(new THREE.CapsuleGeometry(.34,.55,7,14),skin,body,0,1.42,0,.98,1.08,.82);
part(new THREE.SphereGeometry(.285,16,12),skinLight,body,0,1.56,.12,1,.72,.62);
part(new THREE.CapsuleGeometry(.105,.18,4,10),skin,body,0,1.91,0);
part(new THREE.SphereGeometry(.245,20,16),skinLight,body,0,2.15,.035,1,1.12,.96);
// Hair, side locks and a short rugged beard
part(new THREE.SphereGeometry(.257,18,14,0,Math.PI*2,0,Math.PI*.62),hair,body,0,2.2,-.012,1.08,1,.95);
part(new THREE.SphereGeometry(.17,12,10),hair,body,0,2.29,-.12,1.15,.72,1.1);
for(const side of [-1,1]){
  part(new THREE.CapsuleGeometry(.045,.16,4,7),hair,body,side*.22,2.14,-.005,1,1,.9);
  part(new THREE.SphereGeometry(.043,8,7),skin,body,side*.24,2.13,.02);
  part(new THREE.SphereGeometry(.022,8,8),dark,body,side*.085,2.17,.247);
  part(new THREE.SphereGeometry(.045,8,7),beardMat,body,side*.085,2.015,.17,1,.8,.7);
}
part(new THREE.SphereGeometry(.105,10,8),beardMat,body,0,1.99,.17,1,.7,.75);
part(new THREE.ConeGeometry(.036,.095,8),skinLight,body,0,2.105,.27,1,1,1,Math.PI/2,0,0);
// Open sleeveless hooded vest: back panel, split front panels, collar and seams
part(new THREE.BoxGeometry(.48,.75,.16),vest,body,0,1.43,-.275);
for(const side of [-1,1]){
  part(new THREE.BoxGeometry(.19,.7,.12),vest,body,side*.205,1.48,.225,1,1,1,0,0,-side*.12);
  part(new THREE.BoxGeometry(.035,.68,.035),vestEdge,body,side*.285,1.47,.245,1,1,1,0,0,-side*.12);
  part(new THREE.BoxGeometry(.09,.18,.12),vest,body,side*.19,1.86,.035,1,1,1,0,0,-side*.28);
}
// Folded hood around the back of the neck
part(new THREE.TorusGeometry(.205,.075,8,16,Math.PI*1.5),hoodMat,body,0,1.91,-.13,1,1.2,1,Math.PI/2,0,Math.PI);
part(new THREE.BoxGeometry(.36,.16,.12),hoodMat,body,0,1.82,-.22,1,1,1,-.2,0,0);
// Shoulder straps and stitched utility harness
for(const side of [-1,1]){
  strap(body,new THREE.Vector3(side*.29,1.83,.12),new THREE.Vector3(side*.19,1.13,.31),.035,leather);
  part(new THREE.BoxGeometry(.11,.075,.035),brass,body,side*.24,1.51,.33);
}
// Arms: exposed upper arms, wrapped forearms and gloves
const legPivots: THREE.Group[] = [], armPivots: THREE.Group[] = [];
for(const side of [-1,1]){
  const arm=new THREE.Group(); arm.position.set(side*.39,1.73,0); player.add(arm); armPivots.push(arm);
  part(new THREE.SphereGeometry(.155,12,10),skinLight,arm,side*.025,-.045,0,1.05,1.05,1);
  part(new THREE.CapsuleGeometry(.105,.28,5,10),skin,arm,side*.035,-.25,.015,1,1,.95,0,0,-side*.12);
  part(new THREE.CapsuleGeometry(.078,.31,5,9),skinLight,arm,side*.05,-.53,.025,1,1,.9,0,0,-side*.08);
  // forearm leather wraps
  for(let i=0;i<4;i++) part(new THREE.TorusGeometry(.083,.018,6,12),leatherLight,arm,side*(.05+i*.006),-.43-i*.055,.025,1,1,1,Math.PI/2,0,0);
  part(new THREE.SphereGeometry(.083,10,8),skin,arm,side*.055,-.76,.035,1,.9,.9);
  part(new THREE.BoxGeometry(.13,.075,.13),leather,arm,side*.055,-.77,.065);
}
// Cargo trousers, articulated legs, knee patches, pockets and ankle wraps
for(const side of [-1,1]){
  const leg=new THREE.Group(); leg.position.set(side*.17,.98,0); player.add(leg); legPivots.push(leg);
  part(new THREE.CapsuleGeometry(.145,.42,5,10),trousers,leg,0,-.28,0,1.04,1,.96);
  part(new THREE.CapsuleGeometry(.105,.34,5,9),trousers,leg,0,-.65,.01,1,1,.96);
  part(new THREE.BoxGeometry(.23,.18,.055),leatherLight,leg,0,-.39,.105,1,1,1);
  part(new THREE.BoxGeometry(.16,.2,.07),trouserDark,leg,side*.12,-.29,.055,1,1,1,0,0,-side*.12);
  part(new THREE.BoxGeometry(.15,.22,.1),canvasMat,leg,side*.12,-.31,.105,1,1,1,0,0,-side*.12);
  part(new THREE.BoxGeometry(.16,.12,.07),leather,leg,0,-.68,.015);
  for(let i=0;i<4;i++) part(new THREE.TorusGeometry(.108,.023,6,12),leatherLight,leg,0,-.72-i*.052,.01,1,1,1,Math.PI/2,0,0);
  // Heavy worn hiking boot
  part(new THREE.BoxGeometry(.25,.2,.4),leather,leg,0,-.91,.105,1,1,1);
  part(new THREE.BoxGeometry(.255,.055,.41),dark,leg,0,-1.015,.11);
  part(new THREE.BoxGeometry(.19,.12,.18),leatherLight,leg,0,-.86,.235);
  // Utility pouch on outer thigh
  part(new THREE.BoxGeometry(.16,.2,.13),leather,leg,side*.18,-.35,.02,1,1,1,0,0,-side*.1);
  part(new THREE.BoxGeometry(.13,.035,.14),brass,leg,side*.18,-.26,.03);
}
// Waist belt, buckle, pouches and hanging field kit
part(new THREE.CylinderGeometry(.34,.34,.105,16),leather,player,0,1.02,0,1,1,.84);
part(new THREE.BoxGeometry(.13,.12,.045),brass,player,0,1.02,.31);
for(const side of [-1,1]){
  part(new THREE.BoxGeometry(.2,.19,.17),leather,player,side*.31,.92,.04,1,1,1,0,0,-side*.08);
  part(new THREE.BoxGeometry(.17,.05,.18),leatherLight,player,side*.31,1.025,.05);
  part(new THREE.CylinderGeometry(.045,.045,.12,8),metal,player,side*.31,.78,.04);
}
// Backpack with bedroll, straps, side pockets and stitched flap
const backpack=new THREE.Group(); player.add(backpack);
part(new THREE.BoxGeometry(.48,.68,.3),canvasMat,backpack,0,1.48,-.43,1,1,1,0,0,0);
part(new THREE.BoxGeometry(.43,.19,.32),hoodMat,backpack,0,1.88,-.43,1,1,1,.12,0,0);
part(new THREE.BoxGeometry(.4,.24,.045),leather,backpack,0,1.51,-.265);
part(new THREE.BoxGeometry(.16,.07,.035),brass,backpack,0,1.42,-.235);
for(const side of [-1,1]){
  part(new THREE.BoxGeometry(.13,.3,.2),leatherLight,backpack,side*.27,1.35,-.42);
  strap(backpack,new THREE.Vector3(side*.22,1.8,-.22),new THREE.Vector3(side*.2,1.14,-.22),.035,leather);
}
// Bedroll lashed across the top
part(new THREE.CylinderGeometry(.105,.105,.52,10),hoodMat,backpack,0,1.98,-.42,1,1,1,0,0,Math.PI/2);
// Quiver and visible arrow shafts over the shoulder
part(new THREE.CylinderGeometry(.105,.13,.67,10),leather,player,.19,1.83,-.49,.9,1,1,0,0,-.18);
for(let i=0;i<5;i++){
  const x=.12+i*.045;
  part(new THREE.CylinderGeometry(.009,.009,.8,5),metal,player,x,2.18,-.48,1,1,1,0,0,-.13);
  part(new THREE.ConeGeometry(.025,.09,5),metal,player,x,2.61,-.53,1,1,1);
  part(new THREE.ConeGeometry(.035,.1,5),vestEdge,player,x,1.76,-.43,1,1,1,Math.PI,0,0);
}
// Curved wooden bow carried on the pack
const bowCurve=new THREE.CatmullRomCurve3([
  new THREE.Vector3(-.34,1.25,-.57),new THREE.Vector3(-.47,1.55,-.57),
  new THREE.Vector3(-.42,1.92,-.57),new THREE.Vector3(-.25,2.22,-.57)
]);
const bow= new THREE.Mesh(new THREE.TubeGeometry(bowCurve,18,.027,7,false),leatherLight); bow.castShadow=true; player.add(bow);
strap(player,new THREE.Vector3(-.25,1.25,-.56),new THREE.Vector3(-.25,2.22,-.56),.006,vestEdge);
const playerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.82,28), new THREE.MeshBasicMaterial({ color:0x162018, transparent:true, opacity:0.25, depthWrite:false }));
playerShadow.rotation.x = -Math.PI/2; playerShadow.position.y = 0.026; player.add(playerShadow);

let px = 0, pz = 0, py = heightAt(0,0), vy = 0, yaw = 0, cameraYaw = 0, cameraPitch = 0.18;
let joyX = 0, joyY = 0, running = false, paused = false, onGround = true;
const keys = new Set<string>();
player.position.set(px,py,pz); updateChunks(px,pz); camera.position.set(0,5,9);

function setQuality(q: Quality) {
  quality = q;
  const ratio = q === 'HIGH' ? 1.5 : q === 'BALANCED' ? 1.18 : 0.88;
  renderer.setPixelRatio(Math.min(devicePixelRatio,ratio));
  renderer.shadowMap.enabled = q !== 'LOW';
  sun.shadow.mapSize.set(q === 'HIGH' ? 1536 : 1024, q === 'HIGH' ? 1536 : 1024);
  sun.shadow.needsUpdate = true;
  $('#quality').textContent = q === 'HIGH' ? 'HD' : q === 'BALANCED' ? 'MID' : 'ECO';
}
$('#quality').addEventListener('click', () => setQuality(quality === 'HIGH' ? 'BALANCED' : quality === 'BALANCED' ? 'LOW' : 'HIGH'));
function pause(value: boolean) { paused = value; $('#pause-panel').classList.toggle('hidden',!value); }
$('#pause').addEventListener('click', () => pause(true));
$('#resume').addEventListener('click', () => pause(false));

const joystick = $('#joystick'), stick = $('#stick');
let joyPointer: number | null = null;
function joystickMove(e: PointerEvent) {
  const r = joystick.getBoundingClientRect(), dx = e.clientX-r.left-r.width/2, dy = e.clientY-r.top-r.height/2;
  const max = r.width*0.34, len = Math.hypot(dx,dy), scale = Math.min(1,max/Math.max(1,len));
  joyX = dx/Math.max(1,len)*scale; joyY = dy/Math.max(1,len)*scale;
  stick.style.transform = 'translate(calc(-50% + '+(joyX*max)+'px),calc(-50% + '+(joyY*max)+'px))';
}
joystick.addEventListener('pointerdown',(e:PointerEvent)=>{joyPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);joystickMove(e);});
joystick.addEventListener('pointermove',(e:PointerEvent)=>{if(joyPointer===e.pointerId)joystickMove(e);});
function joyEnd(e:PointerEvent){if(joyPointer===e.pointerId){joyPointer=null;joyX=joyY=0;stick.style.transform='translate(-50%,-50%)';}}
joystick.addEventListener('pointerup',joyEnd); joystick.addEventListener('pointercancel',joyEnd);
let lookPointer: number|null = null, lastX = 0, lastY = 0;
canvas.addEventListener('pointerdown',(e:PointerEvent)=>{if(e.pointerType==='mouse'&&e.button!==0)return;lookPointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',(e:PointerEvent)=>{if(lookPointer!==e.pointerId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;cameraYaw-=dx*0.0042;cameraPitch=clamp(cameraPitch+dy*0.003,-0.13,0.82);});
function lookEnd(e:PointerEvent){if(lookPointer===e.pointerId)lookPointer=null;}
canvas.addEventListener('pointerup',lookEnd);canvas.addEventListener('pointercancel',lookEnd);
$('#jump').addEventListener('pointerdown',()=>{if(onGround&&!paused){vy=8.2;onGround=false;}});
const runButton = $('#run');
runButton.addEventListener('pointerdown',()=>{running=true;runButton.classList.add('active');});
const stopRun = ()=>{running=false;runButton.classList.remove('active');};
runButton.addEventListener('pointerup',stopRun);runButton.addEventListener('pointercancel',stopRun);runButton.addEventListener('pointerleave',stopRun);
addEventListener('keydown',(e:KeyboardEvent)=>{keys.add(e.code);if(e.code==='ShiftLeft'||e.code==='ShiftRight')running=true;if(e.code==='Space'&&onGround&&!paused){vy=8.2;onGround=false;}if(e.code==='Escape')pause(!paused);});
addEventListener('keyup',(e:KeyboardEvent)=>{keys.delete(e.code);if(e.code==='ShiftLeft'||e.code==='ShiftRight')running=false;});
addEventListener('blur',()=>{keys.clear();running=false;joyX=joyY=0;stopRun();});
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,quality==='HIGH'?1.5:quality==='BALANCED'?1.18:0.88));}
addEventListener('resize',resize);

const clock = new THREE.Clock(), target = new THREE.Vector3(), desired = new THREE.Vector3();
let elapsed = 0, hudTick = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(),0.035); elapsed += dt;
  if (!paused) {
    const kx = (keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    const ky = (keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0);
    const ix = clamp(joyX+kx,-1,1), iy = clamp(joyY+ky,-1,1), amount = Math.min(1,Math.hypot(ix,iy));
    const speed = running ? 10.2 : 5.8;
    if (amount>0.045) {
      const fx=-Math.sin(cameraYaw), fz=-Math.cos(cameraYaw), rx=Math.cos(cameraYaw), rz=-Math.sin(cameraYaw);
      const dx=(rx*ix+fx*(-iy))*speed*dt, dz=(rz*ix+fz*(-iy))*speed*dt;
      px+=dx; pz+=dz;
      const wanted=Math.atan2(dx,dz), delta=THREE.MathUtils.euclideanModulo(wanted-yaw+Math.PI,Math.PI*2)-Math.PI;
      yaw+=delta*(1-Math.exp(-11*dt)); player.rotation.y=yaw;
    }
    vy-=22*dt; py+=vy*dt;
    const floor=heightAt(px,pz);
    if(py<=floor){py=floor;vy=0;onGround=true;}
    player.position.set(px,py,pz);
    const gait=amount>0.045?elapsed*(running?13.5:9.2):0;
    legPivots[0].rotation.x=Math.sin(gait)*0.62;legPivots[1].rotation.x=-Math.sin(gait)*0.62;
    armPivots[0].rotation.x=-Math.sin(gait)*0.43;armPivots[1].rotation.x=Math.sin(gait)*0.43;
    torso.position.y=1.34+(amount>0.045?Math.abs(Math.sin(gait*2))*0.026:0);torso.rotation.z=ix*-0.045;
    updateChunks(px,pz);
    sky.position.copy(camera.position);
    target.set(px,py+1.45,pz);
    const distance=running?8.3:8.8, cp=Math.cos(cameraPitch), sp=Math.sin(cameraPitch);
    desired.set(px+Math.sin(cameraYaw)*distance*cp,py+2.25+sp*distance,pz+Math.cos(cameraYaw)*distance*cp);
    camera.position.lerp(desired,1-Math.exp(-6.2*dt));camera.lookAt(target);
    clouds.position.x=Math.sin(elapsed*0.011)*9;clouds.position.z=Math.cos(elapsed*0.008)*5;
    water.position.x=px;water.position.z=pz;
    sun.position.x=-110+Math.sin(elapsed*0.018)*24;sunDisc.position.x=-275+Math.sin(elapsed*0.018)*24;sunHalo.position.copy(sunDisc.position);
    hudTick+=dt;
    if(hudTick>0.12){hudTick=0;$('#speed').textContent=String(Math.round(amount*speed*3.6));$('#coords').textContent='N '+String(Math.round(pz)).padStart(3,'0')+' · E '+String(Math.round(px)).padStart(3,'0');const h=heightAt(px,pz);$('#region').textContent=h>48?'THE HIGH COUNTRY':h<-3?'THE LOWLAND SHORE':Math.abs(fbm(px*.003,pz*.003))>.56?'THE WILD HIGHLANDS':'THE GREEN EXPANSE';}
  } else { sky.position.copy(camera.position); }
  renderer.render(scene,camera);
}
animate();
setTimeout(()=>{const loading=$('#loading');loading.style.opacity='0';setTimeout(()=>loading.remove(),800);},1100);
setQuality('HIGH');
