(()=>{
'use strict';
const G=PaperGeometry,F=FoldGeometry,SF=PaperSurface,T=PaperTopology,RV=PaperVisibility,NS='http://www.w3.org/2000/svg';
const $=s=>document.querySelector(s),paper=$('#paper'),canvas=$('#model');
const modelColors={cut:'#9e554d',valley:'#4d6c57',mountain:'#49678e'};
const colors={cut:'#d34e43',valley:'#23845b',mountain:'#3167c8'};
const selectionColors={cut:'#a63f36',valley:'#216b4a',mountain:'#28549a'};
const templates={
 blank:{title:'空白创作',paths:[]},
 building:{title:'建筑立体书',paths:[[[100,320],[100,200],[140,200],[140,160],[180,160],[180,200],[220,200],[220,160],[260,160],[260,200],[300,200],[300,320]]]},
 landscape:{title:'层叠山景',paths:[[[60,140],[60,100],[100,40],[140,100],[180,60],[220,100],[260,40],[300,100],[340,140]],[[80,240],[80,220],[140,160],[200,220],[260,160],[320,220],[320,240]],[[100,340],[100,320],[140,280],[180,300],[220,260],[280,320],[300,340]]]},
 flower:{title:'花卉贺卡',paths:[[[180,340],[180,300],[140,300],[100,260],[140,260],[180,280],[180,220],[140,220],[100,180],[100,140],[140,140],[140,100],[180,60],[220,60],[260,100],[260,140],[300,140],[300,180],[260,220],[220,220],[220,260],[260,240],[300,240],[260,280],[220,280],[220,340]]]}
};
let active='blank',lines=[],history=[],kind='valley',mode='draw',angle=0,secondAngle=0,localAngle=0,innerAngles={},removed=[],removedAreas=[],removedCount=0,enabled=false,start=null,hover=null,selected=-1;
let startScreen=null,storageError=false,redoHistory=[],rangeEdit=null,animationTarget=null;
let prepared,projection,currentProjection,currentScene,revision=0,gesture=null,ignoreClick=0,animation=0;
const homeYaw=-1.90,homePitch=1.0;
let orbit=null,yaw=homeYaw,pitch=homePitch,viewPan=[0,0],viewZoom=1,viewCenter=[200,200,0],viewRadius=310;
const drafts=new Map();
let skin=null,lineSerial=0,projectTitle='';
let workflow=null,workflowSettings={oaActive:false,preventCrossing:true,widthMm:200};
const clone=value=>JSON.parse(JSON.stringify(value));
const snapshot=()=>({title:projectTitle,lines:clone(lines),angle,secondAngle,localAngle,innerAngles:clone(innerAngles),removed:[],removedAreas:clone(removedAreas),removedCount,enabled,workflowSettings:clone(workflowSettings)});
function restore(h){projectTitle=typeof h.title==='string'?h.title.slice(0,80):'';workflowSettings={oaActive:false,preventCrossing:true,widthMm:200,...h.workflowSettings};lines=T.migrate(clone(h.lines),F);angle=Number(h.angle)||0;secondAngle=Number(h.secondAngle)||0;localAngle=Number(h.localAngle)||0;innerAngles=clone(h.innerAngles||{});removed=Array.isArray(h.removed)?h.removed.filter(x=>typeof x==='string'):[];removedAreas=clone(h.removedAreas||[]);removedCount=h.removedCount??(removed.length||removedAreas.length);enabled=!!h.enabled&&!workflowSettings.oaActive}
function settleMotion(){cancelAnimationFrame(animation);if(animationTarget!==null){angle=animationTarget;animationTarget=null}}
function pushHistory(before){history.push(before);if(history.length>80)history.shift();redoHistory=[]}
function finishRange(){if(!rangeEdit)return;const before=rangeEdit.before;rangeEdit=null;if(JSON.stringify(before)!==JSON.stringify(snapshot()))pushHistory(before)}
function beginRange(id){settleMotion();if(rangeEdit?.id!==id){finishRange();rangeEdit={id,before:snapshot()}}}
function save(){settleMotion();finishRange();pushHistory(snapshot())}
function setPaperWidth(widthMm){
 if(!Number.isFinite(widthMm)||widthMm<50||widthMm>280)return false;
 if(widthMm===workflowSettings.widthMm)return true;
 save();
 workflowSettings={...workflowSettings,widthMm};
 render();
 return true;
}
function persist(){try{drafts.set(active,snapshot());localStorage.setItem('paper-studio-manual-v3',JSON.stringify({active,drafts:[...drafts]}));storageError=false}catch{storageError=true}$('#saveStatus').textContent=storageError?'自动保存失败，请点“保存 JSON”备份当前纸样。':'草稿已保存在此浏览器，可用 JSON 文件备份。';$('#saveStatus').style.color=storageError?'#a6382b':''}
function prepare(){workflow?.invalidate();lines=T.migrate(lines,F);const ids=new Set();for(const l of lines){if(!/^L[0-9]+$/.test(l.id||'')||ids.has(l.id)){do{l.id='L'+String(++lineSerial).padStart(3,'0')}while(ids.has(l.id))}lineSerial=Math.max(lineSerial,Number(l.id.slice(1)));ids.add(l.id)}prepared=SF.prepare(lines,removed,removedAreas);removedAreas=clone(prepared.removedAreas);removed=[];const activeKeys=new Set(prepared.local.panels.filter(p=>p.crossesGlobal).map(SF.panelKey));innerAngles=Object.fromEntries(Object.entries(innerAngles).filter(([key])=>activeKeys.has(key)));projection=SF.projector(prepared);if(!SF.readyCount(prepared.fold))enabled=false;revision++;angle=Math.max(0,Math.min(limits(),angle));secondAngle=prepared.axes.length===2&&angle>=179.5?Math.max(0,Math.min(180,secondAngle)):0;localAngle=Math.max(0,Math.min(90,localAngle));if(secondAngle>0){localAngle=0;enabled=false}}
function validateState(data){
 if(data.workflowSettings!==undefined){const w=data.workflowSettings;if(!w||typeof w!=='object'||Array.isArray(w)||w.oaActive!==undefined&&typeof w.oaActive!=='boolean'||w.preventCrossing!==undefined&&typeof w.preventCrossing!=='boolean'||w.widthMm!==undefined&&(!Number.isFinite(w.widthMm)||w.widthMm<50||w.widthMm>280))throw Error('workflow');}
 const point=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=400);
 if(!data||!Array.isArray(data.lines)||data.lines.length>1000||data.lines.some(l=>!l||!['cut','valley','mountain'].includes(l.kind)||!point(l.a)||!point(l.b)||Math.hypot(l.a[0]-l.b[0],l.a[1]-l.b[1])<1e-6))throw Error('lines');
 for(const [name,max]of [['angle',180],['secondAngle',180],['localAngle',90]])if(data[name]!==undefined&&(!Number.isFinite(data[name])||data[name]<0||data[name]>max))throw Error('angle');
 if(data.removed!==undefined&&(!Array.isArray(data.removed)||data.removed.length>1000||data.removed.some(k=>typeof k!=='string'||k.length>50000)))throw Error('removed');
 if(data.innerAngles!==undefined&&(!data.innerAngles||Array.isArray(data.innerAngles)||typeof data.innerAngles!=='object'||Object.keys(data.innerAngles).length>1000||Object.entries(data.innerAngles).some(([k,v])=>k.length>200||!Number.isFinite(v)||v<0||v>180)))throw Error('innerAngles');
 if(data.secondAngle>0&&Object.keys(data.innerAngles||{}).length)throw Error('incompatible-folds');
 const holes=data.removedAreas||[];if(!Array.isArray(holes)||holes.length>5000)throw Error('holes');let vertices=0;
 for(const poly of holes){if(!Array.isArray(poly)||poly.length<3||poly.length>256||poly.some(p=>!point(p))||Math.abs(G.area(poly))<1e-7)throw Error('polygon');vertices+=poly.length;if(vertices>50000)throw Error('size');for(let i=0;i<poly.length;i++)for(let j=i+1;j<poly.length;j++){if(j===i+1||i===0&&j===poly.length-1)continue;if(G.intersects(poly[i],poly[(i+1)%poly.length],poly[j],poly[(j+1)%poly.length]))throw Error('self-intersection')}G.triangulate(poly)}
 if(data.removedCount!==undefined&&(!Number.isInteger(data.removedCount)||data.removedCount<0||data.removedCount>5000))throw Error('count');
 SF.prepare(data.lines,data.removed||[],holes);return data;
}

function element(name,attrs={},text=''){const e=document.createElementNS(NS,name);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);e.textContent=text;return e}
function faceColor(face){return face.id==='strip-front'||face.id==='panel'||face.id==='mechanism-front'||face.id==='oa-panel'?'#edc990':face.id==='strip-back'?'#f4dfb9':face.id==='back-page'?'#e0ecdf':'#fffdf4'}
function modelPaperColor(face){
 const [a,b,c]=face.pts;
 if(!c)return '#ede1ca';
 const u=b.map((v,i)=>v-a[i]),v=c.map((n,i)=>n-a[i]);
 const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 const length=Math.hypot(...normal)||1;
 const light=.80+.20*Math.abs((normal[0]*.28+normal[1]*.38+normal[2]*.88)/length);
 return '#'+[250,237,212].map(channel=>Math.round(channel*light).toString(16).padStart(2,'0')).join('');
}
function path(points){return points.map(p=>p[0].toFixed(3)+','+p[1].toFixed(3)).join(' ')}
const paperBorders = [[0,0],[400,0],[400,400],[0,400]].map((a,i,corners)=>({a,b:corners[(i+1)%corners.length]}));
const paperLineHits=[];
function svgScene(svg,scene,project,grid=false,source=prepared,highlight=[],ordered=RV.visible(scene,project),showLines=true){
 const defs=element('defs'),nodes=[defs];
 for(const item of ordered){
  if(!item.visible.length)continue;const {face,points}=item,clipID=svg.id+'-visible-'+item.order,mask=element('clipPath',{id:clipID,clipPathUnits:'userSpaceOnUse'});for(const poly of item.visible)mask.append(element('polygon',{points:path(poly)}));defs.append(mask);
  const group=element('g',{'data-face':face.id,'data-region':face.region,'clip-path':'url(#'+clipID+')'});
  group.append(element('polygon',{points:path(points),fill:skin&&!grid?modelPaperColor(face):faceColor(face),stroke:'none','data-surface':'true'}));
  if(showLines)for(const border of paperBorders){const edge=SF.trace(face,border);if(edge)group.append(element('polyline',{points:path(edge.map(project)),fill:'none',stroke:'#9eafa1','stroke-width':.8}))}
  if(grid){const gridGroup=element('g',{stroke:'#c8d2c5','stroke-width':.45,opacity:.65,'pointer-events':'none'});for(let v=20;v<400;v+=20)for(const line of [{a:[v,0],b:[v,400]},{a:[0,v],b:[400,v]}]){const trace=SF.trace(face,line);if(trace)gridGroup.append(element('polyline',{points:path(trace.map(project)),fill:'none'}))}group.append(gridGroup)}
  let selection=null;
  if(showLines)for(const line of source.lines){
   const trace=SF.trace(face,line);if(!trace)continue;
   const chosen=svg===paper&&selected===line.source;
   const ends=trace.map(project),points=path(ends),stroke=chosen?selectionColors[line.kind]:svg.id==='modelFallback'?modelColors[line.kind]:colors[line.kind];
   if(svg===paper)paperLineHits.push({index:line.source,ends,visible:item.visible});
   const mark=element('polyline',{points,fill:'none',stroke,opacity:highlight.length&&!highlight.includes(line.label)?.25:1,
    'stroke-width':chosen?2.8:highlight.includes(line.label)?4:2.1,
    'stroke-dasharray':line.kind==='valley'?'8 3 2 3':line.kind==='mountain'?'6 4':'none',
    'data-line':line.source,'stroke-linecap':'round'});
   if(chosen){
    mark.setAttribute('data-selected-line',selected);
    selection=[element('polyline',{points,...selectionUnderlay(stroke)}),mark];
   }else group.append(mark);
  }
  if(selection)group.append(...selection);
  if(grid&&start){if(hover){const trace=SF.trace(face,{a:start,b:hover});if(trace)group.append(element('polyline',{points:path(trace.map(project)),stroke:colors[kind],'stroke-width':2,'stroke-dasharray':'3 3',fill:'none','pointer-events':'none','data-preview':'true'}))}const p=SF.map(face,start);if(p){const q=project(p);group.append(element('circle',{cx:q[0],cy:q[1],r:4,fill:colors[kind],stroke:'#fff','stroke-width':1,'pointer-events':'none'}))}}
  nodes.push(group);
 }
 svg.replaceChildren(...nodes);
}
function renderPaper(){
 paperLineHits.length=0;
 const following=$('#syncPaper').checked;
 const a=following?angle:0;
 const view=workflow?.view(a),base=view?.project||projection;
 currentScene=view?.scene||SF.scene(prepared,a,enabled,{secondAngle:a?secondAngle:0,localAngle:a===0&&!$('#syncPaper').checked?0:localAngle,innerAngles:!$('#syncPaper').checked?Object.fromEntries(Object.keys(innerAngles).map(k=>[k,0])):innerAngles});
 currentProjection=skin?.projection(base,currentScene)||base;
 paper.dataset.innerAngles=JSON.stringify(innerAngles);paper.dataset.angle=String(currentScene.angle??a);paper.dataset.secondAngle=String($('#syncPaper').checked?secondAngle:0);paper.dataset.localAngle=String(localAngle);paper.dataset.revision=String(revision);paper.dataset.localFold=String(enabled);
 const source=view?.source||prepared,highlight=view?.highlight||[];
 if(following&&currentScene.oa&&a>0){
  const facing=currentProjection([0,0,1])[2]-currentProjection([0,0,0])[2];
  const projected=depthAtClosure(currentScene,currentProjection,a===180?workflow.view(179)?.scene:null,facing);
  const visible=RV.visible(currentScene,projected);
  svgScene(paper,currentScene,projected,true,source,highlight,visible,false);
  const edges=element('g',{'pointer-events':'none','data-paper-edges':''});
  renderModelEdges(edges,currentScene,visible,projected,source,highlight,
   {border:['#849387',.85,'none'],cut:[colors.cut,1.65,'none'],
    valley:[colors.valley,1.65,'8 3 2 3'],mountain:[colors.mountain,1.65,'6 4'],highlight:['#344f78',2,'none']},selected,paperLineHits);
  paper.append(edges);
 }else svgScene(paper,currentScene,currentProjection,true,source,highlight);
 paper.style.setProperty('--selection-ink',selectionColors[lines[selected]?.kind]||'');
 skin?.decorate(paper,currentScene,currentProjection);
 $('#paperHeading').textContent=$('#syncPaper').checked?'当前纸面 · '+Math.round(angle)+'°'+(secondAngle?' / '+Math.round(secondAngle)+'°':''):'展开纸样 · 编辑视图';
 if(view?.label)$('#paperHeading').textContent=view.label;
 $('#paperPose').textContent=following
  ? paper.dataset.rotatable==='true'
   ? (workflow?.locked()||mode==='select'?'拖动旋转':'右键拖动旋转')+' · 左侧跟随折叠'
   : '左侧与右侧同步折叠'
  : '正在查看展开图；右侧保留实际角度';
}
let gl=null,buffer,uniform;
try{
 gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(gl){
  const shader=(type,code)=>{const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('shader');return s};
  const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec3 position;void main(){gl_Position=vec4(position,1.0);}'));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform vec4 color;void main(){gl_FragColor=color;}'));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');gl.useProgram(program);
  buffer=gl.createBuffer();uniform=gl.getUniformLocation(program,'color');const location=gl.getAttribLocation(program,'position');gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 }
}catch{gl=null}
canvas.hidden=!gl;$('#modelFallback').hidden=!!gl;
function cameraPoint(p,center,azimuth,tilt){
 const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2];
 const side=x*Math.cos(azimuth)-y*Math.sin(azimuth),front=x*Math.sin(azimuth)+y*Math.cos(azimuth);
 return [side,z*Math.sin(tilt)-front*Math.cos(tilt),front*Math.sin(tilt)+z*Math.cos(tilt)];
}
function rightProject(p){
 const [x,y,depth]=cameraPoint(p,viewCenter,yaw,pitch);
 return [viewPan[0]+x*viewZoom/viewRadius,viewPan[1]+y*viewZoom/viewRadius,-depth/900];
}
function frameModel(scene){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const face of scene.faces)for(const p of face.pts)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])}
 if(!Number.isFinite(min[0]))return;
 viewCenter=min.map((v,k)=>(v+max[k])/2);
 let extent=1;
 // Fit the full rotation envelope so orbiting cannot crop a model at its default zoom.
 for(const face of scene.faces)for(const p of face.pts){
  extent=Math.max(extent,Math.hypot(p[0]-viewCenter[0],p[1]-viewCenter[1],p[2]-viewCenter[2]));
 }
 viewRadius=extent*1.06;
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).concat(1)}
function draw(points,color,type){gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points.flatMap(p=>[p[0],p[1],0])),gl.STREAM_DRAW);gl.uniform4fv(uniform,color);gl.drawArrays(type,0,points.length)}
function selectionUnderlay(stroke){
 return {fill:'none',stroke,'stroke-width':5.5,'stroke-opacity':.22,
  'stroke-linecap':'round','pointer-events':'none','data-selection-underlay':''};
}
function renderModelEdges(svg,scene,visible,project,source,highlight,styles={
 border:['#6b6255',1.35,'none'],
 cut:[modelColors.cut,1.35,'none'],
 valley:[modelColors.valley,1.2,'5 2 1 2'],
 mountain:[modelColors.mountain,1.2,'5 3'],
 highlight:['#344f78',2,'none']
},activeLine=-1,hitList){
 const segments={border:[],cut:[],valley:[],mountain:[],highlight:[],selected:[]};
 const edgeStyle=(line,index)=>index===activeLine?'selected':highlight.includes(line.label)?'highlight':line.kind;
 const runs=new Map();
 const cuts=scene.foldEdges?source.lines.filter(line=>line.kind==='cut'):null;
 for(const item of visible){
  if(!item.visible.length)continue;
  function appendEdge(line,kind,original=line,index){
   const trace=SF.trace(item.face,line);
   if(!trace)return;
   const [a,b]=trace.map(point=>project(point).slice(0,2));
   const anchor=scene.foldEdges?[original.a,original.b].map(p=>project(scene.map(item.face.node,p)).slice(0,2)):null;
   const delta=anchor&&anchor[1].map((v,i)=>v-anchor[0][i]);
   const length=delta?Math.hypot(...delta):0;
   const along=p=>((p[0]-anchor[0][0])*delta[0]+(p[1]-anchor[0][1])*delta[1])/length;
   for(const polygon of item.visible){
    const part=SF.segment(a,b,polygon);
    if(!part)continue;
    const [start,end]=part;
    if(Math.hypot(end[0]-start[0],end[1]-start[1])<.01)continue;
    if(hitList&&Number.isInteger(index))hitList.push({index,ends:part});
    if(!anchor||length<.01){segments[kind].push('M'+path([start])+'L'+path([end]));continue}
    // Adjacent cells can submit the same edge or split it at a triangulation seam.
    const key=kind+' '+path(anchor);
    if(!runs.has(key))runs.set(key,{kind,anchor,delta,length,parts:[]});
    runs.get(key).parts.push(part.map(along).sort((x,y)=>x-y));
   }
  }
  for(const border of paperBorders)appendEdge(border,'border');
  for(const line of cuts||source.lines){
   appendEdge(line,edgeStyle(line,line.source),line,line.source);
  }
  if(scene.foldEdges)for(const edge of scene.foldEdges[item.face.node]){
   const original=source.lines[edge.source]||edge;
   appendEdge(edge,edgeStyle({...original,kind:edge.kind},edge.source),edge.original,edge.source);
  }
 }
 for(const {kind,anchor:[a],delta,length,parts} of runs.values()){
  const point=t=>a.map((v,i)=>v+delta[i]*t/length);
  const merged=[];
  for(const [start,end] of parts.sort((a,b)=>a[0]-b[0])){
   const last=merged.at(-1);
   if(last&&start<=last[1]+.001)last[1]=Math.max(last[1],end);
   else merged.push([start,end]);
  }
  for(const [start,end] of merged)segments[kind].push('M'+path([point(start)])+'L'+path([point(end)]));
 }
 const paths=[];
 for(const [kind,[stroke,width,dash]] of Object.entries(styles)){
  if(!segments[kind].length)continue;
  paths.push(element('path',{d:segments[kind].join(' '),fill:'none',stroke,
   'stroke-width':width,'stroke-dasharray':dash,'vector-effect':'non-scaling-stroke',
   'stroke-linecap':'butt','data-model-edge':kind}));
 }
 if(segments.selected.length){
  const kind=source.lines[activeLine].kind,stroke=selectionColors[kind],d=segments.selected.join(' ');
  paths.push(element('path',{d,...selectionUnderlay(stroke),'vector-effect':'non-scaling-stroke'}));
  paths.push(element('path',{d,fill:'none',stroke,'stroke-width':2.7,'stroke-dasharray':styles[kind][2],
   'stroke-linecap':'round','vector-effect':'non-scaling-stroke','data-selected-line':activeLine}));
 }
 svg.replaceChildren(...paths);
}
function exportFormedDrawing(model){
 if(!model.valid)return null;
 const scene=PaperOA.scene(model,90);
 const check=PaperCollision.inspect(scene);
 if(!check.complete||check.collisions.length)return null;
 const project=p=>{
  const [u,v]=model.axis.toUV(p);
  return [u*.86-v*.5,(u*.5+v*.86)*.62-p[2]*.78,(u*.5+v*.86)*.78+p[2]*.62];
 };
 const visible=RV.visible(scene,project),faces=new Map();
 const edgeLayer=element('g');
 renderModelEdges(edgeLayer,scene,visible,project,{lines},[]);
 for(const item of visible){
  if(!item.visible.length)continue;
  const shade=item.face.id==='back-page'?'#e0e0e0':item.face.id==='oa-wall'?'#e8e8e8':'#f8f8f8';
  if(!faces.has(shade))faces.set(shade,[]);
  faces.get(shade).push(...item.visible);
 }
 const points=visible.flatMap(item=>item.polygon);
 if(!points.length)return null;
 const min=[0,1].map(i=>Math.min(...points.map(p=>p[i])));
 const max=[0,1].map(i=>Math.max(...points.map(p=>p[i])));
 const edges=[...edgeLayer.children].map(edge=>({kind:edge.dataset.modelEdge,path:edge.getAttribute('d')}));
 return {faces,edges,bounds:[...min,...max.map((v,i)=>v-min[i])]};
}
function depthAtClosure(scene,project,approach,facing){
 if(!scene.oa||scene.angle!==180||approach?.angle!==179)return project;
 const layerHeight=new Map();
 // Keep the exact closed geometry and use the approach only for layer order.
 for(const face of scene.faces){
  face.pts.forEach((point,i)=>layerHeight.set(point,Math.sign(facing)*approach.map(face.node,face.paper[i])[2]));
 }
 return point=>{const [x,y,z]=project(point);return [x,y,layerHeight.get(point)??z]};
}
function stepModelProject(scenes){
 const raw=p=>cameraPoint(p,[200,200,0],homeYaw,homePitch);
 const points=scenes.flatMap(scene=>scene.faces.flatMap(face=>face.pts.map(raw)));
 const min=[0,1].map(i=>Math.min(...points.map(p=>p[i])));
 const max=[0,1].map(i=>Math.max(...points.map(p=>p[i])));
 const scale=360/Math.max(1,...max.map((v,i)=>v-min[i]));
 return p=>{const [x,y,z]=raw(p);return [200+(x-(min[0]+max[0])/2)*scale,200-(y-(min[1]+max[1])/2)*scale,z/900]};
}
function stepModelPreview(svg,scene,source,project,highlight,approach){
 const projected=depthAtClosure(scene,project,approach,Math.cos(homePitch));
 const visible=RV.visible(scene,projected);
 svgScene(svg,scene,projected,false,source,highlight,visible,false);
 const edges=element('g');
 renderModelEdges(edges,scene,visible,projected,source,highlight);
 svg.append(edges);
}
function renderModel(){
 const view=workflow?.view(angle),actualScene=view?.scene||SF.scene(prepared,angle,enabled,{secondAngle,localAngle,innerAngles}),source=view?.source||prepared;
 const scene=actualScene;
 const closed=scene.oa&&scene.angle===180;
 const facing=Math.cos(pitch);
 frameModel(actualScene);
 canvas.dataset.innerAngles=JSON.stringify(innerAngles);canvas.dataset.angle=String(actualScene.angle??angle);canvas.dataset.secondAngle=String(secondAngle);canvas.dataset.localAngle=String(localAngle);canvas.dataset.localFold=String(enabled);canvas.dataset.pieces=String(SF.readyCount(prepared.fold)+prepared.local.panels.length);
 const edgeOverlay=$('#modelPaperInk'),highlight=view?.highlight||[];
 const toViewBox=([x,y])=>[200+x*200,200-y*200];
 const project=depthAtClosure(scene,p=>{
  const q=rightProject(p);
  return [...toViewBox(q),-q[2]];
 },closed?workflow.view(179)?.scene:null,facing);
 const edgeOn=closed&&Math.abs(facing)<1e-8;
 const visible=edgeOn?[]:RV.visible(scene,project);
 if(!gl){
  svgScene($('#modelFallback'),scene,project,false,source,highlight,visible,!edgeOverlay);
 }else{
  const size=Math.max(400,Math.round(canvas.clientWidth*(devicePixelRatio||1)));if(canvas.width!==size||canvas.height!==size){canvas.width=size;canvas.height=size}
  gl.viewport(0,0,size,size);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST);
  for(const item of visible)for(const poly of item.visible){
   const ids=G.triangulate(poly);
   draw(ids.map(i=>[poly[i][0]/200-1,1-poly[i][1]/200]),rgb(skin?modelPaperColor(item.face):faceColor(item.face)),gl.TRIANGLES);
  }
 }
 if(!edgeOverlay)return;
 if(edgeOn){
  const segments=scene.faces.map(face=>{
   const points=face.pts.map(project).sort((a,b)=>a[0]-b[0]);
   return 'M'+path([points[0]])+'L'+path([points.at(-1)]);
  });
  edgeOverlay.replaceChildren(element('path',{d:segments.join(' '),fill:'none',stroke:'#6b6255',
   'stroke-width':1.35,'vector-effect':'non-scaling-stroke','data-model-edge':'border'}));
 }else renderModelEdges(edgeOverlay,scene,visible,project,source,highlight,undefined,selected);
}
function crossingFlap(){return prepared.local.panels.some(p=>p.crossesGlobal)}
function limits(){if(workflowSettings.oaActive)return 180;const max=prepared.fold?(enabled?F.maxAngle(prepared.fold):180):90;return prepared.fold&&crossingFlap()&&localAngle>0?Math.min(90,max):max}
function renderInnerControls(){
 const host=$('#innerFoldControls'),panels=prepared.local.panels.filter(p=>p.crossesGlobal),signature=panels.map(SF.panelKey).join('|')+'|'+(prepared.axes[0]?.line.kind||'');
 if(host.dataset.signature!==signature){host.replaceChildren();host.dataset.signature=signature;panels.forEach((panel,index)=>{
  const key=SF.panelKey(panel),row=document.createElement('div');row.className='angle inner-row';row.dataset.key=key;
  const label=document.createElement('label'),slider=document.createElement('input'),out=document.createElement('output'),follow=document.createElement('button');
  slider.type='range';slider.min='0';slider.max='180';slider.step='1';slider.id='innerAngle'+index;label.htmlFor=slider.id;label.textContent='纸片 '+(index+1)+' 内部'+(prepared.axes[0].line.kind==='valley'?'谷折':'山折');follow.className='btn';follow.textContent='跟随整纸';
  slider.oninput=()=>{beginRange(slider.id);innerAngles[key]=workflow?.guard('inner:'+key,innerAngles[key]??angle,Number(slider.value))??Number(slider.value);start=null;render()};slider.onpointerdown=()=>beginRange(slider.id);
  for(const event of ['change','pointerup','pointercancel','blur','keyup'])slider.addEventListener(event,()=>{finishRange();controls()});
  follow.onclick=()=>{save();const from=innerAngles[key]??angle,safe=workflow?.guard('inner:'+key,from,angle)??angle;if(Math.abs(safe-angle)<1e-6)delete innerAngles[key];else innerAngles[key]=safe;render()};row.append(label,slider,out,follow);host.append(row);
 })}
 for(const row of host.children){const own=Object.hasOwn(innerAngles,row.dataset.key),value=own?innerAngles[row.dataset.key]:angle;row.querySelector('input').value=value;row.querySelector('input').disabled=secondAngle>0;row.querySelector('output').textContent=Math.round(value)+'°';row.querySelector('button').disabled=!own;row.querySelector('button').setAttribute('aria-pressed',String(!own))}
 host.hidden=!panels.length;
}
function controls(message){
 const f=prepared.fold,ready=SF.readyCount(f),candidates=f?.candidates.length||0,max=limits(),remainingRegions=new Set(prepared.material.map(face=>face.region)).size;
 $('#workTitle').textContent=projectTitle||templates[active].title;
 $('#foldAngle').max=max;$('#foldAngle').value=angle;$('#angleValue').textContent=Math.round(angle)+'°';
 $('#foldSheet').disabled=!f||max<179.9;
 $('#activateCreases').disabled=!ready;
 const flapAngle=f?localAngle:angle;$('#liftFlap').disabled=!prepared.local.panels.length||secondAngle>0||crossingFlap()&&angle>90;$('#liftFlap').textContent=flapAngle>0?'放平局部纸片':'翻起所画纸片';
 $('#activateCreases').textContent=enabled?'停用局部反折':'按我画的折痕反折';
 $('#activateCreases').setAttribute('aria-pressed',String(enabled));
 $('#drawFolded').disabled=Object.keys(innerAngles).length>0||!f||angle<179.5||(secondAngle>0&&secondAngle<179.5)||localAngle>0||enabled||!$('#syncPaper').checked;
 $('#secondFoldRow').hidden=!prepared.axes[1];$('#secondAngle').disabled=Object.keys(innerAngles).length>0||angle<179.5||enabled||localAngle>0;$('#secondAngle').value=secondAngle;$('#secondValue').textContent=Math.round(secondAngle)+'°';
 $('#localFoldRow').hidden=!f||!prepared.local.panels.length;$('#localAngle').value=localAngle;$('#localValue').textContent=Math.round(localAngle)+'°';$('#localAngle').disabled=secondAngle>0||crossingFlap()&&angle>90;
 renderInnerControls();
 $('#undo').disabled=!history.length&&!rangeEdit;$('#redo').disabled=!redoHistory.length;
 $('#restorePieces').disabled=!removedAreas.length;$('#removePiece').disabled=remainingRegions<2;$('#removePiece').classList.toggle('active',mode==='remove');
 $('#deleteLine').disabled=selected<0;
 document.querySelectorAll('[data-kind]').forEach(b=>{b.classList.toggle('active',mode==='draw'&&b.dataset.kind===kind);b.setAttribute('aria-pressed',String(mode==='draw'&&b.dataset.kind===kind))});
 $('#selectMode').classList.toggle('active',mode==='select');
 $('#lineCount').textContent=lines.length+' 条手绘线 · '+(f?'整纸折轴 '+prepared.axes.length+' 条 · 可反折纸带 '+ready+' 段 · 局部纸片 '+prepared.local.panels.length+' 片':'局部纸片 '+prepared.local.panels.length+' 片')+' · 剩余区域 '+remainingRegions+' 个'+(removedCount?' · 已移除 '+removedCount+' 个':'');
 $('#foldLimit').textContent=crossingFlap()&&localAngle>0?'跨中线纸片翻起时，整纸暂限 0–90°；先放平局部纸片，再继续合拢。':max<179.9&&f?'按当前折痕最多合拢 '+Math.round(max)+'°；不会拉伸纸张':'0° 平铺 · 90° 直角 · 180° 对折';
 const missing=f?.candidates.filter(c=>c.missing.length).map((c,i)=>'纸带 '+(i+1)+' 还缺：'+c.missing.join('、'))||[];
 const labels={flap:'可沿保留折边翻起',linked:'可按折痕联动',cutout:'已切离，可移除','needs-creases':'轮廓已识别，折痕结构尚不能联动'};$('#outlineChecks').textContent=prepared.outlines.map((r,i)=>'轮廓 '+(i+1)+'：'+labels[r.status]).join('；');
 const blocked=f?.mechanisms?.filter(m=>m.maxAngle<=0).length||0;
 $('#recognition').textContent=prepared.local.panels.length&&f?'已识别 '+prepared.local.panels.length+' 个连接纸片'+(prepared.local.panels.some(p=>p.crossesGlobal)?'（含跨中线纸片）':'')+'。'+(crossingFlap()&&angle>90?'请先将整纸角度调到 90°以内，再翻起纸片。':'点击“翻起所画纸片”，或调整“局部纸片”角度。'):missing.length?missing.join('。'):ready?'已按你画的切口及三条局部折痕识别 '+ready+' 段纸带。可以启用局部反折。':candidates?'切口已记录，继续补画局部折痕。':f?'当前只进行整纸对折。切口本身不会自动生成台阶。':'先画一条贯穿纸张两边的折线，或用切线与局部折轴围出纸片。';
 if(blocked)$('#recognition').textContent+='另识别到 '+blocked+' 个非矩形轮廓，但现有折痕不能保持纸片刚性连续反折；请增加或调整折痕。';
 $('#drawStatus').textContent=message||(storageError?'浏览器未能自动保存，请用“保存 JSON”保留纸样。':null)||prepared.local.errors.find(x=>x.includes('折边本身'))||f?.errors[0]||(mode==='remove'?'点击要移除的独立纸片。红色闭合轮廓或贯穿纸张的切口才能分离区域。':null)||(mode==='select'?'点击现有线条，再删除或修改线型。':Object.keys(innerAngles).length?'内部折线正在独立调整，当前只编辑可见纸层；恢复所有纸片的“跟随整纸”后，可进行第二次整纸对折或穿层切割。':enabled?'正在按手绘折痕反折；拖动角度，左右两张纸面一起变化。':$('#drawFolded').checked&&!$('#drawFolded').disabled?'穿层切割已开启：一刀写入当前重叠的每层原纸，展开后保留真实切口。':'点击两点或拖动画线。没有画出的局部折痕不会自动补齐。');
}
function render(message){controls(message);workflow?.update();renderPaper();renderModel();persist();skin?.update();document.dispatchEvent(new Event('foliobloom:render'))}
function angleTo(value,animate=false){
 cancelAnimationFrame(animation);animationTarget=null;start=null;hover=null;startScreen=null;if(Number(value)<179.5)secondAngle=0;const from=angle,wanted=Math.max(0,Math.min(limits(),Number(value))),target=workflow?.guard('angle',angle,wanted)??wanted,time=performance.now();
 if(!animate){angle=target;render();return}
 animationTarget=target;const tick=now=>{const t=Math.min(1,(now-time)/650);angle=from+(target-from)*(1-(1-t)**3);render();if(t<1)animation=requestAnimationFrame(tick);else animationTarget=null};animation=requestAnimationFrame(tick);
}
function change(message,geometryEdit=false){cancelAnimationFrame(animation);animationTarget=null;start=null;hover=null;selected=-1;const hadGlobal=!!prepared?.fold,priorLocal=hadGlobal?localAngle:angle;prepare();if(geometryEdit&&prepared.local.panels.length){if(hadGlobal&&!prepared.fold){angle=priorLocal;localAngle=0}else if(!hadGlobal&&prepared.fold){localAngle=priorLocal;angle=0}}render(message)}
function load(id,initial=false){
 settleMotion();finishRange();if(!initial)drafts.set(active,snapshot());active=id;const old=drafts.get(id);
 if(old){restore(old)}else{projectTitle='';lines=[];for(const p of templates[id].paths){for(let i=1;i<p.length;i++)lines.push({kind:'cut',a:p[i-1],b:p[i]});lines.push({kind:'valley',a:p[0],b:p[p.length-1]})}angle=0;secondAngle=0;localAngle=0;innerAngles={};workflowSettings={oaActive:false,preventCrossing:true,widthMm:200};removed=[];removedAreas=[];removedCount=0;enabled=false}
 history=[];redoHistory=[];rangeEdit=null;mode='draw';kind='valley';document.querySelectorAll('[data-id]').forEach(b=>b.classList.toggle('active',b.dataset.id===id));change();
}
function screenFor(p){let best=null;for(const face of currentScene.faces){const q=SF.map(face,p);if(q){const projected=(currentProjection||projection)(q);if(!best||projected[2]>best[2])best=projected}}return best}
function addLine(a,b,sa=startScreen,sb=null){
 if(!a||!b||Math.hypot(a[0]-b[0],a[1]-b[1])<.1){start=null;startScreen=null;renderPaper();return}
 const stack=prepared.fold&&angle>=179.5&&(secondAngle===0||secondAngle>=179.5)&&!enabled&&localAngle===0&&!Object.keys(innerAngles).length&&$('#syncPaper').checked;
 const through=stack&&(kind!=='cut'||$('#drawFolded').checked);
 let added=through?SF.layers(currentScene,currentProjection||projection,screenFor(a)||sa,screenFor(b)||sb,kind):[{kind,a:[...a],b:[...b]}];
 if(!added.length)return;
 if(lines.length+added.length>1000){$('#drawStatus').textContent='线条数量过多，请先保存纸样并精简线条。';return}
 save();for(const l of added){const existing=lines.findIndex(x=>G.eq(x.a,l.a)&&G.eq(x.b,l.b)||G.eq(x.a,l.b)&&G.eq(x.b,l.a));if(existing>=0)lines[existing]={...lines[existing],kind};else lines.push(l)}
 startScreen=null;change(through?'这一笔已记录到 '+added.length+' 段原纸切折线上。修改或删除整纸折轴不会改写这些线。':'线条已保存；交点会自动拆分并参与连接。',true);
}
function svgPoint(e){const p=paper.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(paper.getScreenCTM().inverse());return [q.x,q.y]}
function nearestPaperLine(event){
 const [x,y]=svgPoint(event),matrix=paper.getScreenCTM();
 let distance=6/Math.hypot(matrix.a,matrix.b),index=-1;
 for(const hit of paperLineHits){
  const [[x1,y1],[x2,y2]]=hit.ends;
  if(x<Math.min(x1,x2)-distance||x>Math.max(x1,x2)+distance||y<Math.min(y1,y2)-distance||y>Math.max(y1,y2)+distance)continue;
  const ends=hit.ends.map(p=>p.slice(0,2));
  const segments=hit.visible?hit.visible.map(poly=>SF.segment(...ends,poly)).filter(Boolean):[ends];
  for(const [[a,b],[c,d]] of segments){
   const dx=c-a,dy=d-b,length=dx*dx+dy*dy;
   if(length<1e-8)continue;
   const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/length));
   const gap=Math.hypot(x-a-t*dx,y-b-t*dy);
   if(gap<distance){distance=gap;index=hit.index}
  }
 }
 return index;
}
function pointAt(e){
 const hit=SF.pick(currentScene,currentProjection||projection,svgPoint(e));if(!hit)return null;
 if(skin?.point)return skin.point(e,hit.point);
 const snap=Number($('#snap').value),p=hit.point.map(v=>snap?Math.round(v/snap)*snap:v).map(v=>Math.max(0,Math.min(400,Math.round(v*1e4)/1e4)));
 $('#cursorPosition').textContent='原纸位置 '+p.map(v=>Math.round(v)).join(', ');
 return p;
}
let eraseStroke=null;
function traceEraser(e){
 const stroke=eraseStroke;
 if(!stroke||stroke.pointer!==e.pointerId)return;
 const dx=e.clientX-stroke.x,dy=e.clientY-stroke.y;
 const samples=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
 for(let i=1;i<=samples;i++){
  const index=nearestPaperLine({clientX:stroke.x+dx*i/samples,clientY:stroke.y+dy*i/samples});
  if(index<0||stroke.lines.has(lines[index]))continue;
  stroke.lines.add(lines[index]);
  for(const path of paper.querySelectorAll('[data-line="'+index+'"]'))path.setAttribute('data-erase-pending','');
 }
 stroke.x=e.clientX;stroke.y=e.clientY;
}
function endEraser(e,commit){
 if(!eraseStroke||eraseStroke.pointer!==e.pointerId)return;
 const pending=eraseStroke.lines;
 eraseStroke=null;
 for(const path of paper.querySelectorAll('[data-erase-pending]'))path.removeAttribute('data-erase-pending');
 if(commit&&mode==='erase'&&!workflow?.locked()){
  const remaining=lines.filter(line=>!pending.has(line)),count=lines.length-remaining.length;
  if(count){save();lines=remaining;change('已擦除 '+count+' 条线。',true)}
 }
}
paper.addEventListener('pointerdown',e=>{
 if(skin?.pointerDown(e)||workflow?.locked()||e.button!==0)return;
 if(mode==='erase'){
  if(eraseStroke)return;
  eraseStroke={pointer:e.pointerId,x:e.clientX,y:e.clientY,lines:new Set()};
  paper.setPointerCapture(e.pointerId);traceEraser(e);return;
 }
 if(mode!=='draw')return;
 const p=pointAt(e);if(!p)return;cancelAnimationFrame(animation);gesture={a:p,screen:svgPoint(e),x:e.clientX,y:e.clientY,moved:false};paper.setPointerCapture(e.pointerId);
});
paper.addEventListener('pointermove',e=>{
 if(skin?.pointerMove(e)||workflow?.locked())return;
 if(mode==='erase'){traceEraser(e);return}
 if(mode!=='draw')return;const p=pointAt(e);
 if(gesture&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6){gesture.moved=true;start=gesture.a}
 hover=p;if(start)renderPaper();
});
paper.addEventListener('pointerup',e=>{if(eraseStroke?.pointer===e.pointerId){traceEraser(e);endEraser(e,true);return}if(skin?.pointerUp(e))return;if(!gesture)return;const g=gesture;gesture=null;if(g.moved){const p=pointAt(e);ignoreClick=performance.now()+300;addLine(g.a,p,g.screen,svgPoint(e))}});
paper.addEventListener('pointercancel',e=>{endEraser(e,false);gesture=null;start=null;hover=null;renderPaper()});
paper.addEventListener('lostpointercapture',e=>endEraser(e,false));
paper.addEventListener('click',e=>{
 if(mode==='erase'||performance.now()<ignoreClick)return;
 const locked=workflow?.locked();
 if(mode==='select'||locked){
  const line=nearestPaperLine(e);
  if(line>=0)mode='select';
  if(selected!==line){selected=line;render()}
  return;
 }
 if(mode==='remove'){const hit=SF.pick(currentScene,currentProjection||projection,svgPoint(e));if(!hit)return;const cells=SF.captureRemoval(prepared,hit.face.region);if(cells.length){save();removedAreas.push(...cells);removedCount++;change('所选纸片已移除。继续切割或修改线条，已经挖空的位置仍会保留。')}return}
 const p=pointAt(e);if(!p){$('#drawStatus').textContent='这里没有纸面。请在纸张上落笔；若纸面侧向太薄，可稍微调整折叠角度。';return}
 if(!start){start=p;startScreen=svgPoint(e);hover=null;$('#drawStatus').textContent='起点已选，请点击终点。';renderPaper()}else addLine(start,p,startScreen,svgPoint(e));
});
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;mode='draw';start=null;hover=null;if(skin)selected=-1;if(selected>=0){save();lines[selected].kind=kind;change('所选线段的线型已修改。',true)}else render()});
document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>load(b.dataset.id));
$('#foldAngle').oninput=e=>{beginRange('foldAngle');angleTo(e.target.value)};
 $('#secondAngle').oninput=e=>{if(Object.keys(innerAngles).length||angle<179.5||enabled||localAngle>0)return;beginRange('secondAngle');secondAngle=workflow?.guard('secondAngle',secondAngle,Number(e.target.value))??Number(e.target.value);start=null;render()};
 $('#localAngle').oninput=e=>{if(crossingFlap()&&angle>90)return;beginRange('localAngle');localAngle=workflow?.guard('localAngle',localAngle,Number(e.target.value))??Number(e.target.value);start=null;render()};
 $('#removePiece').onclick=()=>{mode=mode==='remove'?'draw':'remove';start=null;selected=-1;render()};
 $('#restorePieces').onclick=()=>{save();removed=[];removedAreas=[];removedCount=0;change('已放回所有移除的纸片。')};
