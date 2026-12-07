export type VideoLayer='background'|'characters'|'boards'|'text'|'petals';
/** Server-prepared character layers of a shared character profile (Anbil Avan). */
export type CharacterPoseSlot='openingCouple'|'heartCouple'|'umbrellaBride'|'bridePortrait'|'groomPrint'|'groomPortrait'|'weddingCouple'|'receptionCouple'|'closingCouple';
export type CharacterProfile={id:string;style:string;identities:('bride'|'groom')[];inventory:string;poses:{slot:CharacterPoseSlot;scene:string;people:('bride'|'groom')[];label:string}[]};
export type VideoPersonalization=Record<string,any>&{photos:Partial<Record<'groom'|'bride'|'couple'|CharacterPoseSlot,{id:string;mode:'cutout'|'frame'|'prepared';confirmed:boolean}>>;music:{mode:'none'|'library'|'upload';id?:string}};
export type VideoMasterManifest={id:string;version:number;rendererVersion:string;renderProfile?:'layered-2d-v1'|'courtyard-3d-v1';layerOrder:VideoLayer[];output:{width:number;height:number;fps:number;frames:number;duration:number};assets:Record<string,{path:string;sha256:string|null;kind:string}>;scenes:any[];petals:{asset:string;format:string;opacity:number;playbackRate:number;offset:number;loop:boolean};release:{approved:boolean;[key:string]:any}};
export type VideoRenderJob={id:string;status:'queued'|'running'|'ready'|'failed';progress:number;error?:string;expiresAt:string;contentRevision:string;download?:string};
