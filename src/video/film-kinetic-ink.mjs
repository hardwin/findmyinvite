import {linearValue} from './film-text-treatment.mjs';

// Optical sizes in the authored lettering are independent of the projection.
// A named FontFace per setting keeps Canvas text identical at every zoom level.
const styles={
 script:['Ballet',16],initial:['Ballet',22],name:['Bodoni',13,537],
 display:['Bodoni',15,510],figures:['Bodoni',14,558],suffix:['Bodoni',11,555],
 heading:['Bodoni',11,597],body:['Bodoni',11,565],small:['Bodoni',8,565]
};
export function kineticFontFaces(family,id){
 return Object.entries(styles).filter(([,spec])=>spec[0]===id).map(([role,[,opsz,weight]])=>[
  family+'-'+role,{
   variationSettings:'"opsz" '+opsz+(weight?', "wght" '+weight:''),
   featureSettings:'"liga" 0, "kern" 1, "lnum" 1, "pnum" 1, "case" 1'
  }
 ]);
}

const em=455,pad=20,factor=2;
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const clusters=value=>segmenter?Array.from(segmenter.segment(value),x=>x.segment):Array.from(value);
const clamp=x=>Math.max(0,Math.min(1,x));
const goldStops=[[0,'#ffd64f'],[.174,'#fffabf'],[.262,'#ffffee'],[.372,'#ffe070'],[.522,'#ffb827'],[.583,'#ffda3c'],[.896,'#fff39d'],[1,'#ffcf4b']];

// Accumulated advance preserves pair kerning. Keep complex scripts in whole
// shaped runs, so the reveal can never split a conjunct or detach a vowel.
function measure(ctx,family,role,value,spacing=0){
 const font=em+'px "'+family+'-'+role+'","'+family+'-NotoSerifMalayalam",serif';
 ctx.font=font;
 const shaped=/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(value);
 const parts=shaped?[value]:clusters(value);
 const glyphs=[];
 let prefix='',tracking=0,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const text of parts){
  prefix+=text;
  const m=ctx.measureText(text);
  const x=ctx.measureText(prefix).width-m.width+tracking;
  tracking+=spacing*em;
  if(!text.trim()){
   if(role==='script')tracking+=.105*em;
   continue;
  }
  const x0=x-m.actualBoundingBoxLeft,x1=x+m.actualBoundingBoxRight;
  const y0=-m.actualBoundingBoxAscent,y1=m.actualBoundingBoxDescent;
  left=Math.min(left,x0);right=Math.max(right,x1);
  top=Math.min(top,y0);bottom=Math.max(bottom,y1);
  glyphs.push({font,role,text,x,cx:(x0+x1)/2,cy:(y0+y1)/2});
 }
 return {glyphs,left,top,width:Math.max(1,right-left),height:Math.max(1,bottom-top)};
}

function position(run,x,y,w,h){
 const sx=w/run.width,sy=h/run.height;
 return run.glyphs.map(g=>({...g,sx,sy,x:x+(g.x-run.left)*sx,y:y-run.top*sy,
  cx:x+(g.cx-run.left)*sx,cy:y+(g.cy-run.top)*sy}));
}

// The scene provides an optical box and the lettering used when it was
// measured. New words fit within those limits, retaining natural proportions
// for short strings and easing down the type size for long ones.
function shape(ctx,family,field,value,reference,gold){
 const [,,w,h]=field.box;
 const run=(role,text,spacing)=>measure(ctx,family,role,text,spacing);
 const fit=(text,example,role,spacing)=>{
  const line=run(role,text,spacing),ref=run(role,example,spacing);
  const ratio=line.width/ref.width;
  const width=Math.min(1,ratio*1.12)*w;
  const height=Math.min(1,line.height/ref.height*1.1,1.32/ratio)*h;
  return position(line,(w-width)/2,(h-height)/2,width,height);
 };
 if(field.kinetic==='initial'&&/^[A-Z]/.test(value)){
  const [iw,ih,rx,ry,rh]=field.initial;
  const [first,...tail]=clusters(value);
  const cap=run('initial',first);
  if(!tail.join('').trim())return position(cap,(w-iw)/2,0,iw,ih);
  const rest=run('name',tail.join(''),.008);
  const ref=run('name',clusters(reference).slice(1).join(''),.008);
  // The approved script initial has a carefully interlocked swash. Leave
  // clear space for other initials whose pen strokes end at cap height.
  const original=first===reference[0];
  const cw=original?iw:Math.min(iw,Math.max(ih*.75,cap.width/cap.height*ih));
  const offset=original?rx:cw+8;
  const width=(w-rx)*rest.width/ref.width;
  const sx=Math.min(1,w/(offset+width)),sy=Math.min(1,1.32*sx);
  const x=(w-(offset+width)*sx)/2,y=(h-h*sy)/2;
  return [...position(cap,x,y,cw*sx,ih*sy),...position(rest,x+offset*sx,y+ry*sy,width*sx,rh*sy)];
 }
 if(field.kinetic==='time'){
  const parse=text=>text.match(/^(\d+(?:[.:]\d+)?)\s+(AM|PM|NOON)$/i);
  const parts=parse(value),original=parse(reference);
  if(parts&&original){
   const [fraction,ratio]=field.time;
   const figures=run('figures',parts[1],.012),suffix=run('suffix',parts[2].toUpperCase(),.078);
   const fw=w*fraction*figures.width/run('figures',original[1],.012).width;
   const sw=w*(.934-fraction)*suffix.width/run('suffix',original[2],.078).width;
   const total=fw+sw+w*.066,sx=Math.min(1,w/total),height=h*Math.min(1,1.23*sx),x=(w-total*sx)/2;
   return [...position(figures,x,(h-height)/2,fw*sx,height),
    ...position(suffix,x+(fw+w*.066)*sx,(h-height*ratio)/2,sw*sx,height*ratio)];
  }
 }
 const role=field.kinetic==='script'?'script':field.kinetic==='display'?'display':gold?'heading':h<65?'small':'body';
 return fit(value,reference,role,field.spacing||0);
}

