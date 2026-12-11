export const ORANGE_TREE_ID='under-the-orange-tree-v1';
export const ORANGE_TREE_MUSIC_ID='under-the-orange-tree-original';
export const ORANGE_TREE_MUSIC=Object.freeze({mode:'library',id:ORANGE_TREE_MUSIC_ID});
const question=(path,label,maxLength=32,required=true,type='text')=>({path,label,maxLength,required,type});
const notes={
 opening:'You can change every line in the video, including the titles.',
 announcement:'Try “Engaged” or write your own announcement.',
 date:'Type a date, a time, or any words you want. Leave the time empty and that line stays off the card.',
 venue:'Edit both lines of the title, or clear the first line to use just the main title.',
 reception:'You can rename “Reception”, and the date and time lines can be any words you like.'
};
const step=(id,title,...questions)=>({id,title,scene:id,note:notes[id],questions});
const form={version:1,title:'Personalise Under the Orange Tree',steps:[
 step('opening','Opening',question('opening1','Opening line',22),question('opening2','Second line',24)),
 step('announcement','Announcement',question('announcement','Announcement text',22)),
 step('bride','Bride',question('brideLabel','Bride’s title',16,false),question('bride','Bride’s name')),
 step('groom','Groom',question('groomLabel','Groom’s title',16,false),question('groom','Groom’s name')),
 step('date','Save the date',question('dateHeading','First line',22),question('dateTitle','Second line',16),question('weddingDate','Date or your own words'),question('weddingTime','Time or your own words (optional)',32,false)),
 step('venue','Venue',question('venueIntro','Title first line (optional)',12,false),question('venueHeading','Main title',20),
  question('church','Venue name',48),question('address','Location',48,false)),
 step('reception','Reception',question('receptionIntro','Title first line (optional)',12,false),question('receptionHeading','Main title',22),
  question('receptionDate','Date or your own words'),question('receptionTime','Time or your own words'),
  question('receptionVenue','Venue name',42),question('receptionAddress','Location',42,false)),
 step('closing','Closing',question('closing1','First line',28),question('closing2','Second line',36,false)),
 {id:'review',title:'Review & download',scene:'opening',questions:[]}
]};
const defaults={
 opening1:'We are',opening2:'getting....',announcement:'Married',brideLabel:'Bride',bride:'',groomLabel:'Groom',groom:'',
 dateHeading:'Save the',dateTitle:'Date',weddingDate:'',weddingTime:'',venueIntro:'The',venueHeading:'Venue',church:'',address:'',
 receptionIntro:'The',receptionHeading:'Reception',receptionDate:'',receptionTime:'',receptionVenue:'',receptionAddress:'',
 closing1:'Excited to',closing2:'celebrate with you',photos:{},music:ORANGE_TREE_MUSIC
};
export const orangeTreeDefinition={
 id:ORANGE_TREE_ID,name:'Under the Orange Tree',collection:'FMI ORIGINALS',
 description:'A sunlit walk through orange groves, from the first announcement to a moonlit reception.',
 filename:'under-the-orange-tree.mp4',rendererVersion:'tracked-film-v1',form,defaults,photoSlots:[],
 lockedMusic:ORANGE_TREE_MUSIC,musicLabel:'Perfect',
 example:{...defaults,bride:'Anna',groom:'Alex',weddingDate:'2026-10-20',weddingTime:'10:00',church:'St. Mary’s Church',address:'Kottayam, Kerala',
  receptionDate:'2026-10-20',receptionTime:'18:00',receptionVenue:'Orchid Garden Hall,',receptionAddress:'Kottayam'}
};
const realDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
const realTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const dotted=value=>!value?'':realDate(value)?value.split('-').reverse().join('.'):value;
const longDate=value=>!value?'':realDate(value)?new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):value;
const clock=value=>{
 if(!value||!realTime(value))return value||'';
 const [hours,minutes]=value.split(':');
 return `${Number(hours)%12||12}:${minutes} ${Number(hours)<12?'AM':'PM'}`;
};
export function orangeTreeText(content){
 const {weddingDate,weddingTime,receptionDate,receptionTime}=content;
 return {...content,
  weddingDate:dotted(weddingDate),
  weddingTime:clock(weddingTime),
  receptionDate:longDate(receptionDate),
  receptionTime:clock(receptionTime)
 };
}
