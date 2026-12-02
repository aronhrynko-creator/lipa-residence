/* LIPA: walk through a house. Geometry, furniture and light are prepared in Blender (inside-src), this file only shows them.
   Move: WASD or arrows, or pick a room. On a phone: the pad, or tap the floor. The view always faces the way you go; the mouse only looks up and down. */
window.LipaInside=(()=>{
const T=THREE,$=(s,r=document)=>r.querySelector(s),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),still=matchMedia('(prefers-reduced-motion:reduce)').matches,EYE=1.62,RAD=.21;
const KIND={t:'Таунхаус',d:'Дуплекс',v:'Вілла'};
let R,S,C,root,cv,cur=null,raf=0,last=0,bad=0,dpr=1;
const uJ={value:0},uMix={value:0},uSun={value:new T.Vector3()},cache={};
const lite=()=>Math.min(innerWidth,innerHeight)<700||(navigator.deviceMemory||8)<4;

/* ---------- loading with real progress ---------- */
const kept={};
const grab=(name,on)=>kept[name]||(kept[name]=(async()=>{const r=await fetch('walk/'+name);if(!r.ok)throw Error(name+' '+r.status);if(!r.body){const b=await r.arrayBuffer();on&&on(b.byteLength);return b}const rd=r.body.getReader(),p=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;p.push(value);n+=value.length;on&&on(value.length)}const o=new Uint8Array(n);let k=0;for(const c of p){o.set(c,k);k+=c.length}return o.buffer})().catch(e=>{delete kept[name];throw e}));
/* pictures come out of the packs already upside down, as WebGL wants them */
const bitmap=async b=>{try{return await createImageBitmap(b,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})}catch(e){const u=URL.createObjectURL(b),im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.translate(0,c.height);g.scale(1,-1);g.drawImage(im,0,0);URL.revokeObjectURL(u);return c}};
const picture=async(bytes,{srgb=true,wrap=true,aniso=4}={})=>{const t=new T.Texture(await bitmap(new Blob([bytes],{type:'image/webp'})));t.flipY=false;if(srgb)t.encoding=T.sRGBEncoding;if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(aniso,R.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t};
const json=b=>JSON.parse(new TextDecoder().decode(b)),b64=s=>{const a=atob(s),o=new Uint8Array(a.length);for(let i=0;i<o.length;i++)o[i]=a.charCodeAt(i);return o};
let texs=null;
async function load(type,say){
 if(cache[type])return cache[type];
 const small=lite(),q=small?'-s':'',m=json(await grab(type+'.json')),sky=small?'forest-s.webp':'forest.webp',lm=[],pan=[];
 for(const g of['shell','stuff'])for(const t of['day','eve'])lm.push([`lm-${g}-${t}`,`${type}-lm-${g}-${t}${q}.webp`]);for(const t of['day','eve']){for(const k of['g','u'])pan.push([`pan-${k}-${t}`,`${type}-pan-${k}-${t}.webp`]);for(const k of[0,1])pan.push([`mir-${k}-${t}`,`${type}-mir-${k}-${t}.webp`])}
 const need=[type+'-g.json','tex.json',sky,...lm.map(x=>x[1]),...pan.map(x=>x[1])],total=need.reduce((s,f)=>s+(kept[f]?0:m.files[f]||0),0)||1;let got=0;const tick=n=>{got+=n;say(clamp(got/total*.94,0,.94))},F={};
 const w=need.slice();await Promise.all([...Array(6)].map(async()=>{while(w.length){const f=w.shift();F[f]=await grab(f,tick)}}));
 if(!texs){const x=json(F['tex.json']);texs={ix:x.ix,data:b64(x.data),made:{}};F['tex.json']=kept['tex.json']=Promise.resolve(new ArrayBuffer(0))}
 const gj=json(F[type+'-g.json']),geo=await new Response(new Blob([b64(gj.gzip)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const tx={},jobs=[],seen=new Set(),tex=(n,c)=>{const k=n+'|'+c;if(seen.has(k))return;seen.add(k);jobs.push(async()=>{const[o,l]=texs.ix[n];tx[k]=texs.made[k]||(texs.made[k]=await picture(texs.data.subarray(o,o+l),{srgb:c===1,aniso:8}))})};
 m.mats.forEach(q=>{q.d&&tex(q.d,1);q.n&&tex(q.n,0);q.arm&&tex(q.arm,0)});
 for(const[k,f]of lm)jobs.push(async()=>{tx[k]=await picture(F[f],{wrap:false,aniso:2})});for(const[k,f]of pan)jobs.push(async()=>{tx[k]=await picture(F[f],{wrap:false})});jobs.push(async()=>{tx.sky=await picture(F[sky],{wrap:false})});
 const n=jobs.length;let d=0;await Promise.all([...Array(5)].map(async()=>{while(jobs.length){await jobs.shift()();say(.94+.06*++d/n)}}));
 return cache[type]=make(m,geo,tx)}

/* ---------- scene ---------- */
const GL={head:`uniform float uMix;uniform vec3 uSun;uniform float uLo;uniform float uJ;
 /* light maps have 256 steps: neighbours closer than three steps are blended, real shadow edges stay sharp */
 vec2 rn(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy)-.5;}
 vec3 lit(sampler2D t,vec2 u){vec3 a=texture2D(t,u).rgb,s=a;float n=1.;for(int i=0;i<3;i++){vec3 b=texture2D(t,u+rn(gl_FragCoord.xy+vec2(uJ*7.3+float(i)*31.7,uJ*3.1))*.0052).rgb,d=abs(a-b);if(max(d.x,max(d.y,d.z))<.0125){s+=b*2.;n+=2.;}}return s/n;}`,
 light:`
 vec3 lum=LUM;
 { vec3 gn=normalize(vNormal);lum*=clamp(1.+.55*(dot(geometry.normal,uSun)-dot(gn*faceDirection2,uSun)),.4,1.8); }
 irradiance+=PI*lum;
 #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  float so=clamp(dot(lum,vec3(.3,.5,.2))*uLo,mix(.05,.3,metalnessFactor),1.);
  radiance+=getLightProbeIndirectRadiance(geometry.viewDir,geometry.normal,material.specularRoughness,maxMipLevel)*so;
 #endif`};
function make(m,bin,tx){
 const sc=new T.Scene(),pm=new T.PMREMGenerator(R),env={};
 for(const k of['g','u'])for(const t of['day','eve']){const p=tx[`pan-${k}-${t}`];p.mapping=T.EquirectangularReflectionMapping;env[k+t]=pm.fromEquirectangular(p).texture}
 const mats={},lm={shell:{d:tx['lm-shell-day'],e:tx['lm-shell-eve']},stuff:{d:tx['lm-stuff-day'],e:tx['lm-stuff-eve']}},all=[];
 const mat=(i,g)=>{const key=i+g;if(mats[key])return mats[key];const q=m.mats[i],o={color:new T.Color(q.c).convertSRGBToLinear(),roughness:q.r,metalness:q.m,envMapIntensity:1};
  if(q.name==='mirror')return mats[key]=mirror(m,tx);
  /* wine glasses: clear when you look straight through, visible at the edges and where they shine */
  if(q.glass){const c=new T.MeshStandardMaterial({color:0x9fb0ac,roughness:.03,transparent:true,side:T.DoubleSide,depthWrite:false});c.onBeforeCompile=h=>{h.fragmentShader=h.fragmentShader.replace('#include <tonemapping_fragment>','float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.6);gl_FragColor.a=clamp(.035+.6*rim+.5*dot(reflectedLight.indirectSpecular,vec3(.333)),0.,.85);\n#include <tonemapping_fragment>')};c.customProgramCacheKey=()=>'wine';all.push(c);return mats[key]=c}
  if(q.d)o.map=tx[q.d+'|1'];if(q.n){o.normalMap=tx[q.n+'|0'];o.normalScale=new T.Vector2(q.ns,q.ns)}if(q.arm){o.roughnessMap=o.metalnessMap=tx[q.arm+'|0'];o.roughness=1;o.metalness=1}
  if(q.alpha){o.alphaTest=.42;o.side=T.DoubleSide}
  const s=new T.MeshStandardMaterial(o);if(q.glow){s.emissiveMap=o.map;s.emissive=new T.Color(1,1,1);s.emissiveIntensity=.55}
  s.onBeforeCompile=h=>{Object.assign(h.uniforms,{uJ,uMix,uSun,uLo:{value:m.K.lo}});let v='',f=GL.head,L;
   if(g==='vc'){v='attribute vec3 cd;attribute vec3 ce;varying vec3 vD;varying vec3 vE;';h.vertexShader=h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvD=cd;vE=ce;');f+='varying vec3 vD;varying vec3 vE;';L=`mix(vD*vD*${m.K.day.toFixed(3)},vE*vE*${m.K.eve.toFixed(3)},uMix)`}
   else{v='attribute vec2 lu;varying vec2 vL;';h.vertexShader=h.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=lu;');f+='varying vec2 vL;uniform sampler2D lmD;uniform sampler2D lmE;';h.uniforms.lmD={value:lm[g].d};h.uniforms.lmE={value:lm[g].e};L=`mix(sRGBToLinear(vec4(lit(lmD,vL),1.)).rgb*${m.K.day.toFixed(3)},sRGBToLinear(vec4(lit(lmE,vL),1.)).rgb*${m.K.eve.toFixed(3)},uMix)`}
   h.vertexShader=v+'\n'+h.vertexShader;h.fragmentShader=f+'\n'+h.fragmentShader.replace('#include <lights_fragment_maps>',GL.light.replace('LUM',L).replace('faceDirection2','(gl_FrontFacing?1.:-1.)'));
   if(q.lamp)h.fragmentShader=h.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.8,.56)*${(q.lamp*m.K.lamp).toFixed(3)}*uMix+vec3(1.,.95,.86)*${(q.lamp>1?.5:0).toFixed(2)}*(1.-uMix);`)};
  s.customProgramCacheKey=()=>g+(q.lamp||'')+m.type;all.push(s);return mats[key]=s};
 const solid=[],zm=new T.MeshBasicMaterial({colorWrite:false});
 for(const d of m.draws){const g=new T.BufferGeometry(),A=(n,t,o,c,k,norm)=>g.setAttribute(n,new T.BufferAttribute(new t(bin,o,c*k),k,norm));
  A('position',Float32Array,d.p,d.n,3,false);A('normal',Int8Array,d.q,d.n,4,true);
  const u=new Float32Array(d.n*2),r=new Uint16Array(bin,d.u,d.n*2);for(let i=0;i<d.n;i++){u[i*2]=d.ur[0]+r[i*2]/65535*d.ur[2];u[i*2+1]=d.ur[1]+r[i*2+1]/65535*d.ur[3]}g.setAttribute('uv',new T.BufferAttribute(u,2));
  if(d.g==='vc'){A('cd',Uint8Array,d.cd,d.n,4,true);A('ce',Uint8Array,d.ce,d.n,4,true);g.attributes.cd.itemSize=g.attributes.ce.itemSize=4}else A('lu',Uint16Array,d.l,d.n,2,true);
  g.setIndex(new T.BufferAttribute(new Uint32Array(bin,d.i,d.ni),1));const b=m.box;g.boundingSphere=new T.Sphere(new T.Vector3(),80);
  const o=new T.Mesh(g,mat(d.m,d.g));o.frustumCulled=false;o.updateMatrix();o.matrixAutoUpdate=false;sc.add(o);solid.push(o);
  /* depth first, so every pixel is shaded once */
  if(m.mats[d.m].glass)o.renderOrder=3;else if(!m.mats[d.m].alpha){const z=new T.Mesh(g,zm);z.frustumCulled=false;z.renderOrder=-1;z.updateMatrix();z.matrixAutoUpdate=false;sc.add(z)}}
 /* glass */
 const gm=new T.MeshStandardMaterial({color:0xe8f3f0,roughness:.03,metalness:0,transparent:true,opacity:.1,depthWrite:false,side:T.DoubleSide});all.push(gm);
 for(const[x,y,z,w,h,d]of m.glass){if(y<0||w*h*d===0)continue;const o=new T.Mesh(new T.BoxGeometry(w,h,d),gm);o.position.set(x,y,z);o.renderOrder=3;sc.add(o)}
 for(const[x0,x1,a,b,c,d,z]of m.rail){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([x0,a,z,x1,b,z,x1,d,z,x0,a,z,x1,d,z,x0,c,z],3));g.computeVertexNormals();const o=new T.Mesh(g,gm);o.renderOrder=3;sc.add(o)}
 /* the forest: photo projected on the ground and on a far dome, so it keeps its place when you move */
 const sky=new T.ShaderMaterial({uniforms:{t:{value:tx.sky},uMix,c:{value:new T.Vector3(m.W/2,1.15,m.D/2)}},side:T.DoubleSide,vertexShader:'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader:`uniform sampler2D t;uniform float uMix;uniform vec3 c;varying vec3 w;void main(){vec3 d=normalize(w-c);vec2 u=vec2(fract(atan(-d.z,-d.x)/6.2831853+.5+.256),.5+asin(clamp(d.y,-1.,1.))/3.14159265);vec3 k=textureLod(t,u,0.).rgb;k=k*k;float n=dot(k,vec3(.3,.5,.2));vec3 e=mix(vec3(n),k,.55)*vec3(.05,.085,.16)+vec3(.012,.02,.05)*smoothstep(.0,.6,d.y);gl_FragColor=vec4(sqrt(mix(k*1.06,e,uMix)),1.);}`,extensions:{shaderTextureLOD:true}});
 tx.sky.minFilter=T.LinearFilter;tx.sky.generateMipmaps=false;tx.sky.encoding=T.LinearEncoding;tx.sky.wrapS=T.RepeatWrapping;tx.sky.needsUpdate=true;
 const gy=-.42,Rg=14,disc=new T.Mesh(new T.CircleGeometry(Rg,72),sky);disc.rotation.x=-Math.PI/2;disc.position.set(m.W/2,gy,m.D/2);sc.add(disc);
 const wall=new T.Mesh(new T.CylinderGeometry(Rg,Rg,0.001,72,1,true),sky);wall.geometry=(()=>{const g=new T.SphereGeometry(Rg,72,24,0,Math.PI*2,0,Math.PI/2);return g})();wall.position.set(m.W/2,gy,m.D/2);sc.add(wall);
 /* fire */
 const flames=[];for(const[x,y,z,w]of m.fire){const f=new T.ShaderMaterial({uniforms:{t:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 u;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 p=vec2(u.x*7.,u.y*2.2-t*1.7);float q=n(p)*.6+n(p*2.3)*.3+n(p*5.)*.1;float e=smoothstep(0.,.12,u.x)*smoothstep(1.,.88,u.x);float a=smoothstep(u.y*1.15,u.y*1.15+.28,q*e*(1.15-.5*n(vec2(u.x*3.,t*.7))));vec3 c=mix(vec3(1.,.22,.03),vec3(1.,.78,.3),smoothstep(.3,1.,a*(1.2-u.y)));gl_FragColor=vec4(c*a*1.25,a);}`});
  for(const o of[-.035,.0,.035]){const p=new T.Mesh(new T.PlaneGeometry(w*.94,.42),f);p.rotation.y=Math.PI/2;p.position.set(x+o,y+.2,z);p.renderOrder=2;sc.add(p)}flames.push(f)}
 /* dots on the floor show the way */
 const dots=new T.InstancedMesh(new T.CircleGeometry(.055,18),new T.MeshBasicMaterial({color:0xe7ef9f,transparent:true,opacity:.9,depthWrite:false}),70);dots.count=0;dots.renderOrder=5;dots.frustumCulled=false;sc.add(dots);
 const set=l=>{const k=(l?'u':'g')+(uMix.value>.5?'eve':'day');if(set.k!==k){set.k=k;const i=uMix.value>.5?m.K.envE:m.K.envD;for(const a of all){a.envMap=env[k];a.envMapIntensity=a===gm?i*1.3:i}}};set(0);
 return{m,sc,solid,flames,dots,set,nav:[grid(m,0),grid(m,1)]}}
/* mirror: a still picture of what stands opposite, it never changes as you walk */
function mirror(m,tx){const u=k=>({value:tx[k]});return new T.ShaderMaterial({uniforms:{uMix,a:u('mir-0-day'),b:u('mir-0-eve'),c:u('mir-1-day'),d:u('mir-1-eve'),F:{value:m.F},q:{value:new T.Vector4(...m.mir)}},
 vertexShader:'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;}',
 fragmentShader:`uniform sampler2D a,b,c,d;uniform float uMix,F;uniform vec4 q;varying vec3 w;void main(){bool up=w.y>F-.2;vec2 u=vec2((w.z-q.x)/q.z,(w.y-(up?F:0.)-q.y)/q.w);gl_FragColor=vec4(up?mix(texture2D(c,u),texture2D(d,u),uMix).rgb:mix(texture2D(a,u),texture2D(b,u),uMix).rgb,1.);}`})}

/* ---------- walking ---------- */
const G=.1;
function grid(m,l){const w=Math.ceil((l?m.S:m.W)/G),h=Math.ceil(m.D/G),a=new Uint8Array(w*h),R0=RAD+.03,[x0,x1,z0,z1]=m.st;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=(i+.5)*G,z=(j+.5)*G;let b=x<.3+R0||z<.3+R0||x>(l?m.S:m.W)-.3-R0||z>m.D-.2-R0;for(const s of m.solids[l])if(!b&&x>s[0]-R0&&x<s[2]+R0&&z>s[1]-R0&&z<s[3]+R0)b=true;if(l&&!b&&x>x0-.1&&x<x1+.12&&z>z0-R0&&z<z1+R0)b=true;/* the first steps are only for going up */if(!l&&x>x0-.02&&x<x0+.9&&z>z0-R0&&z<z1+R0)b=true;a[j*w+i]=b?1:0}
 /* keep only what can be reached from the stairs */
 const s=Math.floor((l?x1+.4:x0-.35)/G)+Math.floor((z0+z1)/2/G)*w,seen=new Uint8Array(w*h),q=[s];seen[s]=1;while(q.length){const c=q.pop();for(const d of[1,-1,w,-w]){const n=c+d;if(n>=0&&n<w*h&&!a[n]&&!seen[n]){seen[n]=1;q.push(n)}}}for(let i=0;i<a.length;i++)if(!seen[i])a[i]=1;a[s]=0;
 return{w,h,a}}
const near=(g,x,z)=>{let b=-1,d=1e9;const ci=x/G,cj=z/G;for(let j=0;j<g.h;j++)for(let i=0;i<g.w;i++)if(!g.a[j*g.w+i]){const q=(i+.5-ci)**2+(j+.5-cj)**2;if(q<d){d=q;b=j*g.w+i}}return b};
function route(g,x0,z0,x1,z1){const s=near(g,x0,z0),e=near(g,x1,z1),w=g.w,N=g.a.length,f=new Float64Array(N).fill(1e9),c=new Int32Array(N).fill(-1),ei=e%w,ej=(e/w)|0,open=[[0,s]];f[s]=0;
 const hh=n=>Math.hypot(n%w-ei,((n/w)|0)-ej);while(open.length){let k=0;for(let i=1;i<open.length;i++)if(open[i][0]<open[k][0])k=i;const n=open[k][1];open[k]=open[open.length-1];open.pop();if(n===e)break;
  for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const i=n%w+dx,j=((n/w)|0)+dy,q=j*w+i;if(i<0||j<0||i>=w||j>=g.h||g.a[q]||(dx&&dy&&(g.a[n+dx]||g.a[n+dy*w])))continue;const v=f[n]+Math.hypot(dx,dy);if(v<f[q]-1e-6){f[q]=v;c[q]=n;open.push([v+hh(q),q])}}}
 const p=[];for(let n=e;n>=0;n=c[n])p.push([(n%w+.5)*G,(((n/w)|0)+.5)*G]);p.reverse();
 const clear=(a,b)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.ceil(L/.05);for(let i=1;i<k;i++){const x=a[0]+(b[0]-a[0])*i/k,z=a[1]+(b[1]-a[1])*i/k;if(g.a[((z/G)|0)*w+((x/G)|0)])return false}return true};
 const o=[p[0]];let i=0;while(i<p.length-1){let j=p.length-1;while(j>i+1&&!clear(p[i],p[j]))j--;o.push(p[j]);i=j}return o}
const me={x:0,z:0,l:0,yaw:0,pitch:0,vx:0,vz:0,bob:0},key={},pad={x:0,y:0};let path=null,goal=null,ty=null,drag=null;
const ramp=x=>{const[a,b]=cur.m.st;return clamp((x-a)/(b-a),0,1)*cur.m.F};
const height=()=>me.l==='r'?ramp(me.x):me.l?cur.m.F:0;
const lv=()=>me.l==='r'?(height()>cur.m.F*.5?1:0):me.l;
function push(){const m=cur.m,[x0,x1,z0,z1]=m.st;
 if(me.l==='r'){me.z=clamp(me.z,z0+RAD,z1-RAD);if(me.x<x0-.02)me.l=0;else if(me.x>x1+.02)me.l=1;return}
 const X=me.l?m.S:m.W;for(let k=0;k<3;k++)for(const s of m.solids[me.l]){const cx=clamp(me.x,s[0],s[2]),cz=clamp(me.z,s[1],s[3]),dx=me.x-cx,dz=me.z-cz,d=Math.hypot(dx,dz);if(d>=RAD)continue;if(d>1e-5){me.x=cx+dx/d*RAD;me.z=cz+dz/d*RAD}else{const e=[me.x-s[0],s[2]-me.x,me.z-s[1],s[3]-me.z],i=e.indexOf(Math.min(...e));if(i===0)me.x=s[0]-RAD;if(i===1)me.x=s[2]+RAD;if(i===2)me.z=s[1]-RAD;if(i===3)me.z=s[3]+RAD}}
 me.x=clamp(me.x,.3+RAD,X-.3-RAD);me.z=clamp(me.z,.3+RAD,m.D-.2-RAD);
 if(me.z>z0&&me.z<z1){if(!me.l&&me.x>x0&&me.x<x0+.8)me.l='r';if(me.l===1&&me.x<x1&&me.x>x1-.8)me.l='r'}}
/* a walk may cross floors: to the stairs, along them, and on */
let tp=-.08;function go(l,x,z,look,pt=-.08){tp=pt;const m=cur.m,[x0,x1,z0,z1]=m.st,zc=(z0+z1)/2,P=[];let a=[me.x,me.z],la=me.l;
 if(la==='r'){const t=l?1:0;P.push({x:t?x1+.35:x0-.35,z:zc});a=[P[0].x,zc];la=t}
 const add=(r)=>r.slice(1).forEach(q=>P.push({x:q[0],z:q[1]}));
 if(la!==l){const f=[x0-.35,zc],h=[x1+.35,zc],s=la?h:f,e=la?f:h;add(route(cur.nav[la],...a,...s));P.push({x:s[0],z:zc},{x:e[0],z:zc});a=e;la=l}
 add(route(cur.nav[l],...a,x,z));path=P.length?P:null;goal=look===undefined?null:look;hint(false);trail()}
/* a row of dots shows the way and disappears under your feet */
/* the mouse never steers: it only lets you look up or down */
const peek={y:0,ty:0};
const trl=[],dm=new T.Matrix4(),dq=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2),dp=new T.Vector3(),ds=new T.Vector3(1,1,1);
function trail(){trl.length=0;if(!path)return;const m=cur.m,[x0,x1,z0,z1]=m.st;let a={x:me.x,z:me.z},l=me.l==='r'?-1:me.l,acc=.35;for(const b of path){const onr=(q)=>q.z>z0&&q.z<z1&&q.x>x0-.5&&q.x<x1+.5,r=onr(a)&&onr(b)&&Math.abs(b.x-a.x)>1.2,L=Math.hypot(b.x-a.x,b.z-a.z);for(let t=acc;t<L;t+=.42){const x=a.x+(b.x-a.x)*t/L,z=a.z+(b.z-a.z)*t/L;if(trl.length<70)trl.push({x,z,y:r?Math.ceil(clamp((x-x0)/(x1-x0),0,1)*17)*m.F/18+.012:(l===1?m.F:0)+.026})}acc=.42-((L-acc)%.42||0);if(acc<0)acc=.2;if(r)l=b.x>a.x?1:0;a=b}puts()}
function puts(){const d=cur.dots;d.count=trl.length;trl.forEach((q,i)=>{dm.compose(dp.set(q.x,q.y,q.z),dq,ds);d.setMatrixAt(i,dm)});d.instanceMatrix.needsUpdate=true;dirty=true}
function stop(){path=null;goal=null;if(trl.length){trl.length=0;puts()}}
const turn=(a,b)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d};
let tv=0;const stuck={d:9,t:0,p:null};
function walk(dt){
 const pl=Math.hypot(pad.x,pad.y);let f=(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0)-(pad.y<0?pad.y*1.25:pad.y*.7);const r=(key.ArrowLeft||key.KeyA?1:0)-(key.ArrowRight||key.KeyD?1:0)-pad.x*Math.abs(pad.x)*1.05;if(f||r)ty=null;if((pl>.08||f)&&!drag)me.pitch+=((me.l==='r'?(Math.sin(me.yaw)<0?.14:-.32):-.06)-me.pitch)*(1-Math.exp(-dt*1.6));if(r){tv+=(r*1.75-tv)*(1-Math.exp(-dt*9))}else tv*=Math.exp(-dt*11);if(Math.abs(tv)>.002)me.yaw+=tv*dt;else tv=0;
 {const k=1-Math.exp(-dt*6),w=Math.hypot(me.vx,me.vz)>.3?.6:1,dy=peek.ty*w-peek.y;if(Math.abs(dy)>.0012){peek.y+=dy*k;dirty=true}}
 if(Math.abs(f)>.05||Math.abs(r)>.05)stop();const run=key.ShiftLeft||key.ShiftRight?1.7:1,sp=1.65*run,si=Math.sin(me.yaw),co=Math.cos(me.yaw);let wx=-si*f*sp,wz=-co*f*sp;
 if(path){const p=path[0],dx=p.x-me.x,dz=p.z-me.z,d=Math.hypot(dx,dz);/* never push against a corner for long */if(d<stuck.d-.02||p!==stuck.p){stuck.d=d;stuck.t=0;stuck.p=p}else if((stuck.t+=dt)>1.5){stop();stuck.t=0;return true}if(d<.09||(path.length>1&&d<.16)){path.shift();if(!path.length)path=null}if(path){const q=path[0],ex=q.x-me.x,ez=q.z-me.z,e=Math.hypot(ex,ez)||1,v=path.length===1?Math.min(2.1,.5+e*2.6):2.1;wx=ex/e*v;wz=ez/e*v;if(!drag){let k=path[0];if(path.length>1&&e<.7)k=path[1];const a=Math.atan2(-(k.x-me.x),-(k.z-me.z));me.yaw+=turn(me.yaw,a)*(1-Math.exp(-dt*3.2));me.pitch+=((me.l==='r'?(path[0].x>me.x?.12:-.3):-.06)-me.pitch)*(1-Math.exp(-dt*2))}}else if(goal!==null){ty=goal;goal=null}}
 if(ty!==null){if(drag)ty=null;else{const d=turn(me.yaw,ty);me.yaw+=d*(1-Math.exp(-dt*3.4));me.pitch+=(tp-me.pitch)*(1-Math.exp(-dt*3));if(Math.abs(d)<.01&&Math.abs(tp-me.pitch)<.02)ty=null}}
 if(trl.length){const y=height();let k=0;while(k<trl.length&&k<6&&Math.hypot(trl[k].x-me.x,trl[k].z-me.z)>.5)k++;if(k<6&&k<trl.length){trl.splice(0,k+1);puts()}else if(!path){trl.length=0;puts()}}
 const a=1-Math.exp(-dt*9);me.vx+=(wx-me.vx)*a;me.vz+=(wz-me.vz)*a;const L=Math.hypot(me.vx,me.vz),k=Math.max(1,Math.ceil(L*dt/.06));for(let i=0;i<k;i++){me.x+=me.vx*dt/k;me.z+=me.vz*dt/k;push()}
 me.bob+=L*dt*4.4;return L>.02||tv||ty!==null||path}

