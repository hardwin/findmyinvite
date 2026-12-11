export const ORANGE_TREE_ID='under-the-orange-tree-v1';
export const ORANGE_TREE_MUSIC_ID='under-the-orange-tree-original';
export const ORANGE_TREE_MUSIC=Object.freeze({mode:'library',id:ORANGE_TREE_MUSIC_ID});
const question=(path,label,maxLength=32,required=true,type='text')=>({path,label,maxLength,required,type});
const notes={
 opening:'You can change every line in the video, including the titles.',
 announcement:'Try “Engaged” or write your own announcement.',
 date:'The time is optional. Leave it empty and the card shows only the date.',
 venue:'Edit both lines of the title, or clear the first line to use just the main title.',
 reception:'You can rename “Reception” to “Dinner”, “Afterparty” or any title you like.'
};
const step=(id,title,...questions)=>({id,title,scene:id,note:notes[id],questions});
const form={version:1,title:'Personalise Under the Orange Tree',steps:[
 step('opening','Opening',question('opening1','Opening line',22),question('opening2','Second line',24)),
 step('announcement','Announcement',question('announcement','Announcement text',22)),
 step('bride','Bride',question('brideLabel','Bride’s title',16,false),question('bride','Bride’s name')),
 step('groom','Groom',question('groomLabel','Groom’s title',16,false),question('groom','Groom’s name')),
 step('date','Save the date',question('dateHeading','First line',22),question('dateTitle','Second line',16),question('weddingDate','Event date',10,true,'date'),question('weddingTime','Event time (optional)',5,false,'time')),
 step('venue','Venue',question('venueIntro','Title first line (optional)',12,false),question('venueHeading','Main title',20),
  question('church','Venue name',48),question('address','Location',48,false)),
 step('reception','Reception',question('receptionIntro','Title first line (optional)',12,false),question('receptionHeading','Main title',22),
  question('receptionDate','Event date',10,true,'date'),question('receptionTime','Start time',5,true,'time'),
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
const clock=value=>{
 const [hours,minutes]=value?.split(':')||[];
 return value?`${Number(hours)%12||12}:${minutes} ${Number(hours)<12?'AM':'PM'}`:'';
};
export function orangeTreeText(content){
 const {weddingDate,weddingTime,receptionDate,receptionTime}=content;
 return {...content,
  weddingDate:weddingDate?weddingDate.split('-').reverse().join('.'):'',
  weddingTime:clock(weddingTime),
  receptionDate:receptionDate?new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(receptionDate+'T12:00:00Z')):'',
  receptionTime:clock(receptionTime)
 };
}
