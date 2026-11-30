(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry.js'):root.PaperGeometry;
 const F=typeof module!=='undefined'?require('./fold-geometry.js'):root.FoldGeometry;
 const T=typeof module!=='undefined'?require('./paper-topology.js'):root.PaperTopology;
 const M=typeof module!=='undefined'?require('./paper-mechanisms.js'):root.PaperMechanisms;
 const EPS=1e-7,board=[[0,0],[400,0],[400,400],[0,400]];
 function cleanPoly(poly){const p=poly.filter((q,i)=>!i||Math.hypot(q[0]-poly[i-1][0],q[1]-poly[i-1][1])>EPS);if(p.length>1&&Math.hypot(p[0][0]-p[p.length-1][0],p[0][1]-p[p.length-1][1])<EPS)p.pop();let changed=true;while(changed&&p.length>3){changed=false;for(let i=0;i<p.length;i++)if(Math.abs(G.cross(p[(i+p.length-1)%p.length],p[i],p[(i+1)%p.length]))<EPS){p.splice(i,1);changed=true;break}}return p}
 function clipEdge(poly,a,b,inside){
  const out=[],sign=inside?1:-1;
  for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],dp=G.cross(a,b,p)*sign,dq=G.cross(a,b,q)*sign;if(dp>=-EPS)out.push(p);if((dp>=-EPS)!==(dq>=-EPS)){const t=dp/(dp-dq);out.push(p.map((v,j)=>v+(q[j]-v)*t))}}
  return cleanPoly(out);
 }
 function subtract(poly,triangle){
  if(G.area(triangle)<0)triangle=[...triangle].reverse();const outside=[];let remain=poly;
  for(let i=0;i<3&&remain.length;i++){const a=triangle[i],b=triangle[(i+1)%3],part=clipEdge(remain,a,b,false);if(part.length>=3&&Math.abs(G.area(part))>EPS)outside.push(part);remain=clipEdge(remain,a,b,true)}return outside;
 }
 function triangles(poly){const ids=G.triangulate(poly);return Array.from({length:ids.length/3},(_,i)=>ids.slice(i*3,i*3+3).map(j=>poly[j]))}
 function difference(cells,poly){for(const tri of triangles(poly))cells=cells.flatMap(p=>subtract(p,tri));return cells}
 function intersection(a,b){if(G.area(b)<0)b=[...b].reverse();let p=a;for(let i=0;i<b.length&&p.length;i++)p=clipEdge(p,b[i],b[(i+1)%b.length],true);return p.length>=3&&Math.abs(G.area(p))>EPS?p:null}
 function split(poly,axis){return [true,false].map(side=>clipEdge(poly,axis.a,axis.b,side)).filter(p=>p.length>=3&&Math.abs(G.area(p))>EPS)}
 function prepare(input,removed=[],removedAreas=[]){
  const lines=T.migrate(input,F),axes=T.axes(lines,F),fold=F.analyze(lines),isGlobal=l=>axes.some(a=>Math.abs(a.toUV(l.a)[1])<EPS&&Math.abs(a.toUV(l.b)[1])<EPS);
  if(fold)fold.mechanisms=M.recognize(lines,fold);
  const mechanisms=fold?.mechanisms||[];
  const local=G.recognize([...T.normalize(lines).filter(l=>l.kind==='cut'),...lines.filter(l=>l.kind!=='cut'&&!isGlobal(l))]);
  local.panels=local.panels.filter(p=>{const axis=axes[0];if(!axis)return true;const hinge=p.hinge.map(axis.toUV).map(q=>q[1]),crossing=hinge[0]*hinge[1]<-EPS;if(crossing)local.errors.push('这条局部折边本身跨过整纸中线，暂不能作为一根直折轴翻起；三边切开、折边完整留在一侧的纸片可以翻起。');const vs=p.pts.map(axis.toUV).map(q=>q[1]);p.crossesGlobal=Math.min(...vs)<-EPS&&Math.max(...vs)>EPS;return !crossing});
  // Report every enclosed cut/fold outline, even if its hinge graph is not yet solvable.
  const outlines=T.regions(lines.filter(l=>l.kind==='cut'||!isGlobal(l)).map(l=>({...l,kind:'cut'}))).filter(r=>r.poly.every(p=>p.every(v=>v>EPS&&v<400-EPS))).map(r=>{
   const within=(a,b)=>a.every(p=>G.inside(p,b)||b.some((q,i)=>Math.abs(G.cross(q,b[(i+1)%b.length],p))<EPS&&p[0]>=Math.min(q[0],b[(i+1)%b.length][0])-EPS&&p[0]<=Math.max(q[0],b[(i+1)%b.length][0])+EPS&&p[1]>=Math.min(q[1],b[(i+1)%b.length][1])-EPS&&p[1]<=Math.max(q[1],b[(i+1)%b.length][1])+EPS));
   const flap=local.panels.some(p=>within(r.poly,p.pts)),strip=fold?.tabs.some(t=>within(r.poly,t.uv.map(q=>fold.axis.toXY(...q).slice(0,2)))),mechanism=mechanisms.find(m=>m.halves.every(h=>within(h.poly,r.poly))),cutout=r.poly.every((a,i)=>M.covered(lines,a,r.poly[(i+1)%r.poly.length],'cut'));
   return {...r,status:flap?'flap':strip||mechanism?.maxAngle>0?'linked':cutout?'cutout':'needs-creases'};
  });
  const loops=T.regions(lines),regions=loops.map(r=>{let cells=triangles(r.poly);for(const child of loops.filter(c=>c.area<r.area-EPS)){const center=triangles(child.poly)[0].reduce((s,p)=>s.map((v,i)=>v+p[i]/3),[0,0]);if(G.inside(center,r.poly))cells=difference(cells,child.poly)}return {...r,cells}}).filter(r=>r.cells.length);
  // Removed material lives in original paper coordinates, independently of later cuts or region IDs.
  const holes=[...removedAreas,...regions.filter(r=>removed.includes(r.key)).flatMap(r=>r.cells)].map(poly=>poly.map(p=>p.slice()));
  const material=[];
  const raw=fold?F.mesh(fold,0,false).faces.map(f=>({...f,paper:f.uv.map(p=>fold.axis.toXY(...p).slice(0,2))})):[{id:'page',paper:board}];
  for(const face of raw){let cells=triangles(face.paper);for(const p of local.panels)cells=difference(cells,p.pts);for(const m of mechanisms)if(m.maxAngle>0)for(const half of m.halves)cells=difference(cells,half.poly);for(const paper of cells)material.push({...face,paper})}
  mechanisms.forEach((m,index)=>{if(m.maxAngle>0)m.halves.forEach((h,half)=>{for(const paper of triangles(h.poly))material.push({id:half?'mechanism-back':'mechanism-front',index,half,paper})})});
  local.panels.forEach((p,index)=>{for(const paper of triangles(p.pts))material.push({id:'panel',index,paper})});
  const partition=[];
  for(const face of material){let cells=[face.paper];for(const axis of axes)cells=cells.flatMap(p=>split(p,axis));
   if(face.id.startsWith('strip')){const t=fold.tabs[face.index],a=fold.axis.toXY(0,t.middle).slice(0,2),b=fold.axis.toXY(fold.axis.L,t.middle).slice(0,2);cells=cells.flatMap(p=>split(p,{a,b}))}
   for(const hole of holes)cells=difference(cells,hole);
   for(const paper of cells)for(const region of regions)for(const cell of region.cells){const clipped=intersection(paper,cell);if(clipped)partition.push({...face,paper:clipped,region:region.key})}
  }
  return {fold,axes,local,outlines,regions,material:partition,removedAreas:holes,base:partition.filter(f=>f.id!=='panel').map(f=>f.paper),lines:lines.map((l,source)=>({...l,source}))};
 }
 function captureRemoval(prepared,key){const region=prepared.regions.find(r=>r.key===key);if(!region)return [];let cells=region.cells;for(const hole of prepared.removedAreas)cells=difference(cells,hole);return cells.map(poly=>cleanPoly(poly.map(p=>p.map(v=>Math.max(0,Math.min(400,Math.round(v*1e6)/1e6)))))).filter(p=>p.length>=3&&Math.abs(G.area(p))>EPS)}
 function turn(p,axis,angle){const uv=axis.toUV(p),c=Math.cos(angle*Math.PI/180),s=Math.sin(angle*Math.PI/180)*(axis.line.kind==='mountain'?-1:1),z=p[2]||0;return axis.toXY(uv[0],uv[1]*c+z*s,z*c-uv[1]*s)}
 function rotate3D(p,a,b,rad){const d=b.map((v,i)=>v-a[i]),L=Math.hypot(...d),u=d.map(v=>v/L),v=p.map((q,i)=>q-a[i]),dot=u.reduce((s,q,i)=>s+q*v[i],0),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],c=Math.cos(rad),s=Math.sin(rad);return v.map((q,i)=>a[i]+q*c+cross[i]*s+u[i]*dot*(1-c))}
 function panelKey(panel){return panel.hinge.map(p=>p.join(',')).sort().join(';')}
 function readyCount(fold){return (fold?.tabs.length||0)+(fold?.mechanisms?.filter(m=>m.maxAngle>0).length||0)}
 function scene(prepared,angle,enabled,options={}){
  const {fold,axes,local}=prepared,second=angle>=179.5?Number(options.secondAngle)||0:0,localAngle=fold?(options.localAngle??0):angle,pose=fold?F.pose(fold,angle,enabled):null;
  const basePoint=p=>axes[0]&&axes[0].toUV(p)[1]<-EPS?turn([...p,0],axes[0],angle):[...p,0];
  const solutions=(fold?.mechanisms||[]).map(m=>enabled&&m.maxAngle>0?M.solve(m,fold.axis,Math.min(angle,m.maxAngle)):null);
  const faces=prepared.material.map((face,order)=>{
   const center=face.paper.reduce((s,p)=>s.map((v,i)=>v+p[i]/face.paper.length),[0,0]),side=axes.map(a=>a.toUV(center)[1]<-EPS);
   const pts=face.paper.map(p=>{let q;
    if(face.id==='panel'){const panel=local.panels[face.index],[a,b]=panel.hinge,hingeSide=Math.sign(panel.pts.reduce((s,r)=>s+G.cross(a,b,r),0))||1,rad=localAngle*Math.PI/180*hingeSide*(panel.kind==='mountain'?-1:1);const inner=options.innerAngles?.[panelKey(panel)]??angle,axis=axes[0];let point=basePoint(p);if(axis&&panel.crossesGlobal){point=axis.toUV(p)[1]<-EPS?turn([...p,0],axis,inner):[...p,0];if(axis.toUV(a)[1]<-EPS)point=turn(point,axis,angle-inner)}q=rotate3D(point,basePoint(a),basePoint(b),rad)}
    else if(face.id.startsWith('mechanism'))q=solutions[face.index]?solutions[face.index].map(face.half,p):basePoint(p);
    else if(face.id.startsWith('strip'))q=pose.tabPoint(fold.tabs[face.index],...fold.axis.toUV(p));
    else{q=[...p,0];if(axes[0]&&side[0])q=turn(q,axes[0],angle)}
    if(axes[1]&&side[1])q=turn(q,axes[1],second);return q;
   });const sign=axes[0]?.line.kind==='mountain'?-1:1;let layer=face.id==='strip-front'?sign:face.id==='strip-back'?sign*2:side[0]?sign*3:0;if(axes[1]&&side[1]&&second>=179.5)layer=(axes[1].line.kind==='mountain'?-10:10)-layer;return {...face,pts,layer,order};
  });return {faces,angle,secondAngle:second,localAngle,enabled};
 }
 function bary(point,a,b,c){const den=G.cross(a,b,c);if(Math.abs(den)<EPS)return null;const u=G.cross(point,b,c)/den,v=G.cross(a,point,c)/den,w=1-u-v;return [u,v,w]}
 function map(face,p){
  const ids=G.triangulate(face.paper);
  for(let i=0;i<ids.length;i+=3){const tri=ids.slice(i,i+3),w=bary(p,...tri.map(j=>face.paper[j]));if(w&&w.every(v=>v>=-1e-5))return [0,1,2].map(k=>tri.reduce((s,j,n)=>s+w[n]*face.pts[j][k],0))}
  return null;
 }
 function segment(a,b,poly){
  let lo=0,hi=1;const sign=G.area(poly)>=0?1:-1;
  for(let i=0;i<poly.length;i++){
   const p=poly[i],q=poly[(i+1)%poly.length],x=G.cross(p,q,a)*sign,y=G.cross(p,q,b)*sign;
   if(x<-EPS&&y<-EPS)return null;
   if((x<-EPS)!==(y<-EPS)){const t=x/(x-y);if(x<-EPS)lo=Math.max(lo,t);else hi=Math.min(hi,t)}
  }
  if(hi-lo<EPS)return null;return [lo,hi].map(t=>a.map((v,i)=>v+(b[i]-v)*t));
 }
 function trace(face,line){const part=segment(line.a,line.b,face.paper);if(!part)return null;const pts=part.map(p=>map(face,p));return pts.every(Boolean)?pts:null}
 function raw(p){return [p[0]+.18*p[2],p[1]-.32*p[2],-.18*p[0]+.32*p[1]+p[2]]}
 function projector(prepared){
  const points=[];const max=prepared.fold?F.maxAngle(prepared.fold):90;
  for(let a=0;a<=180;a+=15)for(const enabled of [false,true]){if(!prepared.fold&&a>90||enabled&&a>max+EPS)continue;for(const f of scene(prepared,a,enabled).faces)points.push(...f.pts.map(raw))}
  if(prepared.axes[1])for(let a=0;a<=180;a+=30)for(const f of scene(prepared,180,false,{secondAngle:a,localAngle:0}).faces)points.push(...f.pts.map(raw));
  if(prepared.fold&&prepared.local.panels.length)for(const a of [0,45,90,135,180])for(const localAngle of [0,45,90])for(const f of scene(prepared,a,false,{localAngle}).faces)points.push(...f.pts.map(raw));
  const crossing=prepared.local.panels.filter(p=>p.crossesGlobal);
  if(crossing.length)for(const a of [0,90])for(const localAngle of [0,90])for(const inner of [0,90,180])for(const f of scene(prepared,a,false,{localAngle,innerAngles:Object.fromEntries(crossing.map(p=>[panelKey(p),inner]))}).faces)points.push(...f.pts.map(raw));
  if(!points.length)points.push([0,0,0],[400,400,0]);
  const box=points.reduce((b,p)=>[Math.min(b[0],p[0]),Math.max(b[1],p[0]),Math.min(b[2],p[1]),Math.max(b[3],p[1])],[Infinity,-Infinity,Infinity,-Infinity]),[left,right,top,bottom]=box,scale=376/Math.max(right-left,bottom-top),cx=(left+right)/2,cy=(top+bottom)/2;
  return p=>{const q=raw(p);return [200+(q[0]-cx)*scale,200+(q[1]-cy)*scale,q[2]]};
 }
 function pick(current,project,point){
  let winner=null;
  for(const face of current.faces){const projected=face.pts.map(project),ids=G.triangulate(face.paper);for(let i=0;i<ids.length;i+=3){const tri=ids.slice(i,i+3),w=bary(point,...tri.map(j=>projected[j]));if(!w||w.some(v=>v<-1e-5))continue;const depth=tri.reduce((s,j,n)=>s+w[n]*projected[j][2],0);if(!winner||depth>winner.depth+EPS||Math.abs(depth-winner.depth)<=EPS&&((face.layer||0)>(winner.face.layer||0)||(face.layer||0)===(winner.face.layer||0)&&(face.order||0)>(winner.face.order||0))){winner={point:[0,1].map(k=>tri.reduce((s,j,n)=>s+w[n]*face.paper[j][k],0)),depth,face}}}}
  if(!winner){
   let nearest=6;
   for(const face of current.faces){const pts=face.pts.map(project);for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;if(length<EPS)continue;const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/length)),distance=Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy),depth=a[2]+t*(b[2]-a[2]);if(distance<nearest-EPS||Math.abs(distance-nearest)<EPS&&(!winner||depth>winner.depth)){nearest=distance;winner={point:face.paper[i].map((v,k)=>v+t*(face.paper[(i+1)%pts.length][k]-v)),depth,face}}}}
  }
  return winner;
 }
 function layers(current,project,a,b,kind='cut'){
  const lines=[];
  for(const face of current.faces){const screen=face.pts.map(project),part=segment(a,b,screen);if(!part||Math.abs(G.area(screen))<EPS)continue;
   const inverse=p=>{const ids=G.triangulate(face.paper);for(let i=0;i<ids.length;i+=3){const tri=ids.slice(i,i+3),w=bary(p,...tri.map(j=>screen[j]));if(w&&w.every(v=>v>=-1e-5))return [0,1].map(k=>Math.max(0,Math.min(400,Math.round(tri.reduce((s,j,n)=>s+w[n]*face.paper[j][k],0)*1e6)/1e6)))}return null};
   const ends=part.map(inverse);if(ends.every(Boolean)&&Math.hypot(ends[0][0]-ends[1][0],ends[0][1]-ends[1][1])>EPS)lines.push({kind,a:ends[0],b:ends[1]});
  }return T.merge(lines);
 }
 const api={prepare,scene,projector,pick,map,segment,trace,raw,layers,captureRemoval,panelKey,readyCount};root.PaperSurface=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
