(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry'):root.PaperGeometry,T=typeof module!=='undefined'?require('./paper-topology'):root.PaperTopology,F=typeof module!=='undefined'?require('./fold-geometry'):root.FoldGeometry;
 const E=1e-6,board=[[0,0],[400,0],[400,400],[0,400]];
 const triangles=p=>{const ids=G.triangulate(p);return Array.from({length:ids.length/3},(_,i)=>ids.slice(i*3,i*3+3).map(j=>p[j]))};
 function clip(poly,a,b,keep){const out=[],sign=keep?1:-1;for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],x=G.cross(a,b,p)*sign,y=G.cross(a,b,q)*sign;if(x>=-E)out.push(p);if((x>=-E)!==(y>=-E)){const t=x/(x-y);out.push(p.map((v,k)=>v+(q[k]-v)*t))}}return out.filter((p,i)=>!i||Math.hypot(p[0]-out[i-1][0],p[1]-out[i-1][1])>E)}
 function difference(cells,poly){for(let tri of triangles(poly)){if(G.area(tri)<0)tri=[...tri].reverse();cells=cells.flatMap(cell=>{let remain=cell;const parts=[];for(let i=0;i<3&&remain.length>=3;i++){const p=clip(remain,tri[i],tri[(i+1)%3],false);if(p.length>=3&&Math.abs(G.area(p))>E)parts.push(p);remain=clip(remain,tri[i],tri[(i+1)%3],true)}return parts})}return cells}
 function contains(l,p){const dx=l.b[0]-l.a[0],dy=l.b[1]-l.a[1],n=dx*dx+dy*dy,t=((p[0]-l.a[0])*dx+(p[1]-l.a[1])*dy)/n;return n>E&&Math.abs(G.cross(l.a,l.b,p))<E*Math.sqrt(n)&&t>=-E&&t<=1+E}
 function spineAxis(lines){
  const continuous=F.crease(lines);
  if(continuous)return continuous;
  // Two outer valley segments can establish an axis without adding a fold between them.
  const valleys=lines.filter(line=>line.kind==='valley');
  for(const along of [0,1]){
   const across=1-along;
   const candidates=[];
   for(const line of valleys){
    if(Math.abs(line.a[across]-line.b[across])>E)continue;
    const constant=line.a[across];
    const ends=[line.a[along],line.b[along]].sort((a,b)=>a-b);
    if(Math.abs(ends[0])>E||ends[1]<=E)continue;
    if(!valleys.some(other=>{
     const opposite=[other.a[along],other.b[along]].sort((a,b)=>a-b);
     return Math.abs(other.a[across]-constant)<=E&&Math.abs(other.b[across]-constant)<=E
       &&Math.abs(opposite[1]-400)<=E&&opposite[0]>=ends[1]-E&&opposite[0]<400-E;
    }))continue;
    if(candidates.some(candidate=>Math.abs(candidate.a[across]-constant)<=E))continue;
    const a=[constant,constant],b=[constant,constant];
    a[along]=0;b[along]=400;
    candidates.push({kind:'valley',a,b});
   }
   if(candidates.length) {
    // Ambiguous axes require an explicit spine instead of guessing.
    if(candidates.length!==1||lines.some(line=>line.kind!=='cut'&&Math.abs(line.a[across]-line.b[across])>E))return null;
    return F.crease(candidates);
   }
  }
  return null;
 }
 function compile(lines,removedAreas=[]){
  const axis=spineAxis(lines),errors=[],warnings=[],nodes=[],hinges=[];const result={axis,nodes,hinges,errors,warnings,valid:false,root:0};
  if(!axis){errors.push({code:'spine',message:'先画一条贯穿整张材料的中缝脊线。'});return result}
  if(axis.line.kind!=='valley')errors.push({code:'spine-kind',message:'90°建筑的中缝脊线应标为谷折；整纸山折可在自由切折中使用。'});
  const folds=lines.filter(l=>l.kind!=='cut');
  const angled=folds.filter(l=>Math.abs(axis.toUV(l.a)[1]-axis.toUV(l.b)[1])>1e-4);
  if(angled.length)errors.push({code:'angled',message:'90°建筑要求折痕平行于脊线；斜折痕可保留在自由切折模式。',sources:angled.map(l=>lines.indexOf(l))});
  if(lines.length>400){errors.push({code:'size',message:'本轮建筑结构检查最多处理400条线，请拆分大型工程。'});return result}
  const loops=T.regions(lines.map(l=>({...l,kind:'cut'})));
  for(const loop of loops){let cells=triangles(loop.poly);for(const child of loops.filter(c=>c.area<loop.area-E)){const p=triangles(child.poly)[0].reduce((s,q)=>s.map((v,i)=>v+q[i]/3),[0,0]);if(G.inside(p,loop.poly))cells=difference(cells,child.poly)}for(const hole of removedAreas)cells=difference(cells,hole);if(cells.length)nodes.push({id:'面板 '+(nodes.length+1),poly:loop.poly,cells,k:null,offset:null})}
  const locate=p=>nodes.findIndex(n=>n.cells.some(c=>G.inside(p,c)));
  const seen=new Set();
  for(const segment of T.normalize(lines).filter(l=>l.kind!=='cut')){
   const key=T.key(segment.a)<T.key(segment.b)?T.key(segment.a)+'|'+T.key(segment.b):T.key(segment.b)+'|'+T.key(segment.a);if(seen.has(key))continue;seen.add(key);
   const matching=lines.filter(l=>contains(l,segment.a)&&contains(l,segment.b));if(matching.some(l=>l.kind==='cut'))continue;
   const candidates=matching.filter(l=>l.kind!=='cut').sort((a,b)=>Math.hypot(a.b[0]-a.a[0],a.b[1]-a.a[1])-Math.hypot(b.b[0]-b.a[0],b.b[1]-b.a[1])),effective=candidates[0];if(!effective)continue;
   const shortest=Math.hypot(effective.b[0]-effective.a[0],effective.b[1]-effective.a[1]);if(candidates.some(l=>l.kind!==effective.kind&&Math.abs(Math.hypot(l.b[0]-l.a[0],l.b[1]-l.a[1])-shortest)<E)){errors.push({code:'kind-conflict',message:'同一折边同时标为山折和谷折，请选定一种。'});continue}
   const [u,v]=axis.toUV(segment.a),uvb=axis.toUV(segment.b);if(Math.abs(v-uvb[1])>1e-4)continue;const mid=(u+uvb[0])/2,positive=locate(axis.toXY(mid,v+.002).slice(0,2)),negative=locate(axis.toXY(mid,v-.002).slice(0,2));
   if(positive<0||negative<0)continue;
   if(positive===negative){warnings.push({code:'loose-crease',message:'有折痕尚未将面板分开；检查其端点是否接到切口、折边或材料边界。',source:lines.indexOf(effective)});continue}
   const duplicate=hinges.find(h=>h.positive===positive&&h.negative===negative&&h.kind===effective.kind&&Math.abs(h.v-v)<E);
   const part={a:segment.a,b:segment.b,source:lines.indexOf(effective)};
   if(duplicate){duplicate.segments.push(part);continue}
   hinges.push({id:'折边 '+(hinges.length+1),positive,negative,kind:effective.kind,v,segments:[part],source:part.source});
  }
  if(!nodes.length){errors.push({code:'empty',message:'没有剩余材料。'});return result}
  const positive=nodes.map((n,i)=>({i,area:n.cells.reduce((s,c)=>s+Math.abs(G.area(c)),0),side:n.cells.some(c=>c.some(p=>axis.toUV(p)[1]>E))})).filter(n=>n.side).sort((a,b)=>b.area-a.area);result.root=positive[0]?.i||0;
  const adjacency=nodes.map(()=>[]);hinges.forEach((h,i)=>{adjacency[h.positive].push(i);adjacency[h.negative].push(i)});
  const queue=[result.root];nodes[result.root].k=0;nodes[result.root].offset=[0,0];
  const rotation=k=>[Math.cos(k*Math.PI/2),Math.sin(k*Math.PI/2)];
  while(queue.length){const at=queue.shift(),parent=nodes[at];for(const hi of adjacency[at]){const h=hinges[hi],next=at===h.positive?h.negative:h.positive,delta=(h.kind==='valley'?-1:1)*(at===h.positive?1:-1),k=parent.k+delta,rp=rotation(parent.k),rc=rotation(k),offset=parent.offset.map((v,i)=>v+h.v*(rp[i]-rc[i]));
    if(nodes[next].k===null){Object.assign(nodes[next],{k,offset,parent:at,parentHinge:hi});queue.push(next)}
    else if(nodes[next].k!==k||Math.hypot(...nodes[next].offset.map((v,i)=>v-offset[i]))>1e-4){if(!errors.some(e=>e.code==='closure'&&e.hinge===hi))errors.push({code:'closure',hinge:hi,message:h.id+'的两侧无法保持连接：检查山谷方向、台阶深度和相邻折边间距。'})}
  }}
  const disconnected=nodes.filter(n=>n.k===null);if(disconnected.length)errors.push({code:'disconnected',message:'有 '+disconnected.length+' 块材料未连接到主体；独立切下的纸片请先移除，或补留连接筋。'});
  if(nodes.some(n=>n.k!==null&&![0,-1].includes(n.k)))errors.push({code:'orientation',message:'此折痕组合超出当前正交平行折范围；可回自由切折检查。'});
  if(warnings.length)errors.push({code:'incomplete-creases',message:'有未接通的折痕，暂不生成完整建筑折叠步骤。'});
  result.baseBack=hinges.find(h=>h.kind==='valley'&&Math.abs(h.v)<E&&h.positive===result.root)?.negative;
  result.foldEdges=nodes.map(()=>[]);
  for(const hinge of hinges)for(const part of hinge.segments){
   const edge={...part,kind:hinge.kind,original:lines[part.source]};
   result.foldEdges[hinge.positive].push(edge);
   result.foldEdges[hinge.negative].push(edge);
  }
  result.valid=!errors.length;result.cycles=hinges.length-nodes.length+1;return result;
 }
 function scene(model,foldAmount){
  if(!model.valid)throw Error('OA structure is not valid');const radians=foldAmount*Math.PI/180,offsets=new Map([[model.root,[0,0]]]),queue=[model.root],visited=new Set([model.root]);
  while(queue.length){const at=queue.shift(),parent=model.nodes[at];for(const h of model.hinges){if(h.positive!==at&&h.negative!==at)continue;const next=h.positive===at?h.negative:h.positive;if(visited.has(next))continue;const child=model.nodes[next],o=offsets.get(at),offset=[0,1].map(i=>o[i]+h.v*((i?Math.sin:Math.cos)(parent.k*radians)-(i?Math.sin:Math.cos)(child.k*radians)));offsets.set(next,offset);visited.add(next);queue.push(next)}}
  const map=(index,p)=>{const [u,v]=model.axis.toUV(p),n=model.nodes[index],o=offsets.get(index);return model.axis.toXY(u,v*Math.cos(n.k*radians)+o[0],v*Math.sin(n.k*radians)+o[1])};
  const faces=model.nodes.flatMap((n,index)=>n.cells.map((paper,cell)=>({id:index===model.root?'front-page':index===model.baseBack?'back-page':n.k===-1?'oa-wall':'oa-panel',node:index,panelKey:n.id,paper,pts:paper.map(p=>map(index,p)),layer:n.k===-1?3:1,order:index*1000+cell})));
  return {faces,angle:foldAmount,enabled:true,oa:true,map,foldEdges:model.foldEdges};
 }
 const api={compile,scene};root.PaperOA=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