/* ---------- frame ---------- */
let mixTo=0,dirty=true,yv=0,zoomTo=1,zoomV=1,fov0=60;
/* when nothing moves, 16 slightly shifted frames are averaged: edges and fine textures come out perfectly smooth, then the GPU rests */
let acc=0,rtA=null,rtS=null,quad=null;const NS=16;
function smooth(){const w=cv.width,h=cv.height;if(!rtS||rtS.width!==w||rtS.height!==h){rtS&&rtS.dispose();rtA&&rtA.dispose();/* stencil gives 24 bits of depth instead of 16, otherwise thin parts flicker */rtS=new T.WebGLRenderTarget(w,h,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,stencilBuffer:true});rtS.texture.encoding=T.sRGBEncoding;rtA=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false})}
 if(!quad){quad={s:new T.Scene(),c:new T.OrthographicCamera(-1,1,1,-1,0,1),m:new T.ShaderMaterial({uniforms:{t:{value:null},k:{value:1}},depthTest:false,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;uniform float k;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(t,u).rgb*k,1.);}'})};const q=new T.Mesh(new T.PlaneGeometry(2,2),quad.m);q.frustumCulled=false;quad.s.add(q)}
 const hal=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r},n=acc+1;uJ.value=n;C.setViewOffset(w,h,hal(n,2)-.5,hal(n,3)-.5,w,h);R.setRenderTarget(rtS);R.clear();R.render(cur.sc,C);C.clearViewOffset();
 const a=R.autoClear;R.autoClear=false;quad.m.uniforms.t.value=rtS.texture;quad.m.uniforms.k.value=1;quad.m.blending=T.CustomBlending;R.setRenderTarget(rtA);if(!acc)R.clear();R.render(quad.s,quad.c);acc=n;
 if(n===4||n===8||n===NS){R.setRenderTarget(null);quad.m.uniforms.t.value=rtA.texture;quad.m.uniforms.k.value=1/n;quad.m.blending=T.NoBlending;R.render(quad.s,quad.c)}R.setRenderTarget(null);R.autoClear=a}
