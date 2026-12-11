import './kind-switch.css';

export default function KindSwitch({current}:{current:'video'|'website'}){
 return <nav className="di-kind-switch" aria-label="Invitation type">
  <a href="/" aria-current={current==='video'?'page':undefined}>Videos</a>
  <a href="/templates?kind=website" aria-current={current==='website'?'page':undefined}>Websites</a>
 </nav>;
}
