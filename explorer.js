"use strict";
// Each factor is a tensor kind t, a derivative count d and an ordered string w of paired labels.
const revision="3d84fbcb7ec91b73a27cbc2bae389d7f3540ca80";
const originPath="https://raw.githubusercontent.com/victorivo4/alpha3-bosonic-action/"+revision+"/action/";
const glyphs="αβγδμνκλξηθπστωζψχυιϱϕεοϑ";
const names={h:"h",R:"R",C:"C",G:"G",Gb:"Ḡ",P:"P",Pb:"P̄",F5:"F₅",F4:"F₄",F2:"F₂",H:"H₃",E:"ε"};
const superDigits=n=>[...String(n)].map(x=>"⁰¹²³⁴⁵⁶⁷⁸⁹⁻"["0123456789-".indexOf(x)]).join("");
const asText=x=>names[x]||x;
function kind(t){return t==="C"||t==="R"?"h":t}
function letters(key){
 const s=key.split(":")[1];
 if(key.startsWith("IIB"))return s.match(/F5|Pb|Gb|P|G|h/g);
 return s.split("_").flatMap(w=>{const [t,n]=w.split("x");return Array(Number(n||1)).fill(t)});
}
function sectorName(k){
 const f=letters(k);
 return [...new Set(f)].map(t=>{const n=f.filter(a=>a===t).length;return names[t]+(n>1?superDigits(n):"")}).join(" ");
}
const isR=f=>kind(f.t)==="h";
const slot=(i,j)=>i*32+j, fi=s=>Math.floor(s/32), sj=s=>s%32;
function rowData(key,source,k,coeff,factors,eps,path){
 const order=letters(key).map(kind);
 factors.sort((a,b)=>order.indexOf(kind(a[0]))-order.indexOf(kind(b[0])));
 const text=new Map(), word=ids=>ids.map(i=>{
   if(!text.has(i))text.set(i,glyphs[text.size]);
   return text.get(i)
 }).join("");
 const fs=factors.map(([t,ds,ls])=>({t,d:ds.length-Number(t==="P"&&!key.startsWith("IIB")),w:word(ds.concat(ls))}));
 if(eps)fs.push({t:"E",d:0,w:word(eps)});
 return {source,k,coeff,fs,path}
}
const parseList=s=>s?s.split(",").map(Number):[];
function readTable(key,path,n,raw){
 let out;
 if(key.startsWith("IIB:")){
   out=raw.trim().split(/\r?\n/).slice(2).map(line=>{
     const [name,num,re,im,mon,eps]=line.split("\t");
     if(re!=="0"&&im!=="0")throw Error("Mixed real and imaginary coefficients");
     const fs=mon.split(" ").map(v=>{const [,t,ds,ls]=/^(\w+)\[([0-9,]*)\]\(([0-9,]*)\)$/.exec(v);return [t,parseList(ds),parseList(ls)]});
     return rowData(key,name,+num,im==="0"?re:im+"i",fs,eps==="-"?null:parseList(eps),path)
   });
 }else{
   // Quote rational components before JSON parsing to retain arbitrary-size integers.
   const obj=JSON.parse(raw.replace(/"c"\s*:\s*\[\s*(-?\d+)\s*,\s*(\d+)\s*\]/g,'"c":["$1","$2"]'));
   out=obj.terms.map(t=>{
     const [a,b]=t.c;
     if(typeof a!=="string")throw Error("Coefficient precision");
     return rowData(key,key.split(":")[0],t.col,b==="1"?a:a+"/"+b,t.m,t.eps,path)
   });
 }
 if(out.length!==n)throw Error("Incomplete action table");
 return out
}
const octic="IIB:"+"F5".repeat(8);
function macroRows(){
 return intrinsic.map(([c,words,parts],i)=>({...rowData(octic,"W(C,T) · collected",i+1,c,words.map(w=>["F5",[],[...w]]),null,"iib/F5x8_WCT_macros_degree4.json"),parts}));
}
async function uncompress(buf){
 let stream=new Blob([buf]).stream();
 if(buf[0]===31&&buf[1]===139)stream=stream.pipeThrough(new DecompressionStream("gzip"));
 return new Response(stream).text();
}
async function loadFile(key,[path,n],signal){
 if(typeof seeds!=="undefined"&&seeds[path])return readTable(key,path,n,await uncompress(Uint8Array.from(atob(seeds[path]),x=>x.charCodeAt(0))));
 for(const url of [originPath+path,"https://cdn.jsdelivr.net/gh/victorivo4/alpha3-bosonic-action@"+revision+"/action/"+path]){
   try{
     const req=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer"});
     if(!req.ok)throw Error("HTTP "+req.status);
     return readTable(key,path,n,await uncompress(new Uint8Array(await req.arrayBuffer())));
   }catch(e){if(signal.aborted)throw e}
 }
 throw Error("Could not load "+path.split("/").pop());
}
function connect(r){
 if(r.mate)return r;
 const ends=new Map(),mate=[];
 r.fs.forEach((f,i)=>[...f.w].forEach((x,j)=>{
   if(!ends.has(x))ends.set(x,[]);
   ends.get(x).push(slot(i,j))
 }));
 for(const [x,[a,b]] of ends){mate[a]=b;mate[b]=a}
 return Object.assign(r,{ends,mate});
}
function shared(r,a,b){
 const w=r.fs[a]?.w,v=r.fs[b]?.w;
 if(!w||!v||a===b)return 0;
 let n=0;
 for(const x of w)if(v.includes(x))n++;
 return n
}
function rePair(r,a,b){
 const other=connect(r).mate[a];
 if(other===b||a===b)return r;
 const fs=r.fs.map(f=>({...f,w:[...f.w]}));
 const first=fs[fi(other)].w,second=fs[fi(b)].w;
 [first[sj(other)],second[sj(b)]]=[second[sj(b)],first[sj(other)]];
 return connect({fs:fs.map(f=>({...f,w:f.w.join("")})),source:r.source,k:r.k,path:r.path,id:r.id})
}
function withCount(r,a,b,n){
 let cur=connect(r);
 const slots=i=>Array.from(cur.fs[i].w,(_,j)=>slot(i,j));
 for(let step=0;step<20&&shared(cur,a,b)!==n;step++){
  const gap=n-shared(cur,a,b);
  const edges=[...cur.ends.values()];
  if(gap>0){
   let best=-1,s,t;
   for(const u of slots(a))for(const v of slots(b)){
     const x=fi(cur.mate[u]),y=fi(cur.mate[v]);
     if(x===b||y===a)continue;
     const score=(x!==y?20:0)+Number(x!==a)+Number(y!==b)+shared(cur,a,x)+shared(cur,b,y);
     if(score>best){best=score;s=u;t=v}
   }
   cur=rePair(cur,s,t)
  }else{
   const s=slots(a).find(u=>fi(cur.mate[u])===b);
   const external=edges.filter(pair=>pair.every(x=>fi(x)!==a&&fi(x)!==b));
   const other=(external.find(([x,y])=>fi(x)===fi(y))||external[0])?.[0];
   if(other!==undefined)cur=rePair(cur,s,other);
   else{
     const x=slots(a).find(u=>![a,b].includes(fi(cur.mate[u])));
     const y=slots(b).find(u=>![a,b].includes(fi(cur.mate[u])));
     cur=x!==undefined?rePair(cur,s,x):rePair(cur,cur.mate[s],y);
   }
  }
 }
 return cur
}
function addExact(list){
 let a=0n,b=1n,im=false;
 for(const [r,sgn] of list){
   const [m,n="1"]=r.coeff.replace("i","").split("/");
   im=im||r.coeff.endsWith("i");
   const d=BigInt(n);
   if(d===b)a+=BigInt(sgn)*BigInt(m);
   else {a=a*d+BigInt(sgn)*BigInt(m)*b;b*=d}
   let u=a<0n?-a:a,v=b;
   while(v)[u,v]=[v,u%v];
   a/=u;b/=u;
 }
 return String(a)+(b===1n?"":"/"+b)+(a&&im?"i":"")
}
// Coarse tensor graph for matching, with derivative positions distinguished from ordinary slots.
function fingerprint(r){
 if(r.fp)return r.fp;
 const fs=r.fs,who=[],owner=new Map();
 fs.forEach((f,i)=>[...f.w].forEach(x=>{
  if(owner.has(x)){
   const k=owner.get(x);who[i]??=[];who[k]??=[];
   who[i].push(k);who[k].push(i);
  }else owner.set(x,i)
 }));
 const labels=fs.map(f=>f.t+f.d);
 const vs=fs.map((f,i)=>labels[i]+":"+who[i].map(j=>labels[j]).sort().join(""));
 return r.fp=vs.sort().join("|")
}
const rSym=[[0,1,2,3,1],[1,0,2,3,-1],[0,1,3,2,-1],[1,0,3,2,1],[2,3,0,1,1],[3,2,0,1,-1],[2,3,1,0,-1],[3,2,1,0,1]];
function graph(r){
 connect(r);
 const labels=r.fs.map(f=>f.t+f.d),M=r.fs.map(()=>r.fs.map(()=>0));
 for(const [s,t] of r.ends.values()){M[fi(s)][fi(t)]++;M[fi(t)][fi(s)]++}
 const colors=r.fs.map((f,i)=>labels[i]+"|"+M[i].map((n,j)=>n?labels[j]+":"+n:"").sort().join(",")+"|"+M[i][i]);
 return {M,colors}
}
// Find a tensor bijection first. Ordered derivatives stay fixed. Try the eight signed
// curvature permutations, then orient the alternating forms by their induced slot permutations.
function compare(a,b,ga){
 const gb=graph(b),N=a.fs.length;
 const choices=ga.colors.map(c=>gb.colors.flatMap((v,i)=>v===c?[i]:[]));
 if(choices.some(c=>!c.length))return 0;
 const p=Array(N).fill(-1),used=new Set(),order=[];
 while(order.length<N){
   const score=i=>choices[i].length-10*order.reduce((s,j)=>s+ga.M[i][j],0);
   order.push(p.map((_,i)=>i).filter(i=>!order.includes(i)).sort((i,j)=>score(i)-score(j))[0])
 }
 const fixed=order.filter(i=>a.fs[i].d||isR(a.fs[i]));
 function orient(idx,labels,reverse,sg){
   if(idx<fixed.length){
     const i=fixed[idx],f=a.fs[i],g=b.fs[p[i]];
     for(const sym of isR(f)?rSym:[[0,1,2,3,1]]){
       const map=new Map(labels),back=new Map(reverse);
       let ok=true;
       for(let j=0;j<f.d+(isR(f)?4:0);j++){
          const l=j<f.d?j:f.d+sym[j-f.d];
          const x=f.w[j],y=g.w[l];
          if(p[fi(a.mate[slot(i,j)])]!==fi(b.mate[slot(p[i],l)])||(map.has(x)&&map.get(x)!==y)||(back.has(y)&&back.get(y)!==x)){ok=false;break}
          map.set(x,y);back.set(y,x)
       }
       if(ok){const v=orient(idx+1,map,back,sg*sym[4]);if(v)return v}
     }
     return 0;
   }
   for(const [x,[s,t]] of a.ends){
     if(labels.has(x))continue;
     const i=p[fi(s)],j=p[fi(t)];
     let y;
     for(const z of b.fs[i].w)if(!reverse.has(z)&&b.fs[j].w.includes(z)){y=z;break}
     if(y===undefined)return 0;
     labels.set(x,y);reverse.set(y,x)
   }
   for(let i=0;i<N;i++){
     const f=a.fs[i],g=b.fs[p[i]];
     if(isR(f))continue;
     const indices=[...f.w.slice(f.d)].map(x=>g.w.indexOf(labels.get(x),g.d));
     if(indices.includes(-1))return 0;
     for(let j=0;j<indices.length;j++)for(let l=0;l<j;l++)if(indices[l]>indices[j])sg*=-1;
   }
   return sg
 }
 function visit(k){
   if(k===N)return orient(0,new Map(),new Map(),1);
   const i=order[k];
   for(const j of choices[i]){
     if(used.has(j)||order.slice(0,k).some(u=>ga.M[i][u]!==gb.M[j][p[u]]))continue;
     p[i]=j;used.add(j);
     const s=visit(k+1); if(s)return s;
     p[i]=-1;used.delete(j);
   }
   return 0
 }
 return visit(0)
}
function match(r,rows){
 const zero=note=>({coeff:"0",title:"Vanishing contraction",note});
 connect(r);
 for(const [s,t] of r.ends.values()){
  const f=r.fs[fi(s)],g=r.fs[fi(t)];
  if(fi(s)!==fi(t)){
    if(f.t==="F5"&&g.t==="F5"&&!f.d&&!g.d&&shared(r,fi(s),fi(t))===5)return zero("Full contraction of two self-dual five-forms vanishes.");
    continue
  }
  if(sj(s)<f.d||sj(t)<f.d)continue;
  if(!isR(f)||Math.floor((sj(s)-f.d)/2)===Math.floor((sj(t)-f.d)/2))return zero("A metric trace within antisymmetric slots vanishes.");
  if(f.t==="C")return zero("The Weyl tensor is trace-free.")
 }
 const key=fingerprint(r),ga=graph(r),hits=[];
 for(const v of rows){
  if(fingerprint(v)!==key)continue;
  const sign=compare(r,v,ga);if(sign)hits.push([v,sign])
 }
 if(!hits.length)return {coeff:"?",title:"No matching row",note:"No permutation match. Further tensor identities may be needed."};
 return {coeff:addExact(hits),title:hits.length+" equivalent "+(hits.length===1?"row":"rows"),note:"Signed sum · source rows "+hits.slice(0,7).map(([v])=>v.id+1).join(", ")+(hits.length>7?" …":"")+" · Permutation symmetries only"}
}