let flick=0,eye=1;
function frame(now){raf=0;if(!cur)return;const gap=(now-last)/1000||.016,dt=Math.min(.09,gap);last=now;
 const mv=walk(dt);if(uMix.value!==mixTo){const d=mixTo-uMix.value;uMix.value=still||Math.abs(d)<.004?mixTo:uMix.value+Math.sign(d)*Math.min(Math.abs(d),dt*.9);dirty=true}
 if(Math.abs(zoomV-zoomTo)>.001){zoomV+=(zoomTo-zoomV)*(1-Math.exp(-dt*10));C.fov=fov0*zoomV;C.updateProjectionMatrix();dirty=true}
 if(cur.flames.length&&!lv()){const[fx,,fz]=cur.m.fire[0],dx=fx-me.x,dz=fz-me.z;if(-Math.sin(me.yaw)*dx-Math.cos(me.yaw)*dz>0&&now-flick>40){flick=now;for(const f of cur.flames)f.uniforms.t.value=now/1000;dirty=true}}
 if(mv||dirty){dirty=false;acc=0;cur.set(lv());const y=height();yv+=(y-yv)*(1-Math.exp(-dt*14));if(Math.abs(y-yv)>.002)dirty=true;const sp=Math.min(1,Math.hypot(me.vx,me.vz)/1.6);
  C.position.set(me.x,yv+EYE+(still?0:Math.sin(me.bob*2)*.012*sp),me.z);C.rotation.set(clamp(me.pitch+peek.y,-1.3,1.3),me.yaw,0);C.updateMatrixWorld();uSun.value.set(-.35,.55,.75).normalize().transformDirection(C.matrixWorldInverse);
  {/* eyes get used to the light of the room */const m=cur.m,b=me.z<4.06?(me.x>m.S&&!lv()?1.1:.6):lv()&&me.z<6.2?.78:1,d=b-eye;if(Math.abs(d)>.004){eye+=d*(1-Math.exp(-dt*2.6));dirty=true}else eye=b;R.toneMappingExposure=m.K.ex*eye*(1-uMix.value)+m.K.exE*Math.min(1,eye*.6+.36)*uMix.value}R.render(cur.sc,C);label();
  if(mv&&gap<.4&&gap>.024){if(++bad>50&&dpr>1.2){dpr=Math.max(1.2,dpr*.88);R.setPixelRatio(dpr);size();bad=0}}else if(bad)bad--}
 else if(acc<NS)smooth();
 raf=requestAnimationFrame(frame)}