$('#foldSheet').onclick=()=>{save();angleTo(180,true)};
$('#unfoldSheet').onclick=()=>{save();secondAngle=0;localAngle=0;innerAngles={};angleTo(0,true)};
$('#liftFlap').onclick=()=>{if(!prepared.local.panels.length||secondAngle>0||crossingFlap()&&angle>90)return;save();const which=prepared.fold?'localAngle':'angle',from=prepared.fold?localAngle:angle,target=from>0?0:60,safe=workflow?.guard(which,from,target)??target;if(prepared.fold)localAngle=safe;else angle=safe;render('纸片沿保留的折边翻动；原位置是真实缺口，中间已有折痕保留。')};
$('#activateCreases').onclick=()=>{if(workflow?.activateCreases?.())return;if(!SF.readyCount(prepared.fold))return;save();secondAngle=0;enabled=!enabled;angle=Math.min(angle,limits());render()};
$('#syncPaper').onchange=()=>{start=null;hover=null;render()};
$('#drawFolded').onchange=()=>render();
$('#selectMode').onclick=()=>{mode=mode==='select'?'draw':'select';selected=-1;start=null;hover=null;render()};
function deleteSelected(){if(selected<0)return;save();lines.splice(selected,1);change('所选线条已删除；已有切口、孔洞和小窗局部角度保留。',true)}
$('#deleteLine').onclick=deleteSelected;
$('#clear').onclick=()=>{save();lines=[];angle=0;secondAngle=0;localAngle=0;innerAngles={};workflowSettings={oaActive:false,preventCrossing:true,widthMm:200};removed=[];removedAreas=[];removedCount=0;enabled=false;kind='valley';mode='draw';change('已清空，可完全从自己画的线开始。')};
for(const id of ['foldAngle','secondAngle','localAngle']){
 const slider=$('#'+id);slider.addEventListener('pointerdown',()=>beginRange(id));
 for(const event of ['change','pointerup','pointercancel','blur'])slider.addEventListener(event,()=>{finishRange();controls()});
 slider.addEventListener('keyup',()=>{finishRange();controls()});
}
function undo(){settleMotion();finishRange();if(!history.length)return;redoHistory.push(snapshot());restore(history.pop());change('已撤销上一项操作。')}
function redo(){settleMotion();finishRange();if(!redoHistory.length)return;history.push(snapshot());restore(redoHistory.pop());change('已重做上一项操作。')}
$('#undo').onclick=undo;$('#redo').onclick=redo;
document.addEventListener('keydown',e=>{
 const typing=e.target.matches('textarea,select,input:not([type="range"]),[contenteditable="true"]');if(typing)return;
 if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();if(e.key.toLowerCase()==='y'||e.shiftKey)redo();else undo();return}
 if(workflow?.locked())return;
 if(e.target.matches('input'))return;
 if(e.key==='Escape'){start=null;hover=null;selected=-1;render()}
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();deleteSelected()}
});
const wrap=$('#modelWrap'),modelPane=wrap.parentElement;
function dragOrbit(camera,dx,dy){
 return {yaw:camera.yaw-dx*.009,pitch:Math.max(.015,Math.min(Math.PI-.015,camera.pitch-dy*.009))};
}
function endOrbit(e){
 if(!orbit||(e.pointerId!==undefined&&e.pointerId!==orbit.id))return;
 const id=orbit.id;orbit=null;modelPane.classList.remove('orbiting');
 if(modelPane.hasPointerCapture?.(id))modelPane.releasePointerCapture(id);
}
$('#viewReset').onclick=()=>{endOrbit({});yaw=homeYaw;pitch=homePitch;viewPan=[0,0];viewZoom=1;renderModel()};
modelPane.addEventListener('pointerdown',e=>{
 if(orbit||![0,1].includes(e.button)||e.target.closest('button,input,select,a'))return;
 e.preventDefault();orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,pan:viewPan.slice(),move:e.shiftKey&&e.button===1};
 modelPane.setPointerCapture(e.pointerId);modelPane.classList.add('orbiting');
});
modelPane.addEventListener('pointermove',e=>{
 if(!orbit||e.pointerId!==orbit.id)return;
 const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
 if(orbit.move){
  const size=Math.max(1,wrap.getBoundingClientRect().width);
  viewPan=[orbit.pan[0]+2*dx/size,orbit.pan[1]-2*dy/size];
 }else{
  ({yaw,pitch}=dragOrbit(orbit,dx,dy));
 }
 renderModel();
});
for(const name of ['pointerup','pointercancel','lostpointercapture'])modelPane.addEventListener(name,endOrbit);
window.addEventListener('blur',()=>endOrbit({}));
modelPane.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()});
modelPane.addEventListener('wheel',e=>{
 if(e.target.closest('button,input,select,a'))return;
 e.preventDefault();const box=wrap.getBoundingClientRect();if(!box.width)return;
 const old=viewZoom,scale=e.deltaMode===1?16:e.deltaMode===2?box.height:1;
 viewZoom=Math.max(.4,Math.min(4,old*Math.exp(-e.deltaY*scale*.0015)));
 const anchor=[2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height];
 viewPan=anchor.map((v,i)=>v-(v-viewPan[i])*viewZoom/old);renderModel();
},{passive:false});
$('#exportProject').onclick=()=>{settleMotion();finishRange();const blob=new Blob([JSON.stringify({format:'paper-workbench',version:5,...snapshot()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='my-paper-design.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('#importProject').onclick=()=>$('#projectFile').click();
$('#projectFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{
 if(file.size>5e6)throw Error('size');const data=JSON.parse(await file.text());if(data.format!=='paper-workbench'||![undefined,1,2,3,4,5].includes(data.version))throw Error('format');validateState(data);save();restore(data);change('已载入纸样；切线、孔洞和折叠角度已恢复。');
}catch{$('#drawStatus').textContent='无法读取这个纸雕工程，当前纸样未被替换。请使用本工作台保存的 JSON。'}e.target.value=''};
window.FolioBloom={editor:{attach(handler){skin=handler;render()},info:()=>({selected,mode,kind,locked:!!workflow?.locked(),start,currentProjection,currentScene}),eraseMode(){if(workflow?.locked())return;mode='erase';gesture=null;start=null;hover=null;selected=-1;render()},select(i){selected=i;mode='select';start=null;hover=null;render()},updateLine(i,l){if(workflow?.locked())return;const next=clone(lines);next[i]={...next[i],...l};try{validateState({...snapshot(),lines:next})}catch{return false}save();lines=next;prepare();selected=i;render('已更新线条。');return true},load(data){validateState(data);save();restore(data);mode='draw';selected=-1;change('已载入三层验证纸样。')},cancelClick(suppressMs=350){ignoreClick=performance.now()+suppressMs;gesture=null;start=null;hover=null},rawPoint:e=>{const hit=SF.pick(currentScene,currentProjection,svgPoint(e));return hit?.point},screenFor,svgPoint,undo,redo},preview:(svg,scene,project,source,highlight)=>svgScene(svg,scene,project,false,source,highlight),rightProjection:p=>{const q=rightProject(p);return [200+q[0]*200,200-q[1]*200,-q[2]]},state:snapshot,cameraPoint,dragOrbit,redrawPaper:renderPaper,startSteps:()=>workflow.startSteps(),stepsForExport:()=>workflow.stepsForExport(),setPaperWidth,exportFormedDrawing,stepModelProject,stepModelPreview,prepared:()=>prepared,projection:()=>projection,render,finishRange:()=>{finishRange();render()},attach:handler=>{workflow=handler;workflow.invalidate();render()},range:(which,value,id)=>{beginRange(id);if(which==='angle')angleTo(value)},apply:values=>{save();if(values.workflowSettings)workflowSettings=clone(values.workflowSettings);for(const [key,value]of Object.entries(values)){if(key==='angle')angle=value;if(key==='localAngle')localAngle=value;if(key==='secondAngle')secondAngle=value;if(key==='enabled')enabled=value;}render()}};
new ResizeObserver(()=>renderModel()).observe(canvas);
try{const old=JSON.parse(localStorage.getItem('paper-studio-manual-v3'));if(old?.drafts)for(const [id,state]of old.drafts)if(templates[id]){try{validateState(state);drafts.set(id,state)}catch{}};if(templates[old?.active])active=old.active}catch{}
const initial=active;active='blank';load(initial,true);
})();

