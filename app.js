const $=id=>document.getElementById(id), T=HymnTranspose;
let hymns=[],current=null,shift=0,explicit=null,originalXML="",listMode="all",generation=0,renderGeneration=0,busy=false;
const pad=n=>String(n).padStart(3,"0");
function read(k,f){try{return JSON.parse(localStorage.getItem(k)||"null")??f}catch{return f}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
function favs(){return read("hymnFavs",[])}
function recents(){return read("hymnRecents",[])}
function saveRecent(n){write("hymnRecents",[n,...recents().filter(x=>x!==n)].slice(0,12))}
function updateFavButton(){$("favBtn").textContent=favs().includes(current?.number)?"★":"☆"}
function toggleFav(){if(!current)return;let f=favs();write("hymnFavs",f.includes(current.number)?f.filter(x=>x!==current.number):[...f,current.number]);updateFavButton();renderList()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function renderList(q=$("search").value){q=q.trim().toLowerCase();let list=hymns.slice();
 if(listMode==="recent"){list=recents().map(n=>hymns.find(h=>h.number===n)).filter(Boolean);$("listTitle").textContent="最近使用"}
 else if(listMode==="fav"){list=list.filter(h=>favs().includes(h.number));$("listTitle").textContent="★ 收藏"}
 else $("listTitle").textContent="全部詩歌";
 list=list.filter(h=>!q||pad(h.number).includes(q)||String(h.number).includes(q)||h.title.toLowerCase().includes(q));const f=favs();
 $("songs").innerHTML=list.length?list.map(h=>`<div class="song" role="button" tabindex="0" data-n="${h.number}"><div class="num">${pad(h.number)}</div><div class="grow"><b>${esc(h.title)}</b>${f.includes(h.number)?'<span class="badge">★</span>':""}<div class="meta">原調 ${esc(h.originalKey)}${h.provisional?" · 預覽版":""}</div></div><div>›</div></div>`).join(""):'<div class="note">目前沒有項目</div>';
 document.querySelectorAll(".song").forEach(el=>{el.onclick=()=>openSong(+el.dataset.n);el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();el.click()}}});
}
function keyOptions(){$("keySelect").innerHTML=T.choices.map(f=>`<option value="${f}">${T.keyName(f)}</option>`).join("")}
function controls(){for(const id of ["down","up","reset","keySelect","printBtn"])$(id).disabled=busy||!originalXML;$("down").disabled||=shift<=-6;$("up").disabled||=shift>=6}
async function draw(){
 const token=++renderGeneration;busy=true;controls();$("diag").textContent="正在產生樂譜…";
 try{
  if(!window.opensheetmusicdisplay)throw Error("樂譜引擎未載入");
  const r=T.transpose(originalXML,shift,explicit);
  const host=document.createElement("div");$("score").replaceChildren(host);
  const osmd=new opensheetmusicdisplay.OpenSheetMusicDisplay(host,{autoResize:false,backend:"svg",drawTitle:false,drawComposer:false,drawPartNames:false,newSystemFromXML:true,newPageFromXML:true,drawingParameters:"compacttight"});
  await osmd.load(r.xml);if(token!==renderGeneration)return;
  if(osmd.EngravingRules){let e=osmd.EngravingRules;e.NewSystemFromXML=true;e.NewPageFromXML=true;if("StretchLastSystemLine" in e)e.StretchLastSystemLine=true;if("LastSystemMaxScalingFactor" in e)e.LastSystemMaxScalingFactor=10;if("SystemMaxScalingFactor" in e)e.SystemMaxScalingFactor=10}
  osmd.render();const svg=host.querySelector("svg");if(!svg)throw Error("沒有產生樂譜");
  svg.style.width="100%";svg.style.height="auto";
  $("key").textContent=r.info.name;$("keySelect").value=String(r.info.fifths);
  $("printHeading").textContent=`${pad(current.number)}　${current.title}　｜　${r.info.name} 調`;
  $("diag").textContent=`原調 ${current.originalKey} · 目前 ${r.info.name}${current.number===506?"（各段調號同步移調）":""}`;
 }catch(e){if(token===renderGeneration){$("diag").textContent="樂譜載入失敗："+e.message;originalXML="";$("score").replaceChildren()}}
 finally{if(token===renderGeneration){busy=false;controls()}}
}
async function openSong(n){
 const m=hymns.find(x=>x.number===n);if(!m)return;
 const token=++generation;++renderGeneration;current=m;originalXML="";busy=true;
 let saved=read("shift_"+n,0);shift=Number.isInteger(saved)&&Math.abs(saved)<=6?saved:0;explicit=null;updateFavButton();
 $("songTitle").textContent=pad(n)+"　"+m.title;$("songMeta").textContent="原調 "+m.originalKey;$("key").textContent="";$("score").replaceChildren();
 $("previewWarning").classList.toggle("hidden",!m.provisional);$("previewWarning").textContent=m.provisional?"第 357 首：目前為暫用 MusicXML 預覽，原始 MSCZ 母檔的反覆段落尚未完整轉換。":"";
 $("library").classList.add("hidden");$("viewer").classList.remove("hidden");$("diag").textContent="正在載入獨立樂譜檔…";controls();
 try{const resp=await fetch(m.file,{cache:"no-store"});if(!resp.ok)throw Error("找不到 "+m.file+"（"+resp.status+"）");const xml=await resp.text();if(token!==generation)return;
  const d=T.parse(xml);const f=Number(d.querySelector("key > fifths")?.textContent||0);current={...m,fifths:f,originalKey:T.keyName(f)};$("songMeta").textContent="原調 "+current.originalKey;
  originalXML=xml;saveRecent(n);await draw();
 }catch(e){if(token===generation){busy=false;controls();$("diag").textContent="載入失敗："+e.message}}
}
function setShift(s,f=null){if(busy||!originalXML)return;shift=s;explicit=f;write("shift_"+current.number,s);draw()}
$("search").oninput=()=>renderList();$("search").onkeydown=e=>{if(e.key==="Enter"){const h=hymns.find(x=>x.number===Number(e.target.value.trim()));if(h)openSong(h.number)}};
$("back").onclick=()=>{++generation;++renderGeneration;busy=false;originalXML="";$("viewer").classList.add("hidden");$("library").classList.remove("hidden");renderList();$("search").focus()};
$("down").onclick=()=>setShift(Math.max(-6,shift-1));$("up").onclick=()=>setShift(Math.min(6,shift+1));$("reset").onclick=()=>setShift(0);
$("keySelect").onchange=e=>{const f=Number(e.target.value);let s=(T.pc(f)-T.pc(current.fifths)+12)%12;if(s>6)s-=12;setShift(s,f)};
$("favBtn").onclick=toggleFav;$("printBtn").onclick=()=>{if(!busy&&originalXML)window.print()};
for(const [id,mode] of [["showAll","all"],["showRecent","recent"],["showFav","fav"]])$(id).onclick=()=>{listMode=mode;renderList()};
keyOptions();(async()=>{try{const r=await fetch("catalog.json",{cache:"no-store"});if(!r.ok)throw Error("找不到曲庫索引");hymns=await r.json();$("status").textContent=hymns.length+" 首曲目";renderList()}catch(e){$("status").textContent="曲庫載入失敗。請透過本機或網站伺服器開啟，而非直接雙擊 HTML。"+e.message}})();
