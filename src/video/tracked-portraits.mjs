import * as THREE from 'three';

// The optional studio pass is three horizontal panels in the film's own colour
// space. F + T * B reproduces the flowers, lighting and petals over an empty
// set. Replacing B with a cutout at the same pixel preserves those details.
const vertexShader=`
 varying vec2 coord;
 varying vec2 screen;
 void main(){
   coord=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   screen=.5+.5*gl_Position.xy;
 }`;
const panels=`
 uniform sampler2D plates;
 varying vec2 coord;
 varying vec2 screen;
 vec3 panel(float index){
   return texture2D(plates, vec2((screen.x+index)/3.,screen.y)).rgb;
 }
 vec3 lit(vec3 source){return panel(1.)+panel(2.)*source;}`;
const backgroundShader=panels+`
 void main(){gl_FragColor=vec4(lit(panel(0.)),1.);}`;
const portraitShader=panels+`
 uniform sampler2D figure;
 uniform float opacity;
 uniform float blur;
 void main(){
   // The source is premultiplied before mip generation, which avoids dark
   // fringes in the fast, defocused sections of the camera move.
   float bias=log2(max(1.,blur*1.35));
   vec2 x=dFdx(coord)*(.25+.43*blur),y=dFdy(coord)*(.25+.43*blur);
   vec4 c=.25*(texture2D(figure,coord-x-y,bias)+texture2D(figure,coord-x+y,bias)
              +texture2D(figure,coord+x-y,bias)+texture2D(figure,coord+x+y,bias));
   gl_FragColor=vec4(lit(c.rgb/max(c.a,.00001)),opacity*c.a);
 }`;

function surface(columns,rows,order,fragmentShader,uniforms){
 const geometry=new THREE.PlaneGeometry(1,1,columns,rows);
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,
  side:THREE.DoubleSide,transparent:!!uniforms.figure,depthWrite:false,depthTest:false});
 material.forceSinglePass=true;
 const mesh=new THREE.Mesh(geometry,material);
 mesh.frustumCulled=false;
 mesh.renderOrder=order;
 return mesh;
}

function place(mesh,xy){
 const positions=mesh.geometry.attributes.position;
 for(let n=0;n<positions.count;n++)positions.setXYZ(n,xy[2*n],xy[2*n+1],0);
 positions.needsUpdate=true;
}

function overlaps(a,b){
 return a.start<b.start+b.frames.length&&b.start<a.start+a.frames.length;
}

// Resolve only adjacent studio stand-ins. For instance, changing a solo
// portrait must still respect a neighbouring couple during the cross-over.
export function portraitSources(data,definition,photos,output){
 const {width,height,columns,rows,slots}=data;
 if(width!==output.width||height!==output.height||!Number.isInteger(columns)||columns<1||
    !Number.isInteger(rows)||rows<1||columns>128||rows>128||!Array.isArray(slots))
  throw Error('Invalid portrait camera.');
 const edited=slots.filter(s=>Object.hasOwn(photos,s.slot));
 if(!edited.length||edited.length!==Object.keys(photos).length)throw Error('A photo does not match this film.');
 return slots.flatMap(s=>{
  if(!edited.some(c=>overlaps(c,s)))return [];
  const target=definition.photoSlots.find(item=>item.slot===s.slot);
  const photo=photos[s.slot];
  if(!target||!target.reference||photo&&(!photo.url||photo.mode!=='cutout'))throw Error('The scene photo could not be loaded.');
  if(!Number.isInteger(s.start)||s.start<0||s.start+s.frames.length>output.frames||!s.frames.length||
     s.frames.some(f=>f.xy?.length!==(columns+1)*(rows+1)*2||!f.xy.every(Number.isFinite)||
       !Number.isFinite(f.opacity)||!Number.isFinite(f.blur)))throw Error('The portrait motion is unavailable.');
  return [{track:s,custom:!!photo,src:photo?.url||target.reference}];
 });
}

export async function loadTrackedPortraits({master,definition,photos,resolveAsset,image,plates}){
 const response=await fetch(resolveAsset(master.assets.portraits.path));
 if(!response.ok)throw Error('The portrait camera could not load.');
 const data=await response.json();
 const sources=portraitSources(data,definition,photos,master.output);
 const pictures=await Promise.all(sources.map(s=>image(s.custom?s.src:resolveAsset(s.src))));
 const {width,height,columns,rows}=data;
 const bg=surface(1,1,0,backgroundShader,{plates:{value:plates}});
 place(bg,[0,0,width,0,0,height,width,height]);
 const layers=sources.map(({track,custom},i)=>{
  const texture=new THREE.Texture(pictures[i]);
  texture.premultiplyAlpha=true;
  texture.needsUpdate=true;
  // When the title passes behind the couple, use the new cutout's alpha
  // for the overlap, instead of the original studio silhouettes.
  const order=(track.behindTitle?3:.1)+i/(2*sources.length);
  const mesh=surface(columns,rows,order,portraitShader,{
   plates:{value:plates},figure:{value:texture},opacity:{value:1},blur:{value:0}
  });
  return {mesh,track,texture,custom};
 });
 const meshes=[bg,...layers.map(l=>l.mesh)];
 return {
  meshes,
  show(frame){
   const current=layers.map(l=>l.track.frames[frame-l.track.start]);
   const active=layers.some((l,i)=>l.custom&&current[i]);
   bg.visible=active;
   layers.forEach(({mesh},i)=>{
    const pose=current[i];
    mesh.visible=active&&!!pose&&pose.opacity>0;
    if(!mesh.visible)return;
    place(mesh,pose.xy);
    mesh.material.uniforms.opacity.value=pose.opacity;
    mesh.material.uniforms.blur.value=pose.blur;
   });
   return active;
  },
  dispose(){
   for(const {texture} of layers)texture.dispose();
   for(const m of meshes){m.geometry.dispose();m.material.dispose();}
  }
 };
}
