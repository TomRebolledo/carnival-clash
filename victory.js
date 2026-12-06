'use strict';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), local=params.has('local'), code=(params.get('room')||'').trim().toUpperCase();
const query=local?'local=1':`room=${encodeURIComponent(code)}`;
$('stats').href=local?'local-stats.html':`results.html?${query}`;
$('board-link').href=`board.html?${query}&review=1`;
function element(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function standings(s){
 if(!s.ready||s.phase!=='finished')throw Error('The game is not complete yet. Return to the board to continue.');
 const players=s.players.map(p=>({...p,score:Number(s.tickets[p.seat-1]),winner:Number(p.seat)===Number(s.winner_seat)}));
 const winner=players.find(p=>p.winner);if(!winner||players.some(p=>!Number.isFinite(p.score)))throw Error('Final results are not available yet.');
 players.sort((a,b)=>Number(b.winner)-Number(a.winner)||b.score-a.score||a.seat-b.seat);
 $('winner').textContent=winner.name+' Wins!';$('winner-dot').style.backgroundColor=winner.color;$('winner-score').textContent=`${winner.score} tickets`;
 $('tie-note').hidden=!players.some(p=>!p.winner&&p.score===winner.score);
 const max=Math.max(1,...players.map(p=>p.score));let rank=1;
 players.forEach((p,i)=>{if(i===1||i>0&&p.score!==players[i-1].score)rank=i+1;const row=element('li','victory-row'+(p.winner?' champion':'')),dot=element('span','victory-dot'),name=element('div','victory-name'),bar=element('div','bar'),fill=element('div','');dot.style.backgroundColor=p.color;fill.style.width=`${100*p.score/max}%`;fill.style.background=p.color;bar.append(fill);name.append(element('strong','',p.name+(p.winner?' · Winner':'')),bar);row.append(element('span','rank',`${rank}.`),dot,name,element('strong','',String(p.score)));$('standings').append(row);});
 $('status').hidden=true;$('victory-content').hidden=false;
}
(async()=>{try{if(local){standings(LocalCarnival.get());return;}if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Missing room code.');const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);const session=await client.auth.getSession();if(session.error)throw session.error;if(!session.data.session){const auth=await client.auth.signInAnonymously();if(auth.error)throw auth.error;}const {data,error}=await client.rpc('get_carnival_board',{p_code:code});if(error)throw error;standings(data);}catch(e){$('status').textContent=e.message||'Unable to load final standings.';}})();
