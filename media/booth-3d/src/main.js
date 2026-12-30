import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {STATIONS,VIEWS,DIMS,VDIMS,BOM,STEPS,SHOTS} from './data.js';
const $=s=>document.querySelector(s),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const V=(p,h)=>new THREE.Vector3(p[0]-4,h??p[2],p[1]-4);
const A=window.BOOTH_ASSETS||{};const url=n=>A[n]||n;
const canvas=$('#c'),coarse=matchMedia('(pointer:coarse)').matches;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){fail('เครื่องนี้เปิดภาพ 3 มิติไม่ได้ ดูภาพนิ่งได้ที่แท็บ “ภาพสมจริง”');}
function fail(t){$('#load').classList.add('err');$('#loadt').textContent=t;$('#bar').style.display='none';setTimeout(()=>{$('#load').classList.add('hide');openTab('shots');},2500);}
const SC=4,scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(38,1,.05,400);
const G={};let dirty=2,fly=null,tour=null;
async function start(){
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,coarse?1.75:2));renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1;
 const small=renderer.capabilities.maxTextureSize<4096||coarse;
 const man=new THREE.LoadingManager();
 const ctl=window.ctl=new OrbitControls(cam,canvas);Object.assign(ctl,{enableDamping:true,dampingFactor:.08,minDistance:.45,maxDistance:26,maxPolarAngle:Math.PI*.497,zoomSpeed:.9,rotateSpeed:.7,screenSpacePanning:true});
 ctl.addEventListener('change',()=>{dirty=2;});ctl.addEventListener('start',()=>{fly=null;stopTour();$('#hint').classList.add('hide');});
 setView('front',true);
 const tl=new THREE.TextureLoader(man);
 const prog=(p)=>{$('#fill').style.width=Math.round(p*100)+'%';};
 try{
  const gl=new GLTFLoader(man).setMeshoptDecoder(MeshoptDecoder);
  const [gltf,lm,env,pano]=await Promise.all([gl.loadAsync(url('booth.glb'),e=>{if(e.total)prog(.85*e.loaded/e.total);}),tl.loadAsync(url(small?'light-m.webp':'light.webp')),new HDRLoader(man).loadAsync(url('env.hdr')),tl.loadAsync(url('pano.jpg'))]);
  lm.colorSpace=THREE.SRGBColorSpace;lm.flipY=false;lm.channel=1;lm.generateMipmaps=false;lm.minFilter=THREE.LinearFilter;
  env.mapping=THREE.EquirectangularReflectionMapping;const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromEquirectangular(env).texture;scene.environmentRotation.y=0;
  pano.colorSpace=THREE.SRGBColorSpace;pano.mapping=THREE.EquirectangularReflectionMapping;scene.background=pano;
  const seen=new Map(),aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  gltf.scene.traverse(o=>{if(!o.isMesh)return;const u=o.userData.g?o.userData:o.parent.userData,g=u.g,b=u.b;(G[g]??=[]).push(o);
   const key=o.material.uuid+b;if(!seen.has(key)){const m=o.material.clone();if(m.map)m.map.anisotropy=aniso;
     if(b==='lm'){m.lightMap=lm;m.lightMapIntensity=SC*Math.PI;patch(m,0);}else if(b==='vc'){m.vertexColors=true;patch(m,1);}
     else if(m.transparent||m.opacity<1){m.transparent=true;m.depthWrite=false;m.envMapIntensity=1;}
     if(m.alphaTest===0&&/floor_/.test(m.name)){m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-2;}
     seen.set(key,m);}
   o.material=seen.get(key);if(o.material.transparent)o.renderOrder=2;});
  scene.add(gltf.scene);gltf.scene.updateMatrixWorld(true);
  ground(G.ground?.[0]);blobs();
  toggle('people',true);toggle('roof',$('#t-roof').checked);
 }catch(e){console.error(e);return fail('โหลดภาพ 3 มิติไม่สำเร็จ ลองรีเฟรชหน้า');}
 prog(1);dims();$('#load').classList.add('hide');window.READY=1;
 addEventListener('resize',size);size();loop();
}
function patch(m,vc){m.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',vc?'':'#include <color_fragment>').replace('#include <lights_fragment_maps>',
   THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );','').replace('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )',(vc?`irradiance += max(vColor.rgb,vec3(.012))*${(SC*Math.PI).toFixed(4)};`:'')+'\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )').replace('radiance += iblRadiance;','radiance += iblRadiance*clamp(dot(irradiance,vec3(.33))*.55,.12,1.);'));};
  m.customProgramCacheKey=()=>'bk'+vc;}
function ground(g){   // พื้นลานต่อจากแผ่นที่อบแสงไว้ จางหายไปในฉากหลัง
 if(!g)return;const t=g.material.map;const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:t},k:{value:new THREE.Color(1,1,1)}},vertexShader:'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',fragmentShader:'uniform sampler2D map;uniform vec3 k;varying vec3 w;void main(){float r=length(w.xz-vec2(0.,-1.));vec3 c=texture2D(map,vec2(w.x/4.,1.+w.z/4.)).rgb*k;gl_FragColor=vec4(c,1.-smoothstep(9.,19.,r));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 m.uniforms.k.value.setRGB(...(window.GK||[1.62,1.66,1.78]));const p=new THREE.Mesh(new THREE.PlaneGeometry(60,60),m);p.rotation.x=-Math.PI/2;p.position.y=-.006;p.renderOrder=-1;scene.add(p);window.gk=m.uniforms.k.value;}
