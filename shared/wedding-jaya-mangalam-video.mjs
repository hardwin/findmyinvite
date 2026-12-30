// The order of these seven steps follows the approved V27 film.
export const JAYA_MANGALAM_ID='wedding-jaya-mangalam-v1';
export const JAYA_MANGALAM_MUSIC_ID='wedding-jaya-mangalam-original';
export const JAYA_MANGALAM_MUSIC=Object.freeze({mode:'library',id:JAYA_MANGALAM_MUSIC_ID});
const question=(path,label,maxLength,required=true)=>({path,label,maxLength,required,type:'text'});
const notes={
 cover:'Customise the two lines above the couple. You can change every title in the film.',
 bride:'To leave out the parents, clear both the family heading and the names.',
 groom:'To leave out the parents, clear both the family heading and the names.',
 ceremony:'Enter a time such as “9:04 AM”. The date appears on the final card.',
 venue:'Split a long venue name across the two lines. Leave the second line blank for a short name.',
 lunch:'You can change the meal and time, for example to “Dinner” and “7 PM”.',
 close:'Enter the date as you’d like guests to read it, including the day of the week if you wish.'
};
const step=(id,title,...questions)=>({id,title,scene:id,note:notes[id],questions});
const form={version:1,title:'Personalise Wedding-Jaya Mangalam',steps:[
 step('cover','Opening',
  question('opening1','Opening line',20,false),
  question('opening2','Main title',22)),
 step('bride','Bride',
  question('brideLabel','Bride’s title',20,false),
  question('bride','Bride’s name',32),
  question('brideParentsHeading','Family heading',22,false),
  question('brideParents','Bride’s parents',46,false)),
 step('groom','Groom',
  question('groomLabel','Groom’s title',20,false),
  question('groom','Groom’s name',32),
  question('groomParentsHeading','Family heading',22,false),
  question('groomParents','Groom’s parents',46,false)),
 step('ceremony','Wedding ceremony',
  question('ceremonyIntro','Opening line',20,false),
  question('ceremonyHeading','Ceremony title',22),
  question('weddingTime','Ceremony time',24)),
 step('venue','Wedding venue',
  question('venueHeading','Venue heading',20,false),
  question('venueName','Venue name, first line',26),
  question('venueName2','Venue name, second line',26,false),
  question('venueCity','City or town',28),
  question('venueState','State or area',36,false)),
 step('lunch','Lunch',
  question('lunchIntro','Opening line',20,false),
  question('lunchHeading','Meal title',22),
  question('lunchTime','Meal time',24)),
 step('close','Save the date',
  question('closingIntro','Opening line',20,false),
  question('closingHeading','Main title',22),
  question('weddingDate','Wedding date',40),
  question('closingNote','Message to guests',54,false)),
 {id:'review',title:'Review & download',scene:'cover',questions:[]}
]};
const defaults={
 opening1:'Its our',opening2:'WEDDING',
 brideLabel:'THE BRIDE',bride:'',brideParentsHeading:'DAUGHTER OF',brideParents:'',
 groomLabel:'THE GROOM',groom:'',groomParentsHeading:'SON OF',groomParents:'',
 ceremonyIntro:'Wedding',ceremonyHeading:'CEREMONY',weddingTime:'',
 venueHeading:'The Venue',venueName:'',venueName2:'',venueCity:'',venueState:'',
 lunchIntro:'Join us for',lunchHeading:'LUNCH',lunchTime:'',
 closingIntro:'Save the',closingHeading:'DATE',weddingDate:'',closingNote:'We can’t wait to celebrate with you!',
 photos:{},music:JAYA_MANGALAM_MUSIC
};
export const jayaMangalamDefinition={
 id:JAYA_MANGALAM_ID,name:'Wedding-Jaya Mangalam',collection:'FMI ORIGINALS',
 description:'Golden light, sunflowers and rose petals frame the couple, their families and a South Indian wedding feast.',
 filename:'wedding-jaya-mangalam.mp4',rendererVersion:'tracked-film-v1',form,defaults,photoSlots:[],
 lockedMusic:JAYA_MANGALAM_MUSIC,musicLabel:'Wedding-Jaya Mangalam — original sound effects',
 example:{...defaults,
  bride:'MEERA',brideParents:'Lakshmi & Anand',groom:'ARJUN',groomParents:'Kavitha & Ravi',
  weddingTime:'09:04',venueName:'PADMA',venueName2:'MAHAL',venueCity:'Tirupati',venueState:'ANDHRA PRADESH',
  lunchTime:'12:00',weddingDate:'2027-02-14'
 }
};
// Accept custom wording as well as the standard date and clock values.
function dateLine(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 const date=new Date(value+'T12:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return value;
 return new Intl.DateTimeFormat('en-GB',{dateStyle:'full',timeZone:'UTC'}).format(date);
}
function timeLine(value){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return value;
 if(value==='12:00')return '12 NOON';
 const [h,m]=value.split(':');
 return `${Number(h)%12||12}:${m} ${Number(h)<12?'AM':'PM'}`;
}
export function jayaMangalamText(content){
 return {...content,weddingTime:timeLine(content.weddingTime),lunchTime:timeLine(content.lunchTime),weddingDate:dateLine(content.weddingDate)};
}
