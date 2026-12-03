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