const PPL=[[.86,2.95],[2.95,2.62],[4.05,2],[4.62,1.86],[6.18,2.2],[5.75,2.75],[2.35,.33],[3.15,.33],[4.62,.33],[6.5,.42],[1.5,1.95],[1.5,2.6],[7.66,1.85],[7.66,2.7],[1.62,3.12]];
function blobs(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'rgba(0,0,0,.62)');g.addColorStop(.45,'rgba(0,0,0,.26)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);const t=new THREE.CanvasTexture(c),m=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
 for(const p of PPL){const q=new THREE.Mesh(new THREE.PlaneGeometry(.72,.62),m);q.rotation.x=-Math.PI/2;q.position.copy(V(p,.013));q.renderOrder=1;scene.add(q);(G.people??=[]).push(q);}}
function toggle(k,on){for(const o of G[k]||[])o.visible=on;const c=$('#t-'+k);if(c)c.checked=on;dirty=2;}
// ---------- กล้อง
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function goTo(p,t,ms=1400,now,ref=1.15){const o=document.body.classList.contains('open'),wd=innerWidth>=900,a=(innerWidth-(o&&wd?380:0))/(innerHeight*(o&&!wd?.5:1));const P=p.clone(),T=t.clone();
 if(innerWidth<900&&ref>1.2)ref*=1.02;const k=Math.min(3.6,Math.max(1,ref/a*Math.tan(19*Math.PI/180)/Math.tan(cam.fov*Math.PI/360)));P.sub(T).multiplyScalar(k).add(T);if(P.y<.4)P.y=.4;
 if(now){cam.position.copy(P);ctl.target.copy(T);ctl.update();dirty=2;return;}
 fly={p0:cam.position.clone(),t0:ctl.target.clone(),p1:P,t1:T,s:performance.now(),ms:matchMedia('(prefers-reduced-motion:reduce)').matches?1:ms};dirty=2;}
function setView(k,now){const v=VIEWS[k];mark('[data-v]',k,'v');mark('[data-s]','','s');toggle('roof',v.roof!==false);toggle('people',keepPeople);$('#t-dims').checked=!!v.dims;showDims();goTo(V(v.cam),V(v.to),1400,now,v.ref||1.6);card(null);}
let keepPeople=true;
function setStation(id){const s=STATIONS.find(x=>x.id===id);mark('[data-s]',id,'s');mark('[data-v]','','v');toggle('people',false);$('#t-dims').checked=false;showDims();goTo(V(s.cam),V(s.to),1300);card(s);}
function mark(q,k,a){document.querySelectorAll(q).forEach(b=>b.setAttribute('aria-pressed',b.dataset[a]===k));}
function stopTour(){if(tour){clearTimeout(tour);tour=null;$('#tour').textContent='เดินชมอัตโนมัติ';$('#tour').setAttribute('aria-pressed',false);}}
function startTour(){const L=['RC','G2','G5','G6','G3','G4','G7','AI','G1','G8'];let i=0;$('#tour').textContent='หยุดเดินชม';$('#tour').setAttribute('aria-pressed',true);toggle('roof',true);if(innerWidth<900)panel(false);
 const n=()=>{if(i>=L.length){stopTour();setView('front');return;}setStation(L[i++]);tour=setTimeout(n,4800);};n();}
function size(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w/h<.8?56:38;const pn=document.body.classList.contains('open')&&w>=900?380:0;if(pn)cam.setViewOffset(w,h,pn/2,0,w,h);else if(document.body.classList.contains('open')&&w<900)cam.setViewOffset(w,h,0,h*.22,w,h);else cam.clearViewOffset();cam.updateProjectionMatrix();dirty=2;}
function loop(){requestAnimationFrame(loop);
 if(fly){const k=Math.min(1,(performance.now()-fly.s)/fly.ms),e=ease(k);cam.position.lerpVectors(fly.p0,fly.p1,e);ctl.target.lerpVectors(fly.t0,fly.t1,e);if(k>=1)fly=null;dirty=2;}
 ctl.update();if(dirty>0){dirty--;renderer.render(scene,cam);labels();}}
// ---------- ป้ายชื่อและเส้นขนาด
const marks=[];let dimG;
function labels(){$('#marks').classList.toggle('far',cam.position.distanceTo(ctl.target)>6);const w=innerWidth,h=innerHeight,on=$('#t-labels').checked,dn=$('#t-dims').checked,v=new THREE.Vector3();
 for(const m of marks){const show=m.dim?dn:on;v.copy(m.p).project(cam);const vis=show&&v.z<1&&Math.abs(v.x)<1.05&&Math.abs(v.y)<1.05;m.e.style.display=vis?'':'none';if(vis)m.e.style.transform=`translate(-50%,-50%) translate(${((v.x+1)/2*w).toFixed(1)}px,${((1-v.y)/2*h).toFixed(1)}px)`;}}
