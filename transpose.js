/* MusicXML transposition for this hymn corpus. Always transform a fresh source DOM. */
window.HymnTranspose=(()=>{
 const steps="CDEFGAB", natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 const names=["C♭","G♭","D♭","A♭","E♭","B♭","F","C","G","D","A","E","B","F♯","C♯"];
 const mod=(n,m)=>((n%m)+m)%m, pc=f=>mod(f*7,12), keyName=f=>names[f+7]||String(f);
 const children=(p,n)=>Array.from(p.children).filter(x=>x.localName===n), child=(p,n)=>children(p,n)[0];
 const text=(p,n,f="")=>child(p,n)?.textContent??f;
 const all=(p,n)=>Array.from(p.getElementsByTagName(n));
 const midi=p=>12*(Number(text(p,"octave"))+1)+natural[text(p,"step")]+Number(text(p,"alter",0));
 const sig=f=>Object.fromEntries(Array.from(steps,x=>[x, (f<0?"BEADGCF":"FCGDAEB").slice(0,Math.abs(f)).includes(x)?Math.sign(f):0]));
 const choices=Array.from({length:15},(_,i)=>i-7);
 function target(src,shift,explicit=null){
  if(explicit!==null&&pc(explicit)===mod(pc(src)+shift,12))return explicit;
  if(shift===0)return src;
  return choices.filter(f=>pc(f)===mod(pc(src)+shift,12)).sort((a,b)=>Math.abs(a)-Math.abs(b)|| (shift<0?a-b:b-a))[0];
 }
 function parse(xml){const d=new DOMParser().parseFromString(xml,"application/xml");if(d.querySelector("parsererror")||d.documentElement.localName!=="score-partwise")throw Error("無效的 MusicXML");return d;}
 function changePitch(p,shift,from,to){
  const desired=midi(p)+shift, delta=mod(4*(to-from),7);
  const old=Number(text(p,"octave"))*7+steps.indexOf(text(p,"step"));
  // choose the octave of the transposed diatonic letter that gives the closest exact chromatic pitch
  let i=old+delta, estimate=Math.round((desired-(12*(Math.floor(i/7)+1)+natural[steps[mod(i,7)]]))/12);
  i+=estimate*7;
  let st=steps[mod(i,7)],oct=Math.floor(i/7),alt=desired-(12*(oct+1)+natural[st]);
  // Rare inherited triple accidentals and extreme spellings: use closest enharmonic spelling
  if(Math.abs(alt)>2){
   const options=[];for(let o=oct-1;o<=oct+1;o++)for(const s of steps){const a=desired-12*(o+1)-natural[s];if(Math.abs(a)<=2)options.push({s,o,a});}
   options.sort((a,b)=>Math.abs(a.a-sig(to)[a.s])-Math.abs(b.a-sig(to)[b.s])||Math.abs(a.a)-Math.abs(b.a));
   const x=options[0];st=x.s;oct=x.o;alt=x.a;
  }
  child(p,"step").textContent=st;child(p,"octave").textContent=oct;
  let a=child(p,"alter");if(alt===0){a?.remove()}else{if(!a){a=p.ownerDocument.createElement("alter");p.insertBefore(a,child(p,"octave"));}a.textContent=alt}
  if(midi(p)!==desired)throw Error("音高移調驗證失敗");
  return {st,oct,alt};
 }
 const accidentalNames={"-2":"flat-flat","-1":"flat","0":"natural","1":"sharp","2":"double-sharp"};
 function setAcc(note,alt,old,needed){
  const existing=child(note,"accidental");if(!needed){existing?.remove();return;}
  let e=existing;if(!e){e=note.ownerDocument.createElement("accidental");const before=Array.from(note.children).find(x=>["time-modification","stem","notehead","notehead-text","staff","beam","notations","lyric","play","listen"].includes(x.localName));note.insertBefore(e,before||null);}
  e.textContent=accidentalNames[alt];if(!e.textContent)throw Error("不支援的升降記號");
 }
 function transpose(xml,shift,explicit=null){
  if(!Number.isInteger(shift)||Math.abs(shift)>6)throw Error("移調範圍為上下六個半音");
  const d=parse(xml),first=Number(all(d,"fifths")[0]?.textContent||0),initial=target(first,shift,explicit);
  if(shift===0&&initial===first)return {xml,info:{name:keyName(first),fifths:first},count:all(d,"pitch").length,systems:all(d,"print").filter(x=>x.getAttribute("new-system")==="yes").length};
  for(const p of all(d,"part")){
   let from=first,to=initial;
   for(const m of children(p,"measure")){
    let cur=0,last=0,segments=[],seg={key:to,events:[]};segments.push(seg);
    for(const e of m.children){
     if(e.localName==="attributes"){
      for(const k of children(e,"key")){
       const f=child(k,"fifths");if(!f)throw Error("非標準調號");
       from=Number(f.textContent);
       const sameDelta=from+initial-first;
       to=choices.includes(sameDelta)&&pc(sameDelta)===mod(pc(from)+shift,12)?sameDelta:target(from,shift);
       f.textContent=to;seg={key:to,events:[]};segments.push(seg);
      }
     }else if(e.localName==="backup"){cur-=Number(text(e,"duration",0))}
     else if(e.localName==="forward"){cur+=Number(text(e,"duration",0))}
     else if(e.localName==="note"){
      if(!child(e,"chord")){last=cur;cur+=Number(text(e,"duration",0))}
      const pt=child(e,"pitch");if(!pt)continue;
      const old=child(e,"accidental"),explicitAcc=!!old;
      const pitch=changePitch(pt,shift,from,to);
      seg.events.push({note:e,at:last,staff:text(e,"staff","1"),pitch,explicitAcc,tie:children(e,"tie").some(t=>t.getAttribute("type")==="stop")});
     }
    }
    for(const segment of segments){
     const state=new Map(),ks=sig(segment.key),events=segment.events.sort((a,b)=>a.at-b.at);
     for(let i=0;i<events.length;){
      let j=i+1;while(j<events.length&&events[j].at===events[i].at)j++;
      const groups=new Map();
      for(const e of events.slice(i,j)){const id=e.staff+":"+e.pitch.st+e.pitch.oct;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(e);}
      for(const [id,g] of groups){
       const prev=state.has(id)?state.get(id):ks[g[0].pitch.st],conflict=new Set(g.map(e=>e.pitch.alt)).size>1;
       let seen=new Set();
       for(const e of g){const a=e.pitch.alt;const need=e.explicitAcc||conflict||(!e.tie&&a!==prev&&!seen.has(a));setAcc(e.note,a,null,need);seen.add(a);}
       const sounded=g.filter(e=>!e.tie);if(sounded.length)state.set(id,conflict?null:sounded.at(-1).pitch.alt);
      }i=j;
     }
    }
   }
  }
  return {xml:new XMLSerializer().serializeToString(d),info:{name:keyName(initial),fifths:initial},count:all(d,"pitch").length,systems:all(d,"print").filter(x=>x.getAttribute("new-system")==="yes").length};
 }
 return {transpose,parse,midi,pc,target,keyName,choices};
})();
