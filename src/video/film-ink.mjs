import {linearValue} from './film-text-treatment.mjs';

// Progress is a fraction of the measured, shaped line. A shorter replacement
// finishes on the same frame, including when seeking backwards in the editor.
export function inkVisibility(field,frame,bounds){
 const progress=field.write?linearValue(field.write,frame):1;
 const opacity=field.opacity?linearValue(field.opacity,frame):1;
 const feather=field.feather??.018;
 return {opacity,edge:bounds[0]-feather+progress*(bounds[1]-bounds[0]+2*feather),feather};
}

function flourish(ctx,shape){
 ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();
 if(shape==='rule'){
  ctx.moveTo(-100,0);ctx.lineTo(-12,0);ctx.moveTo(12,0);ctx.lineTo(100,0);
  ctx.lineWidth=1.5;ctx.stroke();ctx.rotate(Math.PI/4);ctx.fillRect(-5,-5,10,10);return;
 }
 ctx.moveTo(-95,6);ctx.bezierCurveTo(-65,45,73,-43,96,0);ctx.stroke();
 if(shape==='sweep')return;
 ctx.translate(shape==='heart-left'?-95:96,shape==='heart-left'?6:0);
 ctx.beginPath();ctx.moveTo(0,9);ctx.bezierCurveTo(-20,-9,-3,-12,0,-4);ctx.bezierCurveTo(4,-12,17,-9,0,9);ctx.fill();
}

// `metrics:'font'` sizes a line from its typeface instead of the letters it
// happens to hold, so lines that share a box height share a size and baseline.
// `leading` is the space between wrapped lines, in hundredths of the type size.
function inkFit(ctx,field,value,family){
 const [,,width,height]=field.box;
 ctx.font=`100px "${family}-${field.font||'Script'}","${family}-NotoSerifMalayalam",serif`;
 ctx.textAlign='center';ctx.textBaseline='alphabetic';
 const face=field.metrics==='font'?ctx.measureText('Hbdfgjpqy'):null;
 const measure=text=>{
  const m=ctx.measureText(text);
  return {text,offset:(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
   w:m.actualBoundingBoxLeft+m.actualBoundingBoxRight,top:(face||m).actualBoundingBoxAscent,bottom:(face||m).actualBoundingBoxDescent};
 };
 const layout=lines=>{
  const rows=lines.map(measure);
  const top=Math.max(...rows.map(r=>r.top)),bottom=Math.max(...rows.map(r=>r.bottom));
  const gap=field.leading??9,lineHeight=top+bottom+gap;
  const iw=Math.max(1,...rows.map(r=>r.w)),ih=Math.max(1,lineHeight*rows.length-gap);
  const sy=Math.min(height/ih,width/iw*(field.stretch||1.25));
  return {rows,iw,ih,top,lineHeight,sy,sx:Math.min(width/iw,sy*(field.expand||1.1))};
 };
 let fit=layout([value]);
 if(field.wrap&&fit.sy*100<height*.65){
  const words=value.split(/\s+/);
  for(let i=1;i<words.length;i++){
   const candidate=layout([words.slice(0,i).join(' '),words.slice(i).join(' ')]);
   if(candidate.sy>fit.sy*1.08)fit=candidate;
  }
 }
 return fit;
}

// Ink is rasterized once at double resolution. Only the plane and reveal edge
// move during playback. Measure the visible glyphs, including script overhangs.
// `peers` are the other filled lines of the field's `group`: the longest of
// them sets one size for all, so a long name never sits beside a larger one.
export function filmInk(scene,field,value,family,peers=[]){
 const [w,h]=scene.size,[x,y,width,height]=field.box;
 const surface=document.createElement('canvas');
 surface.width=w*2;surface.height=h*2;
 const ctx=surface.getContext('2d');
 ctx.scale(2,2);ctx.translate(x,y);ctx.rotate((field.angle||0)*Math.PI/180);
 const ink=field.color||'#99080e';
 ctx.fillStyle=ink;ctx.strokeStyle=ink;
 let visibleWidth=width;
 if(value&&field.flourish){
  ctx.scale(width/208,height/38);flourish(ctx,field.flourish);
 }else if(value){
  const shared=Math.min(...peers.map(peer=>inkFit(ctx,peer.field,peer.value,family).sy));
  let fit=inkFit(ctx,field,value,family);
  if(shared<fit.sy)fit={...fit,sx:fit.sx*shared/fit.sy,sy:shared};
  ctx.lineJoin='round';
  const {rows,iw,ih,top,lineHeight,sx,sy}=fit;
  if(100*sy<14)throw Object.assign(Error('Please shorten the text to fit this scene.'),{code:'TEXT_FIT',field:field.binding});
  visibleWidth=iw*sx;
  ctx.transform(sx,0,-(field.slant||0)*sy,sy,0,0);
  const gradient=ctx.createLinearGradient(-ih*.22,-ih/2,ih*.22,ih/2);
  gradient.addColorStop(0,field.highlight||ink);
  if(field.glint){
   gradient.addColorStop(.27,ink);
   gradient.addColorStop(.39,field.glint);
  }
  gradient.addColorStop(.56,ink);gradient.addColorStop(1,field.shadow||ink);
  ctx.fillStyle=gradient;ctx.strokeStyle=gradient;
  for(const [i,row] of rows.entries()){
   const baseline=-ih/2+top+i*lineHeight;
   if(field.weight){
    ctx.save();
    ctx.lineWidth=field.weight;
    ctx.strokeStyle=field.outline||gradient;
    ctx.strokeText(row.text,row.offset,baseline);
    if(field.glint){
     // A narrow, directional highlight inside the edge follows every glyph.
     ctx.lineWidth=field.weight*.68;
     ctx.strokeStyle=field.glint;
     ctx.strokeText(row.text,row.offset-.35,baseline-.42);
     ctx.strokeStyle=gradient;
     ctx.lineWidth=field.weight*.52;
     ctx.strokeText(row.text,row.offset+.14,baseline+.24);
    }
    ctx.restore();
   }
   ctx.fillText(row.text,row.offset,baseline);
  }
 }
 const pad=(Math.abs(Math.sin((field.angle||0)*Math.PI/180))+Math.abs(field.slant||0))*height/2+3;
 return {surface,bounds:[(x-visibleWidth/2-pad)/w,(x+visibleWidth/2+pad)/w]};
}
