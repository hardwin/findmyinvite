export const TEMPLE_FILM_ID='temple-film-v1';
export const TEMPLE_FILM_MUSIC_ID='temple-film-original';
export const TEMPLE_FILM_MUSIC=Object.freeze({mode:'library',id:TEMPLE_FILM_MUSIC_ID});
const question=(path,label,maxLength=36,required=true,type='text')=>({path,label,maxLength,required,type});
const notes={
 opening:'You can change every line in the film, including the invocation and section headings.',
 family:'Enter both family names for the main temple archway board.',
 parents:'Leave any line blank if you prefer not to show it on the blessings board.',
 closing:'Enter the date summary exactly as you want it on the final Save the Date easel.'
};
const step=(id,title,...questions)=>({id,title,scene:id,note:notes[id],questions});
const form={version:1,title:'Personalise Temple',steps:[
 step('opening','Opening',
  question('opening1','Opening line',24),
  question('opening2','Invocation line',32)),
 step('family','Family invitation',
  question('familyNames','Family names',32),
  question('familySubtitle1','Subtitle first line',20,false),
  question('familySubtitle2','Subtitle main line',28)),
 step('groom','Groom',
  question('groomLabel','Groom’s honorific',14,false),
  question('groom','Groom’s name',32)),
 step('bride','Bride',
  question('brideLabel','Bride’s honorific',14,false),
  question('bride','Bride’s name',32)),
 step('parents','Parents',
  question('parentsIntro','Blessing line',32,false),
  question('groomParentsHeading','Groom’s parents heading',24),
  question('groomFather','Groom’s father',36),
  question('groomMother','Groom’s mother',36,false),
  question('brideParentsHeading','Bride’s parents heading',24),
  question('brideFather','Bride’s father',36),
  question('brideMother','Bride’s mother',36,false)),
 step('ceremony','Wedding ceremony',
  question('ceremonyHeading','Ceremony heading',28),
  question('weddingDate','Wedding date',10,true,'date'),
  question('weddingTime','Ceremony time',5,true,'time'),
  question('ceremonyNote','Time note',28,false)),
 step('venue','Wedding venue',
  question('venueHeading','Venue heading',24),
  question('church','Venue name',48),
  question('address','Area / landmark',36,false),
  question('venueCity','City',28,false)),
 step('reception','Reception',
  question('receptionHeading','Reception heading',28),
  question('receptionDate','Reception date',10,true,'date'),
  question('receptionTime','Start time',5,true,'time'),
  question('receptionVenue','Reception venue',48),
  question('receptionAddress','Location',44,false)),
 step('invited','Invited by',
  question('invitedHeading','Section heading',24),
  question('host1','Host line 1',36),
  question('host2','Host line 2',36,false),
  question('host3','Host line 3',36,false),
  question('invitedClosing','Closing line',32,false)),
 step('closing','Save the date',
  question('closingHeading','Closing heading',24),
  question('closingDate','Dates line',28),
  question('closingYear','Year',10)),
 {id:'review',title:'Review & download',scene:'opening',questions:[]}
]};
const defaults={
 opening1:'Om Shree',opening2:'Ganeshaya Namah',
 familyNames:'',familySubtitle1:'Family',familySubtitle2:'Wedding Invitation',
 groomLabel:'Sri.',groom:'',
 brideLabel:'Smt.',bride:'',
 parentsIntro:'With the Blessings of',
 groomParentsHeading:'Groom’s Parents',groomFather:'',groomMother:'',
 brideParentsHeading:'Bride’s Parents',brideFather:'',brideMother:'',
 ceremonyHeading:'Wedding Ceremony',weddingDate:'',weddingTime:'',ceremonyNote:'In the Morning',
 venueHeading:'Wedding Venue',church:'',address:'',venueCity:'',
 receptionHeading:'Reception - Dinner',receptionDate:'',receptionTime:'',receptionVenue:'',receptionAddress:'',
 invitedHeading:'Invited By',host1:'',host2:'',host3:'',invitedClosing:'With Love & Blessings',
 closingHeading:'SAVE THE DATE',closingDate:'',closingYear:'',
 photos:{},music:TEMPLE_FILM_MUSIC
};
export const templeFilmDefinition={
 id:TEMPLE_FILM_ID,name:'Temple',collection:'FMI ORIGINALS',
 description:'A traditional South Indian temple celebration, from Ganesha’s blessings to Save the Date.',
 filename:'temple.mp4',rendererVersion:'tracked-film-v1',form,defaults,photoSlots:[],
 lockedMusic:TEMPLE_FILM_MUSIC,musicLabel:'Temple — original soundtrack',
 example:{...defaults,
  familyNames:'Sounder & Mohan',
  groom:'Ashok Kumar',
  bride:'Supriya',
  groomFather:'Mr. Sounder Rajan',groomMother:'& Mrs. Punitha',
  brideFather:'Mr. Mohan Krishna',brideMother:'& Mrs. Prema',
  weddingDate:'2026-10-20',weddingTime:'08:00',
  church:'Leela Channaiah Kalyana Mandapa',address:'Vontikoppal',venueCity:'Mysore',
  receptionDate:'2026-10-19',receptionTime:'19:30',
  receptionVenue:'Leela Channaiah Kalyana Mandapa',receptionAddress:'Vontikoppal, Mysore',
  host1:'Mr. BalaSubramanian',host2:'Mrs. Jeevitha',host3:'Baby. Yazhini & Suhas',
  closingDate:'19 & 20 OCTOBER',closingYear:'2026'
 }
};
function ordinalDate(iso){
 if(!iso)return '';
 const d=new Date(iso+'T12:00:00Z');
 const day=d.getUTCDate();
 const mod=day%100;
 const suffix=mod>=11&&mod<=13?'th':{1:'st',2:'nd',3:'rd'}[day%10]||'th';
 const month=new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'}).format(d);
 return `${day}${suffix} ${month} ${d.getUTCFullYear()}`;
}
function twelveHour(value,suffix=''){
 if(!value)return '';
 const [h,m]=value.split(':').map(Number);
 return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'a.m.':'p.m.'}${suffix}`;
}
export function templeFilmText(content){
 return {...content,
  weddingDate:ordinalDate(content.weddingDate),
  weddingTime:twelveHour(content.weddingTime),
  receptionDate:ordinalDate(content.receptionDate),
  receptionTime:twelveHour(content.receptionTime,' onwards')
 };
}
