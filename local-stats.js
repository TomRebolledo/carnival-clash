'use strict';
const $=id=>document.getElementById(id);
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;}
try{
 const s=LocalCarnival.get(), complete=s.phase==='finished';
 $('victory-link').href='victory.html?local=1';
 $('victory-link').hidden=!(complete&&s.players.some(p=>Number(p.seat)===Number(s.winner_seat)));
 $('back').href='board.html?local=1'+(complete?'&review=1':'');
 $('players-count').textContent=s.players.length;
 $('rounds').textContent=s.max_rounds;
 $('target').textContent=complete?'Unknown':'Pending';
 $('status').textContent=complete?'Game finished. Local results recorded.':'Game in progress. Results are provisional.';
 const updateTime=()=>{if(!complete&&Number.isFinite(s.started)){const sec=Math.max(0,Math.floor((Date.now()-s.started)/1000));$('duration').textContent=`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;}};
 updateTime();if(!complete)setInterval(updateTime,1000);
 const max=Math.max(1,...s.tickets);
 for(const p of s.players){const score=s.tickets[p.seat-1],wrap=node('div'),label=node('div'),bar=node('div'),fill=node('div');wrap.className='score';label.className='score-label';bar.className='bar';label.append(node('span',p.name+(p.seat===s.winner_seat?' 🏆':'')),node('strong',`${score} tickets`));fill.style.width=`${score/max*100}%`;bar.append(fill);wrap.append(label,bar);$('scores').append(wrap);}
 const tr=node('tr'),td=node('td','Detailed activity statistics are not recorded in local games yet.');td.colSpan=4;tr.append(td);$('activities').append(tr);
 $('ticket-changes').append(node('p','Separate earned and lost ticket totals are not recorded in local games yet.'));
 [...s.history].reverse().forEach((event,i)=>{const item=node('div');item.className='history-item';item.append(node('small',`Event ${s.history.length-i}`),node('div',event.replace(/\bplayer ([1-4])\b/gi,(m,n)=>s.players[Number(n)-1]?.name||m)));$('history').append(item);});
 if(!s.history.length)$('history').append(node('p','No gameplay events recorded yet.'));
}catch(e){$('status').textContent=e.message||'Could not load local results.';}