// Decode large tables off the main thread. Send batches so the UI can still handle input.
if(typeof document==="undefined"){
 self.onmessage=async({data:{key,files}})=>{
  try{
   const controller=new AbortController();
   const tables=await Promise.all(files.map(file=>loadFile(key,file,controller.signal)));
   for(const table of tables){
    for(let i=0;i<table.length;i+=256)self.postMessage({batch:table.slice(i,i+256)})
   }
   self.postMessage({done:true})
  }catch(e){self.postMessage({error:e.message})}
 }
}else{
const scriptUrl=document.currentScript.src;
async function loadSectorData(key,signal){
 const files=catalog[key][1];
 const direct=async()=>(await Promise.all(files.map(file=>loadFile(key,file,signal)))).flat();
 if(!window.Worker||files.reduce((n,v)=>n+v[1],0)<500||files.every(([p])=>seeds[p]))return direct();
 let worker;
 try{worker=new Worker(scriptUrl)}catch{return direct()}
 const chunks=[];
 const stop=()=>worker.terminate();
 try{
  return await new Promise((resolve,reject)=>{
   signal.addEventListener("abort",()=>reject(signal.reason),{once:true});
   worker.onerror=()=>{stop();resolve(direct())};
   worker.onmessage=({data})=>{
    if(data.error)reject(Error(data.error));
    else if(data.done)resolve(chunks);
    else chunks.push(...data.batch)
   };
   worker.postMessage({key,files})
  })
 }finally{stop()}
}

const root=document.getElementById("tensor-reel");
const el=q=>root.querySelector(q), all=q=>[...root.querySelectorAll(q)];
const wheel=el(".wheel"),net=el(".net"),fields=el("#tr-sector"),basis=el("#tr-basis"),slider=el(".sweep"),left=el("#left"),right=el("#right"),common=el("#tr-shared");
const fmt=n=>n.toLocaleString("en-US");
let rows=[],results=[],idx=0,key="",family="IIB",size=5,unit=62,first=3,second=4,count=-1,pins=[],pending=null,draft=null,undo=[],network=false,revisionId=0,controller,weight="",layoutWidth=0;
const current=()=>draft||results[idx];
const starters={IIB:["hhhh","hhhF5F5","hhF5F5F5F5","hF5F5F5F5F5F5","F5F5F5F5F5F5F5F5"],A:["Rx4","Rx3_F4x2","Rx2_F4x4","R_F4x6","F4x8"]};
const menus=new Map();
const cached=new Map(),positions=new Map(),lastUsed=new Map();
const press=(b,on)=>b.setAttribute("aria-pressed",String(on));
const tensorTitle=(r,i)=>names[r.fs[i].t]+" · "+(i+1);
const label=(r,s)=>tensorTitle(r,fi(s))+", slot "+(sj(s)+1);
const subs="₀₁₂₃₄₅₆₇₈₉";
const clamp=(a,b,c)=>Math.max(b,Math.min(a,c));
function openDefault(f,n,preferred){
 const sector=preferred||lastUsed.get(f+n)||starters[f==="IIB"?"IIB":"A"][n-4];
 const candidate=f+":"+sector;
 openSector(Object.hasOwn(catalog,candidate)&&catalog[candidate][0]===n?candidate:f+":"+starters[f==="IIB"?"IIB":"A"][n-4])
}
async function openSector(k,index){
 if(!Object.hasOwn(catalog,k))return;
 clearTimeout(snapTimer);
 if(rows.length&&results.length)positions.set(key,results[idx].id);
 const request=++revisionId;controller?.abort();controller=new AbortController();
 key=k;family=k.split(":")[0];size=catalog[k][0];
 lastUsed.set(family+size,k.split(":")[1]);
 const iib=family==="IIB";
 if(!iib)basis.value=family;
 el(".basis").hidden=iib;el(".edition").hidden=!iib;
 for(const b of all("[data-theory]"))press(b,b.dataset.theory===(iib?"IIB":"IIA"));
 for(const b of all("[data-n]"))press(b,+b.dataset.n===size);
 for(const v of all("[data-terms]"))v.hidden=v.dataset.terms!==(iib?"IIB":"IIA");
 const menuID=family+":"+size;
 if(fields.dataset.menu!==menuID){
   let items=menus.get(menuID);
   if(!items){
    items=Object.keys(catalog).filter(v=>v.startsWith(family+":")&&catalog[v][0]===size)
     .map(id=>({id,name:sectorName(id),n:letters(id).filter(c=>c==="h"||c==="R").length}))
     .sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name));
    menus.set(menuID,items)
   }
   fields.replaceChildren(...items.map(v=>new Option(v.name,v.id)));
   fields.dataset.menu=menuID
 }
 fields.value=k;
 const amount=catalog[k][1].reduce((acc,f)=>acc+f[1],k===octic?intrinsic.length:0);
 el("#rowcount").textContent=fmt(amount)+(amount===1?" row":" rows");
 const notice=el(".notice");
 notice.hidden=false;notice.textContent="Loading "+sectorName(k)+"…";el(".loaded").hidden=true;el(".share").disabled=true;
 rows=[];results=[];draft=null;pending=null;pins=[];undo=[];count=-1;idx=0;
 const url="https://github.com/victorivo4/alpha3-bosonic-action/blob/"+revision+"/action/";
 const repo=el(".repo");repo.href=url+catalog[k][1][0][0];repo.textContent=catalog[k][1][0][0].split("/").pop()+" ↗";
 try{
  let data=cached.get(k);
  if(!data){
    data=await loadSectorData(k,controller.signal);
    if(request!==revisionId)return;
    if(k===octic)data.push(...macroRows());
    data.forEach((r,i)=>r.id=i);
    cached.set(k,data);if(cached.size>3)cached.delete(cached.keys().next().value)
  }
  rows=data;
  const list=letters(k),power=iib?0:list.filter(t=>t==="F2").length-list.filter(t=>t==="H").length;
  weight=power===0?"":"ρ"+(power===1?"":superDigits(power));
  const mid=Math.floor(rows.length/2),named={"IIB:hhhF5F5":5,"C10:Rx3_F4x2":17,[octic]:2};
  const start=clamp(index??positions.get(k)??named[k]??rows.find(r=>r.id>=mid&&r.coeff!=="0")?.id??mid,0,rows.length-1);
  first=size-2;second=size-1;
  el(".loaded").hidden=false;notice.hidden=true;el(".share").disabled=false;
  layoutWidth=root.clientWidth;
  setPairs();rebuild(start)
 }catch(e){
   if(request!==revisionId)return;
   notice.hidden=false;notice.textContent="This sector couldn’t load. Check your connection or choose another sector. ";
   const b=document.createElement("button");b.textContent="Retry";b.onclick=()=>openSector(k,index);notice.append(b);
   console.error(e)
 }
}
function setPairs(){
 const make=()=>letters(key).map((t,i)=>new Option(names[t]+" · "+(i+1),i));
 left.replaceChildren(...make());right.replaceChildren(...make());
 left.value=first;right.value=second;
 const counts=new Set(rows.map(r=>shared(r,first,second)));
 const max=Math.max(...rows.map(r=>Math.min(r.fs[first].w.length,r.fs[second].w.length)));
 common.replaceChildren(new Option("Any count","-1"));
 for(let v=0;v<=max;v++)common.add(new Option(v+" shared"+(counts.has(v)?"":" · custom"),v));
 common.value=draft?shared(draft,first,second):count;
}
function changePair(a,b){
 if(a===b)return;
 const id=current().id;
 first=a;second=b;count=-1;setPairs();rebuild(id)
}
left.onchange=()=>changePair(+left.value,+left.value===second?first:second);
right.onchange=()=>changePair(+right.value===first?second:first,+right.value);
common.onchange=()=>{
 const v=+common.value,r=current();
 if(v!==-1&&(draft||!rows.some(q=>shared(q,first,second)===v))){
   if(v>Math.min(r.fs[first].w.length,r.fs[second].w.length)){
    common.value=draft?shared(r,first,second):count;
    el(".hint").textContent="Choose a term with more derivative slots for this count.";return
   }
   enter(withCount(r,first,second,v));return
 }
 draft=null;undo=[];count=v;pins=[];rebuild(r.id)
};
for(const b of all("[data-theory]"))b.onclick=()=>{const f=b.dataset.theory==="IIB"?"IIB":basis.value;if(f!==family)openDefault(f,size)};
for(const b of all("[data-n]"))b.onclick=()=>{if(+b.dataset.n!==size)openDefault(family,+b.dataset.n)};
basis.onchange=()=>openDefault(basis.value,size,key.split(":")[1]);
fields.onchange=()=>openSector(fields.value);
el(".norm-btn").onclick=()=>{
 const norm=el("#normalization");norm.focus({preventScroll:true});norm.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})
};
function pickView(isGraph){
 network=isGraph;pending=null;press(el(".graph"),network);press(el(".wires"),!network);draw()
}
el(".graph").onclick=()=>pickView(true);
el(".wires").onclick=()=>pickView(false);
async function copy(value,b){
 const label=b.textContent;if(label==="Copied")return;
 try{await navigator.clipboard.writeText(value);b.textContent="Copied";setTimeout(()=>b.textContent=label,1200)}
 catch{window.prompt("Copy this value",value)}
}
el(".copy").onclick=()=>copy(current().coeff,el(".copy"));
el(".share").onclick=()=>copy(location.href.split("#")[0]+"#"+key+"/"+(current().id+1),el(".share"));
function indexColor(i){return ["var(--one)","var(--two)","var(--indigo)","var(--berry)","var(--fern)","var(--gold)","var(--sea)","var(--rose)","var(--eps)"][i%9]}
function wireColor(r,x){
 const [s,t]=r.ends.get(x),a=fi(s),b=fi(t);
 if(r.fs[b].t==="E")return "var(--eps)";
 if(a===b)return "var(--line)";
 if(size===5&&r.fs.slice(0,3).every(isR))return b<3||a>=3?"var(--line)":indexColor(b-3);
 return indexColor((a*3+b*5)%8)
}
const sym=t=>t.endsWith("b")?'<span class="over">'+t[0]+'</span>':t[0];
let digitLimit=10;
function partsOf(value){
 const [num,den]=value.replace(/^-|i$/g,"").split("/");
 return {num,den,im:value.endsWith("i"),minus:value.startsWith("-")}
}
function abbreviated(value){
 const {num,den}=partsOf(value);
 return Math.max(num.length,den?.length||0)>digitLimit
}
function compactDigits(s){
 if(s.length<=digitLimit)return s;
 const tail=Math.max(2,Math.floor(digitLimit/3));
 return s.slice(0,digitLimit-tail-2)+"…"+s.slice(-tail)
}
const popup=el(".exact-dialog");
function showExact(){
 const r=current();if(!r||r.coeff==="?")return;
 const {num,den,im,minus}=partsOf(r.coeff);
 const length=Math.max(num.length,den?.length||0);
 const box=el(".fraction-view");
 box.classList.toggle("huge",length>56);
 box.classList.toggle("medium",length>19&&length<=56);
 el(".numerator").textContent=num;
 el(".denominator").hidden=!den;
 el(".denominator").textContent=den||"";
 el(".fraction-sign").textContent=minus?"−":"";
 el(".imaginary").hidden=!im;
 el(".digit-count").textContent=length<=19?"":fmt(num.length)+" digits"+(den?" / "+fmt(den.length)+" digits":"");
 el(".copy").textContent="Copy coefficient";
 wheel.scrollTo({top:idx*unit,behavior:"instant"});clearTimeout(snapTimer);
 popup.showModal();
 box.scrollTop=0
}
el(".expand").onclick=showExact;
el(".dismiss").onclick=()=>popup.close();
popup.onclick=e=>{if(e.target===popup)popup.close()};
function equation(r,n){
 connect(r);
 const {num,den,im,minus}=partsOf(r.coeff);
 const sign=minus?"−":num==="0"||num==="?"?"":"+";
 const amt=sign+(den?'<span class="ratio"><span>'+compactDigits(num)+'</span><span>'+compactDigits(den)+'</span></span>':compactDigits(num))+(im?"<i>i</i>":"");
 const width=layoutWidth,small=width<535;
 const maxDigits=Math.min(digitLimit,Math.max(num.length,den?.length||0));
 const wide=maxDigits>6;
 const gap=Math.min(width*.028,26);
 const col=wide?Math.min(225,width*.245):Math.min(130,Math.max(width*.14,small?65:78));
 const coefSize=Math.min(small?24:39,col/(.68+(im?.35:0)+(den?.31:.53)*maxDigits));
 const available=width*.89-col-gap;
 const widths=[];
 const groups=r.fs.map((f,i)=>{
   const ix=[...f.w].map((x,j)=>{
     const s=slot(i,j);
     return '<span class="ix'+(r.mate[s]<s?' hi':'')+'" data-x="'+x+'" data-f="'+i+'" style="--tone:'+wireColor(r,x)+'">'+x+'</span>'
   });
   let out="";
   for(let j=0;j<f.d;j++)out+='<span class="d">'+(family==="IIB"?"D":"∇")+'</span>'+ix[j];
   out+='<span class="symbol" data-f="'+i+'">'+sym(f.t)+'</span>'+ix.slice(f.d).join("");
   widths.push(1.04+.34*ix.length+.82*f.d);
   return '<span class="factor" data-field="'+i+'">'+out+'</span>'
 });
 if(weight){groups[0]='<span class="factor"><span class="weight">'+weight+'</span>'+groups[0]+'</span>';widths[0]+=1.4}
 const total=widths.reduce((a,b)=>a+b,0);
 let split=groups.length,widest=total;
 if(available/total<19){
   let prefix=0;
   for(let i=1;i<groups.length;i++){
    prefix+=widths[i-1];
    const span=Math.max(prefix,total-prefix);
    if(span<widest){widest=span;split=i}
   }
 }
 const two=split<groups.length;
 const font=Math.min(two?Math.min(23,unit*.345):Math.min(40,unit*.62),available/widest);
 const lines='<span class="fline">'+groups.slice(0,split).join("")+'</span>'+(two?'<span class="fline">'+groups.slice(split).join("")+'</span>':"");
 const anchored=size===8||wide||two;
 const lead=anchored?'width:'+col+'px;':'';
 const clue=num==="?"?"":' title="Show exact coefficient"';
 return '<button type="button" role="option" class="term" style="font-size:'+font+'px" data-row="'+n+'" aria-selected="'+(n===idx)+'" tabindex="'+(n===idx?0:-1)+'"><span class="eq'+(anchored?' anchored':'')+'" style="column-gap:'+gap+'px"><span class="coef"'+clue+' style="'+lead+'font-size:'+Math.min(coefSize,Math.max(23,font*1.24))+'px">'+amt+'</span><span class="product">'+lines+'</span></span></button>'
}
let rangeStart=-1,rangeEnd=-1,snapTimer;
function paintWindow(){
 const a=Math.max(idx-4,0),b=Math.min(results.length,idx+5);
 if(rangeStart<0||a>=rangeEnd||b<=rangeStart){
  const html=[];
  for(let i=a;i<b;i++)html.push(equation(results[i],i));
  wheel.innerHTML='<div></div>'+html.join("")+'<div></div>';
 }else{
  const top=wheel.firstElementChild,bot=wheel.lastElementChild;
  for(let i=rangeStart;i<a;i++)top.nextElementSibling.remove();
  for(let i=rangeEnd;i>b;i--)bot.previousElementSibling.remove();
  for(let i=rangeStart-1;i>=a;i--)top.insertAdjacentHTML("afterend",equation(results[i],i));
  for(let i=rangeEnd;i<b;i++)bot.insertAdjacentHTML("beforebegin",equation(results[i],i));
  for(const v of wheel.querySelectorAll(".term")){
   const selected=+v.dataset.row===idx;
   if(selected!==(v.getAttribute("aria-selected")==="true")){
    v.setAttribute("aria-selected",String(selected));v.tabIndex=selected?0:-1;
    if(!selected)for(const ix of v.querySelectorAll(".mark,.faint"))ix.classList.remove("mark","faint")
   }
  }
 }
 rangeStart=a;rangeEnd=b;
 wheel.firstElementChild.style.height=a*unit+"px";
 wheel.lastElementChild.style.height=(results.length-b)*unit+"px"
}
function rebuild(prefer){
 clearTimeout(snapTimer);
 pending=null;
 if(draft)results=[draft];
 else{
  results=rows.filter(r=>(count===-1||shared(r,first,second)===count)&&pins.every(([s,t])=>connect(r).mate[s]===t));
  if(!results.length){pins=[];count=-1;common.value="-1";results=rows}
 }
 idx=Math.max(0,results.findIndex(r=>r.id===prefer));
 rangeStart=-1;
 digitLimit=clamp(Math.floor(layoutWidth/48),7,21);
 unit=el(".stage").getBoundingClientRect().height/5;
 wheel.style.overflowY=results.length>1?"auto":"hidden";
 slider.max=results.length;slider.disabled=results.length<=1;
 press(el(".browse"),!draft);press(el(".edit"),!!draft);
 for(const sel of [".match-head",".match-note",".undo"])el(sel).hidden=!draft;
 el(".share").hidden=!!draft;
 slider.hidden=!!draft;el(".stepper").hidden=!!draft;
 el(".undo").disabled=!undo.length;
 el(".clear").hidden=!!draft||!pins.length;
 paintWindow();wheel.scrollTop=idx*unit;display()
}
function display(){
 const r=connect(current());
 slider.value=idx+1;
 el(".origin").textContent=draft?"Custom pattern":family==="IIB"?r.source.replace(/^low\d:/,"").replace(" intrinsic 5","")+" · "+(r.parts?"group ":"k = ")+r.k:"J₈ · Column "+r.k;
 el(".counter").textContent=draft?"Signed match":fmt(idx+1)+" / "+fmt(results.length);
 el(".back").disabled=idx===0;el(".forward").disabled=idx===results.length-1;
 const repo=el(".repo");
 repo.href="https://github.com/victorivo4/alpha3-bosonic-action/blob/"+revision+"/action/"+r.path;
 repo.textContent=r.path.split("/").pop()+" ↗";

 el(".precise").hidden=r.coeff==="?";
 el(".precise .expand").textContent=abbreviated(r.coeff)?"Full coefficient · "+fmt(r.coeff.replace(/\D/g,"").length)+" digits ↗":"Exact coefficient ↗";
 el(".precise").classList.toggle("large",abbreviated(r.coeff));
 el("#localcount").textContent=shared(r,first,second)+" shared";
 draw()
}
function jump(n,smooth=true){
 if(!results.length)return;
 n=clamp(n,0,results.length-1);
 wheel.scrollTo({top:n*unit,behavior:smooth&&!matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
 if(!smooth&&n!==idx){idx=n;pending=null;paintWindow();display()}
}
wheel.addEventListener("scroll",()=>{
 if(!results.length||draft||!unit||popup.open)return;
 const n=clamp(Math.round(wheel.scrollTop/unit),0,results.length-1);
 if(n!==idx){idx=n;pending=null;paintWindow();display()}
 clearTimeout(snapTimer);
 if(Math.abs(wheel.scrollTop-idx*unit)>1)snapTimer=setTimeout(()=>jump(idx),110)
},{passive:true});
wheel.onclick=e=>{const b=e.target.closest("[data-row]");if(!b)return;if(+b.dataset.row!==idx)jump(+b.dataset.row);else if(e.detail===0||e.target.closest(".coef"))showExact()};
wheel.onkeydown=e=>{
 const steps={ArrowUp:idx-1,ArrowDown:idx+1,Home:0,End:results.length-1,PageUp:idx-5,PageDown:idx+5};
 if(Object.hasOwn(steps,e.key)){e.preventDefault();jump(steps[e.key],false);el('.term[aria-selected=true]').focus({preventScroll:true})}
};
el(".forward").onclick=()=>jump(idx+1);el(".back").onclick=()=>jump(idx-1);
slider.oninput=()=>jump(+slider.value-1,false);
function enter(r,remember=true){
 if(remember)undo.push(current());
 if(undo.length>40)undo.shift();
 const m=match(r,rows);
 draft={...r,coeff:m.coeff};
 el(".match-head").textContent=m.title;el(".match-note").textContent=m.note;
 common.value=shared(r,first,second);
 network=false;press(el(".wires"),true);press(el(".graph"),false);
 rebuild(r.id)
}
el(".edit").onclick=()=>{if(!draft)enter(current(),false);else pickView(false)};
el(".browse").onclick=()=>{if(draft){const id=draft.id;draft=null;undo=[];common.value=count;rebuild(id)}};
el(".undo").onclick=()=>{if(undo.length)enter(undo.pop(),false)};
el(".clear").onclick=()=>{pins=[];rebuild(current().id)};
function choose(s){
 const r=current();
 if(!draft){
  const i=pins.findIndex(p=>p.includes(s));
  if(i>=0){pins.splice(i,1);rebuild(r.id);return}
 }
 if(pending===null||pending===s){pending=pending===s?null:s;mark();return}
 if(!draft&&results.some(v=>connect(v).mate[pending]===s)){pins.push([pending,s]);rebuild(r.id)}
 else enter(rePair(r,pending,s))
}

function mark(){
 const r=connect(current()),set=new Set(pins.flat());
 const partners=pending===null||draft?new Set():new Set(results.map(v=>connect(v).mate[pending]));
 for(const b of all(".block button[data-slot]")){
   const s=+b.dataset.slot;
   b.classList.toggle("locked",!draft&&set.has(s));b.classList.toggle("pending",pending===s);
   b.classList.toggle("available",partners.has(s));
   press(b,!draft&&set.has(s)||pending===s)
 }
 const help=network?"Select a pair count to trace those indices. Select a tensor to isolate its links.":pending!==null?(draft?"Pick a second slot to reconnect the two pairs.":"Dotted slots match stored rows. Other slots open Rewire."):draft?"Drag between slots or select two indices to reconnect them.":pins.length?pins.length+" pinned · "+fmt(results.length)+" matches · Select a pinned slot to release it.":"Select or drag between two slots to pin a contraction.";
 defaultHint=help;el(".hint").textContent=help;
}
let focusGroup=null;
function highlight(letters,info){
 const selection=new Set(letters||[]);
 const selecting=selection.size>0;
 for(const b of net.querySelectorAll("[data-key]")){
   const hit=selection.has(b.dataset.key);
   b.classList.toggle("chosen",hit);b.classList.toggle("weak",selecting&&!hit)
 }
 for(const b of wheel.querySelectorAll('.term[aria-selected=true] .ix')){
   b.classList.toggle("mark",selection.has(b.dataset.x));b.classList.toggle("faint",selecting&&!selection.has(b.dataset.x))
 }
 if(info)el(".hint").textContent=info;
}
function trace(x){
 const r=connect(current()),pair=r.ends.get(x);
 if(!pair)return;
 highlight([x],x+"    "+label(r,pair[0])+"  ↔  "+label(r,pair[1]))
}
function draw(){
 const r=current();if(!r||net.clientWidth<1)return;
 connect(r);focusGroup=null;
 network?drawNetwork(r):drawSlots(r);
 mark()
}
let lastDraw=0;
function drawSlots(r){
 const w=net.clientWidth,small=w<525,hasE=r.fs.length>size;
 const groups=[[],[]],h=small?36:40;
 let split=Math.ceil(size/2);
 if(size===5&&r.fs.slice(0,3).every(isR))split=3;
 else{
   const widths=r.fs.slice(0,size).map(f=>f.w.length+1.15);
   const delta=i=>Math.abs(widths.slice(0,i).reduce((a,b)=>a+b,0)-widths.slice(i).reduce((a,b)=>a+b,0));
   for(let i=Math.max(2,size-4);i<=Math.min(4,size-2);i++)if(delta(i)<delta(split))split=i;
 }
 const gap=small?6:15,cap=small?50:65,bridge=small?85:100;
 const levels=[cap,cap+h+bridge,cap+h*2+bridge*2];
 const height=levels[hasE?2:1]+h+(hasE?40:cap);
 const pts={},blocks=[];
 const vertical=small&&size>=6;
 net.style.height=height+"px";
 if(hasE)groups.push([]);
 r.fs.forEach((f,i)=>groups[i===size?2:i<split?0:1].push({i,f}));
 const anchors=[];
 groups.forEach((gs,level)=>{
   const labelW=vertical?0:small?24:35;
   const qty=gs.reduce((v,x)=>v+x.f.w.length,0);
   const cell=Math.min(38,(w-gs.length*(labelW+2)-(gs.length-1)*gap)/qty);
   const total=gs.length*(2+labelW)+cell*qty;
   const space=gs.length===1?0:Math.min(level===1&&gs.length===2?w*.19:42,(w-total)/(gs.length-1));
   let left=(w-total-space*(gs.length-1))/2;
   const y=levels[level];anchors[level]=[];
   for(const {i,f} of gs){
     const bw=2+labelW+f.w.length*cell,tone=size===5&&r.fs.slice(0,3).every(isR)?i===3?indexColor(0):i===4?indexColor(1):"var(--ink)":indexColor(i);
     const edgeH=vertical?18:0;
     let html='<div class="block'+(vertical?' vertical':'')+'" style="left:'+left+'px;top:'+(y-edgeH)+'px;width:'+bw+'px;height:'+(h+edgeH)+'px;--field:'+tone+';font-size:'+Math.max(13,Math.min(21,cell*.85))+'px">';
     html+='<span class="label" data-node="'+i+'" style="width:'+(vertical?"100%":labelW+"px")+'">'+names[f.t]+'<small>'+(i+1)+'</small></span>';
     [...f.w].forEach((x,j)=>{
       const s=slot(i,j),der=j<f.d;
       pts[s]={x:left+1+labelW+cell*(j+.5),level,y,yt:y-edgeH};
       const cl=[der?'der':'',j===f.w.length-1?'end':'',j===f.d+2&&isR(f)?'second':''].join(" ");
       html+='<button type="button" data-slot="'+s+'" data-key="'+x+'" class="'+cl+'" style="width:'+cell+'px;--tone:'+wireColor(r,x)+'" aria-label="'+label(r,s)+(der?", derivative":"")+", index "+x+'">'+x+'</button>'
     });
     blocks.push(html+"</div>");
     left+=bw+space;anchors[level].push(left-space/2)
   }
 });
 const lanes=[[],[],[]],edges=[],through=[];
 for(const [x,[s,t]] of r.ends){
   const A=pts[s],B=pts[t],edge={x,s,t,A,B,span:Math.abs(A.x-B.x)};
   edges.push(edge);
   if(A.level===B.level)lanes[A.level].push(edge);
   if(B.level-A.level===2)through.push(edge)
 }
 lanes.forEach((es,i)=>{
   const tracks=[];
   for(const e of es.sort((a,b)=>a.span-b.span)){
     const a=Math.min(e.A.x,e.B.x),b=Math.max(e.A.x,e.B.x);
     let k=tracks.findIndex(l=>l.every(([u,v])=>a>v||b<u));
     if(k<0){k=tracks.length;tracks.push([])}
     tracks[k].push([a,b]);e.lane=k;
   }
   es.forEach(e=>e.bend=12+((i===2?30:cap-(vertical&&i===0?20:5))-12)*(e.lane+1)/tracks.length)
 });
 const gates=anchors[1].slice(0,-1);
 if(!gates.length)gates.push(w*.025,w*.975);
 through.sort((a,b)=>a.A.x-b.A.x).forEach((e,i)=>{
   const k=Math.floor(i*gates.length/through.length);
   e.channel=gates[k]+((i+.5)*gates.length/through.length-k-.5)*(gap-1)
 });
 const old=new Map([...net.querySelectorAll("g[data-key] .strand")].map(p=>[p.parentNode.dataset.key,p.getAttribute("d")]));
 const now=performance.now(),slow=now-lastDraw>85;lastDraw=now;
 const move=slow&&net.dataset.shape===key+":"+w+":"+split&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
 net.dataset.shape=key+":"+w+":"+split;
 const lines=edges.map(({x,s,t,A,B,bend,channel})=>{
   let d;
   if(bend){
     const up=A.level===0,y=up?A.yt:A.y+h,ctrl=y+(up?-1:1)*1.32*bend;
     d="M"+A.x+" "+y+" C"+A.x+" "+ctrl+" "+B.x+" "+ctrl+" "+B.x+" "+y
   }else{
     const a=A.y+h,b=B.yt,mid=(a+b)/2;
     d=channel===undefined?"M"+A.x+" "+a+" C"+A.x+" "+mid+" "+B.x+" "+mid+" "+B.x+" "+b:
       "M"+A.x+" "+a+" C"+A.x+" "+(a+45)+" "+channel+" "+(levels[1]-44)+" "+channel+" "+(levels[1]-20)+" L"+channel+" "+(levels[1]+h+7)+" C"+channel+" "+(b-36)+" "+B.x+" "+(b-35)+" "+B.x+" "+b;
   }
   const pinned=!draft&&pins.some(p=>p.includes(s));
   const prev=old.get(x),anim=move&&prev&&prev!==d&&prev.includes(" L")===d.includes(" L")?'<animate attributeName="d" from="'+prev+'" to="'+d+'" dur=".18s"/>':"";
   return [pinned?3:channel!==undefined?0:1,'<g data-key="'+x+'" class="'+(pinned?"pinned":"")+'" style="--wire:'+wireColor(r,x)+'"><path class="under" d="'+d+'">'+anim+'</path><path class="strand" d="'+d+'">'+anim+'</path><path class="target" data-wire="'+x+'" d="'+d+'"/></g>']
 });
 net.innerHTML='<svg width="'+w+'" height="'+height+'" aria-hidden="true">'+lines.sort((a,b)=>a[0]-b[0]).map(p=>p[1]).join("")+'</svg>'+blocks.join("")
}
function drawNetwork(r){
 const w=net.clientWidth,h=Math.min(350,Math.max(280,w*.45)),N=r.fs.length;
 const pos=r.fs.map((f,i)=>{const a=Math.PI*2*i/N-Math.PI/2;return [w/2+Math.sin(a+Math.PI/2)*Math.min(w*.41,315),h/2+(h*.5-39)*Math.sin(a)]});
 net.style.height=h+"px";net.dataset.shape="";
 const pairs=new Map();
 for(const [x,[s,t]] of r.ends){
   const id=fi(s)+"-"+fi(t);
   if(!pairs.has(id))pairs.set(id,[]);
   pairs.get(id).push(x);
 }
 let svg="",html="",badges=[];
 for(const [id,labels] of pairs){
   const [a,b]=id.split("-").map(Number);
   const [x,y]=pos[a],[u,v]=pos[b];
   const selected=(a===first&&b===second)||(a===second&&b===first);
   const col=selected?"var(--one)":indexColor(a);
   let d="M"+x+" "+y+" L"+u+" "+v,bx,by;
   if(a===b){
     const dir=y<=h/2?-1:1;
     d="M"+x+" "+y+" C"+(x-42)+" "+(y+dir*45)+" "+(x+42)+" "+(y+dir*45)+" "+x+" "+y;
     bx=x;by=y+dir*31;
   }else{
     let best=-Infinity;
     for(const z of [.5,.37,.63,.28,.72,.45,.55]){
       const c=x*(1-z)+u*z,e=y*(1-z)+v*z;
       const score=Math.min(...badges.map(([q,l])=>Math.hypot(c-q,e-l)),...pos.map(([q,l])=>Math.hypot(c-q,e-l)-14))-Math.abs(z-.5)*45;
       if(score>best){bx=c;by=e;best=score}
     }
   }
   badges.push([bx,by]);
   svg+='<path d="'+d+'" stroke="'+col+'" stroke-width="'+(1.4+labels.length*.9)+'" opacity="'+(selected?.98:.6)+'" fill="none"/>';
   html+='<button class="edge-num'+(selected?' selected':'')+'" style="left:'+bx+'px;top:'+by+'px;--tone:'+col+'" data-pair="'+id+'" data-letters="'+labels.join("")+'" aria-label="Tensors '+(a+1)+' and '+(b+1)+', '+labels.length+' shared indices">'+labels.length+'</button>'
 }
 pos.forEach(([x,y],i)=>{
   html+='<button class="vertex" data-node="'+i+'" style="left:'+x+'px;top:'+y+'px;--tone:'+indexColor(i)+'">'+names[r.fs[i].t]+'<small>'+(i+1)+'</small></button>'
 });
 net.innerHTML='<svg width="'+w+'" height="'+h+'">'+svg+'</svg>'+html;
}
function clearLight(){
 if(!current())return;
 highlight([]);if(focusGroup){highlight(focusGroup.x,focusGroup.text)}

 else el(".hint").textContent=defaultHint
}
let defaultHint="";
function lightNode(i){
 const r=current(),x=[...new Set(r.fs[i].w)],text=tensorTitle(r,i)+"   ·   "+x.join("  ");
 highlight(x,text);return {x,text}
}
net.addEventListener("pointerover",e=>{
 if(e.pointerType!=="mouse"||!current())return;
 const b=e.target.closest("[data-node],[data-key],[data-wire],[data-letters]");
 if(!b)return;
 if(b.dataset.node!==undefined)lightNode(+b.dataset.node);
 else if(b.dataset.letters)highlight([...b.dataset.letters],b.dataset.letters.split("").join("   "));
 else trace(b.dataset.key||b.dataset.wire)
});
net.addEventListener("pointerout",clearLight);
let start=null,noClick=false;
net.addEventListener("pointerdown",e=>{
 noClick=false;
 if(e.target.dataset.slot===undefined)return;
 start={id:+e.target.dataset.slot,x:e.clientX,y:e.clientY};
});
net.addEventListener("pointermove",e=>{
 if(!start||Math.hypot(start.x-e.clientX,start.y-e.clientY)<6)return;
 const rect=net.getBoundingClientRect();
 let line=net.querySelector(".drag");
 if(!line){
  line=document.createElementNS("http://www.w3.org/2000/svg","path");line.setAttribute("class","drag");net.querySelector("svg").append(line)
 }
 line.setAttribute("d","M"+(start.x-rect.left)+" "+(start.y-rect.top)+" L"+(e.clientX-rect.left)+" "+(e.clientY-rect.top))
});
window.addEventListener("pointerup",e=>{
 if(!start)return;
 const a=start.id;start=null;net.querySelector(".drag")?.remove();
 const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-slot]");
 if(dest&&a!==+dest.dataset.slot){
   noClick=true;pending=a;choose(+dest.dataset.slot)
 }
});
window.addEventListener("pointercancel",()=>{start=null;net.querySelector(".drag")?.remove()});
net.onclick=e=>{
 if(noClick&&e.detail){noClick=false;return}
 const b=e.target.closest("[data-slot],[data-wire],[data-node],[data-pair]");
 if(!b)return;
 if(b.dataset.slot!==undefined){highlight([]);choose(+b.dataset.slot);return}
 if(b.dataset.wire){
   const [s,t]=current().ends.get(b.dataset.wire);
   if(!draft){pending=s;choose(t)}else{pending=s;mark()}
   return
 }
 if(b.dataset.pair){
   const [i,j]=b.dataset.pair.split("-").map(Number);
   if(i!==j&&i<size&&j<size)changePair(i,j);
   const x=[...b.dataset.letters],text=tensorTitle(current(),i)+"  ↔  "+tensorTitle(current(),j)+"   ·   "+x.join("  ");
   focusGroup={x,text};highlight(x,text);return
 }
 if(b.dataset.node!==undefined){
   if(focusGroup?.i===+b.dataset.node){focusGroup=null;highlight([]);mark();return}
   focusGroup={...lightNode(+b.dataset.node),i:+b.dataset.node}
 }
};
wheel.addEventListener("pointerover",e=>{
 if(e.target.dataset.x&&e.target.closest('[aria-selected="true"]'))trace(e.target.dataset.x)
});
wheel.addEventListener("pointerout",e=>{if(e.target.dataset.x&&current())clearLight()});
window.addEventListener("keydown",e=>{if(e.key==="Escape"&&current()){pending=null;focusGroup=null;highlight([]);mark()}});
new ResizeObserver(()=>{
 if(!results.length||!root.clientWidth||layoutWidth===root.clientWidth)return;
 layoutWidth=root.clientWidth;rebuild(current().id)
}).observe(root);
function route(){
 const [k,n]=location.hash.slice(1).split("/");
 if(Object.hasOwn(catalog,k))openSector(k,/^\d+$/.test(n)?Number(n)-1:undefined);
 else openDefault("IIB",5)
}
window.addEventListener("hashchange",route);
route();

}
