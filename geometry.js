(function(root){
 'use strict';
 const eq=(a,b)=>a[0]===b[0]&&a[1]===b[1];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0]},0)/2;
 function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes}return yes}
 function intersects(a,b,c,d){const on=(a,b,p)=>Math.abs(cross(a,b,p))<1e-6&&p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1]);return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)}
 function validPanel(p){
  if(p.pts.length<3||Math.abs(area(p.pts))<20)return '轮廓面积太小，请画出有面积的纸片。';
  const [a,b]=p.hinge,sides=p.pts.map(q=>cross(a,b,q)).filter(v=>Math.abs(v)>1e-6);
  if(sides.some(v=>v*sides[0]<0))return '轮廓必须全部在折轴的一侧。';
  for(let i=0;i<p.pts.length;i++)for(let j=i+1;j<p.pts.length;j++){if(j===i+1||i===0&&j===p.pts.length-1)continue;if(intersects(p.pts[i],p.pts[(i+1)%p.pts.length],p.pts[j],p.pts[(j+1)%p.pts.length]))return '轮廓自相交，请删除交叉线。'}
  return null;
 }
 function recognize(lines){
  const key=p=>p.join(','),adj=new Map(),pts=new Map(),panels=[],errors=[];
  lines.filter(l=>l.kind==='cut').forEach(l=>{for(const p of [l.a,l.b]){pts.set(key(p),p);if(!adj.has(key(p)))adj.set(key(p),[])}adj.get(key(l.a)).push(key(l.b));adj.get(key(l.b)).push(key(l.a))});
  for(const fold of lines.filter(l=>l.kind!=='cut')){
   const from=key(fold.a),to=key(fold.b);let route=null,stack=[[from,[from]]];
   let budget=3000;while(stack.length&&budget--){const [at,path]=stack.pop();if(at===to){route=path;break}if(path.length>100)continue;for(const next of adj.get(at)||[])if(!path.includes(next))stack.push([next,[...path,next]])}
   if(!route||route.length<3){errors.push('折轴两端还没有用红色切割线连续连接。');continue}
   const panel={id:`纸片 ${panels.length+1}`,pts:route.map(k=>pts.get(k)),hinge:[fold.a,fold.b],kind:fold.kind};
   const error=validPanel(panel);if(error){errors.push(error);continue}
   if(panels.some(p=>p.pts.some(v=>inside(v,panel.pts))||panel.pts.some(v=>inside(v,p.pts))||p.pts.some((a,i)=>panel.pts.some((b,j)=>intersects(a,p.pts[(i+1)%p.pts.length],b,panel.pts[(j+1)%panel.pts.length]))))){errors.push('纸片轮廓重叠或相接；请为每片纸保留独立区域。');continue}
   panels.push(panel);
  }
  return {panels,errors};
 }
 function triangulate(poly){
  const ids=poly.map((_,i)=>i);if(area(poly)<0)ids.reverse();const out=[];
  while(ids.length>3){let clipped=false;for(let k=0;k<ids.length;k++){const ia=ids[(k+ids.length-1)%ids.length],ib=ids[k],ic=ids[(k+1)%ids.length],a=poly[ia],b=poly[ib],c=poly[ic];if(cross(a,b,c)<=1e-8)continue;
    if(ids.some(i=>i!==ia&&i!==ib&&i!==ic&&cross(a,b,poly[i])>=-1e-8&&cross(b,c,poly[i])>=-1e-8&&cross(c,a,poly[i])>=-1e-8))continue;
    out.push(ia,ib,ic);ids.splice(k,1);clipped=true;break}
   if(!clipped){const col=ids.findIndex((i,k)=>Math.abs(cross(poly[ids[(k+ids.length-1)%ids.length]],poly[i],poly[ids[(k+1)%ids.length]]))<1e-8);if(col>=0)ids.splice(col,1);else throw new Error('无法三角化轮廓');}
  }
  if(ids.length===3)out.push(...ids);return out;
 }
 function foldPoint(p,panel,degrees){
  const [a,b]=panel.hinge,dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
  const side=Math.sign(panel.pts.reduce((s,q)=>s+cross(a,b,q),0))||1;
  const t=degrees*Math.PI/180*side*(panel.kind==='mountain'?-1:1),c=Math.cos(t),s=Math.sin(t),vx=p[0]-a[0],vy=p[1]-a[1],dot=ux*vx+uy*vy;
  return [a[0]+vx*c+ux*dot*(1-c),a[1]+vy*c+uy*dot*(1-c),(ux*vy-uy*vx)*s];
 }
 const api={eq,cross,area,inside,intersects,validPanel,recognize,triangulate,foldPoint};root.PaperGeometry=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
