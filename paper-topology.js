(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry.js'):root.PaperGeometry;
 const E=1e-6,board=[[0,0],[400,0],[400,400],[0,400]],key=p=>p.map(v=>Math.round(v*1e6)/1e6).join(','),same=(a,b)=>key(a)===key(b);
 const at=(l,t)=>l.a.map((v,i)=>Math.round((v+(l.b[i]-v)*t)*1e6)/1e6);
 function normalize(lines){
  const parts=lines.map(()=>[0,1]);
  const insert=(i,p)=>{const l=lines[i],d=l.b.map((v,k)=>v-l.a[k]),n=d[0]*d[0]+d[1]*d[1];if(n<E)return;const t=((p[0]-l.a[0])*d[0]+(p[1]-l.a[1])*d[1])/n;if(t>=-E&&t<=1+E&&Math.abs(G.cross(l.a,l.b,p))<E*Math.sqrt(n))parts[i].push(Math.max(0,Math.min(1,t)))};
  for(let i=0;i<lines.length;i++)for(let j=0;j<i;j++){
   const a=lines[i],b=lines[j],r=a.b.map((v,k)=>v-a.a[k]),s=b.b.map((v,k)=>v-b.a[k]),q=b.a.map((v,k)=>v-a.a[k]),den=r[0]*s[1]-r[1]*s[0];
   if(Math.abs(den)>E){const t=(q[0]*s[1]-q[1]*s[0])/den,u=(q[0]*r[1]-q[1]*r[0])/den;if(t>=-E&&t<=1+E&&u>=-E&&u<=1+E){parts[i].push(Math.max(0,Math.min(1,t)));parts[j].push(Math.max(0,Math.min(1,u)))}}
   else{insert(i,b.a);insert(i,b.b);insert(j,a.a);insert(j,a.b)}
  }
  return lines.flatMap((l,i)=>{const ts=[...new Set(parts[i].map(t=>Math.round(t*1e10)/1e10))].sort((a,b)=>a-b);return ts.slice(1).map((t,j)=>({...l,source:l.source??i,a:at(l,ts[j]),b:at(l,t)})).filter(l=>!same(l.a,l.b))});
 }
 function clean(poly){
  let p=poly.slice(),changed=true;
  while(changed&&p.length>2){changed=false;for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];if(same(a,c)||Math.abs(G.cross(a,b,c))<E){p.splice(i,1);changed=true;break}}}return p;
 }
 function regionKey(poly){const ks=poly.map(key),min=ks.reduce((a,b)=>a<b?a:b);return 'piece:'+ks.slice(ks.indexOf(min)).concat(ks.slice(0,ks.indexOf(min))).join(';')}
 function simpleLoops(poly){const seen=new Map();for(let i=0;i<poly.length;i++){const k=key(poly[i]);if(seen.has(k)){const j=seen.get(k);return [...simpleLoops(poly.slice(j,i)),...simpleLoops([...poly.slice(0,j),...poly.slice(i)])]}seen.set(k,i)}const p=clean(poly);return p.length>=3&&G.area(p)>E?[p]:[]}
 function regions(lines){
  const cuts=lines.filter(l=>l.kind==='cut'),boundary=board.map((a,i)=>({kind:'cut',a,b:board[(i+1)%4]})),segments=normalize([...cuts,...boundary]),adj=new Map(),points=new Map();
  for(const l of segments){const a=key(l.a),b=key(l.b);for(const [k,p]of [[a,l.a],[b,l.b]]){points.set(k,p);if(!adj.has(k))adj.set(k,new Set())}adj.get(a).add(b);adj.get(b).add(a)}
  const sorted=new Map([...adj].map(([k,ns])=>[k,[...ns].sort((a,b)=>{const p=points.get(k),x=points.get(a),y=points.get(b);return Math.atan2(x[1]-p[1],x[0]-p[0])-Math.atan2(y[1]-p[1],y[0]-p[0])})])),seen=new Set(),loops=[];
  for(const [a,ns]of sorted)for(const b of ns){if(seen.has(a+'>'+b))continue;let u=a,v=b,poly=[],budget=segments.length*2+5;
   while(budget--){const edge=u+'>'+v;if(seen.has(edge))break;seen.add(edge);poly.push(points.get(u));const next=sorted.get(v),n=next[(next.indexOf(u)+next.length-1)%next.length];u=v;v=n;if(u===a&&v===b)break}
   for(const simple of simpleLoops(poly)){const id=regionKey(simple);if(!loops.some(x=>x.key===id))loops.push({key:id,poly:simple,area:G.area(simple)})}
  }
  return loops.sort((a,b)=>b.area-a.area);
 }
 function axes(lines,F){const first=F.crease(lines);if(!first)return [];const collinear=l=>Math.abs(first.toUV(l.a)[1])<E&&Math.abs(first.toUV(l.b)[1])<E;const second=F.crease(lines.filter(l=>l.kind==='cut'||!collinear(l)));return second&&Math.abs(first.ux*second.ux+first.uy*second.uy)<E?[first,second]:[first]}
 function migrate(lines,F){const axis=F.crease(lines),out=[],mirrors=[];for(const l of lines){const q={...l};delete q.through;out.push(q);if(l.kind==='cut'&&l.through&&axis){const uv=[l.a,l.b].map(axis.toUV);if(uv[0][1]*uv[1][1]>=-E){const [a,b]=uv.map(([u,v])=>axis.toXY(u,-v).slice(0,2));if(!same(a,l.a)||!same(b,l.b))mirrors.push({...q,a,b})}}}for(const l of mirrors)if(!out.some(x=>x.kind===l.kind&&(same(x.a,l.a)&&same(x.b,l.b)||same(x.a,l.b)&&same(x.b,l.a))))out.push(l);return out}
 function merge(lines){const out=[];for(const raw of lines){let l={...raw,a:raw.a.slice(),b:raw.b.slice()},again=true;while(again){again=false;for(let i=0;i<out.length;i++){const x=out[i];if(x.kind!==l.kind||Math.abs(G.cross(x.a,x.b,l.a))>E||Math.abs(G.cross(x.a,x.b,l.b))>E)continue;const d=x.b.map((v,k)=>v-x.a[k]),n=d[0]*d[0]+d[1]*d[1];if(n<E)continue;const t=p=>((p[0]-x.a[0])*d[0]+(p[1]-x.a[1])*d[1])/n,ts=[t(l.a),t(l.b)].sort((a,b)=>a-b);if(ts[0]>1+E||ts[1]<-E)continue;const ps=[x.a,x.b,l.a,l.b].sort((a,b)=>t(a)-t(b));l={...l,a:ps[0],b:ps[3]};out.splice(i,1);again=true;break}}out.push(l)}return out}
 const api={normalize,regions,axes,migrate,merge,key,board};root.PaperTopology=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
