import {loadPlate, seekPlate} from '../were-next-v1/media.js';
const video = document.querySelector('video');
const group = document.querySelector('svg g');
const svg = 'http://www.w3.org/2000/svg';
const measure = document.createElement('canvas').getContext('2d');
const dayFormat = new Intl.DateTimeFormat('en-GB', {month:'long',timeZone:'UTC'});

function displayFields(input) {
  const [year, month, day] = (input.date || '2027-01-20').split('-');
  const date = new Date(Date.UTC(Number(year), Number(month)-1, Number(day)));
  const venue = (input.venue || 'The Leela Palace').toUpperCase().split(/\s+/);
  const cut = Math.ceil(venue.length / 2);
  return {
    bride:(input.bride || 'Meera').toUpperCase(), groom:(input.groom || 'Arjun').toUpperCase(),
    day, month:dayFormat.format(date).toUpperCase(), year, time:input.time || '9:00 – 10:00 AM',
    first:venue.slice(0,cut).join(' '), last:venue.slice(cut).join(' '), city:input.city || 'MRC Nagar, Chennai',
    closing:[day,month,year].join(' · ')
  };
}

// A projected rectangle in the authored scene may have perspective. Map the
// four corners of the approved, aligned image onto that same plane on screen.
function portraitMatrix([,ax,ay,bx,by,cx,cy,dx,dy],width,height) {
  const x1=bx-dx, x2=cx-dx, x3=ax-bx-cx+dx;
  const y1=by-dy, y2=cy-dy, y3=ay-by-cy+dy;
  const det=x1*y2-x2*y1;
  const g=(x3*y2-x2*y3)/det, h=(x1*y3-x3*y1)/det;
  const sx=width/1080, sy=height/1920;
  return 'matrix3d('+[
    (bx*(1+g)-ax)*sx/width,(by*(1+g)-ay)*sy/width,0,g/width,
    (cx*(1+h)-ax)*sx/height,(cy*(1+h)-ay)*sy/height,0,h/height,
    0,0,1,0,ax*sx,ay*sy,0,1,
  ].join(',')+')';
}

async function loadPortraits(photos,signal,frames) {
  const response=await fetch('./delivery/portraits.json',{signal});
  if(!response.ok)throw Error('The scene layout is unavailable.');
  const {slots,tracks}=await response.json();
  if(tracks.length!==frames.length || Object.keys(photos).some(slot=>!Object.hasOwn(slots,slot)||!photos[slot]?.url)){
    throw Error('Check your selected scene photos.');
  }
  const stage=document.querySelector('#portraits');
  const images=new Map();
  await Promise.all(Object.entries(slots).map(async ([slot,reference])=>{
    const image=new Image();
    image.dataset.slot=slot;
    image.src=photos[slot]?.url || reference;
    await image.decode();
    images.set(slot,image);
  }));
  const cuts=frames.flatMap(({s},i)=>i&&frames[i-1].s!==s?[i]:[]);
  return index=>{
    const track=tracks[index];
    if(!track){if(stage.firstChild)stage.replaceChildren();return;}
    const image=images.get(track[0]);
    if(stage.firstChild!==image)stage.replaceChildren(image);
    image.style.transform=portraitMatrix(track,innerWidth,innerHeight);
    const distance=Math.min(...cuts.map(cut=>Math.abs(index-cut+.5)));
    const shutter=Math.max(0,1-distance/8);
    image.style.opacity=String(1-shutter*shutter);
    image.style.filter=shutter?'blur('+shutter*18+'px)':'none';
  };
}

window.fmiFilmReady = (async () => {
  const response = await fetch('./delivery/layout.json');
  if (!response.ok) throw Error('The invitation layout is unavailable.');
  const {scenes, frames} = await response.json();
  await Promise.all(['Bodoni','Baskervville','Marcellus'].map(face=>document.fonts.load('100px '+face)));
  let fields = displayFields({}), activeScene = -1, currentFrame = 0, generation = 0;
  const lifetime = new AbortController();
  let drawPortrait;
  function draw(frame) {
    currentFrame = Math.min(frames.length-1,Math.max(0,Math.floor(frame)));
    const {s,m,opacity,u} = frames[currentFrame];
    drawPortrait?.(currentFrame);
    if (activeScene !== s) {
      activeScene = s;
      const lines = scenes[s].map(({key,y,font,size,max,stretch=1,spacing=0,fill}) => {
        const value = fields[key];
        measure.font = size+'px '+font;
        const width = measure.measureText(value).width + value.length*spacing*size;
        const actual = Math.min(size, size*max / Math.max(1,width*stretch));
        const node = document.createElementNS(svg,'text');
        node.textContent = value;
        node.dataset.field = key;
        node.setAttribute('y',key==='first' && !fields.last ? -387 : y);
        node.setAttribute('font-family',font);
        node.setAttribute('font-size',actual);
        node.setAttribute('letter-spacing',actual*spacing);
        node.setAttribute('transform','scale('+stretch+' 1)');
        node.style.strokeWidth = (font==='Bodoni' ? 2.3 : 1.25)+'px';
        node.setAttribute('fill',fill || '#fff2db');
        node.setAttribute('stroke',fill || '#fff2db');
        return node;
      });
      group.replaceChildren(...lines);
    }
    group.setAttribute('transform','matrix('+m.join(' ')+')');
    group.setAttribute('opacity',opacity);
    Array.from(group.children).forEach((node,i)=>node.setAttribute('opacity',u[i]));
  }
  async function seek(frame) {
    const token = ++generation;
    await seekPlate(video, frame, {signal: lifetime.signal});
    if(token===generation){
      if(Math.abs(video.currentTime-frame/30)>1/30)throw Error('The preview could not seek to the selected scene.');
      draw(frame);
    }
  }
  function setContent(input) { fields=displayFields(input); activeScene=-1; draw(currentFrame); }
  return {
    video, setContent,
    async init(input,photos={}) {
      setContent(input);
      const personalized=Object.keys(photos).length>0;
      const {signal}=lifetime;
      const [drawLayer]=await Promise.all([
        personalized?loadPortraits(photos,signal,frames):null,
        loadPlate(video, personalized?'./delivery/personal.mp4':'./delivery/plate.mp4', {signal}),
      ]);
      drawPortrait=drawLayer;
    },
    render(frame,{live=false}={}) { if(live && !video.paused){draw(frame);return;} return seek(frame); },
    async setPlayback(play,frame) { if(!play){video.pause();return;} await seek(frame); await video.play(); },
    validate() {}, destroy() { generation++;lifetime.abort();video.pause(); }
  };
})();
