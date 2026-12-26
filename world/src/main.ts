import * as THREE from 'three';
import './style.css';

type Quality = 'HIGH' | 'BALANCED' | 'LOW';
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9db9bd);
scene.fog = new THREE.FogExp2(0x9db9bd, 0.00215);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 950);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const hemi = new THREE.HemisphereLight(0xc7e4ec, 0x45553b, 1.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe5bd, 3.1);
sun.position.set(-120, 190, 95); sun.castShadow = true;
sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-90; sun.shadow.camera.right=90; sun.shadow.camera.top=90; sun.shadow.camera.bottom=-90; sun.shadow.bias=-0.00025; scene.add(sun);
const fill = new THREE.DirectionalLight(0x9bc5d3, 0.7); fill.position.set(100,50,-100); scene.add(fill);

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(t:number)=>t*t*(3-2*t);
function hash(x:number,z:number){let n=Math.imul(x,374761393)+Math.imul(z,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x:number,z:number){const ix=Math.floor(x),iz=Math.floor(z),fx=smooth(x-ix),fz=smooth(z-iz);return lerp(lerp(hash(ix,iz),hash(ix+1,iz),fx),lerp(hash(ix,iz+1),hash(ix+1,iz+1),fx),fz)*2-1;}
function fbm(x:number,z:number){let v=0,a=.52,f=1;for(let i=0;i<5;i++){v+=noise(x*f,z*f)*a;f*=2.03;a*=.49;}return v;}
function heightAt(x:number,z:number){const broad=fbm(x*.0019+12,z*.0019-7)*30;const hills=fbm(x*.008,z*.008)*8;const ridge=Math.pow(Math.max(0,1-Math.abs(fbm(x*.003+40,z*.003+9))),2)*18;return broad+hills+ridge-4;}
function seeded(x:number,z:number,i:number){return hash(Math.floor(x*13)+i*101,Math.floor(z*13)-i*71);}
const chunkSize=96, resolution=30, renderDistance=2;
const chunks=new Map<string,THREE.Group>();
const terrainMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
const trunkGeo=new THREE.CylinderGeometry(.16,.25,2.6,5);
const leafGeo=new THREE.ConeGeometry(1.45,4.8,6);
const rockGeo=new THREE.DodecahedronGeometry(1,0);
const trunkMat=new THREE.MeshStandardMaterial({color:0x594634,roughness:1});
const leafMats=[0x355c42,0x416b49,0x56784c,0x294f40].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:1}));
const rockMat=new THREE.MeshStandardMaterial({color:0x777b70,roughness:1});
function makeChunk(cx:number,cz:number){
 const group=new THREE.Group();group.position.set(cx*chunkSize,0,cz*chunkSize);
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 const color=new THREE.Color();
 for(let z=0;z<=resolution;z++)for(let x=0;x<=resolution;x++){
  const wx=cx*chunkSize+x/resolution*chunkSize,wz=cz*chunkSize+z/resolution*chunkSize;
  const h=heightAt(wx,wz);positions.push(x/resolution*chunkSize,h,z/resolution*chunkSize);
  const slope=Math.abs(heightAt(wx+1,wz)-heightAt(wx-1,wz))+Math.abs(heightAt(wx,wz+1)-heightAt(wx,wz-1));
  if(h<1.3)color.setHex(0xb2a47e);else if(slope>3.1)color.setHex(0x777b70);else if(h>29)color.setHex(0x89928b);else if(h>16)color.setHex(0x667c58);else color.setHex(0x668451);
  const variation=(seeded(wx,wz,2)-.5)*.12;color.multiplyScalar(1+variation);colors.push(color.r,color.g,color.b);
 }
 for(let z=0;z<resolution;z++)for(let x=0;x<resolution;x++){const a=z*(resolution+1)+x,b=a+1,c=a+resolution+1,d=c+1;indices.push(a,c,b,b,c,d);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
 const ground=new THREE.Mesh(geo,terrainMat);ground.receiveShadow=true;group.add(ground);
 const count=quality==='LOW'?22:quality==='BALANCED'?38:58;
 const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,count),leaves=new THREE.InstancedMesh(leafGeo,leafMats[0],count),rocks=new THREE.InstancedMesh(rockGeo,rockMat,quality==='LOW'?7:13);
 const dummy=new THREE.Object3D();let ti=0,ri=0;
 for(let i=0;i<count*3;i++){
  const lx=seeded(cx*chunkSize+i,cz*chunkSize,4)*chunkSize,lz=seeded(cx*chunkSize,cz*chunkSize+i,8)*chunkSize;
  const wx=cx*chunkSize+lx,wz=cz*chunkSize+lz,h=heightAt(wx,wz);
  const path=Math.abs(Math.sin((wx+wz*.42)*.012))*5;
  if(h<2.8||h>34||path<1.05)continue;
  const scale=.7+seeded(wx,wz,3)*.8;
  dummy.position.set(lx,h+1.2*scale,lz);dummy.rotation.set(0,seeded(wx,wz,9)*Math.PI*2,0);dummy.scale.setScalar(scale);dummy.updateMatrix();trunks.setMatrixAt(ti,dummy.matrix);
  dummy.position.y=h+4.2*scale;dummy.scale.setScalar(scale);dummy.updateMatrix();leaves.setMatrixAt(ti,dummy.matrix);ti++;if(ti>=count)break;
 }
 trunks.count=ti;leaves.count=ti;trunks.castShadow=true;leaves.castShadow=true;group.add(trunks,leaves);
 for(let i=0;i<rocks.count;i++){const x=seeded(cx*chunkSize+i,cz*chunkSize,31)*chunkSize,z=seeded(cx*chunkSize,cz*chunkSize+i,32)*chunkSize,h=heightAt(cx*chunkSize+x,cz*chunkSize+z);dummy.position.set(x,h+.35,z);dummy.rotation.set(seeded(x,z,1),seeded(x,z,2)*6,seeded(x,z,3));const s=.35+seeded(x,z,4)*1.5;dummy.scale.set(s,s*.65,s);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix);}group.add(rocks);
 return group;
}
let quality:Quality='HIGH';
function updateChunks(px:number,pz:number){const cx=Math.floor(px/chunkSize),cz=Math.floor(pz/chunkSize);for(let z=-renderDistance;z<=renderDistance;z++)for(let x=-renderDistance;x<=renderDistance;x++){const key=`${cx+x},${cz+z}`;if(!chunks.has(key)){const c=makeChunk(cx+x,cz+z);chunks.set(key,c);scene.add(c);}}for(const [key,g] of chunks){const [x,z]=key.split(',').map(Number);if(Math.abs(x-cx)>renderDistance+1||Math.abs(z-cz)>renderDistance+1){scene.remove(g);const ground=g.children[0];if(ground instanceof THREE.Mesh)ground.geometry.dispose();chunks.delete(key);}}}