function size(){if(!R)return;const w=root.clientWidth,h=root.clientHeight;R.setSize(w,h,false);C.aspect=w/h;const hf=w>h?76:58,v=2*Math.atan(Math.tan(hf*Math.PI/360)/C.aspect)*180/Math.PI;fov0=clamp(v,46,84);C.fov=fov0*zoomV;C.updateProjectionMatrix();dirty=true}

/* ---------- interface ---------- */
const where=()=>cur.m.rooms.filter(r=>r.l===lv()&&me.x>=r.r[0]&&me.x<=r.r[2]&&me.z>=r.r[1]&&me.z<=r.r[3])[0];
let shown='';
function label(){const r=me.l==='r'?null:where(),k=me.l==='r'?'Сходи':r?r.n:lv()?'Коридор':'Коридор';if(k!==shown){if(shown&&navigator.vibrate)try{navigator.vibrate(8)}catch(e){}shown=k;$('#wk-room').textContent=k;$('#wk-area').textContent=r?', '+String(r.a).replace('.',',')+' м²':'';root.querySelectorAll('[data-room]').forEach(b=>b.setAttribute('aria-current',!!r&&cur.m.rooms[b.dataset.room]===r));const a=$('.wk-rooms [aria-current=true]',root),w=$('.wk-rooms',root);if(a)w.scrollTo({left:a.offsetLeft-(w.clientWidth-a.offsetWidth)/2,behavior:still?'auto':'smooth'})}
 const d=$('#wk-me'+lv());root.querySelectorAll('.wk-me').forEach(e=>e.style.display=e===d?'':'none');if(d)d.setAttribute('transform',`translate(${me.x.toFixed(2)} ${me.z.toFixed(2)}) rotate(${(-me.yaw*180/Math.PI).toFixed(1)})`)}
