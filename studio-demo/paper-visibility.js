(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry.js'):root.PaperGeometry,E=1e-7;
 function clean(poly){const p=poly.filter((q,i)=>!i||Math.hypot(q[0]-poly[i-1][0],q[1]-poly[i-1][1])>E);if(p.length>1&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<E)p.pop();return p}
 function clip(poly,distance){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),ia=da>=0,ib=db>=0;if(ia)out.push(a);if(ia!==ib){const t=da/(da-db);out.push(a.map((v,k)=>v+(b[k]-v)*t))}}return clean(out)}
 function intersect(a,b){let p=a;const sign=G.area(b)>=0?1:-1;for(let i=0;i<b.length&&p.length;i++)p=clip(p,q=>sign*G.cross(b[i],b[(i+1)%b.length],q));return p.length>=3&&Math.abs(G.area(p))>E?p:[]}
 function subtract(a,b){let remain=a;const result=[],sign=G.area(b)>=0?1:-1;for(let i=0;i<b.length&&remain.length;i++){const d=p=>sign*G.cross(b[i],b[(i+1)%b.length],p),outside=clip(remain,p=>-d(p));if(outside.length>=3&&Math.abs(G.area(outside))>E)result.push(outside);remain=clip(remain,d)}return result}
 function plane(points){const a=points[0];for(let i=1;i+1<points.length;i++){const b=points[i],c=points[i+1],det=G.cross(a,b,c);if(Math.abs(det)<E)continue;const x=((b[2]-a[2])*(c[1]-a[1])-(c[2]-a[2])*(b[1]-a[1]))/det,y=((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))/det;return {x,y,z:a[2]-x*a[0]-y*a[1]}}return null}
 const depth=(p,q)=>p.x*q[0]+p.y*q[1]+p.z;
 const rank=(a,b)=>(a.face.layer||0)-(b.face.layer||0)||a.order-b.order;
 function bounds(p){return [Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))]}
 function overlaps(a,b){return a[0]<b[2]-E&&b[0]<a[2]-E&&a[1]<b[3]-E&&b[1]<a[3]-E}
 function visible(scene,project){
  const items=scene.faces.map((face,order)=>{const points=face.pts.map(project),polygon=clean(points.map(p=>p.slice(0,2))),p=plane(points);return {face,order,points,polygon,plane:p,bounds:bounds(polygon),visible:p&&Math.abs(G.area(polygon))>E?[polygon]:[]}});
  for(const a of items){if(!a.visible.length)continue;for(const b of items){if(a===b||!b.plane||!overlaps(a.bounds,b.bounds))continue;let cover=intersect(a.polygon,b.polygon);if(!cover.length)continue;const dz=p=>depth(b.plane,p)-depth(a.plane,p),values=cover.map(dz);if(values.every(v=>Math.abs(v)<=E)){if(rank(b,a)<=0)continue}else{if(Math.max(...values)<=0)continue;cover=clip(cover,dz);if(cover.length<3||Math.abs(G.area(cover))<=E)continue}a.visible=a.visible.flatMap(poly=>overlaps(bounds(poly),bounds(cover))?subtract(poly,cover):[poly]);if(!a.visible.length)break}}
  return items;
 }
 const api={visible,depth,plane,intersect,subtract,rank};root.PaperVisibility=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
