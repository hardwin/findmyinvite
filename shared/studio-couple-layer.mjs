export const keralaCoupleSample={path:'/assets/video-masters/kerala-christian-v1/couple-sample.png',sha256:'ce163be5f3678940f539ccaa91a73a3abeb4bdc6141e39fddb55e28390fa6a2d'};
export function studioCoupleLayer(templateId,master){
 if(templateId==='kerala-christian-v1')return keralaCoupleSample;
 if(templateId==='temple-v1')return master?.assets?.closing;
}
