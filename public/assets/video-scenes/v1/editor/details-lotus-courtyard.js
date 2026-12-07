import {FIELD_KEYS,CHAPTERS} from '../../lotus-courtyard-v1/content.js';
export {FIELD_KEYS,CHAPTERS,CUTS,dateLabel,timeLabel,validateFields} from '../../lotus-courtyard-v1/content.js';
export const requiredKeys=()=>FIELD_KEYS;
export const durationOf=()=>469/30;
export const chaptersFor=()=>CHAPTERS;
export const buildDetails=fields=>({...fields});
