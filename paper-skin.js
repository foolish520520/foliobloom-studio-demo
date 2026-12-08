(()=>{
'use strict';
const app=window.FolioBloom,E=app.editor,$=s=>document.querySelector(s),paper=$('#paper'),NS='http://www.w3.org/2000/svg';
const make=(tag,cl,html='')=>{const e=document.createElement(tag);e.className=cl;e.innerHTML=html;return e};
document.body.classList.add('paper-studio');
const header=make('div','studio-header',`<div class="brand-sheet pinned"><span class="brand-badge" aria-hidden="true"><span class="brand-mark"></span></span><div class="brand-wordmark"><span class="brand">方寸生</span><span class="brand-en">FolioBloom Studio</span></div></div><nav class="stages" aria-label="创作流程"><button data-stage="draw" class="active">绘制</button><button data-stage="fold">试折</button><button data-stage="make">制作</button><button id="exportA4Pdf" aria-label="导出 A4 PDF">导出</button></nav><div class="header-actions"><button id="skinUndo" title="撤销 Ctrl+Z" aria-label="撤销"><img src="assets/paper-ui/undo.webp" alt=""></button><button id="skinRedo" title="重做 Ctrl+Shift+Z" aria-label="重做"><img src="assets/paper-ui/redo.webp" alt=""></button><div class="file-help"><button id="openFiles">纸样与文件</button></div></div>`);
document.body.prepend(header);
const shell=make('div','studio-shell'),rail=make('aside','studio-rail'),center=make('div','studio-center'),props=make('aside','studio-props pinned',`<h2>线条属性</h2><div id="propertyContent"></div>`);
header.after(shell);shell.append(rail,center,props);
const toolNames={cut:'裁切',valley:'谷折',mountain:'山折'},toolBox=make('div','rail-tools');rail.append(toolBox);
const select=$('#selectMode');select.innerHTML='<img src="assets/paper-ui/select.webp" alt="">选择';toolBox.append(select);
for(const kind of ['cut','valley','mountain']){const b=$('[data-kind="'+kind+'"]');b.innerHTML=`<img src="assets/paper-ui/cursor-${kind}.png" alt="">${toolNames[kind]}`;toolBox.append(b)}
const eraserButton=make('button','tool','<span class="eraser-glyph" aria-hidden="true"></span>橡皮擦');
eraserButton.id='skinEraser';eraserButton.type='button';toolBox.append(eraserButton);
eraserButton.onclick=()=>E.eraseMode();
const panButton=make('button','btn','移动');panButton.id='skinPan';toolBox.append(panButton);
const main=$('.main');center.append(main);const panes=$$('.pane');function $$(s){return [...document.querySelectorAll(s)]}
panes[0].querySelector('.panehead').innerHTML='<h2>二维纸样</h2><span id="workName"></span><span id="paperHeading" hidden></span><span id="cursorPosition" hidden></span>';
panes[1].querySelector('.panehead b').textContent='立体预览';
const angleRow=make('div','paper-angle',`<label for="studioAngle">纸张展开角</label><div class="tape-slider"><div class="tape-remaining"></div><div class="tape-fill"></div><div class="tape-tab"></div><output id="studioAngleValue">180°</output><input id="studioAngle" type="range" min="0" max="180" value="180" aria-label="纸张展开角，0度闭合，180度平铺"></div><div class="angle-shortcuts"><button data-open="0">0°</button><button data-open="90">90°</button><button data-open="180">180°</button></div>`);
main.after(angleRow);
const consoleBox=make('section','studio-console',`<div class="console-head"><h2>提示台</h2><span id="consoleCount"></span><button id="refreshIssues">检查结构</button></div><div id="issueRows" role="log" aria-label="线条与结构提示"></div>`);props.after(consoleBox);
const status=make('footer','studio-status',`<span id="toolStatus"></span><span id="snapStatus">端点 / 交点吸附 · Alt 临时关闭</span><span>空格或中键平移 · 滚轮缩放 · Esc 取消</span>`);shell.after(status);
const files=make('dialog','paper-dialog',`<div class="dialog-head"><h2>纸样与文件</h2><button id="closeFiles">关闭</button></div><div id="fileControls"></div>`);document.body.append(files);
const examples=make('dialog','paper-dialog',`<div class="dialog-head"><h2 id="exampleTitle">示例</h2><button id="closeExamples">关闭</button></div><div class="example-options"><button id="loadValidation" class="btn">载入示例 · 三层台阶</button></div><p>载入示例会替换当前纸样，可撤销恢复。</p>`);
examples.id='studioExamples';examples.setAttribute('aria-labelledby','exampleTitle');
document.body.append(examples);
const exampleTrigger=make('button','studio-example-button','示例');
exampleTrigger.id='openExamples';exampleTrigger.setAttribute('aria-haspopup','dialog');exampleTrigger.setAttribute('aria-controls',examples.id);
$('.file-help').append(exampleTrigger);
exampleTrigger.onclick=()=>examples.showModal();
$('#closeExamples').onclick=()=>examples.close();
const fileControls=$('#fileControls');for(const section of $$('.sidebar>section')){fileControls.append(section)}
const fileDownloads=make('details','file-downloads','<summary>更多下载</summary><div class="workflow-actions"></div>');
fileControls.after(fileDownloads);
fileDownloads.querySelector('.workflow-actions').prepend($('#downloadPattern'));
const advanced=make('details','advanced-controls','<summary>自由切折与更多设置</summary><div class="advanced-body"></div>');props.append(advanced);
const adv=advanced.querySelector('div');for(const el of [$('.fold-tools'),$('.follow'),$('#foldAngle').parentElement,$('#secondFoldRow'),$('#localFoldRow'),$('#innerFoldControls'),$('.oa-mode-bar')])adv.append(el);
const fabrication=$('#fabricationPanel');fabrication.classList.add('fabrication-drawer');fabrication.hidden=true;center.append(fabrication);
$('#drawStatus').classList.add('in-drawer');
$('#openFiles').onclick=()=>files.showModal();$('#closeFiles').onclick=()=>files.close();
$('#skinUndo').onclick=()=>$('#undo').click();$('#skinRedo').onclick=()=>$('#redo').click();
$('#loadValidation').onclick=()=>{try{E.load(JSON.parse($('#trialPattern').textContent));examples.close();stage('draw')}catch{$('#toolStatus').textContent='纸样未载入，请检查文件是否完整。'}};
let currentStage='draw',panMode=false,space=false,zoom=1,offset=[0,0],pan=null,pointCue=null,endpointDrag=null,lastIssueKey='';
let drawPoint=null,lastDrawEvent=null;
const drawCue=document.createElementNS(NS,'circle');
Object.entries({'data-draw-cue':'',r:5,fill:'none',stroke:'#537a5b','stroke-width':1.2,'pointer-events':'none','aria-hidden':'true'}).forEach(([k,v])=>drawCue.setAttribute(k,v));
function clearDrawCue(){drawPoint=null;lastDrawEvent=null;drawCue.remove()}
function isDrawing(){const info=E.info();return info.mode==='draw'&&!info.locked&&!panMode&&!space&&!paperOrbit}
function showDrawCue(){
 if(!isDrawing()){clearDrawCue();return}
 const position=drawPoint&&projectPoint(drawPoint);
 if(!position){drawCue.remove();return}
 drawCue.setAttribute('cx',position[0]);drawCue.setAttribute('cy',position[1]);
 paper.append(drawCue);
}
function stage(which){panMode=false;panButton.classList.remove('active');if(currentStage==='make'&&which!=='make')$('#exitSteps').click();currentStage=which;document.body.dataset.stage=which;$$('[data-stage]').forEach(b=>b.classList.toggle('active',b.dataset.stage===which));fabrication.hidden=which!=='make';if(which==='draw'){if(app.state().workflowSettings.oaActive)$('#oaFlat').click();$('#syncPaper').checked=false;app.render()}if(which==='fold'){$('#syncPaper').checked=true;if(!$('#enterOA').disabled)$('#enterOA').click();else app.render()}if(which==='make'){app.startSteps();$('#stepPanel').scrollIntoView?.({block:'start'})}}
$$('[data-stage]').forEach(b=>b.onclick=()=>stage(b.dataset.stage));
toolBox.addEventListener('click',e=>{
 if(e.target.closest('button')===panButton)return;
 panMode=false;panButton.classList.remove('active');update();
});
panButton.onclick=()=>{
 panMode=!panMode;panButton.classList.toggle('active',panMode);
 if(panMode){E.cancelClick(0);app.redrawPaper()}
 update();
};
$('#refreshIssues').onclick=()=>{lastIssueKey='';$('#checkStructure').click()};
function setAngle(open){app.range('angle',180-Number(open),'studioAngle')}
$('#studioAngle').oninput=e=>setAngle(e.target.value);for(const event of ['change','pointerup','pointercancel','blur','keyup'])$('#studioAngle').addEventListener(event,()=>app.finishRange());
$$('[data-open]').forEach(b=>b.onclick=()=>{setAngle(b.dataset.open);app.finishRange()});
const lineName=i=>app.state().lines[i]?.id||'';
function update(){
 const s=app.state(),info=E.info(),l=s.lines[info.selected],open=Math.round(180-s.angle);
 if(!isDrawing())clearDrawCue();
 $('#workName').textContent=$('#workTitle').textContent;$('#studioAngle').value=open;$('#studioAngleValue').textContent=open+'°';angleRow.style.setProperty('--progress',open/180*100+'%');$$('[data-open]').forEach(b=>b.classList.toggle('active',Number(b.dataset.open)===open));
 paper.dataset.tool=panMode||space?'pan':info.locked?'locked':info.mode==='draw'?info.kind:info.mode;
 const erasing=!panMode&&info.mode==='erase';
 eraserButton.classList.toggle('active',erasing);
 eraserButton.setAttribute('aria-pressed',String(erasing));
 $('#skinUndo').disabled=$('#undo').disabled;$('#skinRedo').disabled=$('#redo').disabled;
 $('#toolStatus').textContent=info.locked?'试折中 · 展开后可编辑':panMode?'移动纸面':info.mode==='erase'?'橡皮擦 · 单击线段或拖过多条线':info.mode==='select'?'选择 · 拖动端点可修改':info.mode==='remove'?'点击独立纸片以移除':toolNames[info.kind]+' · 点击起点与终点';
 const signature=l?JSON.stringify([l,s.workflowSettings.widthMm,info.locked]):['none',s.workflowSettings.widthMm,s.lines.length].join('-');
 const host=$('#propertyContent');if(host.dataset.key!==signature){host.dataset.key=signature;if(l){const ratio=s.workflowSettings.widthMm/400;host.innerHTML=`<label>线号<output>${l.id}</output></label><label>类型<select id="propKind"><option value="cut">裁切</option><option value="valley">谷折</option><option value="mountain">山折</option></select></label><label>长度 <span class="unit">mm</span><input id="propLength" type="number" min="0.1" step="0.5" value="${(Math.hypot(l.b[0]-l.a[0],l.b[1]-l.a[1])*ratio).toFixed(2)}"></label><p>端点 <span class="unit">mm</span></p><div class="endpoint-fields">${['a','b'].map((k,i)=>`<label>${i?'终点':'起点'}<input id="${k}x" aria-label="${i?'终点':'起点'}X" type="number" step="0.5" value="${(l[k][0]*ratio).toFixed(2)}"><input id="${k}y" aria-label="${i?'终点':'起点'}Y" type="number" step="0.5" value="${(l[k][1]*ratio).toFixed(2)}"></label>`).join('')}</div><button id="applyProps">应用修改</button><button id="propDelete">删除线条</button><p class="property-note" id="propNote">端点范围：0–${s.workflowSettings.widthMm} mm</p>`;$('#propKind').value=l.kind;for(const e of host.querySelectorAll('input,select,button'))e.disabled=info.locked;
 let lengthEdited=false;$('#propLength').oninput=()=>lengthEdited=true;
 $('#applyProps').onclick=()=>{if([...host.querySelectorAll('input')].some(input=>input.value.trim()===''||!Number.isFinite(input.valueAsNumber))){$('#propNote').textContent='请填写长度和两个端点的完整数值。';return}const next={kind:$('#propKind').value,a:[Number($('#ax').value)/ratio,Number($('#ay').value)/ratio],b:[Number($('#bx').value)/ratio,Number($('#by').value)/ratio]};if(lengthEdited){const d=[next.b[0]-next.a[0],next.b[1]-next.a[1]],len=Math.hypot(...d),want=Number($('#propLength').value)/ratio;if(len<1e-6||want<=0){$('#propNote').textContent='请输入大于 0 的长度。';return}next.b=next.a.map((v,i)=>v+d[i]/len*want)}if(!E.updateLine(info.selected,next))$('#propNote').textContent='端点需位于纸内，线条长度必须大于 0。'};$('#propDelete').onclick=()=>$('#deleteLine').click();
 }else{
  host.innerHTML=`<p class="property-note">点击线条或提示台中的线号，查看与修改属性。</p><label>纸张边长 <span class="unit">mm</span><input id="studioPaperWidth" type="number" min="50" max="280" step="any" value="${s.workflowSettings.widthMm}" aria-describedby="studioPaperWidthHint"><small class="property-note" id="studioPaperWidthHint" aria-live="polite">50–280 mm</small></label><p class="property-note">${s.lines.length} 条线 · 自动保存在此浏览器</p>`;
  const width=$('#studioPaperWidth'),hint=$('#studioPaperWidthHint');
  width.onchange=()=>{
   if(app.setPaperWidth(width.valueAsNumber)){hint.textContent='50–280 mm';return}
   width.value=app.state().workflowSettings.widthMm;
   hint.textContent='请输入 50–280 mm 的边长。';
  };
  width.onkeydown=e=>{if(e.key==='Enter')width.blur()};
 }}
 const key=JSON.stringify([s.lines,s.angle,s.workflowSettings,info.selected,$('#collisionStatus').textContent]);if(key!==lastIssueKey){lastIssueKey=key;renderIssues(s,info)}
}
function renderIssues(s,info){
 const rows=$('#issueRows');rows.replaceChildren();let warnings=0;const eq=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.05;
 for(let i=0;i<s.lines.length;i++){const l=s.lines[i];const loose=[l.a,l.b].filter(p=>!p.some(v=>v<.05||v>399.95)&&!s.lines.some((other,j)=>i!==j&&(eq(p,other.a)||eq(p,other.b)||onSegment(p,other))));const row=make('button','issue-row'+(i===info.selected?' selected':''));row.type='button';const badge=document.createElement('span');badge.textContent=l.id;badge.className='issue-id';const text=document.createElement('span');text.textContent=loose.length?'端点未连接 '+loose.length+' 处 · '+toolNames[l.kind]:'已连接 · '+toolNames[l.kind];if(loose.length){warnings++;row.classList.add('warning')}row.append(badge,text);row.onclick=()=>{E.select(i)};rows.append(row)}
 if(!s.lines.length)rows.append(make('p','empty-console','从空白纸开始：选一种线型，点击起点和终点。'));
 const overall=make('p','console-structure');overall.textContent=$('#structureStatus').textContent+' '+$('#collisionStatus').textContent;rows.prepend(overall);$('#consoleCount').textContent=s.lines.length+' 条线 · '+warnings+' 项连接提醒';
}
function onSegment(p,l){const d=[l.b[0]-l.a[0],l.b[1]-l.a[1]],ll=d[0]**2+d[1]**2;if(!ll)return false;const t=((p[0]-l.a[0])*d[0]+(p[1]-l.a[1])*d[1])/ll;return t>=0&&t<=1&&Math.hypot(p[0]-l.a[0]-t*d[0],p[1]-l.a[1]-t*d[1])<.05}
function projectPoint(p){return E.screenFor(p)}
function screenDistance(a,b){const scale=paper.getBoundingClientRect().width/400;return Math.hypot(a[0]-b[0],a[1]-b[1])*scale}
function point(e,raw){
 let p=raw.slice(),cue=null;const target=E.svgPoint(e),candidates=[];if(!e.altKey){const ls=app.state().lines;for(const l of ls)for(const v of [l.a,l.b])candidates.push({point:v,type:'端点'});for(let i=0;i<ls.length;i++)for(let j=i+1;j<ls.length;j++){const a=ls[i],b=ls[j],d=[a.b[0]-a.a[0],a.b[1]-a.a[1]],v=[b.b[0]-b.a[0],b.b[1]-b.a[1]],cross=d[0]*v[1]-d[1]*v[0];if(Math.abs(cross)<1e-8)continue;const w=[b.a[0]-a.a[0],b.a[1]-a.a[1]],t=(w[0]*v[1]-w[1]*v[0])/cross,u=(w[0]*d[1]-w[1]*d[0])/cross;if(t>=0&&t<=1&&u>=0&&u<=1)candidates.push({point:[a.a[0]+t*d[0],a.a[1]+t*d[1]],type:'交点'})}
 let best=11;for(const c of candidates){const q=projectPoint(c.point);if(!q)continue;const dist=screenDistance(q,target);if(dist<best){best=dist;p=c.point.slice();cue=c.type}}
 if(!cue){const snap=Number($('#snap').value);if(snap){p=p.map(v=>Math.round(v/snap)*snap);cue='网格'}const anchor=E.info().start;if(anchor){if(Math.abs(p[0]-anchor[0])<5/zoom){p[0]=anchor[0];cue='垂直'}if(Math.abs(p[1]-anchor[1])<5/zoom){p[1]=anchor[1];cue='水平'}}}}
 p=p.map(v=>Math.max(0,Math.min(400,v)));pointCue=cue?{point:p,type:cue}:null;if(isDrawing()){drawPoint=p;lastDrawEvent=e}$('#snapStatus').textContent=cue?'已吸附 · '+cue:e.altKey?'吸附暂时关闭':'端点 / 交点吸附';$('#cursorPosition')&&($('#cursorPosition').textContent='');return p;
}
function decorate(svg){const selected=E.info().selected;if(selected>=0){const l=app.state().lines[selected];for(const [i,p]of [l.a,l.b].entries()){const q=projectPoint(p);if(!q)continue;const h=document.createElementNS(NS,'rect');Object.entries({x:q[0]-4,y:q[1]-4,width:8,height:8,fill:'#fffdf4',stroke:'var(--selection-ink,#536ea6)','stroke-width':1.7,'data-endpoint':i}).forEach(([k,v])=>h.setAttribute(k,v));svg.append(h)}}showDrawCue()}
let paperCamera=null,paperHome=null,paperOrbit=null,draggedPaper=false;
function paperProjection(base,scene){
 const rotatable=$('#syncPaper').checked&&!!(scene.angle||scene.secondAngle||scene.localAngle);
 paper.dataset.rotatable=String(rotatable);
 let project=base;
 if(rotatable&&scene.faces.length&&!paperCamera){
  const origin=base([0,0,0]);
  const units=[[1,0,0],[0,1,0],[0,0,1]].map(base);
  const axis=k=>units.map(p=>p[k]-origin[k]);
  const depth=axis(2),right=axis(0);
  paperHome={yaw:Math.atan2(-right[1],right[0]),pitch:Math.acos(Math.max(-1,Math.min(1,depth[2]/Math.hypot(...depth))))};
 }
 if(rotatable&&paperCamera&&scene.faces.length){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const face of scene.faces)for(const point of face.pts)for(let k=0;k<3;k++){
   min[k]=Math.min(min[k],point[k]);max[k]=Math.max(max[k],point[k]);
  }
  const center=min.map((v,i)=>(v+max[i])/2);
  let radius=1;
  for(const face of scene.faces)for(const point of face.pts){
   radius=Math.max(radius,Math.hypot(...point.map((v,i)=>v-center[i])));
  }
  const scale=188/radius;
  project=p=>{
   const [x,y,z]=app.cameraPoint(p,center,paperCamera.yaw,paperCamera.pitch);
   return [200+x*scale,200-y*scale,z];
  };
 }
 return p=>{const q=project(p);return[200+(q[0]-200)*zoom+offset[0],200+(q[1]-200)*zoom+offset[1],q[2]]};
}
function pointerDown(e,fromPane=false){
 if(paperOrbit)return true;
 draggedPaper=false;
 if(e.button===1||space||panMode){
  if(fromPane)return false;
  e.preventDefault();pan={at:E.svgPoint(e),offset:offset.slice()};paper.setPointerCapture(e.pointerId);E.cancelClick();return true;
 }
 if(paperHome&&paper.dataset.rotatable==='true'&&(e.button===2||e.button===0&&(E.info().locked||E.info().mode==='select'))){
  paperOrbit={id:e.pointerId,x:e.clientX,y:e.clientY,camera:paperCamera||paperHome,moved:false};
  paper.setPointerCapture(e.pointerId);
  return true;
 }
 const handle=e.target.closest('[data-endpoint]');
 if(handle&&!E.info().locked){endpointDrag={index:E.info().selected,end:Number(handle.dataset.endpoint),line:structuredClone(app.state().lines[E.info().selected]),point:null};paper.setPointerCapture(e.pointerId);E.cancelClick();return true}
 return false;
}
function pointerMove(e){
 if(paperOrbit){
  if(e.pointerId!==paperOrbit.id)return true;
  const dx=e.clientX-paperOrbit.x,dy=e.clientY-paperOrbit.y;
  if(!paperOrbit.moved){
   if(Math.hypot(dx,dy)<4)return true;
   paperOrbit.moved=true;draggedPaper=true;paper.dataset.orbiting='true';clearDrawCue();
  }
  paperCamera=app.dragOrbit(paperOrbit.camera,dx,dy);
  app.redrawPaper();return true;
 }
 if(pan){const q=E.svgPoint(e);offset=q.map((v,i)=>pan.offset[i]+v-pan.at[i]);app.render();return true}
 if(endpointDrag){const p=E.rawPoint(e);if(p){endpointDrag.point=point(e,p);$('#snapStatus').textContent='松开以移动端点 · '+(pointCue?.type||'自由位置')}return true}
 return false;
}
function endPaperOrbit(){
 if(!paperOrbit)return;
 const {id}=paperOrbit;paperOrbit=null;delete paper.dataset.orbiting;
 if(paper.hasPointerCapture(id))paper.releasePointerCapture(id);
}
function pointerUp(e){
 if(paperOrbit){if(e.pointerId===paperOrbit.id)endPaperOrbit();return true}
 if(pan){pan=null;E.cancelClick();return true}
 if(endpointDrag){const d=endpointDrag;endpointDrag=null;if(d.point){d.line[d.end?'b':'a']=d.point;E.updateLine(d.index,d.line)}E.cancelClick();return true}
 return false;
}
paper.addEventListener('wheel',e=>{e.preventDefault();const q=E.svgPoint(e),old=zoom;zoom=Math.max(.5,Math.min(4,zoom*Math.exp(-e.deltaY*.001)));offset=q.map((v,i)=>v-200-(v-200-offset[i])*zoom/old);app.render()},{passive:false});
paper.addEventListener('pointercancel',()=>{pan=null;endpointDrag=null;endPaperOrbit()});
paper.addEventListener('pointermove',e=>{if(lastDrawEvent===e)showDrawCue();else clearDrawCue()});
paper.addEventListener('pointerleave',clearDrawCue);
paper.addEventListener('pointercancel',clearDrawCue);
paper.addEventListener('click',e=>{if(draggedPaper){draggedPaper=false;e.stopImmediatePropagation()}},true);
panes[0].addEventListener('pointerdown',e=>{if(!paper.contains(e.target)&&!e.target.closest('button,input,select,a'))pointerDown(e,true)});
paper.addEventListener('lostpointercapture',endPaperOrbit);
paper.addEventListener('contextmenu',e=>{if(paper.dataset.rotatable==='true')e.preventDefault()});
$('#syncPaper').addEventListener('change',()=>{if(!$('#syncPaper').checked){endPaperOrbit();paperCamera=null}});
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.matches('input,select,textarea,button')){e.preventDefault();space=true;update()}});document.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;update()}});window.addEventListener('blur',()=>{space=false;pan=null;endpointDrag=null;endPaperOrbit();update()});
const reset=make('button','view-fit','适应纸面');panes[0].append(reset);reset.onclick=()=>{endPaperOrbit();paperCamera=null;zoom=1;offset=[0,0];app.render()};
panes[1].querySelector('.caption').textContent='拖动旋转 · Shift＋中键平移 · 滚轮缩放';
E.attach({update,point,decorate,pointerDown,pointerMove,pointerUp,projection:paperProjection});
const saved=app.state();
if(saved.workflowSettings.oaActive&&saved.angle>0){
 currentStage='fold';document.body.dataset.stage='fold';$('#syncPaper').checked=true;
 $$('[data-stage]').forEach(b=>b.classList.toggle('active',b.dataset.stage==='fold'));app.render();
}else stage('draw');
})();
