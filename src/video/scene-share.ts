export type ReferencePanel={label:string;url:string};

async function loadImage(url:string){
 const image=new Image();
 image.src=url;
 await image.decode();
 return image;
}

// A single labeled image also works with share targets that take just one
// attachment or discard the text field when they receive an image.
export async function makeSceneSheet(panels:ReferencePanel[],prompt:string,slot:string){
 const images=await Promise.all(panels.map(panel=>loadImage(panel.url)));
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Could not prepare the scene image.');
 const cell=768,pad=24,title=76,photoHeight=1024,lineHeight=40;
 canvas.width=cell*panels.length;
 const font='30px sans-serif';
 ctx.font=font;
 const lines:string[]=[];
 for(const paragraph of prompt.split(/\n+/)){
  let line='';
  for(const word of paragraph.split(/\s+/)){
   const candidate=line?line+' '+word:word;
   if(line&&ctx.measureText(candidate).width>canvas.width-2*pad){lines.push(line);line=word;}
   else line=candidate;
  }
  lines.push(line);
 }
 canvas.height=title+photoHeight+2*pad+lines.length*lineHeight;
 try{
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  images.forEach((img,i)=>{
   const x=i*cell,scale=Math.min((cell-2*pad)/img.naturalWidth,photoHeight/img.naturalHeight);
   const width=img.naturalWidth*scale,height=img.naturalHeight*scale;
   ctx.fillStyle='#211c21';ctx.font='bold 36px sans-serif';
   ctx.fillText(panels[i].label,x+pad,50);
   ctx.drawImage(img,x+(cell-width)/2,title+(photoHeight-height)/2,width,height);
  });
  ctx.font=font;ctx.fillStyle='#211c21';
  lines.forEach((line,i)=>ctx.fillText(line,pad,title+photoHeight+pad+(i+1)*lineHeight));
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not save the scene sheet.')),'image/png'));
  return new File([blob],slot+'-chatgpt.png',{type:'image/png'});
 }finally{canvas.width=canvas.height=0;}
}

export async function copyScenePrompt(text:string){
 try{await navigator.clipboard.writeText(text);return true;}catch{/* Older and embedded browsers can still support selected-text copying. */}
 const previous=document.activeElement;
 const field=document.createElement('textarea');
 field.value=text;field.readOnly=true;
 field.style.cssText='position:fixed;top:0;left:0;opacity:0;font-size:16px';
 document.body.append(field);
 try{
  field.focus({preventScroll:true});field.select();field.setSelectionRange(0,text.length);
  return document.execCommand('copy');
 }catch{return false;}
 finally{field.remove();if(previous instanceof HTMLElement)previous.focus({preventScroll:true});}
}
