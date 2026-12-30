import {ArrowUpRight} from 'lucide-react';
import {VideoCard} from './VideoCollection';
import type {VideoEntry} from './catalog';
import TemplatePrice from '../TemplatePrice';
import TemplateShare from '../TemplateShare';
import {OfferCountdown,useVideoOffer} from './BlackFridayOffer';
import {templateDetailsPath} from '../../shared/template-sharing.mjs';

export default function VideoTemplateDetails({entry}:{entry:VideoEntry}){
 const campaign=useVideoOffer(entry.id);
 const label=campaign?.offerLabel??entry.offerLabel;
 const price=campaign?.basePaise??entry.quote?.basePaise??entry.amount;
 const fromShare=new URLSearchParams(location.search).get('share')==='card-v1';
 const editorHref='/video-personalise?template='+encodeURIComponent(entry.id);
 return <>
  {!fromShare&&<a className="di-back" href="/templates?kind=video">← Invitation videos</a>}
  <section className={'di-detail di-detail-film'+(fromShare?' di-from-share':'')}>
   <div className="di-detail-media di-detail-video"><VideoCard entry={entry} showDetails={false} autoStart/></div>
   <div className="di-detail-copy">
    <p className="di-eyebrow">{entry.tier==='premium'?'Premium invitation video':'Invitation video'}</p>
    <h1>{entry.name}</h1>
    <p className="di-template-code">{entry.templateCode}</p>
    <p>{entry.microDescription}</p>
    {entry.previewOnly?<p>Preview only. Personalisation and downloads aren’t available yet.</p>:<>
    {label&&<span className="di-offer-label">{label}</span>}
    <OfferCountdown seconds={campaign?.secondsLeft}/>
    <h2><TemplatePrice amountPaise={price} originalPaise={campaign?.originalPaise??entry.originalPaise??99900}/> {price>0&&<small>+ applicable tax</small>}</h2>
    <ol className="di-product-path">
     <li>Watch this video</li>
     <li>Fill in your details</li>
     <li>Pay once, then download</li>
    </ol>
    <a className="di-button di-product-cta" href={editorHref}>Fill in your details <ArrowUpRight size={18}/></a>
    </>}
    <TemplateShare name={entry.name} detailsHref={templateDetailsPath(entry.id,'video')}/>
    <p className="di-muted">{entry.previewOnly?'Tap Play to watch the silent sample.'
     :entry.hasPhotoOptions?'Add your names and event details. You can also personalise the faces.'
     :'Personalise the wording in each scene. The couple and artwork stay as shown.'}</p>
   </div>
  </section>
 </>;
}