function paint(ctx,glyphs,w,h,progress,color,gold,edge){
 ctx.clearRect(0,0,w+2*pad,h+2*pad);
 const n=glyphs.length,spread=1.8+.064*n;
 const poses=[];
 for(const [i,g] of glyphs.entries()){
  const t=clamp((progress*(n-1+spread)-i)/spread);
  if(!t)break;
  const d=h+2*pad>=133?(1-t)**2:0;
  poses.push({g,d,alpha:t*t*(3-2*t)});
 }
 // Draw the outline under the entire line so adjacent letters in cursive
 // touch cleanly. Event copy has a narrow cut edge without a diffuse shadow.
 for(const outline of [true,false])for(const {g,d,alpha} of poses){
  ctx.save();
  ctx.globalAlpha=alpha;
  ctx.translate(pad+g.cx-10*d,pad+g.cy+Math.min(46,(h+2*pad)*.29)*d);
  ctx.rotate(.04*Math.PI*d);ctx.scale(1-.225*d,1-.225*d);
  ctx.translate(g.x-g.cx,g.y-g.cy);ctx.scale(g.sx,g.sy);
  ctx.font=g.font;
  const radius=g.role==='script'?1.37:g.role==='initial'?1.02:gold ? .57 : .46;
  const lineScale=2/Math.sqrt(g.sx*g.sy);
  if(outline){
   ctx.strokeStyle=edge?'#471802':'#32130a';
   ctx.shadowColor=edge?'rgba(71,24,2,.53)':'#270b04';
   ctx.shadowBlur=(edge?1.9:10)*factor;
   ctx.shadowOffsetY=edge?0:4*factor;
   ctx.lineWidth=lineScale*(radius+(edge?2.05:1.8));
   ctx.strokeText(g.text,0,edge?0:1.4/g.sy);
  }else{
   let fill=color;
   if(gold){
    const u=g.cx/w,offset=.064*Math.sin(4.66*u+.1)-.043*u;
    const y=(-g.y-h*offset)/g.sy;
    fill=ctx.createLinearGradient(0,y,0,y+h/g.sy);
    for(const [t,c] of goldStops)fill.addColorStop(t,c);
   }
   ctx.fillStyle=ctx.strokeStyle=fill;
   ctx.lineWidth=lineScale*radius;
   ctx.strokeText(g.text,0,0);
   ctx.fillText(g.text,0,0);
  }
  ctx.restore();
 }
}

// Each line lives on its own small transparent plane. Uploads stop as soon
// as its last glyph settles, even though the 3D camera keeps moving.
export function kineticInk(scene,field,value,family,reference){
 const [,,w,h]=field.box;
 const surface=document.createElement('canvas');
 surface.width=(w+2*pad)*factor;surface.height=(h+2*pad)*factor;
 const ctx=surface.getContext('2d',{willReadFrequently:true});
 const gold=field.color.toLowerCase()==='#ffdc69';
 const glyphs=shape(ctx,family,field,field.uppercase?value.toUpperCase():value,reference||value,gold);
 ctx.scale(factor,factor);ctx.lineJoin='round';
 let previous;
 const uv=[[-pad/w,-pad/h],[1+pad/w,-pad/h],[1+pad/w,1+pad/h],[-pad/w,1+pad/h]];
 return {surface,update(frame,project){
  const index=frame-scene.start;
  const pose=scene.keyframes[index],quad=field.quads[index];
  const progress=linearValue(field.write,frame);
  if(!progress||!quad||!pose||pose.opacity===0)return null;
  const changed=progress!==previous;
  if(changed)paint(ctx,glyphs,w,h,progress,field.color,gold,field.inkStyle==='edge');
  previous=progress;
  const corners=[[quad[0],quad[1]],[quad[2],quad[3]],[quad[4],quad[5]],[quad[6],quad[7]]];
  return {corners:uv.map(([u,v])=>project(corners,u,v)),opacity:pose.opacity??1,blur:pose.blur??0,changed};
 }};
}
