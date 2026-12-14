const socket = io();
let state = null, myId = null, lang = "ko";
const words = {
 ko:{welcome:"게임 시작",nickname:"닉네임",create:"새 방 만들기",join:"방 참가",hint:"방을 만든 뒤 표시되는 코드를 친구 3명에게 공유하세요.",room:"방 코드",copy:"복사",players:"플레이어",roll:"주사위 굴리기",buy:"땅 구매",skip:"구매 안 함",end:"턴 종료",your:"내 차례",wait:"다른 플레이어 차례",need:"플레이어가 모이면 시작하세요",money:"보유",owned:"소유",start:"출발",chance:"황금열쇠",rest:"휴식",island:"무인도"},
 ja:{welcome:"ゲーム開始",nickname:"ニックネーム",create:"部屋を作る",join:"部屋に参加",hint:"部屋を作成したら、表示されたコードを友達3人に共有してください。",room:"部屋コード",copy:"コピー",players:"プレイヤー",roll:"サイコロを振る",buy:"土地を購入",skip:"購入しない",end:"ターン終了",your:"あなたのターン",wait:"他のプレイヤーのターン",need:"プレイヤーが集まったら開始できます",money:"所持金",owned:"所有",start:"スタート",chance:"チャンス",rest:"休憩",island:"無人島"}
};
const $=id=>document.getElementById(id);
function t(k){return words[lang][k]||k}
function applyLang(){document.querySelectorAll("[data-i]").forEach(el=>el.textContent=t(el.dataset.i)); render()}
$("lang").onchange=e=>{lang=e.target.value;applyLang()};
$("create").onclick=()=>socket.emit("createRoom",{name:$("name").value});
$("join").onclick=()=>socket.emit("joinRoom",{code:$("code").value,name:$("name").value});
$("copy").onclick=()=>navigator.clipboard?.writeText(state.code);
$("roll").onclick=()=>socket.emit("roll");
$("buy").onclick=()=>socket.emit("buy");
$("skip").onclick=()=>socket.emit("skipBuy");
$("end").onclick=()=>socket.emit("endTurn");
socket.on("connect",()=>myId=socket.id);
socket.on("state",s=>{state=s;$("lobby").hidden=true;$("game").hidden=false;$("roomCode").textContent=s.code;render()});
socket.on("errorMessage",m=>alert(m));
function render(){
 if(!state)return;
 const current=state.players[state.turn], mine=current?.id===myId;
 $("status").textContent=`${state.players.length}/4`;
 $("turnText").textContent=mine?t("your"):t("wait");
 $("dice").textContent=state.lastRoll?`🎲 ${state.lastRoll}`:"🎲";
 $("message").textContent=state.message;
 $("roll").hidden=!(mine&&state.phase==="roll");
 $("buy").hidden=!(mine&&state.phase==="buy");
 $("skip").hidden=!(mine&&state.phase==="buy");
 $("end").hidden=!(mine&&state.phase==="end");
 $("roll").disabled=state.players.length<2;
 $("players").innerHTML=state.players.map((p,i)=>`<div class="player ${i===state.turn?"active":""}"><span>${["🔴","🔵","🟢","🟡"][i]} ${escapeHtml(p.name)} ${p.id===myId?"(나)":""}</span><b>${p.money.toLocaleString()}</b></div>`).join("");
 const tokens={};state.players.forEach((p,i)=>(tokens[p.pos]??=[]).push(["🔴","🔵","🟢","🟡"][i]));
 $("board").innerHTML=state.spaces.map((sp,i)=>{
  const owner=state.properties[i], own=state.players.find(p=>p.id===owner);
  const title=sp.kind? t(sp.kind):sp.name;
  return `<div class="tile ${owner?"owned":""}"><div class="bar" style="background:${sp.color||"#9aa8b2"}"></div><b>${title}</b><small>${sp.price?`구매 ${sp.price} · 통행료 ${sp.rent}`:""}</small><small>${own?`${t("owned")}: ${escapeHtml(own.name)}`:""}</small><div class="tokens">${(tokens[i]||[]).join("")}</div></div>`;
 }).join("");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
applyLang();
