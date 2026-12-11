// Original Maapla plate has three server-validated text answers and deterministic
// text fitting. Picture-change stills use the layered compositor and need a preview.
export function videoRequiresLocalPreview(master,photos){
 if(photos&&Object.keys(photos).length)return true;
 return !(master?.id==='film-oonjal-v1'&&master.version===3&&master.assetRevision===2);
}
export function validateMaaplaDetails(content,schema){
 const errors=schema.validateFields({...schema.SAMPLE_FIELDS,...content,music:'none'}).errors;
 const field=['brideEn','groomEn','weddingDate'].find(key=>errors[key]);
 if(field)throw Object.assign(Error(errors[field]),{code:'TEXT_FIT',field});
}
