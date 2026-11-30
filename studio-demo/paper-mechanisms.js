(function(root){
 'use strict';
 const G=typeof module!=='undefined'?require('./geometry'):root.PaperGeometry;
 const T=typeof module!=='undefined'?require('./paper-topology'):root.PaperTopology;
 const EPS=1e-5,sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a);
 function rotate(p,a,b,t){const d=sub(b,a),u=mul(d,1/norm(d)),v=sub(p,a),c=Math.cos(t),s=Math.sin(t),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];return add(a,add(add(mul(v,c),mul(cross,s)),mul(u,dot(u,v)*(1-c))))}
 function covered(lines,a,b,kind){const d=sub(b,a),L=norm(d);if(L<EPS)return false;const ranges=lines.filter(l=>l.kind===kind&&Math.abs(G.cross(a,b,l.a))<EPS*L&&Math.abs(G.cross(a,b,l.b))<EPS*L).map(l=>[dot(sub(l.a,a),d)/(L*L),dot(sub(l.b,a),d)/(L*L)].sort((x,y)=>x-y)).sort((x,y)=>x[0]-y[0]);let end=0;for(const [lo,hi] of ranges){if(hi<end-EPS)continue;if(lo>end+EPS)break;end=Math.max(end,hi)}return end>1-EPS}
 const same=(a,b)=>norm(sub(a,b))<EPS;
 const sameEdge=(a,b)=>same(a[0],b[0])&&same(a[1],b[1])||same(a[0],b[1])&&same(a[1],b[0]);
 function recognize(lines,fold){
  if(!fold)return [];
  const axis=fold.axis,opposite=axis.line.kind==='valley'?'mountain':'valley',faces=T.regions(lines.map(l=>({...l,kind:'cut'}))),halves=[];
  for(const r of faces){const hinges=[],centers=[];let valid=true;
   for(let i=0;i<r.poly.length;i++){const a=r.poly[i],b=r.poly[(i+1)%r.poly.length];if(covered(lines,a,b,'cut'))continue;
    if(Math.abs(axis.toUV(a)[1])<EPS&&Math.abs(axis.toUV(b)[1])<EPS&&covered(lines,a,b,opposite))centers.push([a,b]);
    else if(covered(lines,a,b,axis.line.kind)&&Math.abs(axis.toUV(a)[1])>EPS&&Math.abs(axis.toUV(b)[1])>EPS)hinges.push([a,b]);
    else valid=false;
   }
   if(valid&&centers.length===1&&hinges.length===1)halves.push({poly:r.poly,hinge:hinges[0],center:centers[0]});
  }
  const out=[];
  for(let i=0;i<halves.length;i++)for(let j=0;j<i;j++){const a=halves[j],b=halves[i];if(!sameEdge(a.center,b.center))continue;
   if(fold.tabs.some(t=>[...a.poly,...b.poly].every(p=>{const [u,v]=axis.toUV(p);return u>=t.u0-EPS&&u<=t.u1+EPS&&v>=-t.backDepth-EPS&&v<=t.frontDepth+EPS})))continue;
   const mechanism={halves:[a,b],center:a.center,key:'mechanism:'+a.center.flat().join(','),cache:new Map()};
   mechanism.maxAngle=180;let previous=0,failed=null;
   for(const degrees of [1,5,15,30,45,60,75,90,105,120,135,150,165,179.9,180]){if(!solve(mechanism,axis,degrees)){mechanism.maxAngle=previous;failed=degrees;break}previous=degrees}
   if(mechanism.maxAngle>0&&failed!==null){let lo=mechanism.maxAngle,hi=failed;for(let k=0;k<12;k++){const mid=(lo+hi)/2;if(solve(mechanism,axis,mid))lo=mid;else hi=mid}mechanism.maxAngle=Math.floor(lo*10)/10}
   out.push(mechanism);
  }
  return out;
 }
 function solve(m,axis,degrees){
  if(degrees<1e-7)return {map:(index,p)=>[...p,0],angles:[0,0],error:0};
  const key=degrees.toFixed(6);if(m.cache.has(key))return m.cache.get(key);
  const rad=degrees*Math.PI/180,sign=axis.line.kind==='mountain'?-1:1;
  const base=p=>{const [u,v]=axis.toUV(p);return v<0?axis.toXY(u,v*Math.cos(rad),-v*Math.sin(rad)*sign):[...p,0]};
  const hinges=m.halves.map(h=>h.hinge.map(base));
  const map=(i,p,t)=>rotate(base(p),...hinges[i],t);
  const residual=t=>m.center.flatMap(p=>sub(map(0,p,t[0]),map(1,p,t[1])));
  const candidates=[],limit=degrees>179?solve(m,axis,179):null;
  // A completely closed spherical linkage is underdetermined. Follow its open
  // branch to the endpoint instead of selecting an arbitrary closed solution.
  const seeds=limit?[limit.angles]:[[1,1],[-1,-1],[2,2],[-2,-2],[1,-1],[-1,1],[2,-2],[-2,2]];
  for(const seed of seeds){
   let t=seed.slice();
   for(let k=0;k<60;k++){const r=residual(t);if(norm(r)<1e-7)break;const h=1e-5,cols=[0,1].map(i=>{const q=t.slice();q[i]+=h;return mul(sub(residual(q),r),1/h)}),A=dot(cols[0],cols[0])+1e-8,B=dot(cols[0],cols[1]),D=dot(cols[1],cols[1])+1e-8,C=-dot(cols[0],r),E=-dot(cols[1],r),det=A*D-B*B;if(Math.abs(det)<1e-15)break;const delta=[(C*D-E*B)/det,(E*A-C*B)/det];let scale=1;while(scale>1/128){const q=t.map((v,i)=>v+Math.max(-.5,Math.min(.5,delta[i]))*scale);if(norm(residual(q))<norm(r)){t=q;break}scale/=2}if(scale<=1/128)break}
   const error=norm(residual(t));if(error>1e-4)continue;
   const moved=m.center.map(p=>norm(sub(map(0,p,t[0]),base(p)))).reduce((s,v)=>s+v,0);if(moved<1e-4)continue;
   const score=m.center.reduce((s,p)=>s+map(0,p,t[0])[2]*sign,0);candidates.push({t,error,score});
  }
  candidates.sort((a,b)=>b.score-a.score);const c=candidates[0],result=c?{map:(i,p)=>map(i,p,c.t[i]),angles:c.t,error:c.error}:null;m.cache.set(key,result);return result;
 }
 const api={recognize,solve,rotate,covered};root.PaperMechanisms=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
