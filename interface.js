// Shared stationary hit targets; preserve existing gameplay button implementation.
const uiSelector='.primary, #lobby .secondary, .local-link, .top-nav a, .results-nav a, .board-link, .text-button, .mode';
function prepareFace(el){
  if(el.querySelector(':scope > .ui-face'))return;
  const face=document.createElement('span');face.className='ui-face';
  while(el.firstChild)face.append(el.firstChild);
  el.append(face);
}
for(const el of document.querySelectorAll(uiSelector)){
  el.classList.add('ui-button');prepareFace(el);
  // Copy feedback replaces textContent; restore the face without changing its label.
  if(el.matches('#lobby .secondary'))new MutationObserver(()=>prepareFace(el)).observe(el,{childList:true});
  el.addEventListener('click',()=>{if(el.disabled)return;el.classList.remove('ui-pressed');void el.offsetWidth;el.classList.add('ui-pressed');setTimeout(()=>el.classList.remove('ui-pressed'),150);},true);
}
for(const details of document.querySelectorAll('details.rules')){
  const summary=details.querySelector('summary'), clip=details.querySelector('.rules-clip');
  if(!clip||!clip.animate)continue;
  let animation, desired=details.open;
  summary.addEventListener('click',e=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){if(animation)animation.cancel();animation=null;clip.style.overflow='';details.open=desired;desired=!desired;return;}
    e.preventDefault();const start=details.open?clip.getBoundingClientRect().height:0;
    if(animation)animation.cancel();desired=!desired;details.open=true;
    const end=desired?clip.scrollHeight:0;clip.style.overflow='hidden';
    details.classList.toggle('rules-expanded',desired);
    const current=clip.animate([{height:start+'px'},{height:end+'px'}],{duration:300,easing:'cubic-bezier(.22,.61,.36,1)'});animation=current;
    current.onfinish=()=>{if(animation!==current)return;details.open=desired;clip.style.overflow='';animation=null;};
  });
  details.addEventListener('toggle',()=>{if(!animation){desired=details.open;details.classList.toggle('rules-expanded',desired);}});
}
