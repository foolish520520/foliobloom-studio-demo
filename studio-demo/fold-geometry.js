(function(root){
 'use strict';
 const EPS=1e-5,board=[[0,0],[400,0],[400,400],[0,400]];
 const near=(a,b)=>Math.abs(a-b)<EPS;
 function halfPlane(poly,coordinate,value,sign){
  const out=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],da=(a[coordinate]-value)*sign,db=(b[coordinate]-value)*sign;
   if(da>=-EPS)out.push(a);
   if((da>=-EPS)!==(db>=-EPS)){const t=da/(da-db);out.push(a.map((v,j)=>v+(b[j]-v)*t))}
  }
  return out.filter((p,i)=>!i||Math.hypot(p[0]-out[i-1][0],p[1]-out[i-1][1])>EPS);
 }
 function clip(poly,sign){return halfPlane(poly,1,0,sign)}
 const area=poly=>Math.abs(poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-p[1]*q[0]},0))/2;
 function crease(lines){
  const folds=lines.filter(l=>l.kind!=='cut');
  for(const line of folds){
   let [a,b]=[line.a,line.b];
   // Normalize direction so drawing the same crease backwards keeps the same folded side.
   if(a[0]>b[0]+EPS||(near(a[0],b[0])&&a[1]>b[1]))[a,b]=[b,a];
   const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<EPS)continue;
   const ux=dx/len,uy=dy/len,hits=[];
   for(let i=0;i<4;i++){
    const p=board[i],q=board[(i+1)%4],ex=q[0]-p[0],ey=q[1]-p[1],den=ux*ey-uy*ex;
    if(Math.abs(den)<EPS)continue;
    const ax=p[0]-a[0],ay=p[1]-a[1],t=(ax*ey-ay*ex)/den,s=(ax*uy-ay*ux)/den;
    if(s>=-EPS&&s<=1+EPS&&!hits.some(h=>near(h.t,t)))hits.push({t,p:[a[0]+t*ux,a[1]+t*uy]});
   }
   if(hits.length!==2)continue;hits.sort((x,y)=>x.t-y.t);
   const origin=hits[0].p,L=hits[1].t-hits[0].t;
   const toUV=p=>[(p[0]-origin[0])*ux+(p[1]-origin[1])*uy,-(p[0]-origin[0])*uy+(p[1]-origin[1])*ux];
   const ranges=folds.filter(l=>l.kind===line.kind&&Math.abs(toUV(l.a)[1])<EPS&&Math.abs(toUV(l.b)[1])<EPS).map(l=>[toUV(l.a)[0],toUV(l.b)[0]].sort((x,y)=>x-y)).sort((x,y)=>x[0]-y[0]);
   let end=0;for(const range of ranges){if(range[0]>end+EPS)break;end=Math.max(end,range[1])}
   if(end<L-EPS)continue;
   const sides=board.map(p=>toUV(p)[1]);if(!sides.some(v=>v>EPS)||!sides.some(v=>v<-EPS))continue;
   return {a:origin,b:hits[1].p,ux,uy,L,line,toUV,toXY:(u,v,z=0)=>[origin[0]+u*ux-v*uy,origin[1]+u*uy+v*ux,z]};
  }
  return null;
 }
 function coverage(lines,axis,v,u0,u1,kind){
  const ranges=lines.filter(l=>l.kind===kind).map(l=>[axis.toUV(l.a),axis.toUV(l.b)]).filter(([a,b])=>near(a[1],v)&&near(b[1],v)).map(([a,b])=>[Math.min(a[0],b[0]),Math.max(a[0],b[0])]).sort((a,b)=>a[0]-b[0]);
  let end=u0;for(const [lo,hi]of ranges){if(hi<end-EPS)continue;if(lo>end+EPS)break;end=Math.max(end,hi)}
  return end>=u1-EPS;
 }
 function analyze(lines){
  const axis=crease(lines);if(!axis)return null;
  const expanded=[],errors=[],columns=new Map(),partial=[],candidates=[],tabs=[];
  lines.forEach((line,source)=>{
   if(line.kind!=='cut')return;
   const a=axis.toUV(line.a),b=axis.toUV(line.b);expanded.push({...line,source});
   const segments=[[a,b]];
   if(line.through&&a[1]*b[1]>=-EPS){const ma=[a[0],-a[1]],mb=[b[0],-b[1]];segments.push([ma,mb]);expanded.push({...line,a:axis.toXY(...ma).slice(0,2),b:axis.toXY(...mb).slice(0,2),source,mirror:true})}
   if(!near(a[0],b[0]))return;
   const key=a[0].toFixed(5);if(!columns.has(key))columns.set(key,[]);
   for(const segment of segments)columns.get(key).push(segment.map(p=>p[1]).sort((x,y)=>x-y));
  });
  const groups=new Map();
  columns.forEach((ranges,key)=>{
   ranges.sort((a,b)=>a[0]-b[0]);const merged=[];
   for(const [lo,hi]of ranges){const last=merged[merged.length-1];if(last&&lo<=last[1]+EPS)last[1]=Math.max(last[1],hi);else merged.push([lo,hi])}
   const span=merged.find(([a,b])=>a<=EPS&&b>=-EPS);if(!span)return;
   const [lo,hi]=span,u=Number(key);
   if(lo<-EPS&&hi>EPS){const key=lo.toFixed(5)+':'+hi.toFixed(5);if(!groups.has(key))groups.set(key,{lo,hi,positions:[]});groups.get(key).positions.push(u)}
   else if(Math.max(-lo,hi)>EPS)partial.push({u,depth:Math.max(-lo,hi)});
  });
  groups.forEach(({lo,hi,positions})=>{
   positions=[...new Set(positions)].sort((a,b)=>a-b);
   for(let i=0;i+1<positions.length;i+=2){
    const u0=positions[i],u1=positions[i+1],uv=[[u0,lo],[u1,lo],[u1,hi],[u0,hi]];
    if(uv.map(p=>axis.toXY(...p)).some(p=>p[0]<-EPS||p[0]>400+EPS||p[1]<-EPS||p[1]>400+EPS))continue;
    if(candidates.some(t=>u0<t.u1-EPS&&u1>t.u0+EPS)){errors.push('重叠或嵌套的纸带暂不参与联动，原线条已保留。');continue}
    const opposite=axis.line.kind==='valley'?'mountain':'valley';
    const middleLines=lines.filter(l=>l.kind===opposite).map(l=>[axis.toUV(l.a),axis.toUV(l.b)]).filter(([a,b])=>near(a[1],b[1])&&a[1]>lo+EPS&&a[1]<hi-EPS);
    const middle=middleLines.find(([a])=>coverage(lines,axis,a[1],u0,u1,opposite));
    const missing=[];
    if(!coverage(lines,axis,hi,u0,u1,axis.line.kind))missing.push('前端'+(axis.line.kind==='valley'?'谷折':'山折'));
    if(!coverage(lines,axis,lo,u0,u1,axis.line.kind))missing.push('后端'+(axis.line.kind==='valley'?'谷折':'山折'));
    if(!middle)missing.push('中间'+(opposite==='mountain'?'山折':'谷折'));
    const tab={u0,u1,frontDepth:hi,backDepth:-lo,middle:middle?middle[0][1]:0,d:hi,uv,missing};
    candidates.push(tab);if(!missing.length)tabs.push(tab);
   }
  });
  return {axis,tabs,candidates,partial,errors,expanded,front:clip(board.map(axis.toUV),1),back:clip(board.map(axis.toUV),-1)};
 }
 function maxAngle(data){
  return Math.min(180,...(data.mechanisms||[]).filter(m=>m.maxAngle>0).map(m=>m.maxAngle),...data.tabs.map(t=>{
   const a=t.frontDepth,b=t.backDepth,R=a-t.middle,S=b+t.middle,min=Math.abs(R-S);
   return min<=Math.abs(a-b)+EPS?180:Math.acos(Math.max(-1,Math.min(1,(min*min-a*a-b*b)/(2*a*b))))*180/Math.PI;
  }));
 }
 function pose(data,degrees,popped){
  const rad=degrees*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad),sign=data.axis.line.kind==='mountain'?-1:1,axis=data.axis;
  const front=(u,v)=>axis.toXY(u,v),back=(u,v)=>axis.toXY(u,v*c,-v*s*sign);
  const centers=new Map();
  if(popped)for(const t of data.tabs){
   const a=t.frontDepth,b=t.backDepth,R=a-t.middle,S=b+t.middle,dx=-b*c-a,dz=b*s,D=Math.hypot(dx,dz);
   if(degrees>maxAngle({tabs:[t]})+1e-4)throw new Error('当前折痕无法合拢到这个角度');
   if(D<EPS){centers.set(t,[a+R,0]);continue}
   const ux=dx/D,uz=dz/D,q=(R*R-S*S+D*D)/(2*D),h=Math.sqrt(Math.max(0,R*R-q*q));
   centers.set(t,[a+q*ux+h*uz,q*uz-h*ux]);
  }
  const tabPoint=(t,u,v)=>{
   if(!popped)return v>=0?front(u,v):back(u,v);
   const [x,z]=centers.get(t);
   if(v>=t.middle){const k=(v-t.middle)/(t.frontDepth-t.middle);return axis.toXY(u,x+(t.frontDepth-x)*k,z*(1-k)*sign)}
   const k=(v+t.backDepth)/(t.middle+t.backDepth);
   return axis.toXY(u,-t.backDepth*c+(x+t.backDepth*c)*k,(t.backDepth*s+(z-t.backDepth*s)*k)*sign);
  };
  return {front,back,tabPoint};
 }
 function mesh(data,degrees,popped){
  const transforms=pose(data,degrees,popped),faces=[];
  for(const [poly,side,transform]of [[data.front,1,transforms.front],[data.back,-1,transforms.back]]){
   const bounds=[...new Set([...poly.map(p=>p[0]),...data.tabs.flatMap(t=>[t.u0,t.u1])])].sort((a,b)=>a-b);
   for(let i=1;i<bounds.length;i++){
    const lo=bounds[i-1],hi=bounds[i];if(hi-lo<EPS)continue;
    let cell=halfPlane(halfPlane(poly,0,lo,1),0,hi,-1);
    const tab=data.tabs.find(t=>(lo+hi)/2>t.u0-EPS&&(lo+hi)/2<t.u1+EPS);
    if(tab)cell=halfPlane(cell,1,side===1?tab.frontDepth:-tab.backDepth,side);
    if(cell.length>=3&&area(cell)>EPS)faces.push({id:side===1?'front-page':'back-page',uv:cell,pts:cell.map(p=>transform(...p))});
   }
  }
  data.tabs.forEach((t,index)=>{
   for(const side of [1,-1]){
    const mid=popped?t.middle:0,v=side===1?t.frontDepth:-t.backDepth,uv=[[t.u0,mid],[t.u1,mid],[t.u1,v],[t.u0,v]];
    faces.push({id:side===1?'strip-front':'strip-back',index,uv,pts:uv.map(p=>transforms.tabPoint(t,...p))});
   }
  });
  return {faces,pose:transforms};
 }
 const api={crease,analyze,pose,clip,mesh,area,maxAngle};root.FoldGeometry=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
