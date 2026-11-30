(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry'):root.PaperGeometry;
 const E=1e-5,sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=a=>Math.hypot(...a);
 function plane(t){const raw=cross(sub(t[1],t[0]),sub(t[2],t[0])),L=length(raw);return L<E?null:raw.map(v=>v/L)}
 function overlap2(a,b,normal){const axis=normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs))),project=p=>p.filter((_,i)=>i!==axis);let poly=a.map(project),clip=b.map(project);if(G.area(clip)<0)clip.reverse();for(let i=0;i<3&&poly.length;i++){const p=clip[i],q=clip[(i+1)%3],out=[];for(let j=0;j<poly.length;j++){const x=poly[j],y=poly[(j+1)%poly.length],dx=G.cross(p,q,x),dy=G.cross(p,q,y);if(dx>=0)out.push(x);if((dx>=0)!==(dy>=0)){const t=dx/(dx-dy);out.push(x.map((v,k)=>v+(y[k]-v)*t))}}poly=out}return poly.length>=3&&Math.abs(G.area(poly))>E}
 function relation(a,b){
  const na=plane(a),nb=plane(b);if(!na||!nb)return null;const da=a.map(p=>dot(nb,sub(p,b[0]))),db=b.map(p=>dot(na,sub(p,a[0]))),direction=cross(na,nb),L=length(direction);
  if(L<E)return da.every(d=>Math.abs(d)<E)&&overlap2(a,b,na)?'contact':null;
  if(!(Math.min(...da)<-E&&Math.max(...da)>E&&Math.min(...db)<-E&&Math.max(...db)>E))return null;
  const u=direction.map(v=>v/L),interval=(t,ds)=>{const points=[];for(let i=0;i<3;i++){const j=(i+1)%3;if(Math.abs(ds[i])<E)points.push(dot(t[i],u));if(ds[i]*ds[j]<0){const k=ds[i]/(ds[i]-ds[j]);points.push(dot(t[i].map((v,n)=>v+(t[j][n]-v)*k),u))}}return [Math.min(...points),Math.max(...points)]},ia=interval(a,da),ib=interval(b,db);
  return Math.min(ia[1],ib[1])-Math.max(ia[0],ib[0])>E?'penetration':null;
 }
 function inspect(scene,options={}){
  const triangles=[];for(const face of scene.faces){const ids=G.triangulate(face.paper);for(let i=0;i<ids.length;i+=3){const pts=ids.slice(i,i+3).map(j=>face.pts[j]);if(!plane(pts))continue;triangles.push({face,pts,min:[0,1,2].map(k=>Math.min(...pts.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...pts.map(p=>p[k])))})}}
  const collisions=[],contacts=[],seen=new Set();let pairs=0;const limit=options.maxPairs??150000;
  for(let i=0;i<triangles.length;i++)for(let j=0;j<i;j++){const a=triangles[j],b=triangles[i];if(a.face===b.face||a.face.panelKey&&a.face.panelKey===b.face.panelKey)continue;if(a.min.some((v,k)=>v>b.max[k]+E||b.min[k]>a.max[k]+E))continue;
   if(++pairs>limit)return {complete:false,collisions,contacts,pairs,reason:'面板数量超出当前逐角度相交检查预算。'};
   const kind=relation(a.pts,b.pts);if(!kind)continue;const aKey=a.face.panelKey||a.face.id+':'+(a.face.index??'')+':'+(a.face.order??j),bKey=b.face.panelKey||b.face.id+':'+(b.face.index??'')+':'+(b.face.order??i),key=[aKey,bKey].sort().join('|')+'|'+kind;if(seen.has(key))continue;seen.add(key);const item={a:aKey,b:bKey,faces:[a.face.order,b.face.order]};(kind==='penetration'?collisions:contacts).push(item);
  }
  return {complete:true,collisions,contacts,pairs};
 }
 function transition(at,from,to,options={}){const count=Math.max(1,Math.ceil(Math.abs(to-from)/(options.stepDegrees??1)));let last=from,lastResult=inspect(at(from),options);if(!lastResult.complete||lastResult.collisions.length)return {value:from,blocked:true,result:lastResult,initial:true};for(let i=1;i<=count;i++){const value=from+(to-from)*i/count,result=inspect(at(value),options);if(!result.complete||result.collisions.length)return {value:last,blocked:true,result,at:value};last=value;lastResult=result}return {value:to,blocked:false,result:lastResult}}
 const api={relation,inspect,transition};root.PaperCollision=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
