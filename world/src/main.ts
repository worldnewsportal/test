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
const jacket = new THREE.MeshStandardMaterial({ color: 0x9a7950, roughness: 0.86 });
const jacketDark = new THREE.MeshStandardMaterial({ color: 0x4a5549, roughness: 0.9 });
const skin = new THREE.MeshStandardMaterial({ color: 0xc28e6c, roughness: 0.78 });
const hair = new THREE.MeshStandardMaterial({ color: 0x302c27, roughness: 0.92 });
const trousers = new THREE.MeshStandardMaterial({ color: 0x303d3a, roughness: 0.92 });
const boots = new THREE.MeshStandardMaterial({ color: 0x242a27, roughness: 0.95 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb99a5e, metalness: 0.55, roughness: 0.38 });
const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.37,0.72,6,12), jacket);
torso.position.y = 1.34; torso.castShadow = true; player.add(torso);
const chest = new THREE.Mesh(new THREE.BoxGeometry(0.52,0.23,0.16), jacketDark); chest.position.set(0,1.48,0.31); player.add(chest);
const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.115,0.13,0.2,10), skin); neck.position.y = 1.92; player.add(neck);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.255,20,16), skin); head.position.set(0,2.12,0.035); head.castShadow = true; player.add(head);
const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.264,18,12,0,Math.PI*2,0,Math.PI*0.57), hair); hairCap.position.set(0,2.16,-0.005); player.add(hairCap);
for (const side of [-1,1]) {
  const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055,9,8), skin); ear.position.set(side*0.25,2.1,0.02); player.add(ear);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.023,8,8), boots); eye.position.set(side*0.086,2.13,0.268); player.add(eye);
}
const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04,8,8), skin); nose.scale.set(0.68,0.75,1); nose.position.set(0,2.075,0.275); player.add(nose);
const backpack = new THREE.Group();
const bag = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.62,0.27), jacketDark); bag.position.set(0,1.43,-0.36); bag.castShadow = true; backpack.add(bag);
const bagTop = new THREE.Mesh(new THREE.BoxGeometry(0.42,0.15,0.3), brass); bagTop.position.set(0,1.77,-0.36); backpack.add(bagTop);
for (const side of [-1,1]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(0.075,0.68,0.07), jacket); strap.position.set(side*0.22,1.43,0.08); backpack.add(strap); }
player.add(backpack);
const legPivots: THREE.Group[] = [], armPivots: THREE.Group[] = [];
for (const side of [-1,1]) {
  const leg = new THREE.Group(); leg.position.set(side*0.17,0.91,0);
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135,0.47,4,9), trousers); thigh.position.y = -0.31; thigh.castShadow = true; leg.add(thigh);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25,0.17,0.4), boots); boot.position.set(0,-0.66,0.07); boot.castShadow = true; leg.add(boot);
  player.add(leg); legPivots.push(leg);
  const arm = new THREE.Group(); arm.position.set(side*0.43,1.62,0.005);
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.115,0.48,4,9), jacket); sleeve.position.y = -0.31; sleeve.rotation.z = -side*0.14; sleeve.castShadow = true; arm.add(sleeve);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105,10,8), skin); hand.position.set(0,-0.62,0.015); arm.add(hand);
  player.add(arm); armPivots.push(arm);
}
const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58,0.1,0.42), brass); belt.position.y = 0.99; player.add(belt);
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