function plan(m){const f=l=>{const X=l?m.S:m.W,w=m.walls[l];return`<figure><figcaption>${l+1} поверх</figcaption><svg viewBox="-.2 -.2 ${X+.4} ${m.D+.4}" data-l="${l}" role="img" aria-label="План ${l+1} поверху"><rect width="${X}" height="${m.D}" rx=".06" fill="#fff"/>${m.rooms.map((r,i)=>r.l===l?`<rect class="rm" data-room="${i}" x="${r.r[0]}" y="${r.r[1]}" width="${r.r[2]-r.r[0]}" height="${r.r[3]-r.r[1]}"/>`:'').join('')}<g fill="#b9c7bf">${m.furn[l].map(s=>`<rect x="${s[0]}" y="${s[1]}" width="${(s[2]-s[0]).toFixed(2)}" height="${(s[3]-s[1]).toFixed(2)}" rx=".06"/>`).join('')}</g><g stroke="#12352f" stroke-width=".035">${[...Array(13)].map((_,i)=>{const x=m.st[0]+(m.st[1]-m.st[0])*i/12;return`<path d="M${x.toFixed(2)} ${m.st[2]}V${m.st[3]}"/>`}).join('')}</g><g fill="#12352f">${w.map(s=>`<rect x="${s[0]}" y="${s[1]}" width="${(s[2]-s[0]).toFixed(3)}" height="${(s[3]-s[1]).toFixed(3)}"/>`).join('')}</g><path d="M.3 ${m.D-.1}H${X-.3}" stroke="#7fb4c4" stroke-width=".12"/>${m.rooms.map(r=>r.l===l?`<text x="${(r.r[0]+r.r[2])/2}" y="${(r.r[1]+r.r[3])/2}">${String(r.a).replace('.',',')}</text>`:'').join('')}<g class="wk-me" id="wk-me${l}"><path d="M0 0L-.62 -1.15A1.3 1.3 0 0 1 .62 -1.15Z" fill="#f78fa9" opacity=".45"/><circle r=".24" fill="#f78fa9" stroke="#fff" stroke-width=".08"/></g></svg></figure>`};return f(0)+f(1)}
const CSS=`
#wk{position:fixed;inset:0;z-index:60;background:#12352f;color:#12352f;font:350 16px/1.4 Geologica,system-ui,sans-serif;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
#wk canvas{position:absolute;inset:0;width:100%;height:100%;outline-offset:-4px}
#wk button{font:inherit;color:inherit;cursor:pointer;border:0}
#wk :focus-visible{outline:3px solid #f78fa9;outline-offset:2px}
.wk-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:10px;padding:calc(14px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) 0 calc(16px + env(safe-area-inset-left,0px));pointer-events:none}
.wk-top>*{pointer-events:auto}
.wk-name{background:#fff;border-radius:22px;padding:10px 20px 11px;margin-right:auto;min-width:0}
.wk-name b{display:block;font-size:24px;font-weight:300;letter-spacing:-.03em;line-height:1.1}
.wk-name span{font-size:14px;color:#4a655e}
.wk-b{flex:none;width:48px;height:48px;border-radius:50%;background:#fff!important;display:grid;place-items:center;padding:0}
.wk-b svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.wk-b[aria-pressed=true]{background:#e7ef9f!important}
.wk-b:hover{background:#e7ef9f!important}
.wk-rooms{position:absolute;left:0;right:0;bottom:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;touch-action:pan-x;padding:12px calc(16px + env(safe-area-inset-right,0px)) calc(18px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px));align-items:center}
.wk-rooms::-webkit-scrollbar{display:none}
.wk-rooms em{flex:none;font-style:normal;font-size:14px;color:#fff;background:#12352fd9;border-radius:99px;padding:6px 12px;margin-left:8px}.wk-rooms em:first-child{margin-left:0}
.wk-rooms button{flex:none;min-height:44px;border-radius:99px;background:#fff;padding:6px 16px;font-weight:500!important;font-size:15px!important;white-space:nowrap}
.wk-rooms button[aria-current=true]{background:#e7ef9f}
.wk-plan{position:absolute;right:calc(16px + env(safe-area-inset-right,0px));top:calc(74px + env(safe-area-inset-top,0px));background:#fff;border-radius:24px;padding:14px 16px;display:flex;gap:14px;max-height:calc(100% - 160px);touch-action:manipulation}
.wk-plan[hidden]{display:none}
.wk-plan figure{margin:0;min-width:0}.wk-plan figcaption{font-size:14px;font-weight:500;margin-bottom:6px}
.wk-plan svg{display:block;height:min(236px,calc(100vh - 250px));max-width:100%;cursor:pointer}
.wk-plan .rm{fill:#f5f8e6}.wk-plan .rm:hover{fill:#e7ef9f}.wk-plan .rm[aria-current=true]{fill:#e7ef9f}
.wk-plan text{font-size:.5px;font-weight:500;text-anchor:middle;dominant-baseline:middle;fill:#12352f;pointer-events:none;paint-order:stroke;stroke:#fff;stroke-width:.14px}
.wk-pad{position:absolute;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(88px + env(safe-area-inset-bottom,0px));width:136px;height:136px;border-radius:50%;background:#12352f66;border:2px solid #ffffffb3;display:none;touch-action:none}
.wk-pad svg{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.wk-pad i{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:#e7ef9f;will-change:transform;display:grid;place-items:center}
.wk-pad i svg{position:static;width:30px;height:30px;stroke:none;fill:#12352f}
.wk-pad[data-new] i{animation:wkp 1.5s ease-in-out 4}@keyframes wkp{0%,100%{transform:none}50%{transform:translateY(-22px)}}
.wk-hint{position:absolute;left:50%;bottom:calc(92px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);background:#e7ef9f;border-radius:20px;padding:12px 20px;font-size:15px;font-weight:500;text-align:center;width:max-content;box-sizing:border-box;max-width:min(460px,calc(100% - 32px));transition:opacity .4s;pointer-events:none}
.wk-hint[data-off]{opacity:0}
.wk-load{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:18px;background:#12352f;color:#fff;transition:opacity .6s;text-align:center;padding:20px}
.wk-load b{font-size:clamp(28px,5vw,46px);font-weight:300;letter-spacing:-.03em}
.wk-load div{width:min(300px,70vw);height:6px;border-radius:9px;background:#ffffff2e;overflow:hidden}.wk-load i{display:block;height:100%;width:0;background:#e7ef9f;border-radius:9px;transition:width .2s}
.wk-load[data-off]{opacity:0;pointer-events:none}
.wk-load button{background:#e7ef9f;color:#12352f!important;border-radius:99px;padding:12px 24px;font-weight:500}
@media(pointer:coarse),(max-width:700px){.wk-pad{display:block}.wk-hint{bottom:calc(242px + env(safe-area-inset-bottom,0px))}}
@media(max-width:700px){.wk-name b{font-size:21px}.wk-name{padding:9px 17px 10px}.wk-plan{left:12px;right:12px;justify-content:center;padding:14px;gap:12px}.wk-plan figure{flex:1 1 0}.wk-plan svg{width:100%;height:auto;max-height:46vh}}
@media(prefers-reduced-motion:reduce){.wk-hint,.wk-load{transition:none}}`;
const I={sun:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',plan:'<path d="M4 4h16v16H4zM4 11h8M12 4v10M12 18v2M16 14h4"/>',x:'<path d="M5 5l14 14M19 5L5 19"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
let ht=0;function hint(t){const h=$('.wk-hint',root);clearTimeout(ht);if(t){h.textContent=t;h.removeAttribute('data-off');ht=setTimeout(()=>hint(false),9000)}else h.setAttribute('data-off','')}
function ui(){
 const st=document.createElement('style');st.textContent=CSS;document.head.append(st);root=document.createElement('div');root.id='wk';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Прогулянка будинком');
 root.innerHTML=`<canvas tabindex="0" aria-label="Будинок зсередини. Стрілки вгору й униз рухають, вліво і вправо повертають, Escape закриває."></canvas><div class="wk-pad" aria-hidden="true"><svg viewBox="0 0 136 136"><path d="M61 17l7-7 7 7M17 61l-7 7 7 7M119 61l7 7-7 7M61 119l7 7 7-7"/></svg><i><svg viewBox="0 0 24 24"><path d="M8.4 2.5c2 0 3.1 2.2 3 4.7-.1 1.800-.8 3.100-1 4.600L6 12.400C5.600 10.600 4.700 9.400 4.700 7.200 4.700 4.700 6.300 2.500 8.400 2.500ZM6.300 14l4-.5c.3 2-.3 3.500-1.800 3.600-1.500.1-2.300-1.300-2.200-3.100ZM15.700 6.500c2.100 0 3.700 2.200 3.700 4.700 0 2.200-.9 3.400-1.300 5.200l-4.400-.6c-.2-1.500-.9-2.800-1-4.600-.1-2.500 1-4.700 3-4.700ZM13.800 17.500l4 .5c.1 1.800-.7 3.200-2.200 3.100-1.500-.1-2.100-1.600-1.800-3.600Z"/></svg></i></div><div class="wk-hint" data-off></div><div class="wk-plan" hidden></div><div class="wk-rooms" role="group" aria-label="Кімнати"></div>
 <div class="wk-top"><div class="wk-name" aria-live="polite"><b id="wk-room"></b><span><span id="wk-house"></span><span id="wk-area"></span></span></div><button type="button" class="wk-b" data-a="light" aria-label="Увімкнути вечір" aria-pressed="false"></button><button type="button" class="wk-b" data-a="plan" aria-label="План будинку" aria-pressed="false">${svg('plan')}</button><button type="button" class="wk-b" data-a="x" aria-label="Вийти з будинку">${svg('x')}</button></div>
 <div class="wk-load"><b></b><div><i></i></div></div>`;document.body.append(root);cv=$('canvas',root);
 R=new T.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});dpr=Math.min(lite()?1.75:2,devicePixelRatio||1);R.setPixelRatio(dpr);R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;C=new T.PerspectiveCamera(60,1,.07,60);C.rotation.order='YXZ';new ResizeObserver(size).observe(root);
 root.addEventListener('click',e=>{const b=e.target.closest('[data-a]'),r=e.target.closest('[data-room]'),s=e.target.closest('.wk-plan svg');if(b){const a=b.dataset.a;if(a==='x')close();if(a==='light')evening(!mixTo);if(a==='plan')showPlan($('.wk-plan',root).hidden)}
  else if(s){const q=s.getScreenCTM().inverse(),p=s.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const w=p.matrixTransform(q);const k=r&&cur.m.rooms[r.dataset.room];go(+s.dataset.l,w.x,w.y);if(innerWidth<700)showPlan(false)}
  else if(r){const k=cur.m.rooms[r.dataset.room];go(k.l,k.p[0],k.p[1],k.yaw*Math.PI/180,k.pt);cv.focus({preventScroll:true})}});
 /* look, tap to walk */
 const fp=new Map();let pz=0,z0=1;const gap2=()=>{const[a,b]=[...fp.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])||1};
 cv.addEventListener('wheel',e=>e.preventDefault(),{passive:false});
 cv.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;fp.set(e.pointerId,[e.clientX,e.clientY]);if(fp.size===2){pz=gap2();z0=zoomTo;drag=null;return}if(drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:me.yaw,pitch:me.pitch,m:0};cv.setPointerCapture(e.pointerId)});
 cv.addEventListener('pointermove',e=>{if(fp.has(e.pointerId))fp.set(e.pointerId,[e.clientX,e.clientY]);if(fp.size===2){zoomTo=clamp(z0*pz/gap2(),.42,1);dirty=true;return}if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.m=Math.max(drag.m,Math.hypot(dx,dy));if(drag.m>6){const k=C.fov*Math.PI/180/root.clientHeight*1.5;me.yaw=drag.yaw+dx*k;me.pitch=clamp(drag.pitch+dy*k,-1.25,1.25);ty=null;dirty=true}}if(e.pointerType==='mouse'){const b=cv.getBoundingClientRect(),ny=clamp((e.clientY-b.top)/b.height*2-1,-1,1),c=v=>Math.sign(v)*Math.max(0,Math.abs(v)-.2)/.8;peek.ty=-c(ny)*(ny>0?.5:.4);dirty=true}});
 const up=e=>{fp.delete(e.pointerId);if(!drag||e.pointerId!==drag.id)return;const t=drag;drag=null;if(e.type==='pointerup'&&t.m<=6)tap(e)};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('pointerleave',()=>{peek.ty=0;dirty=true});
 /* pad */
 const pd=$('.wk-pad',root),kn=$('i',pd);let id=null;pd.dataset.new='';const mvp=e=>{const b=pd.getBoundingClientRect(),r=b.width/2;let x=(e.clientX-b.left-r)/(r*.72),y=(e.clientY-b.top-r)/(r*.72);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}pad.x=x;pad.y=y;kn.style.transform=`translate(${x*r*.5}px,${y*r*.5}px)`};
 pd.addEventListener('pointerdown',e=>{delete pd.dataset.new;id=e.pointerId;pd.setPointerCapture(id);mvp(e);hint(false)});pd.addEventListener('pointermove',e=>{if(e.pointerId===id)mvp(e)});const pe=e=>{if(e.pointerId!==id)return;id=null;pad.x=pad.y=0;kn.style.transform=''};pd.addEventListener('pointerup',pe);pd.addEventListener('pointercancel',pe);
 const use=/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/;
 addEventListener('keydown',e=>{if(!cur)return;if(e.code==='Escape'){e.preventDefault();$('.wk-plan',root).hidden?close():showPlan(false);return}if(e.code==='Tab'){const f=[...root.querySelectorAll('canvas,button')].filter(x=>x.offsetParent!==null),i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?f.length-1:1))%f.length].focus();return}if(use.test(e.code)&&!e.ctrlKey&&!e.metaKey){key[e.code]=true;e.preventDefault();if(!/Shift/.test(e.code))hint(false)}});
 addEventListener('keyup',e=>{delete key[e.code]});addEventListener('blur',()=>{for(const k in key)delete key[k]})}
