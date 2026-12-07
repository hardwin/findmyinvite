import {dateLabel,timeLabel,validateFields,CHAPTERS,FIELD_KEYS} from './content.js';

import * as THREE from './three.module.js';
const W=1080,H=1920,FPS=30,FRAMES=469,F=960/Math.tan(Math.PI/8),FLOOR=-906;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t);return t*t*(3-2*t)},ease=(t,a,b)=>smooth((t-a)/(b-a)),out=t=>1-(1-clamp(t))**3;
const canvas=document.querySelector('canvas'),output=canvas.getContext('2d',{alpha:false}),glCanvas=document.createElement('canvas'),renderer=new THREE.WebGLRenderer({canvas:glCanvas,antialias:true,alpha:false,preserveDrawingBuffer:true});
renderer.setSize(W,H,false);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor('#fffefb');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,W/H,20,20000),images={},boxes={},cache={},gates=[],garlands=[],flowers=[],texts=[],props=[];
const names=['couple-reference-blend','white-garden','gold-arch','leaf-fan','leaf-blade','garland-vivid','jasmine-falling','rose-petal-vivid','marble-floor','floral-urn-vivid','brass-lamp','teak-bench','lotus-bowl'];
let ready=false,content={},offline=false,lastFrame=0;
function world(px,py,z){const s=F/(2600-z);return new THREE.Vector3((px-540)/s,(960-py)/s,z)}
function texture(n,blur=0){const key=n+':'+blur;if(cache[key])return cache[key];const b=boxes[n],im=images[n],c=document.createElement('canvas');c.width=b[2];c.height=b[3];const g=c.getContext('2d');if(blur)g.filter='blur('+blur+'px)';g.drawImage(im,b[0],b[1],b[2],b[3],0,0,c.width,c.height);if(n==='couple-reference-blend'&&!images.customCouple){const layer=document.createElement('canvas');layer.width=c.width;layer.height=c.height;const lg=layer.getContext('2d');lg.drawImage(images.foreheadCorrection,285-b[0],110-b[1],130,110);lg.globalCompositeOperation='destination-in';lg.save();lg.translate(323-b[0],162-b[1]);lg.scale(7,12);const mask=lg.createRadialGradient(0,0,.7,0,0,1);mask.addColorStop(0,'rgba(255,255,255,1)');mask.addColorStop(1,'rgba(255,255,255,0)');lg.fillStyle=mask;lg.fillRect(-10000,-10000,20000,20000);lg.restore();g.drawImage(layer,0,0);}const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;cache[key]=tx;return tx}
function material(tx){return new THREE.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false,alphaTest:.006,side:THREE.DoubleSide})}
function plane(n,w,z,{blur=0,segments=1}={}){const b=boxes[n],h=w*b[3]/b[2],m=new THREE.Mesh(new THREE.PlaneGeometry(w,h,segments,segments),material(texture(n,blur)));m.position.z=z;scene.add(m);return m}
function screen(n,px,bottom,pw,z,opt={}){const scale=F/(2600-z),m=plane(n,pw/scale,z,opt),h=m.geometry.parameters.height;m.position.copy(world(px,bottom,z));m.position.y+=h/2;return m}
function shadow(x,z,width){const c=document.createElement('canvas');c.width=256;c.height=128;const g=c.getContext('2d'),gr=g.createRadialGradient(128,64,2,128,64,115);gr.addColorStop(0,'rgba(40,42,28,.35)');gr.addColorStop(1,'rgba(40,42,28,0)');g.fillStyle=gr;g.fillRect(0,0,256,128);const tx=new THREE.CanvasTexture(c),m=new THREE.Mesh(new THREE.PlaneGeometry(width,width*.48),material(tx));m.rotation.x=-Math.PI/2;m.position.set(x,FLOOR+1,z+15);scene.add(m)}
function grounded(n,px,pw,z,opt={}){const m=plane(n,pw*(2600-z)/F,z,opt);m.position.x=world(px,0,z).x;m.position.y=FLOOR+m.geometry.parameters.height/2;shadow(m.position.x,z,m.geometry.parameters.width*.85);props.push(m);return m}
const keys=[[0,-240,220,3400],[1,-235,216,3370],[2.6,-222,206,3320],[3.3,-215,200,3300],[4.4,-170,158,3150],[6,-105,98,2950],[7.6,-40,35,2760],[9.2,0,0,2640],[15.633,18,-6,2600]];
// Monotone cubic interpolation keeps camera speed continuous without overshoot.
function curve(t,axis){let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;const a=keys[i],b=keys[i+1],h=b[0]-a[0],u=clamp((t-a[0])/h),d=(b[axis]-a[axis])/h;function tangent(k){if(!k)return(keys[1][axis]-keys[0][axis])/(keys[1][0]-keys[0][0]);if(k===keys.length-1)return(keys[k][axis]-keys[k-1][axis])/(keys[k][0]-keys[k-1][0]);const da=(keys[k][axis]-keys[k-1][axis])/(keys[k][0]-keys[k-1][0]),db=(keys[k+1][axis]-keys[k][axis])/(keys[k+1][0]-keys[k][0]);return da*db<=0?0:2*da*db/(da+db)}const ma=tangent(i),mb=tangent(i+1);return(2*u**3-3*u*u+1)*a[axis]+(u**3-2*u*u+u)*h*ma+(-2*u**3+3*u*u)*b[axis]+(u**3-u*u)*h*mb}

