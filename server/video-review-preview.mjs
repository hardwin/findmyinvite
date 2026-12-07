import sharp from 'sharp';

export async function encodeReviewPreview(png){
 const bytes=await sharp(png,{limitInputPixels:16000000})
  .resize({width:384,height:384,fit:'inside',withoutEnlargement:true})
  .webp({quality:74,alphaQuality:85}).toBuffer();
 return 'data:image/webp;base64,'+bytes.toString('base64');
}

// Older ready scenes only have an export PNG. Build a review copy on first view.
export async function savedReviewPreview(store,media){
 if(media.reviewPreview)return media.reviewPreview;
 const preview=await encodeReviewPreview(await store.bytes(media.cutoutKey));
 const key='media/'+media.id+'.json',row=await store.read(key);
 if(row?.value.owner===media.owner&&row.value.cutoutKey===media.cutoutKey&&!row.value.reviewPreview){
  try{await store.save(key,{...row.value,reviewPreview:preview},{etag:row.etag});}
  catch{console.warn('Scene preview cache write deferred',media.id);}
 }
 return preview;
}