const waterGeo=new THREE.PlaneGeometry(1800,1800);waterGeo.rotateX(-Math.PI/2);
const water=new THREE.Mesh(waterGeo,new THREE.MeshStandardMaterial({color:0x477f86,roughness:.24,metalness:.12,transparent:true,opacity:.82}));water.position.y=-1.2;scene.add(water);
const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(9,20,16),new THREE.MeshBasicMaterial({color:0xffe0a4}));sunDisc.position.set(-280,210,-450);scene.add(sunDisc);
const cloudMat=new THREE.MeshStandardMaterial({color:0xf0eee3,transparent:true,opacity:.72,roughness:1});
const clouds=new THREE.Group();scene.add(clouds);
for(let i=0;i<18;i++){const c=new THREE.Group();for(let j=0;j<4;j++){const m=new THREE.Mesh(new THREE.SphereGeometry(1,9,7),cloudMat);m.scale.set(7+Math.random()*7,2+Math.random()*2,4+Math.random()*4);m.position.set(j*7,Math.random()*1.5,Math.sin(j)*3);c.add(m);}c.position.set((Math.random()-.5)*700,85+Math.random()*55,(Math.random()-.5)*700);clouds.add(c);}

const player=new THREE.Group();scene.add(player);
const bodyMat=new THREE.MeshStandardMaterial({color:0x263c3a,roughness:.85});
const coatMat=new THREE.MeshStandardMaterial({color:0xc2a779,roughness:.9});
const skinMat=new THREE.MeshStandardMaterial({color:0xb98565,roughness:.8});
const darkMat=new THREE.MeshStandardMaterial({color:0x1d2928,roughness:.9});
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.34,.72,4,8),coatMat);torso.position.y=1.18;torso.castShadow=true;player.add(torso);
const head=new THREE.Mesh(new THREE.SphereGeometry(.24,12,10),skinMat);head.position.y=1.94;head.castShadow=true;player.add(head);
const pack=new THREE.Mesh(new THREE.BoxGeometry(.42,.56,.22),bodyMat);pack.position.set(0,1.28,-.31);player.add(pack);
const legs:THREE.Mesh[]=[];for(const x of [-.17,.17]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.57,3,7),darkMat);leg.position.set(x,.48,0);player.add(leg);legs.push(leg);}
const arms:THREE.Mesh[]=[];for(const x of [-.43,.43]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.52,3,7),coatMat);arm.position.set(x,1.22,0);arm.rotation.z=x*.7;player.add(arm);arms.push(arm);}
const shadow=new THREE.Mesh(new THREE.CircleGeometry(.72,20),new THREE.MeshBasicMaterial({color:0x17201a,transparent:true,opacity:.24,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;player.add(shadow);

let px=0,pz=0,py=0,vy=0,yaw=0,cameraYaw=0,cameraPitch=.22,moveX=0,moveY=0,lookX=0,lookY=0,isRunning=false,isPaused=false,onGround=true;
player.position.set(px,heightAt(px,pz),pz);updateChunks(px,pz);
camera.position.set(0,5,9);
const clock=new THREE.Clock();
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,quality==='HIGH'?1.65:quality==='BALANCED'?1.3:1));}
addEventListener('resize',resize);
function setQuality(q:Quality){quality=q;renderer.shadowMap.enabled=q!=='LOW';renderer.setPixelRatio(Math.min(devicePixelRatio,q==='HIGH'?1.65:q==='BALANCED'?1.3:1));renderer.shadowMap.needsUpdate=true;document.querySelector('#quality')!.textContent=q==='HIGH'?'HD':q==='BALANCED'?'MID':'ECO';}
const qualityBtn=document.querySelector<HTMLButtonElement>('#quality')!;qualityBtn.addEventListener('click',()=>setQuality(quality==='HIGH'?'BALANCED':quality==='BALANCED'?'LOW':'HIGH'));
document.querySelector('#pause')!.addEventListener('click',()=>togglePause(true));document.querySelector('#resume')!.addEventListener('click',()=>togglePause(false));
function togglePause(v:boolean){isPaused=v;document.querySelector('#pause-panel')!.classList.toggle('hidden',!v);}
const joy=document.querySelector<HTMLDivElement>('#joystick')!,stick=document.querySelector<HTMLDivElement>('#stick')!;
let joyPointer:number|null=null;
function joyUpdate(e:PointerEvent){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=e.clientX-cx,dy=e.clientY-cy,max=r.width*.34,len=Math.hypot(dx,dy),s=Math.min(1,max/Math.max(1,len));moveX=dx/Math.max(1,len)*s;moveY=dy/Math.max(1,len)*s;stick.style.transform=`translate(calc(-50% + ${moveX*max}px),calc(-50% + ${moveY*max}px))`;}
joy.addEventListener('pointerdown',e=>{joyPointer=e.pointerId;joy.setPointerCapture(e.pointerId);joyUpdate(e);});
joy.addEventListener('pointermove',e=>{if(joyPointer===e.pointerId)joyUpdate(e);});
function joyEnd(e:PointerEvent){if(joyPointer===e.pointerId){joyPointer=null;moveX=moveY=0;stick.style.transform='translate(-50%,-50%)';}}
joy.addEventListener('pointerup',joyEnd);joy.addEventListener('pointercancel',joyEnd);
let lookPointer:number|null=null,lastLookX=0,lastLookY=0;
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;lookPointer=e.pointerId;lastLookX=e.clientX;lastLookY=e.clientY;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(lookPointer!==e.pointerId)return;const dx=e.clientX-lastLookX,dy=e.clientY-lastLookY;lastLookX=e.clientX;lastLookY=e.clientY;cameraYaw-=dx*.004;cameraPitch=clamp(cameraPitch+dy*.003,-.08,.72);});
function endLook(e:PointerEvent){if(lookPointer===e.pointerId)lookPointer=null;}
canvas.addEventListener('pointerup',endLook);canvas.addEventListener('pointercancel',endLook);
document.querySelector('#jump')!.addEventListener('pointerdown',()=>{if(onGround&&!isPaused){vy=8.3;onGround=false;}});
document.querySelector('#run')!.addEventListener('pointerdown',()=>{isRunning=true;document.querySelector('#run')!.classList.add('active');});
const stopRun=()=>{isRunning=false;document.querySelector('#run')!.classList.remove('active');};document.querySelector('#run')!.addEventListener('pointerup',stopRun);document.querySelector('#run')!.addEventListener('pointercancel',stopRun);document.querySelector('#run')!.addEventListener('pointerleave',stopRun);
addEventListener('keydown',e=>{if(e.code==='KeyW'||e.code==='ArrowUp')moveY=-1;if(e.code==='KeyS'||e.code==='ArrowDown')moveY=1;if(e.code==='KeyA'||e.code==='ArrowLeft')moveX=-1;if(e.code==='KeyD'||e.code==='ArrowRight')moveX=1;if(e.code==='ShiftLeft')isRunning=true;if(e.code==='Space'&&onGround){vy=8.3;onGround=false;}if(e.code==='Escape')togglePause(!isPaused);});
addEventListener('keyup',e=>{if(['KeyW','ArrowUp','KeyS','ArrowDown'].includes(e.code))moveY=0;if(['KeyA','ArrowLeft','KeyD','ArrowRight'].includes(e.code))moveX=0;if(e.code==='ShiftLeft')isRunning=false;});
let elapsed=0;
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);elapsed+=dt;
 if(!isPaused){const inputLen=Math.hypot(moveX,moveY),speed=(isRunning?10.5:6.2);if(inputLen>.05){const forwardX=-Math.sin(cameraYaw),forwardZ=-Math.cos(cameraYaw),rightX=Math.cos(cameraYaw),rightZ=-Math.sin(cameraYaw);const dx=(rightX*moveX+forwardX*(-moveY))*speed*dt,dz=(rightZ*moveX+forwardZ*(-moveY))*speed*dt;px+=dx;pz+=dz;const targetYaw=Math.atan2(dx,dz);const angleDelta=THREE.MathUtils.euclideanModulo(targetYaw-yaw+Math.PI,Math.PI*2)-Math.PI;yaw+=angleDelta*(1-Math.exp(-10*dt));player.rotation.y=yaw; }
  vy-=21*dt;py+=vy*dt;const ground=heightAt(px,pz);if(py<=ground){py=ground;vy=0;onGround=true;}player.position.set(px,py,pz);
  const gait=inputLen>.05?elapsed*(isRunning?13:9):0;legs[0].rotation.x=Math.sin(gait)*.58;legs[1].rotation.x=-Math.sin(gait)*.58;arms[0].rotation.x=-Math.sin(gait)*.42;arms[1].rotation.x=Math.sin(gait)*.42;torso.position.y=1.18+(inputLen>.05?Math.abs(Math.sin(gait*2))*.035:0);
  updateChunks(px,pz);
  const target=new THREE.Vector3(px,py+1.4,pz),distance=isRunning?8.4:9.2,cp=Math.cos(cameraPitch),sp=Math.sin(cameraPitch);const desired=new THREE.Vector3(px+Math.sin(cameraYaw)*distance*cp,py+2.3+sp*distance,pz+Math.cos(cameraYaw)*distance*cp);camera.position.lerp(desired,1-Math.exp(-5*dt));camera.lookAt(target);
  clouds.position.x=Math.sin(elapsed*.012)*7;sun.position.x=-120+Math.sin(elapsed*.018)*30;
  water.position.x=px;water.position.z=pz;
  const kmh=Math.round(inputLen*speed*3.6);document.querySelector('#speed')!.textContent=String(kmh);
  document.querySelector('#coords')!.textContent=`N ${String(Math.round(pz)).padStart(3,'0')} · E ${String(Math.round(px)).padStart(3,'0')}`;
  const h=heightAt(px,pz);document.querySelector('#region')!.textContent=h>25?'THE HIGH COUNTRY':h<2?'THE LOWLAND SHORE':Math.abs(fbm(px*.003,pz*.003))>.55?'THE WILD HIGHLANDS':'THE GREEN EXPANSE';
 }
 renderer.render(scene,camera);
}
animate();
setTimeout(()=>{const l=document.querySelector<HTMLDivElement>('#loading')!;l.style.opacity='0';setTimeout(()=>l.remove(),750);},900);