const rc=new T.Raycaster(),v2=new T.Vector2();
const aim=e=>{const b=cv.getBoundingClientRect();v2.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);rc.setFromCamera(v2,C);return rc.ray};
function tap(e){aim(e);const h=rc.intersectObjects(cur.solid)[0],m=cur.m;if(!h)return;const p=h.point,[x0,x1,z0,z1]=m.st;let thru=false;for(let t=.3;t<h.distance&&!thru;t+=.07){const x=rc.ray.origin.x+rc.ray.direction.x*t,y=rc.ray.origin.y+rc.ray.direction.y*t,z=rc.ray.origin.z+rc.ray.direction.z*t;if(z>z0+.05&&z<z1&&x>x0&&x<x1&&Math.abs(y-ramp(x))<.22)thru=true}
 const on=thru||p.x>x0-.1&&p.x<x1+.1&&p.z>z0+.08&&p.z<z1+.06&&p.y>.1&&p.y<m.F+.05;
 if(on){const u=lv()?0:1;go(u,u?x1+.45:x0-.4,(z0+z1)/2+(u?.95:.6),u?Math.PI/2:Math.PI*1.1);return}
 const l=p.y>m.F-.1?1:0,n=h.face.normal;if(n.y>.7&&Math.abs(p.y-(l?m.F:0))<.06){go(l,p.x,p.z);return}
 /* a wall or a piece of furniture: stop a step away and look at it */
 const d=rc.ray.direction,k=Math.hypot(d.x,d.z)||1,D=Math.hypot(p.x-me.x,p.z-me.z),b=Math.min(1.25,D*.6),x=p.x-d.x/k*b,z=p.z-d.z/k*b,g=near(cur.nav[l],x,z),gx=(g%cur.nav[l].w+.5)*G,gz=(((g/cur.nav[l].w)|0)+.5)*G,R0=Math.hypot(p.x-gx,p.z-gz);go(l,gx,gz,Math.atan2(gx-p.x,gz-p.z),clamp(Math.atan2(p.y-(l?m.F:0)-EYE,R0),-.6,.35))}