const beatKeys=[15,48,60,82,93,105,127,138,150,161,172,183,195,240,251,262,273,285,296,318,386,459];
const quart=p=>1-(1-clamp(p))**4;
function updateCamera(t){
 if(!B||t<=127/30){camera.position.set(curve(t,1),curve(t,2),curve(t,3));camera.fov=45;camera.lookAt(0,0,-300)}
 else{
 const start=[curve(127/30,1),curve(127/30,2),curve(127/30,3)];
 const shotKeys=[
 [127,start,[0,0,-300],45],
 [150,[B.x+40,B.y+25,B.z+1900],[B.x-15,B.y+12,B.z],15.5],
 [161,[B.x+40,B.y+25,B.z+1860],[B.x-15,B.y+12,B.z],15.5],
 [183,[G.x-40,G.y+25,G.z+1900],[G.x+15,G.y+12,G.z],15.5],
 [195,[G.x-40,G.y+25,G.z+1860],[G.x+15,G.y+12,G.z],15.5],
 [240,[0,0,2640],[0,0,-300],45],
 [318,[0,0,2620],[0,0,-300],45],
 [468,[12,-4,2600],[0,0,-300],45]];
 const frame=t*30;let i=0;while(i<shotKeys.length-2&&frame>shotKeys[i+1][0])i++;
 const a=shotKeys[i],b=shotKeys[i+1],u=clamp((frame-a[0])/(b[0]-a[0])),e=(i===1||i===3||i>=5)?smooth(u):smooth(u);
 camera.position.set(...a[1].map((v,j)=>lerp(v,b[1][j],e)));
 const target=a[2].map((v,j)=>lerp(v,b[2][j],e));
 camera.fov=2*Math.atan(lerp(Math.tan(a[3]*Math.PI/360),Math.tan(b[3]*Math.PI/360),e))*180/Math.PI;
 camera.lookAt(...target);
 }
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
}
function heroPoint(x,y){const b=boxes['couple-reference-blend'],w=couple.geometry.parameters.width,h=couple.geometry.parameters.height;return new THREE.Vector3(couple.position.x+((x-b[0])/b[2]-.5)*w,couple.position.y+(.5-(y-b[1])/b[3])*h,100)}