function dims(){dimG=new THREE.Group();const mt=new THREE.LineBasicMaterial({color:'#ff8a1e',depthTest:false,transparent:true}),pts=[];
 const seg=(a,b)=>pts.push(a,b);
 for(const [a,b,t,h] of DIMS){const p=V(a,h),q=V(b,h);seg(p,q);const d=q.clone().sub(p).normalize(),n=new THREE.Vector3(-d.z,0,d.x).multiplyScalar(.07);for(const z of[p,q])seg(z.clone().add(n),z.clone().sub(n));lab(p.clone().add(q).multiplyScalar(.5),t);}
 for(const [x,y,z0,z1,t] of VDIMS){const p=V([x,y],z0),q=V([x,y],z1);seg(p,q);for(const z of[p,q])seg(z.clone().add(new THREE.Vector3(-.07,0,0)),z.clone().add(new THREE.Vector3(.07,0,0)));lab(p.clone().add(q).multiplyScalar(.5),t);}
 const l=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),mt);l.renderOrder=9;dimG.add(l);scene.add(dimG);showDims();
 function lab(p,t){const e=el('span','dim',t);$('#marks').append(e);marks.push({e,p,dim:1});}}
function showDims(){$('#marks').classList.toggle('dm',$('#t-dims').checked);if(dimG)dimG.visible=$('#t-dims').checked;dirty=2;}
// ---------- หน้าจอ
function buildUI(){
 for(const [k,v] of Object.entries(VIEWS)){const b=el('button','',v.n);b.dataset.v=k;b.onclick=()=>{stopTour();setView(k);};$('#views').append(b);}
 $('#tour').onclick=()=>tour?stopTour():startTour();
 for(const s of STATIONS){const b=el('button','st');b.dataset.s=s.id;b.append(el('b','',s.tag),el('span','',s.name));b.onclick=()=>{stopTour();setStation(s.id);};$('#p-spots .list').append(b);
  const m=el('button','mk z-'+s.id);m.append(el('b','',s.tag),el('span','',s.short||s.name));m.onclick=()=>{stopTour();setStation(s.id);};$('#marks').append(m);marks.push({e:m,p:V(s.at)});}
 for(const [n,src,rows] of BOM){const d=el('section');const h=el('h3','',n);h.append(el('small','',src));d.append(h);for(const [a,b,c,t] of rows){const r=el('div','row');const l=el('div');l.append(el('b','',a),el('p','',t));const q=el('div','q');q.append(el('span','',b),el('span','',c));r.append(l,q);d.append(r);}$('#p-bom').append(d);}
 const ol=$('#p-steps .steps');for(const [n,t] of STEPS){const r=el('div','row s');r.append(el('b','',n),el('p','',t));ol.append(r);}
 for(const [f,t] of SHOTS){const a=el('a','shot');a.href=url('img/'+f+'.jpg');a.target='_blank';a.rel='noopener';const i=el('img');i.loading='lazy';i.src=url('img/'+f+'.jpg');i.alt='ภาพเรนเดอร์ซุ้ม: '+t;i.width=1920;i.height=1200;a.append(i,el('span','',t));$('#p-shots').append(a);}
 for(const k of['roof','deco','people'])$('#t-'+k).onchange=e=>{if(k==='people')keepPeople=e.target.checked;toggle(k,e.target.checked);};
 $('#t-labels').onchange=()=>{dirty=2;};$('#t-dims').onchange=showDims;
 document.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>openTab(b.dataset.t));
 $('#pt').onclick=()=>panel(!document.body.classList.contains('open'));
 panel(innerWidth>=1100);openTab('spots',true);
}
function panel(on){document.body.classList.toggle('open',on);$('#pt').textContent=on?'ซ่อนข้อมูล':'ข้อมูลซุ้ม';$('#pt').setAttribute('aria-expanded',on);if(renderer)size();}
function openTab(k,keep){document.querySelectorAll('[data-t]').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===k));document.querySelectorAll('.pane').forEach(p=>p.hidden=p.id!=='p-'+k);if(!keep)panel(true);$('#body').scrollTop=0;}
function card(s){const c=$('#card');if(!c)return;c.textContent='';c.hidden=!s;if(!s)return;const h=el('div','ch');h.append(el('b','',s.tag+(s.id.startsWith('G')?' · '+s.id:'')),el('h3','',s.name));c.append(h);
 const f=(t,v)=>{c.append(el('h4','',t));if(Array.isArray(v)){const u=el('ul');v.forEach(x=>u.append(el('li','',x)));c.append(u);}else c.append(el('p','',v));};
 f('ของที่วาง',s.put);f('กิจกรรม',s.play);f('ไฟฟ้า',s.power);if(s.note)f('หมายเหตุ',s.note);if($('#p-spots').hidden===false)$('#body').scrollTop=0;}
window.BOOTH={setView,setStation,toggle,goTo,V,cam,scene,panel,openTab,G,redraw:()=>{dirty=2;}};
buildUI();
if(renderer)start();
