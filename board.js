"use strict";
const $ = id => document.getElementById(id);
const localMode = new URLSearchParams(location.search).has("local");
const code = (new URLSearchParams(location.search).get("room") || "").trim().toUpperCase();
const configOK = typeof SUPABASE_URL === "string" && typeof SUPABASE_PUBLISHABLE_KEY === "string" && !SUPABASE_URL.includes("YOUR_PROJECT_REF") && !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE_PUBLISHABLE_KEY");
const client = configOK && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null;
const spaces = [
  ["Entrance","🎟️","#f6d69d"],["Ring Toss","⭕","#cce5ff"],["Challenge","🃏","#d9d2fa"],
  ["Duck Pond","🦆","#ccefd5"],["Mystery","🎪","#ffdfba"],["Balloon Pop","🎈","#cce5ff"],
  ["Challenge","🃏","#d9d2fa"],["Prize Booth","🏆","#ffe6a0"],["High Striker","🔨","#ccefd5"],
  ["Mystery","🎪","#ffdfba"],["Lucky Cups","🥤","#ccefd5"],["Challenge","🃏","#d9d2fa"]
];
const order = [0,1,2,3,11,null,null,4,10,null,null,5,9,8,7,6];
const cards = {
  1:["Double Ring Toss","Roll twice; both rolls must be 4 or higher. Win 4 tickets."],
  2:["Balloon Pop","Roll 4, 5, or 6 to win 2 tickets."],
  3:["High Striker Pro","Roll a 6 to win 5 tickets."],
  4:["Lucky Duck","Predict odd or even. Correct guess wins 2 tickets."],
  5:["Lucky Cups","Predict 1–3 or 4–6. Correct guess wins 2 tickets."],
  6:["Double Duck Pond","Roll twice; both rolls must be even. Win 4 tickets."],
  7:["Golden Ring Toss","Roll 5 or 6 to win 3 tickets."],
  8:["Balloon Battle","Choose an opponent. Higher roll wins 3 tickets; ties award nothing."],
  9:["Ring Toss Rivalry","Choose an opponent. Higher roll wins 3 tickets; ties award nothing."],
  10:["Carnival Showdown","Everyone rolls. Unique highest roll wins 3 tickets; tied highest awards nothing."]
};
let busy=false, refreshing=false, latest=null, animating=false;
let pendingRefresh=null, actionKey=null, latestScores=null;
function stateKey(s){return JSON.stringify([s.ready,s.status,s.phase,s.current_seat,s.my_seat,s.round_number,s.pending_kind,s.pending_card,s.tiebreak_seats,s.players.map(p=>[p.seat,p.name])]);}
const positions = [[15,15],[38.333,15],[61.667,15],[85,15],[85,38.333],[85,61.667],[85,85],[61.667,85],[38.333,85],[15,85],[15,61.667],[15,38.333]];
// Stable seat-specific offsets keep tokens apart even when sharing a tile.
function pawnPoint(space,seat){const [x,y]=positions[space];const offsets=[[-4,4],[4,4],[-4,-3],[4,-3]];const [dx,dy]=offsets[Number(seat)-1]||[0,0];return [x+dx,y+dy];}
function placePawn(el,space,seat){const [x,y]=pawnPoint(space,seat);el.style.left=x+'%';el.style.top=y+'%';}
function status(message){const el=$("status");el.textContent=message;el.hidden=!message;}
function drawBoard(){
  const board = $("board");
  board.replaceChildren();
  const artwork = document.createElement("img");
  artwork.className = "board-art";
  artwork.src = "carnival-board-digital.svg?v=7.11";
  artwork.alt = "Carnival Clash illustrated board, twelve spaces clockwise from Entrance";
  board.append(artwork);

}
async function rpc(name,args){if(localMode)return name==="get_carnival_board"?LocalCarnival.get():LocalCarnival.action(args);const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
async function signIn(){
  const {data,error}=await client.auth.getSession();if(error)throw error;
  if(!data.session){const result=await client.auth.signInAnonymously();if(result.error)throw result.error;}
}
function setButtonFace(button,label){
  const face=document.createElement("span");face.className="game-button-face";face.textContent=label;button.replaceChildren(face);
  button.addEventListener("click",()=>{
    button.classList.remove("game-pressed");void face.offsetWidth;button.classList.add("game-pressed");
    setTimeout(()=>button.classList.remove("game-pressed"),150);
  });
}
function addButton(label,fn){
  const b=document.createElement("button");setButtonFace(b,label);b.disabled=busy;
  b.addEventListener("click",()=>act(fn));$("actions").append(b);
}
function makeActions(s){
  const key=stateKey(s);
  if(actionKey===key){$("actions").querySelectorAll("button").forEach(b=>b.disabled=busy);return;}
  actionKey=key;
  $("actions").replaceChildren();
  if(!s.ready||s.status!=="playing")return;
  if(s.phase==="finished")return;
  if(s.phase==="tie"){
    if(s.tiebreak_seats.includes(s.my_seat)) addButton("Roll Tiebreak (Tied Players)",()=>rpc("carnival_game_action",{p_code:code,p_action:"tiebreak"}));
    return;
  }
  if(s.my_seat!==s.current_seat)return;
  if(s.phase==="resolved"){
    addButton("End Turn",()=>rpc("carnival_game_action",{p_code:code,p_action:"end"}));
    return;
  }
  if(s.phase!=="action")return;
  const kind=s.pending_kind,card=s.pending_card;
  if(kind==="challenge"){
    const [name,description]=cards[card]||["Unknown card","Contact the host."];
    // Challenge instructions are displayed in the shared card panel.
  }
  const resolve=(choice=null,target=null)=>rpc("carnival_game_action",{p_code:code,p_action:"resolve",p_choice:choice,p_target:target});
  if(kind==="parity"||(kind==="challenge"&&card===4)){
    addButton("Guess Odd",()=>resolve("odd"));addButton("Guess Even",()=>resolve("even"));
  }else if(kind==="challenge"&&card===5){
    addButton("Guess 1–3",()=>resolve("low"));addButton("Guess 4–6",()=>resolve("high"));
  }else if(kind==="challenge"&&(card===8||card===9)){
    s.players.filter(p=>p.seat!==s.my_seat).forEach(p=>addButton(`Challenge ${p.name}`,()=>resolve(null,p.seat)));
  }else if(kind==="challenge"&&card===10){
    addButton("Roll for Everyone",()=>resolve());
  }else{
    addButton(kind==="challenge"?"Attempt Challenge":"Roll for Tickets",()=>resolve());
  }
}
function paintPawns(s){
  const board=$("board"), keep=new Set();
  if(s.ready&&Array.isArray(s.positions))s.players.forEach(p=>{
    const space=s.positions[p.seat-1];if(!positions[space])return;
    const seat=String(p.seat);keep.add(seat);
    let pawn=board.querySelector(`.pawn[data-seat="${seat}"]`);
    if(!pawn){pawn=document.createElement("div");pawn.className="pawn board-token";pawn.dataset.seat=seat;board.append(pawn);}
    pawn.style.backgroundColor=p.color;pawn.title=p.name;pawn.textContent=seat;
    pawn.setAttribute("aria-label",`${p.name}, ${spaces[space][0]}`);
    pawn.classList.toggle("my-pawn",!localMode&&p.seat===s.my_seat);
    pawn.classList.toggle("active-pawn",p.seat===s.current_seat&&s.phase!=="finished");
    placePawn(pawn,space,p.seat);
  });
  board.querySelectorAll(".board-token").forEach(el=>{if(!keep.has(el.dataset.seat))el.remove();});
}
const reducedMotion=()=>document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const pipPositions=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function showDie(value){
  const die=$("stage7-die");paintDie(die,value);
}
function paintDie(die,value){die.replaceChildren();
  for(let i=0;i<9;i++){const pip=document.createElement("span");if(pipPositions[value].includes(i))pip.className="pip";die.append(pip);}
  die.setAttribute("aria-label",`Die: ${value}`);
}
async function revealDie(value,name){
  const panel=$("stage7-roll");$("group-dice").hidden=true;$("stage7-die").hidden=false;panel.hidden=false;$("stage7-roll-label").textContent=`${name} rolled…`;
  if(!reducedMotion())for(let i=0;i<7;i++){showDie(i%6+1);await pause(75);}
  showDie(value);$("stage7-roll-label").textContent=`${name} rolled ${value}!`;
  if(!reducedMotion())await pause(350);
}
function contestRolls(event,players){
  const found=new Map();
  for(const m of String(event||"").matchAll(/(?:Player\s+([1-4])\s+rolled\s+([1-6])\b|\bP([1-4])=([1-6])\b)/gi)){
    const seat=Number(m[1]||m[3]),value=Number(m[2]||m[4]);
    const player=players.find(p=>Number(p.seat)===seat);if(player)found.set(seat,{player,value});
  }
  return [...found.values()];
}
async function revealContest(rolls){
  const panel=$("stage7-roll"),group=$("group-dice"),label=$("stage7-roll-label");
  $("stage7-die").hidden=true;group.hidden=false;group.replaceChildren();panel.hidden=false;
  label.textContent="Players rolling…";
  const items=rolls.map(({player,value})=>{
    const item=document.createElement("div"),die=document.createElement("div"),name=document.createElement("span");
    item.className="contest-player";die.className="stage7-die";die.setAttribute("role","img");name.textContent=player.name;
    item.append(die,name);group.append(item);return {item,die,player,value};
  });
  if(!reducedMotion())for(let i=0;i<7;i++){items.forEach(({die},j)=>paintDie(die,(i+j*2)%6+1));await pause(75);}
  const high=Math.max(...rolls.map(r=>r.value)),leaders=items.filter(r=>r.value===high);
  items.forEach(({item,die,value})=>{paintDie(die,value);item.classList.toggle("contest-high",value===high);});
  label.textContent=leaders.length===1?`${leaders[0].player.name} rolled highest: ${high}!`:`Highest roll tied: ${high}.`;
  if(!reducedMotion())await pause(650);
}
// Decode the authoritative result formats used by both the SQL and local engine.
function actionDice(previous,next){
  if(!previous?.ready||!next.ready||previous.phase!=="action"||next.phase!=="resolved")return [];
  const event=String(next.last_event||"");
  const double=previous.pending_kind==="challenge"&&[1,6].includes(Number(previous.pending_card));
  const match=double?event.match(/(?:Rolled|Double Ring Toss:|Double Duck Pond:)\s*([1-6])\s+and\s+([1-6])\b/i):event.match(/(?:\brolled\s+|(?:Balloon Pop|High Striker Pro|Golden Ring Toss):\s*)([1-6])\b/i);
  return match?match.slice(1).map(Number):[];
}
async function revealActionDice(values,player){
  if(values.length===1){await revealDie(values[0],player.name);return;}
  const panel=$("stage7-roll"),group=$("group-dice"),label=$("stage7-roll-label");
  $("stage7-die").hidden=true;group.hidden=false;group.replaceChildren();panel.hidden=false;
  label.textContent=`${player.name} rolling…`;
  const dice=values.map((value,i)=>{
    const item=document.createElement("div"),die=document.createElement("div"),name=document.createElement("span");
    item.className="contest-player";die.className="stage7-die";die.setAttribute("role","img");name.textContent=`Die ${i+1}`;
    item.append(die,name);group.append(item);return die;
  });
  if(!reducedMotion())for(let i=0;i<7;i++){dice.forEach((die,j)=>paintDie(die,(i+j*2)%6+1));await pause(75);}
  dice.forEach((die,i)=>paintDie(die,values[i]));label.textContent=`${player.name} rolled ${values.join(" and ")}!`;
  if(!reducedMotion())await pause(650);
}
function cardDetails(s){
  if(s.pending_kind==="challenge"&&cards[s.pending_card])return ["Challenge",...cards[s.pending_card]];
  const match=String(s.last_event||"").match(/Mystery Tent\. (.+?): ([+-]?\d+) tickets\./);
  if(match)return ["Mystery",match[1],Number(match[2])===0?"No ticket change.":`${match[2]} tickets (minimum balance: 0).`];
  return null;
}
function showCard(details,animate=false){
  const panel=$("stage7-card");panel.hidden=!details;if(!details)return;
  const key=JSON.stringify(details);if(panel.dataset.key===key&&!animate)return;
  panel.dataset.key=key;panel.className=`stage7-card ${details[0].toLowerCase()}`;
  $("stage7-card-type").textContent=details[0]+" Card";$("stage7-card-name").textContent=details[1];$("stage7-card-description").textContent=details[2];
  if(animate&&!reducedMotion()){void panel.offsetWidth;panel.classList.add("card-reveal");}
}
function rewardChanges(previous,s){
  if(!previous?.ready||!s.ready||!Array.isArray(previous.tickets)||!Array.isArray(s.tickets))return;
  s.players.forEach(p=>{const delta=s.tickets[p.seat-1]-previous.tickets[p.seat-1];if(!delta)return;
    const row=$("players").querySelector(`[data-seat="${p.seat}"]`);if(!row)return;
    const badge=document.createElement("span");badge.className=`ticket-change ${delta>0?"gain":"loss"}`;badge.textContent=`${delta>0?"+":"−"}${Math.abs(delta)} 🎟️`;row.append(badge);
    setTimeout(()=>badge.remove(),1800);
  });
}
async function animateMovement(previous,s){
  if(!previous?.ready||!s.ready||!Array.isArray(previous.positions)||!Array.isArray(s.positions)||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const changed=s.players.filter(p=>previous.positions[p.seat-1]!==s.positions[p.seat-1]);
  if(changed.length!==1)return;
  const p=changed[0],from=previous.positions[p.seat-1],to=s.positions[p.seat-1];
  const steps=(to-from+12)%12;
  if(!positions[from]||!positions[to]||steps<1||steps>6||previous.current_seat!==p.seat||previous.phase!=="move")return;
  const board=$("board"),original=board.querySelector(`.pawn[data-seat="${p.seat}"]`);
  if(!original||!Element.prototype.animate)return;
  animating=true;actionKey=null;$("roll").disabled=true;$("actions").replaceChildren();
  $("event").textContent=`${p.name} rolled ${steps} — moving to ${spaces[to][0]}…`;
  try{
    await revealDie(steps,p.name);
    original.classList.add("token-in-motion");
    placePawn(original,from,p.seat);
    for(let i=1;i<=steps;i++){
      const [x,y]=pawnPoint((from+i)%12,p.seat),left=`${x}%`,top=`${y}%`;
      const a=original.animate([
        {left:original.style.left,top:original.style.top,transform:"translate(-50%,-50%)"},
        {left,top,transform:"translate(-50%,-85%) scale(1.15)",offset:.65},
        {left,top,transform:"translate(-50%,-50%)"}
      ],{duration:450,easing:"ease-in-out",fill:"forwards"});
      try{await a.finished;}finally{original.style.left=left;original.style.top=top;a.cancel();}
    }
    const marker=document.createElement("div");marker.className="landing-flash";marker.style.left=`${positions[to][0]}%`;marker.style.top=`${positions[to][1]}%`;board.append(marker);setTimeout(()=>marker.remove(),850);
  }finally{placePawn(original,to,p.seat);original.classList.remove("token-in-motion");animating=false;}

}
function namedEvent(event, players){
  return String(event || "").replace(/\bplayer\s+([1-4])\b/gi, (match, seat) => players.find(p => Number(p.seat) === Number(seat))?.name || match);
}
function render(s){
  latest=s;$("victory-link").hidden=!(s.ready&&s.phase==="finished"&&s.players.some(p=>Number(p.seat)===Number(s.winner_seat)));$("room-code").textContent=localMode?"Play":s.code;
  const oldScores=latestScores;
  const scoreKey=JSON.stringify([s.players,s.tickets,s.current_seat,s.phase==="finished",s.my_seat]);
  if(oldScores!==scoreKey){latestScores=scoreKey;
  $("players").replaceChildren();
  s.players.forEach(p=>{
    const li=document.createElement("li"),dot=document.createElement("span");dot.className="dot";dot.style.backgroundColor=p.color;dot.textContent=p.seat;
    li.dataset.seat=p.seat;
    const points=s.ready&&Array.isArray(s.tickets)?s.tickets[p.seat-1]:0;
    li.append(dot,document.createTextNode(`${p.name}${!localMode&&p.seat===s.my_seat?" (you)":""}: ${points} 🎟️`));
    if(s.ready&&s.phase!=="finished"&&p.seat===s.current_seat)li.classList.add("is-active");
    if(!localMode&&p.seat===s.my_seat)li.classList.add("is-me");
    $("players").append(li);
  });
  }
  paintPawns(s);
  $("round").textContent=s.ready?`Round ${Math.min(s.round_number,s.max_rounds)} of ${s.max_rounds}`:"";
  const progress=$("round-progress");
  const total=Number(s.max_rounds)||0;
  const current=s.ready&&total>0?Math.max(0,Math.min(total,Number(s.round_number)||0)):0;
  const percent=total?Math.round(100*current/total):0;
  progress.firstElementChild.style.width=percent+"%";
  progress.setAttribute("aria-valuenow",String(percent));
  progress.setAttribute("aria-valuetext",total?`Round ${current} of ${total}`:"Waiting for game");
  const active=s.players.find(p=>p.seat===s.current_seat);
  $("turn").textContent=s.ready?(s.phase==="finished"?`Winner: ${s.players.find(p=>p.seat===s.winner_seat)?.name||"Unknown"}`:s.phase==="tie"?"Tie for first! Tiebreak required.":`Current turn: ${active?.name||"Unknown"}`):"Preparing the game board…";
  $("event").textContent=s.ready?namedEvent(s.last_event,s.players).replace(/^Round\s+\d+(?:\s+of\s+\d+)?[.!:]\s*/i, ""):"";
  $("roll").disabled=busy||!s.ready||s.status!=="playing"||s.phase!=="move"||s.my_seat!==s.current_seat;
  makeActions(s);
  status(s.status!=="playing"?"Room has not started.":s.ready?"":"Preparing the game board…");
}
function refresh(){
  if(pendingRefresh)return pendingRefresh;
  if((!localMode&&(!client||!code))||busy)return Promise.resolve();
  refreshing=true;
  pendingRefresh=(async()=>{
    try{const next=await rpc("get_carnival_board",{p_code:code});
      const previous=latest;
      const moved=previous?.ready&&next.ready&&JSON.stringify(previous.positions)!==JSON.stringify(next.positions);
      if(moved){$("stage7-card").hidden=true;}
      try{await animateMovement(previous,next);}catch(e){console.warn("Animation skipped",e);}
      const rolls=contestRolls(next.last_event,next.players||[]);
      const contestChanged=previous?.ready&&next.ready&&rolls.length>1&&(previous.last_event!==next.last_event||previous.phase!==next.phase||JSON.stringify(previous.tiebreak_seats)!==JSON.stringify(next.tiebreak_seats));
      if(contestChanged){animating=true;actionKey=null;$("roll").disabled=true;$("actions").replaceChildren();try{await revealContest(rolls);}finally{animating=false;}}
      const values=contestChanged?[]:actionDice(previous,next);
      const actor=next.players.find(p=>Number(p.seat)===Number(previous?.current_seat));
      const actionChanged=values.length>0&&!!actor;
      if(actionChanged){animating=true;actionKey=null;$("roll").disabled=true;$("actions").replaceChildren();try{await revealActionDice(values,actor);}finally{animating=false;}}
      const details=cardDetails(next);
      const newCard=!!details&&!!previous&&JSON.stringify(cardDetails(previous))!==JSON.stringify(details);
      showCard(details,newCard);
      if(newCard&&!reducedMotion()){animating=true;$("roll").disabled=true;$("actions").querySelectorAll("button").forEach(b=>b.disabled=true);await pause(550);animating=false;}
      if(next.phase==="move"||(!contestChanged&&!actionChanged&&previous?.last_event!==next.last_event&& !moved))$("stage7-roll").hidden=true;
      render(next);rewardChanges(previous,next);
      if(next.ready&&next.phase==="finished"&&next.players.some(p=>Number(p.seat)===Number(next.winner_seat))&&!new URLSearchParams(location.search).has("review")){
        const query=localMode?"local=1":`room=${encodeURIComponent(code)}`;
        location.replace(`victory.html?${query}`);
      }
    }catch(e){console.error(e);status(e.message||"Unable to load board.");}
    finally{refreshing=false;pendingRefresh=null;}
  })();
  return pendingRefresh;
}
async function act(fn){
  if(busy||animating||!latest)return;
  const expected=stateKey(latest);
  busy=true;$("roll").disabled=true;
  document.querySelectorAll("#actions button").forEach(b=>b.disabled=true);
  let failure=null;
  try{
    if(pendingRefresh)await pendingRefresh;
    if(stateKey(latest)===expected)await fn();
  }catch(e){console.error(e);failure=e.message||"Action failed.";}
  finally{
    busy=false;
    await refresh();
    if(failure)status(failure);
  }
}
setButtonFace($("roll"),$("roll").textContent);
$("roll").addEventListener("click",()=>act(()=>rpc("carnival_game_action",{p_code:code,p_action:"move"})));
$("victory-link").href=localMode?"victory.html?local=1":`victory.html?room=${encodeURIComponent(code)}`;
$("results-link").href = `results.html?room=${encodeURIComponent(code)}`;
if(localMode){$("results-link").href="local-stats.html";document.querySelector(".room-head h2").innerHTML="Local <span id=room-code>Play</span>";document.querySelector(".rules-body p:last-child").textContent="Share the device and pass it to the next player after each turn.";}
drawBoard();
// Animate the layout wrapper, not the buttons or their hit targets.
const turnWrapper=$("turn-transition"), turnContent=$("turn-content");
if(typeof ResizeObserver!=="undefined"){
  let previousHeight=turnContent.getBoundingClientRect().height;
  let resizeAnimation;
  const observer=new ResizeObserver(()=>{
    const nextHeight=turnContent.getBoundingClientRect().height;
    if(Math.abs(nextHeight-previousHeight)<1)return;
    const from=turnWrapper.getBoundingClientRect().height;
    const start=resizeAnimation?from:previousHeight;
    previousHeight=nextHeight;
    if(resizeAnimation){resizeAnimation.cancel();resizeAnimation=null;}
    if(reducedMotion()||!turnWrapper.animate)return;
    const animation=turnWrapper.animate([{height:`${start}px`},{height:`${nextHeight}px`}],{duration:300,easing:"cubic-bezier(.22,.61,.36,1)"});
    resizeAnimation=animation;
    animation.onfinish=()=>{if(resizeAnimation===animation)resizeAnimation=null;};
  });
  observer.observe(turnContent);
}
(async()=>{
  if(localMode){await refresh();return;}
  if(!/^[A-Z0-9]{6}$/.test(code)){status("Missing room code. Return to the lobby.");return;}
  if(!client){status("Configure Supabase in supabase-config.js.");return;}
  try{await signIn();await refresh();setInterval(refresh,1500);}
  catch(e){console.error(e);status(e.message||"Connection failed.");}
})();
