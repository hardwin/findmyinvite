import {matchesMediaType} from './template-file-validation.mjs';
export function uploadSignature(bytes,type){return matchesMediaType(bytes,type)||type==='audio/wav'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'||type==='audio/aac'&&bytes[0]===255&&(bytes[1]&246)===240;}