function showPlan(v){$('.wk-plan',root).hidden=!v;$('[data-a=plan]',root).setAttribute('aria-pressed',v);if(v)hint(false)}
function evening(v){mixTo=v?1:0;const b=$('[data-a=light]',root);b.innerHTML=svg(v?'sun':'moon');b.setAttribute('aria-label',v?'Увімкнути день':'Увімкнути вечір');dirty=true}

/* ---------- in and out ---------- */
let back=null,token=0,onclose=null;
async function open({type,title,evening:ev,onClose}){
 if(!root)ui();const my=++token,L=$('.wk-load',root);back=document.activeElement;onclose=onClose;root.hidden=false;document.documentElement.style.overflow='hidden';L.removeAttribute('data-off');L.innerHTML='<b></b><div><i></i></div>';$('b',L).textContent=cache[type]?'Заходимо':'Відчиняємо двері';size();
 try{const s=await load(type,v=>{if(my===token)$('i',L).style.width=(v*100).toFixed(0)+'%'});if(my!==token)return;cur=s;const m=s.m;
  $('#wk-house').textContent=title;$('.wk-plan',root).innerHTML=plan(m);showPlan(innerWidth>1240);$('.wk-rooms',root).innerHTML=[0,1].map(l=>`<em>${l+1} поверх</em>`+m.rooms.map((r,i)=>r.l===l?`<button type="button" data-room="${i}">${r.n}</button>`:'').join('')).join('');
  evening(!!ev);uMix.value=mixTo;Object.assign(me,{x:m.start[0],z:m.start[1],l:0,yaw:m.start[2]*Math.PI/180,pitch:-.05,vx:0,vz:0});path=null;goal=null;trl.length=0;s.dots.count=0;peek.y=peek.ty=0;tv=0;zoomTo=1;ty=null;yv=0;shown='';push();dirty=true;s.set.k='';s.set(0);R.compile(s.sc,C);last=performance.now();if(!raf)raf=requestAnimationFrame(frame);
  requestAnimationFrame(()=>requestAnimationFrame(()=>L.setAttribute('data-off','')));cv.focus({preventScroll:true});
  hint(matchMedia('(pointer:coarse)').matches||innerWidth<700?'Тягніть зелену кнопку: вгору йти, вбік повертати.':'W вперед, S назад, A і D повернути. Або стрілки. Мишкою дивитися вгору і вниз.')
 }catch(err){console.error(err);if(my!==token)return;L.innerHTML='<b>Не вдалося завантажити будинок</b><button type="button" data-a="x">Повернутися до макета</button>'}}
function close(){token++;cur=null;root.hidden=true;document.documentElement.style.overflow='';for(const k in key)delete key[k];drag=null;if(back&&back.focus)back.focus({preventScroll:true});onclose&&onclose()}
return{open,close,get state(){return{me,cur,go,frame,uMix,R,C,size}}}})();