function heroPixel(i){const b=boxes['couple-reference-blend'],w=couple.geometry.parameters.width,h=couple.geometry.parameters.height;return{x:b[0]+(heroBase[i*3]/w+.5)*b[2],y:b[1]+(.5-heroBase[i*3+1]/h)*b[3]}}
function boundaryAt(y){const rows=[[380,620],[470,600],[550,660],[605,875],[655,895],[745,885],[790,840],[900,750],[1040,680],[1150,730],[1240,860]];let i=0;while(i<rows.length-2&&y>rows[i+1][0])i++;return lerp(rows[i][1],rows[i+1][1],clamp((y-rows[i][0])/(rows[i+1][0]-rows[i][0])));}
function windWeights(x,y){
 // Only free silhouettes move. Pallu's inner edge explicitly clears the raised calf/foot.
 const hair=Math.pow(ease(x+.25*(y-200),480,930),2)*ease(x,500,550)*ease(y,115,155)*(1-ease(y,355,445));
 const cloth=ease(x,boundaryAt(y),boundaryAt(y)+55)*ease(y,375,450)*(1-ease(y,1220,1280));
 return{hair,cloth};
}
function projected(p){const q=p.clone().project(camera);return{x:(q.x+1)*540,y:(1-q.y)*960};}

function inkMaterial(name,start,end,mode=0){
 const mat=material(texture(name));mat.side=THREE.FrontSide;const state={time:{value:0},start,end,mode,shader:null};
 mat.onBeforeCompile=shader=>{
 shader.uniforms.inkT=state.time;
 shader.fragmentShader='uniform float inkT;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float inoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
 float growth(vec2 uv,vec2 origin,float at,float duration,float n){float p=clamp((inkT-at)/duration,0.,1.);float r=.55*pow(p,.95);return inkT<at?-10.:r-length(uv-origin)*(1.+.3*(n-.5));}
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 vec2 q=vec2(vMapUv.x,1.-vMapUv.y);float n1=inoise(q*12.),n2=inoise(q*65.);
 float field=max(max(growth(q,vec2(.18,.97),3.1,1.5,n1),growth(q,vec2(.83,.46),3.1,1.5,n1)),max(growth(q,vec2(.1,.27),3.1,1.5,n1),growth(q,vec2(.58,.04),3.1,1.5,n1)));
 field=max(field,growth(q,vec2(.46,.4),3.3,1.3,n1));
 if(${mode.toFixed(1)}>0.5){float rp=clamp((inkT-3.866667)/.733333,0.,1.);field=inkT<3.866667?-10.:1.55*rp-length(q-vec2(.06,.02))*(1.+.15*(n1-.5));}
 float coverage=smoothstep(-.028,.028,field+.035*(n2-.5));
 float detail=smoothstep(0.,.09,field-.025);
 if(inkT>=4.6){coverage=1.;detail=1.;}
 float grey=dot(diffuseColor.rgb,vec3(.299,.587,.114));
 vec3 wash=mix(mix(vec3(grey),diffuseColor.rgb,.7),vec3(1.),.28);
 diffuseColor.rgb=mix(wash,diffuseColor.rgb,detail)*(1.-.13*exp(-pow(field/.035,2.))*(1.-detail));
 diffuseColor.a*=coverage;
 `);
 state.shader=shader;
 };mat.customProgramCacheKey=()=>name+'ink-r5';inkMaterials.push(state);return mat;
}

function unproject(px,py,z){const v=new THREE.Vector3(px/W*2-1,1-py/H*2,.5).unproject(camera),d=v.sub(camera.position).normalize();return camera.position.clone().addScaledVector(d,(z-camera.position.z)/d.z)}
function addGate(s,i){const z=s[0],root=unproject(s[1],s[2],z),ratio=(camera.position.z-z)/F,ww=s[3]*ratio,bb=boxes[s[9]],hh=s[4]*ratio,geo=new THREE.PlaneGeometry(ww,hh,6,32);geo.translate(0,hh/2,0);const m=new THREE.Mesh(geo,material(texture(s[9]))),group=new THREE.Group();group.position.copy(root);group.add(m);scene.add(group);m.scale.x=s[1]<540?1:-1;gates.push({group,m,geo,base:geo.attributes.position.array.slice(),z,root:root.clone(),a:s[5]*Math.PI/180,b:s[6]*Math.PI/180,start:s[7],end:s[8],side:s[1]<540?-1:1,phase:i*.77,hh})}
function addGarland(px,py,length,z,amp,period,phase){const scale=F/(2600-z),h=length/scale,b=boxes['garland-vivid'],w=h*b[2]/b[3],geo=new THREE.PlaneGeometry(w,h,2,44);geo.translate(0,-h/2,0);const mesh=new THREE.Mesh(geo,material(texture('garland-vivid',z>600?3:0))),group=new THREE.Group();group.position.copy(world(px,py,z));group.add(mesh);scene.add(group);garlands.push({group,mesh,geo,base:geo.attributes.position.array.slice(),h,amp,period,phase,z})}
function addText(str,baseline,size,font,col,start,end,max=700,weight='400'){const c=document.createElement('canvas');c.width=1080;c.height=230;const g=c.getContext('2d');g.textAlign='center';g.textBaseline='alphabetic';g.fillStyle=col;g.font=weight+' '+size+'px '+font;const measured=g.measureText(str).width;if(measured>max)g.font=weight+' '+size*max/measured+'px '+font;g.fillText(str,540,155);const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(1080,230),material(tx));m.material.depthTest=false;m.renderOrder=900;scene.add(m);const im=g.getImageData(0,0,c.width,c.height).data;let x0=1080,y0=230,x1=0,y1=0;for(let y=0;y<230;y++)for(let x=0;x<1080;x++)if(im[(y*1080+x)*4+3]>16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}texts.push({m,c,str,baseline,start,end,ink:[x0,y0,x1,y1]})}
let couple,leftPlant,rightPlant,B,G,BCrown,GCrown;let heroBase,heroWeights;const nameState=[];const inkMaterials=[];
function setup(){
screen('white-garden',540,1820,1600,-4500);
const floor=plane('marble-floor',6500,-1400);floor.rotation.x=-Math.PI/2;floor.position.y=FLOOR-2;floor.geometry.dispose();floor.geometry=new THREE.PlaneGeometry(6500,5700);
grounded('gold-arch',540,1100,-300);
grounded('teak-bench',280,420,-110);
grounded('brass-lamp',910,175,300);
grounded('floral-urn-vivid',38,330,400);
grounded('floral-urn-vivid',1050,270,300);


couple=grounded('couple-reference-blend',590,492.856754,100,{segments:150});
couple.material=inkMaterial('couple-reference-blend',3.1,4.6);couple.material.depthWrite=true;
heroBase=couple.geometry.attributes.position.array.slice();couple.userData.base=heroBase;
heroWeights=Array.from({length:heroBase.length/3},(_,i)=>{const px=heroPixel(i);return{...px,...windWeights(px.x,px.y)}});
const hc=texture('couple-reference-blend').image,hb=boxes['couple-reference-blend'],hp=hc.getContext('2d').getImageData(0,0,hc.width,hc.height).data;
for(const q of heroWeights){const xx=Math.min(hc.width-1,Math.max(0,Math.round(q.x-hb[0]))),yy=Math.min(hc.height-1,Math.max(0,Math.round(q.y-hb[1])));q.alpha=hp[(yy*hc.width+xx)*4+3]/255;}
B=heroPoint(360,178);G=heroPoint(252,225);
BCrown=heroPoint(390,15);GCrown=heroPoint(195,110);

grounded('lotus-bowl',850,260,550);
leftPlant=grounded('leaf-fan',-160,900,1500,{blur:4,segments:18});
rightPlant=grounded('leaf-blade',1550,980,1550,{blur:5,segments:18});rightPlant.scale.x=-1;
addGarland(146,275,530,-250,6,3.1,.4);addGarland(934,275,530,-250,6,3.4,1.5);
addGarland(30,-130,470,1100,7,2.6,1);addGarland(1050,-130,470,1100,7,2.9,2);
updateCamera(0);
[
[3100,-260,2250,1100,2600,-28,20,.3,1.5,'leaf-blade'],[3080,1340,2200,1100,2600,30,-22,.4,1.6,'leaf-blade'],
[3000,-300,-250,1050,1850,-128,-205,.7,2,'leaf-fan'],[2980,1380,-200,1050,1850,126,205,.8,2.1,'leaf-fan'],
[2950,-320,900,1050,1750,-62,0,1,2.3,'leaf-blade'],[2930,1400,1000,1050,1750,65,0,1.1,2.4,'leaf-blade'],
[2900,100,2300,1000,1650,-18,25,1.5,2.8,'leaf-fan'],[2880,980,2300,1000,1650,15,-25,1.6,2.9,'leaf-fan'],
[2800,-200,1500,950,1550,-50,-10,2,3.3,'leaf-blade'],[2780,1290,1350,950,1550,52,10,2.1,3.3,'leaf-blade'],
[2760,-150,300,900,1450,-120,-168,2.2,3.4,'leaf-fan'],[2750,1250,200,900,1450,118,170,2.3,3.5,'leaf-fan']
].forEach((spec,i)=>{const beats=[[15,48],[15,48],[26,60],[26,60],[37,71],[37,71],[48,82],[48,82],[60,93],[60,93],[71,105],[71,105]];spec[7]=beats[i][0]/30;spec[8]=beats[i][1]/30;addGate(spec,i)});

setupText();
let seed=20270222;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
for(let i=0;i<90;i++){const band=i<14?2:i<46?1:0,z=band===2?1400+rand()*450:band===1?-100+rand()*850:-2500+rand()*1200,s=F/(2600-z),width=band===2?70+rand()*40:band===1?35+rand()*25:14+rand()*15,n=i%2?'rose-petal-vivid':'jasmine-falling',m=plane(n,width/s,z,{blur:band===2?8:band===0?3:0});m.material.opacity=band===2?.86:.9;flowers.push({m,z,band,x:(rand()-.5)*2700,y:rand()*4000-1600,speed:(band===2?330:band===1?190:90)/s,phase:rand()*6.283,amp:(band===2?70:40)/s,spin:(rand()-.5)*3.5,width})}
}
function setupText(){
const measure=document.createElement('canvas').getContext('2d');measure.font='104px GreatVibes';const fullW=measure.measureText((content.bride||'')+' ♡ '+(content.groom||'')).width,ns=104*Math.min(1,570/fullW);measure.font=ns+'px GreatVibes';
const parts=[content.bride||'',' ♡ ',content.groom||''],widths=parts.map(p=>measure.measureText(p).width),total=widths.reduce((a,b)=>a+b,0);let left=540-total/2;
for(let i=0;i<3;i++){const tx=parts[i].trim();addText(tx,490,ns,'GreatVibes','#961344',i===0?138/30:i===2?172/30:228/30,i===0?150/30:i===2?183/30:240/30,1000);const o=texts[texts.length-1];o.nameIndex=i;o.slotX=left+widths[i]/2;left+=widths[i];}
addText('Two hearts, one beautiful beginning',564,32,'Libre','#302f29',240/30,251/30,700);
addText(dateLabel(content.weddingDate),640,47,'Libre','#155137',251/30,262/30,700,'500');
addText(timeLabel(content.weddingTime),705,35,'Libre','#302f29',262/30,273/30);
addText(content.weddingVenue||'',785,43,'Libre','#155137',273/30,285/30,620,'600');
addText(content.city||'',840,32,'Libre','#302f29',285/30,296/30);
addText('Join us as we begin our forever.',915,47,'GreatVibes','#961344',296/30,318/30);

}
function animate(t){updateCamera(t);

for(const im of inkMaterials)im.time.value=t;

const va=couple.geometry.attributes.position.array;
const localRatio=couple.geometry.parameters.width/boxes['couple-reference-blend'][2];
for(let j=0;j<va.length;j+=3){const q=heroWeights[j/3],h=q.hair,c=q.cloth;
 const shotGain=lerp(.68,1,ease(camera.fov,15.5,45));
 const hairWave=Math.sin(t*(2*Math.PI/2.25)-q.x*.006+q.y*.003)+.24*Math.sin(t*(2*Math.PI/2.25)*2.7-q.x*.011);
 const clothWave=Math.sin(t*(2*Math.PI/1.5)-q.y*.004+q.x*.002)+.24*Math.sin(t*(2*Math.PI/1.5)*2.3-q.y*.008);
 const gust=1+.4*Math.exp(-Math.max(0,t-3.496)/.6)*(t>=3.496?1:0)+.4*Math.exp(-Math.max(0,t-12.864)/.6)*(t>=12.864?1:0);
 const dx=(h*8*Math.sin(t*(2*Math.PI/2.25)-q.x*.006)+c*20*clothWave)*shotGain*gust;
 const dy=(h*24*hairWave+c*20*clothWave)*shotGain*gust;
 va[j]=heroBase[j]+dx*localRatio;va[j+1]=heroBase[j+1]+dy*localRatio;va[j+2]=heroBase[j+2]+(h*6*hairWave+c*9*clothWave)*localRatio;
}
couple.geometry.attributes.position.needsUpdate=true;

for(const o of gates){const e=ease(t,o.start,o.end);o.group.position.copy(o.root);o.group.rotation.z=lerp(o.a,o.b,e)+Math.sin(t*5.2+o.phase)*.018*(1-e);o.group.rotation.y=o.side*.55*e;o.group.position.x+=o.side*(e*100+ease(t,o.end,o.end+.6)*160);o.group.visible=t<o.end+.8&&camera.position.z-o.z>260;const a=o.geo.attributes.position.array;for(let j=0;j<a.length;j+=3){const u=clamp(o.base[j+1]/o.hh);a[j+2]=o.base[j+2]+Math.sin(u*6.2-t*5+o.phase)*o.hh*.012*u*u;}o.geo.attributes.position.needsUpdate=true;}
for(const o of garlands){const gust=2+6*ease(t,2.6,3.6)-3*ease(t,3.6,8.5),amp=(o.z>600?7:gust)*Math.PI/180,om=2*Math.PI/o.period;o.group.rotation.z=Math.sin(t*om+o.phase)*amp;const a=o.geo.attributes.position.array;for(let j=0;j<a.length;j+=3){const v=clamp(-o.base[j+1]/o.h);a[j]=o.base[j]+Math.sin(t*om+o.phase-v*.8)*o.h*.018*v*v;a[j+2]=Math.sin(t*om*.8+o.phase-v*.5)*o.h*.012*v*v;}o.geo.attributes.position.needsUpdate=true;}
leftPlant.rotation.z=-.2+Math.sin(t*1.1)*.024;rightPlant.rotation.z=.08+Math.sin(t+1.3)*.025;
for(const o of flowers){let xx=o.x+Math.sin(t*1.5+o.phase)*o.amp,yy=((o.y-t*o.speed+18000)%4000)-1400;o.m.position.set(xx,yy,o.z+Math.sin(t*.6+o.phase)*40);o.m.rotation.set(Math.sin(t+o.phase)*.85,t*.7+o.phase,t*o.spin+o.phase);if(o.band===2){const q=o.m.position.clone().project(camera),sx=(q.x+1)*540,sy=(1-q.y)*960;o.m.visible=!(sx>220&&sx<860&&sy>330&&sy<1340)}}

const focal=960/Math.tan(camera.fov*Math.PI/360);
for(const o of texts){
const e=quart((t-o.start)/(o.end-o.start));let op=clamp(e/0.6),x=540,y=o.baseline+16*(1-e),scaleExtra=1;

if(o.nameIndex!==undefined){
 const r=ease(t,195/30,240/30);
 if(o.nameIndex!==1){
  const crown=projected(o.nameIndex===0?BCrown:GCrown);
  // Place actual visible ink, not the 1080px texture box, 48px above the crown.
  scaleExtra=lerp(1.12,1,r);
  const inkCentre=(o.ink[0]+o.ink[2])/2-540;
  const portraitX=crown.x-inkCentre*scaleExtra;
  const portraitY=crown.y-48+40-(o.ink[3]-115)*scaleExtra;
  x=lerp(portraitX,o.slotX,r);y=lerp(portraitY,490,r)+12*(1-e);
  if(o.nameIndex===0)op*=t<195/30?1-ease(t,161/30,172/30):ease(t,228/30,240/30);
 }else{x=o.slotX;y=490;scaleExtra=.6+.4*e;}
}
o.layout={x,y,scale:scaleExtra,opacity:op,inkBox:[x+(o.ink[0]-540)*scaleExtra,y-40+(o.ink[1]-115)*scaleExtra,x+(o.ink[2]-540)*scaleExtra,y-40+(o.ink[3]-115)*scaleExtra]};

o.m.visible=t>=o.start&&op>.001;o.m.material.opacity=op;
const dist=150,scale=dist/focal;
o.m.quaternion.copy(camera.quaternion);
const pos=new THREE.Vector3((x-540)*scale,(960-y+40)*scale,-dist);pos.applyQuaternion(camera.quaternion).add(camera.position);o.m.position.copy(pos);o.m.scale.set(scale*scaleExtra,scale*scaleExtra,1);
}
const close= ease(t,127/30,144/30)*(1-ease(t,206/30,232/30));
for(const o of flowers)if(o.band===2)o.m.material.opacity=.86*(1-close);else o.m.material.opacity=.9*(1-.75*close);
renderer.render(scene,camera);

}
const imageLoad=url=>new Promise((yes,no)=>{const im=new Image();im.onload=()=>yes(im);im.onerror=()=>no(Error('The invitation artwork could not load. Please retry.'));im.src=url;});
const assetsReady=(async()=>{Object.assign(boxes,await (await fetch('./boxes.json')).json());await Promise.all(names.map(async n=>{images[n]=await imageLoad('./assets/'+n+'.webp')}));images.foreheadCorrection=await imageLoad('./assets/forehead-correction.png');await Promise.all([document.fonts.load('110px GreatVibes'),document.fonts.load('43px Libre')]);})();
window.render=f=>{if(!ready)return;lastFrame=f;const t=clamp(f,0,FRAMES-1)/FPS,n=offline?(t<8?8:4):1;output.globalAlpha=1;output.fillStyle='#fffefb';output.fillRect(0,0,W,H);for(let k=0;k<n;k++){animate(clamp(t+((k+.5)/n-.5)/60,0,(FRAMES-1)/FPS));output.globalAlpha=1/(k+1);output.drawImage(glCanvas,0,0,W,H);}output.globalAlpha=1;};

window.inspect=()=>({camera:camera.position.toArray(),fov:camera.fov,bodyVertices:Array.from(couple.geometry.attributes.position.array),weights:heroWeights,base:Array.from(heroBase),facePoints:[B,G].map(projected),crowns:[BCrown,GCrown].map(projected),text:texts.map(o=>({text:o.str,visible:o.m.visible,opacity:o.m.material.opacity,...o.layout}))});

window.sceneInfo={width:W,height:H,fps:FPS,frames:FRAMES,duration:FRAMES/FPS,uniqueGeneratedAssets:names.length,textLines:7,beatFrames:beatKeys,bodyVertices:couple?.geometry.attributes.position.count,renderer:'Three.js perspective planes',profile:'courtyard-3d-v1'};





window.inspectInk=()=>{
 const target=new THREE.WebGLRenderTarget(128,256),isolated=new THREE.Scene(),mesh=new THREE.Mesh(couple.geometry,couple.material);
 isolated.add(mesh);const w=couple.geometry.parameters.width,h=couple.geometry.parameters.height,cam=new THREE.OrthographicCamera(-w/2,w/2,h/2,-h/2,1,2000);cam.position.z=1000;cam.lookAt(0,0,0);
 let previous=null,regressions=0;const results=[],pixels=new Uint8Array(128*256*4);
 for(let frame=92;frame<=138;frame+=2){inkMaterials[0].time.value=frame/30;renderer.setRenderTarget(target);renderer.setClearColor('#000000',0);renderer.clear();renderer.render(isolated,cam);renderer.readRenderTargetPixels(target,0,0,128,256,pixels);const alpha=new Uint8Array(128*256);let sum=0,nonzero=0;for(let i=0;i<alpha.length;i++){alpha[i]=pixels[i*4+3];sum+=alpha[i];if(alpha[i]>8)nonzero++;if(previous&&alpha[i]+1<previous[i])regressions++;}previous=alpha;results.push({frame,alphaMass:sum,paintedPixels:nonzero});}
 renderer.setRenderTarget(null);renderer.setClearColor('#fffefb',1);target.dispose();return {regressions,samples:results};
};



const rules={duration:FRAMES/FPS,chapters:CHAPTERS,visible:Object.fromEntries(FIELD_KEYS.map(k=>[k,true])),required:FIELD_KEYS};
const clock=document.querySelector('video');let destroyed=false,clockURL;
function validate(){const first=Object.entries(validateFields(content).errors)[0];if(first)throw Object.assign(Error(first[1]),{code:'TEXT_FIT',field:first[0]});}
async function setContent(next){content={...next};if(ready){for(const t of texts){scene.remove(t.m);t.m.geometry.dispose();t.m.material.map.dispose();t.m.material.dispose();}texts.length=0;setupText();window.render(lastFrame);}return rules;}
const api={video:clock,kind:'page',async init(next,photos={},exporting=false){offline=exporting;content={...next};await assetsReady;
 if(photos.couple?.url){const u=new URL(photos.couple.url,location.href);if(u.origin!==location.origin||!['http:','https:','blob:'].includes(u.protocol))throw Error('Invalid private photo URL');const im=await imageLoad(u.href);const c=document.createElement('canvas');c.width=1024;c.height=1536;c.getContext('2d').drawImage(im,0,0,1024,1536);images['couple-reference-blend']=c;images.customCouple=true;}
 if(!offline){renderer.setSize(540,960,false);canvas.width=540;canvas.height=960;output.setTransform(.5,0,0,.5,0,0);}
 if(offline){document.documentElement.style.cssText="width:1080px;height:1920px";document.body.style.cssText="width:1080px;height:1920px";canvas.style.cssText="width:1080px;height:1920px";}setup();ready=true;window.render(0);
 if(!offline){clock.muted=true;clock.src='./clock.mp4';clock.load();await new Promise((yes,no)=>{if(clock.readyState>=2)return yes();const timer=setTimeout(()=>no(Error('The invitation clock could not load. Please retry.')),20000);clock.onloadeddata=()=>{clearTimeout(timer);yes()};clock.onerror=()=>{clearTimeout(timer);no(Error('The invitation clock could not load. Please retry.'))};});}return rules;},setContent,validate,
 async render(frame){if(!destroyed)window.render(frame);return rules;},renderTime(t){window.render(t*FPS);return rules;},
 async activateMedia(){if(!offline){await clock.play();clock.pause();}},
 async setPlayback(play,frame){clock.pause();if(!play||destroyed||offline)return;clock.currentTime=Math.max(0,Math.min((FRAMES-1)/FPS,frame/FPS));await clock.play();},
 destroy(){destroyed=true;clock.pause();clock.removeAttribute('src');clock.load();scene.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});for(const tx of Object.values(cache))tx.dispose();renderer.dispose();renderer.forceContextLoss();},
 cleanSample(){const c=document.createElement('canvas');c.width=1024;c.height=1536;const g=c.getContext('2d');const b=boxes['couple-reference-blend'];g.drawImage(texture('couple-reference-blend').image,b[0],b[1]);return c.toDataURL('image/png');}
};export default api;
