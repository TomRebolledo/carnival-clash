'use strict';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), local=params.has('local'), code=(params.get('room')||'').trim().toUpperCase();
const query=local?'local=1':`room=${encodeURIComponent(code)}`;
$('stats').href=local?'local-stats.html':`results.html?${query}`;
$('board-link').href=`board.html?${query}&review=1`;
function element(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function celebrateOnce(s){
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return false;
 const key='carnival-celebrated:'+JSON.stringify([local?'local':code,s.started||s.room_id||s.id||'',s.winner_seat,s.tickets,s.last_event]);
 try{if(sessionStorage.getItem(key))return false;sessionStorage.setItem(key,'1');}catch(e){/* Storage may be unavailable. */}
 return true;
}
function countUp(el,value,suffix,delay=0){
 el.textContent='0'+suffix;
 const start=performance.now()+delay;
 function tick(now){const t=Math.max(0,Math.min(1,(now-start)/1000));el.textContent=Math.round(value*(1-Math.pow(1-t,3)))+suffix;if(t<1)requestAnimationFrame(tick);}
 requestAnimationFrame(tick);
}
function confetti(){
 const layer=element('div','victory-confetti');layer.setAttribute('aria-hidden','true');document.body.append(layer);
 const colors=['#e6b84e','#ce3043','#794b91','#29965b','#398bd2'];
 for(let i=0;i<42;i++){const bit=element('i','');bit.style.setProperty('--x',`${Math.random()*100}%`);bit.style.setProperty('--drift',`${Math.random()*180-90}px`);bit.style.setProperty('--delay',`${Math.random()*.65}s`);bit.style.setProperty('--duration',`${1.6+Math.random()*.8}s`);bit.style.background=colors[i%colors.length];layer.append(bit);}
 setTimeout(()=>layer.remove(),3300);
}
function standings(s){
 if(!s.ready||s.phase!=='finished')throw Error('The game is not complete yet. Return to the board to continue.');
 const players=s.players.map(p=>({...p,score:Number(s.tickets[p.seat-1]),winner:Number(p.seat)===Number(s.winner_seat)}));
 const winner=players.find(p=>p.winner);if(!winner||players.some(p=>!Number.isFinite(p.score)))throw Error('Final results are not available yet.');
 players.sort((a,b)=>Number(b.winner)-Number(a.winner)||b.score-a.score||a.seat-b.seat);
 $('winner').textContent=winner.name+' Wins!';$('winner-dot').style.backgroundColor=winner.color;$('winner-score').textContent=`${winner.score} tickets`;
 $('tie-note').hidden=!players.some(p=>!p.winner&&p.score===winner.score);
 const animate=celebrateOnce(s);if(animate){$('victory-content').classList.add('celebrating');countUp($('winner-score'),winner.score,' tickets',250);}
 const max=Math.max(1,...players.map(p=>p.score));let rank=1;
 players.forEach((p,i)=>{if(i===1||i>0&&p.score!==players[i-1].score)rank=i+1;const row=element('li','victory-row'+(p.winner?' champion':'')),dot=element('span','victory-dot'),name=element('div','victory-name'),bar=element('div','bar'),fill=element('div','');dot.style.backgroundColor=p.color;fill.style.width=`${100*p.score/max}%`;fill.style.background=p.color;bar.append(fill);name.append(element('strong','',p.name+(p.winner?' · Winner':'')),bar);const score=element('strong','',String(p.score));row.append(element('span','rank',`${rank}.`),dot,name,score);if(animate){row.style.setProperty('--delay',`${350+i*120}ms`);countUp(score,p.score,'',350+i*120);}$('standings').append(row);});
 $('status').hidden=true;$('victory-content').hidden=false;if(animate)confetti();
}
(async()=>{try{if(local){standings(LocalCarnival.get());setupRematch(null,true);return;}if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Missing room code.');const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);const session=await client.auth.getSession();if(session.error)throw session.error;if(!session.data.session){const auth=await client.auth.signInAnonymously();if(auth.error)throw auth.error;}const {data,error}=await client.rpc('get_carnival_board',{p_code:code});if(error)throw error;standings(data);setupRematch(client,data.is_host);}catch(e){$('status').textContent=e.message||'Unable to load final standings.';}})();

function setupRematch(client,host){
 const button=$('rematch'),status=$('rematch-status');let busy=false,leaving=false,timer;
 const go=next=>{leaving=true;clearInterval(timer);location.assign(next);};
 const label=t=>{const face=button.querySelector('.ui-face');(face||button).textContent=t;};
 button.hidden=!host;
 if(!host)status.textContent='Waiting for the host to start a rematch…';
 async function request(start){const {data,error}=await client.rpc('carnival_rematch',{p_code:code,p_start:start});if(error)throw error;return data;}
 async function check(){if(busy||leaving)return;busy=true;try{const next=await request(false);if(next){button.hidden=false;label('Join Rematch');status.textContent='A rematch is ready.';if(!host)go('board.html?room='+encodeURIComponent(next));}}catch(e){status.textContent='Rematch unavailable: '+(e.message||'Try again.');}finally{busy=false;}}
 button.addEventListener('click',async()=>{if(busy||leaving)return;busy=true;button.disabled=true;try{if(local){LocalCarnival.rematch();go('board.html?local=1');return;}const next=await request(host);if(next)go('board.html?room='+encodeURIComponent(next));else throw Error('Rematch not ready.');}catch(e){status.textContent=e.message||'Unable to start rematch.';}finally{busy=false;if(!leaving)button.disabled=false;}});
 if(client){check();timer=setInterval(check,2500);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});}
}
