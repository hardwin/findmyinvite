// Public discovery is separate from renderer approval and existing customer access.
// Restore a reviewed design here when it is ready to return to the storefront.
export const PUBLIC_VIDEO_IDS = Object.freeze(['wedding-bells-v1','film-oonjal-v1','film-were-next-v1','film-anbil-avan-v1','film-lotus-courtyard-v1']);
export const DEFAULT_PUBLIC_VIDEO_ID = PUBLIC_VIDEO_IDS[0];
export const isPublicVideo = id => PUBLIC_VIDEO_IDS.includes(id);

// Listing a sample grants no editor, draft, checkout or export access.
export const VIDEO_SAMPLES = Object.freeze({
 'under-the-orange-tree-v1':{poster:'poster-v1.jpg',preview:'catalog-preview-v1.mp4'}
});
export const LISTED_VIDEO_IDS = Object.freeze([...PUBLIC_VIDEO_IDS,...Object.keys(VIDEO_SAMPLES).filter(id=>!isPublicVideo(id))]);
export const isListedVideo = id => LISTED_VIDEO_IDS.includes(id);
