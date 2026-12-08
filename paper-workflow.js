(function(root){
 'use strict';
 function mount(app){
  const O=root.PaperOA,C=root.PaperCollision,P=root.PaperSteps,S=root.PaperSurface,$=s=>document.querySelector(s);
  let model=null,assessment=null,plan=null,teaching=false,step=0,stageView=null,projection=null,lastGuard='';
  const state=()=>app.state(),settings=()=>state().workflowSettings;
  function compile(){if(!model){const s=state();model=O.compile(s.lines,s.removedAreas);projection=model.valid?makeProjection():app.projection()}return model}
  function makeProjection(){
   const min=[Infinity,Infinity],max=[-Infinity,-Infinity];
   for(let a=0;a<=180;a+=5)for(const face of O.scene(model,a).faces)for(const point of face.pts){
    const q=S.raw(point);
    for(let k=0;k<2;k++){min[k]=Math.min(min[k],q[k]);max[k]=Math.max(max[k],q[k])}
   }
   const scale=376/Math.max(max[0]-min[0],max[1]-min[1]);
   return p=>{const q=S.raw(p);return [200+(q[0]-(min[0]+max[0])/2)*scale,200+(q[1]-(min[1]+max[1])/2)*scale,q[2]]};
  }
  function assess(){compile();if(!assessment){if(!model.valid)assessment={complete:false,collisions:[],reason:'结构尚未通过检查'};else{const result=C.transition(a=>O.scene(model,a),0,180,{stepDegrees:1});assessment={...result.result,blocked:result.blocked,at:result.at};if(result.blocked&&result.result.collisions.length)assessment.collisions=result.result.collisions}}return assessment}
  function currentScene(s){if(s.workflowSettings.oaActive&&compile().valid)return O.scene(model,s.angle);return S.scene(app.prepared(),s.angle,s.enabled,{secondAngle:s.secondAngle,localAngle:s.localAngle,innerAngles:s.innerAngles})}
  function view(a){
   if(settings().oaActive&&compile().valid)return {scene:O.scene(model,a),source:app.prepared(),project:projection,label:a===0?'建筑展开制图 · 平铺': '建筑开合 · '+Math.round(180-a)+'°'};
   return null;
  }
  function guard(which,from,to){if(!settings().preventCrossing){lastGuard='';return to}if(Math.abs(to-from)<1e-7)return to;const original=state(),at=value=>{const s={...original,innerAngles:{...original.innerAngles}};if(which.startsWith('inner:'))s.innerAngles[which.slice(6)]=value;else s[which]=value;return currentScene(s)},check=C.transition(at,from,to,{stepDegrees:1});if(check.blocked){lastGuard=check.initial?'当前姿态已相交或检查未完成，请撤销或回到平铺后再折叠。':'在调整过程中检测到薄片相交，已停在上一可用角度 '+Math.round(check.value)+'°。';return check.value}lastGuard='';return to}
  const panel=$('#fabricationPanel');$('.layout').after(panel);panel.innerHTML='<div class="workflow-head"><div><h2>90° 折纸建筑 · 结构与制作</h2><p>方寸生 · FolioBloom Studio｜单张卡纸，刚性面板与保留折边</p></div><button class="btn" id="checkStructure">重新检查结构</button></div><div id="structureStatus" role="status"></div><div class="workflow-actions"><button class="btn primary" id="enterOA">启用建筑联动</button><button class="btn" id="exitOA">返回自由切折</button><button class="btn" id="oaFlat">展开制图</button><button class="btn" id="oaClosed">闭合收纳 0°</button><button class="btn" id="oaRight">直角成型 90°</button></div><div class="follow"><label><input type="checkbox" id="preventCrossing" checked>检测并阻止薄片相交</label><span id="collisionStatus" role="status"></span></div><p class="local">按 1° 采样检查贯穿相交；共面贴合单列。这不是连续碰撞证明，也不包含板厚补偿。</p><div class="workflow-actions"><button class="btn" id="downloadPattern">下载当前纸样 SVG</button></div><div id="stepPanel" hidden><p id="stepScope" role="status"></p><div class="workflow-actions"><button class="btn" id="previousStep">上一步</button><button class="btn" id="nextStep">下一步</button><button class="btn" id="exitSteps">退出步骤演示</button></div><label for="stepSelect">当前制作步骤</label><select id="stepSelect"></select><h3 id="stepTitle" aria-live="polite"></h3><p id="stepDescription"></p><div class="step-views"><figure><figcaption>本步骤纸面</figcaption><svg id="stepPaper" viewBox="0 0 400 400" aria-label="本步骤纸面预览"></svg></figure><figure><figcaption>本步骤立体观察</figcaption><svg id="stepModel" viewBox="0 0 400 400" aria-label="本步骤立体预览"></svg></figure></div></div>';
  const modeBar=document.createElement('div');modeBar.className='oa-mode-bar';modeBar.innerHTML='<strong id="foldModeLabel"></strong>';$('.fold-tools').before(modeBar);
  modeBar.append($('#structureStatus'),$('#enterOA').parentElement);
  function changePose(amount){if(!compile().valid)return;const checked=assess();if(settings().preventCrossing&&(!checked.complete||checked.collisions.length)){lastGuard='本结构的开合检查未通过，请先修正相交或断开的折边。';app.render();return;}lastGuard='';teaching=false;stageView=null;app.apply({angle:amount,localAngle:0,secondAngle:0,enabled:false,workflowSettings:{...settings(),oaActive:true}})}
  $('#enterOA').onclick=()=>changePose(90);$('#exitOA').onclick=()=>{teaching=false;stageView=null;app.apply({workflowSettings:{...settings(),oaActive:false}})};
  $('#oaFlat').onclick=()=>changePose(0);$('#oaClosed').onclick=()=>changePose(180);$('#oaRight').onclick=()=>changePose(90);
  $('#preventCrossing').onchange=e=>{lastGuard='';app.apply({workflowSettings:{...settings(),preventCrossing:e.target.checked}})};
  $('#checkStructure').onclick=()=>{
   model=null;assessment=null;projection=null;plan=null;stageView=null;
   compile();assess();
   if(teaching)startSteps(step);
   else app.render();
  };
  function generate(){
   if(!plan){
    const s=state();
    plan=P.create(s.lines,{model:compile(),assessment:assess(),removedAreas:s.removedAreas});
   }
   return plan;
  }
  function startSteps(index=0){
   const steps=generate().steps,s=state();
   const flat=S.scene(S.prepare([]),0,false);
   const cutFlat=s.removedAreas.length?S.scene(S.prepare([],[],s.removedAreas),0,false):flat;
   const poses=new Map(steps.filter(item=>item.stage==='fold').map(item=>[item.foldAmount,O.scene(plan.model,item.foldAmount)]));
   stageView={flat,cutFlat,poses,source:{lines:s.lines},title:s.title,
    approach:poses.has(180)?O.scene(plan.model,179):null,
    project:app.stepModelProject([flat,...poses.values()])};
   $('#stepSelect').replaceChildren(...steps.map((item,i)=>new Option((i+1)+'. '+item.title,i)));
   $('#stepScope').textContent=plan.foldable?'步骤来自当前作品的实际切线、折线和结构。':'目前仅生成压痕与裁切步骤：'+plan.reason;
   teaching=true;
   choose(index);
   app.render();
  }
  function choose(i){
   if(!teaching||!stageView)return;
   step=Math.max(0,Math.min(plan.steps.length-1,i));
   const item=plan.steps[step],frame=stageView,flat=item.showHoles?frame.cutFlat:frame.flat;
   const source={lines:item.visible.map((line,index)=>({...line,source:index}))};
   const flatProject=p=>{
    const [x,y]=app.flatPaperPoint(p,frame.title);
    return [20+x*.9,20+y*.9,p[2]];
   };
   app.preview($('#stepPaper'),flat,flatProject,source,item.highlight);
   const folded=frame.poses.get(item.foldAmount);
   app.stepModelPreview($('#stepModel'),folded||flat,folded?frame.source:source,frame.project,item.highlight,frame.approach);
   $('#stepSelect').value=step;
   $('#stepTitle').textContent=(step+1)+' / '+plan.steps.length+' · '+item.title;
   $('#stepDescription').textContent=item.description;
   $('#previousStep').disabled=step===0;
   $('#nextStep').disabled=step===plan.steps.length-1;
  }
  $('#previousStep').onclick=()=>choose(step-1);$('#nextStep').onclick=()=>choose(step+1);$('#stepSelect').onchange=e=>choose(Number(e.target.value));$('#exitSteps').onclick=()=>{teaching=false;stageView=null;app.render()};
  function download(text,type,name){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  $('#downloadPattern').onclick=()=>download(P.svg(state().lines,settings().widthMm),'image/svg+xml','foliobloom-pattern.svg');
  function update(){
   compile();const s=state(),active=s.workflowSettings.oaActive,locked=teaching||(active&&s.angle!==0),status=$('#structureStatus');status.textContent=model.valid?'已连接 '+model.nodes.length+' 块刚性面板、'+model.hinges.length+' 条折边。'+(assessment?assessment.complete&&!assessment.collisions.length?'当前平铺、闭合及直角成型采样检查通过。':'相交检查尚未通过。':'点击“重新检查结构”验证开合过程。'):model.errors.map(e=>e.message).join('；');status.className=model.valid?'structure-ok':'structure-warn';
   for(const id of ['enterOA','oaClosed','oaRight','oaFlat'])$('#'+id).disabled=!model.valid||teaching;$('#exitOA').disabled=!active||teaching;
   $('#foldModeLabel').textContent=teaching?'当前模式：制作步骤演示':active?'当前模式：建筑联动':'当前模式：自由切折';
   if(!active&&!teaching&&model.valid){$('#activateCreases').disabled=false;$('#activateCreases').textContent='按实际折边联动';$('#activateCreases').setAttribute('aria-pressed','false');if(model.nodes.length>4){$('#recognition').textContent='已识别 '+model.nodes.length+' 块面板、'+model.hinges.length+' 条连接折边。启用建筑联动可按全部折边形成多层结构。';$('#outlineChecks').textContent='多层连接需要逐块面板计算，反折按钮将使用同一份切线与折线的建筑连接图。';}}
   $('.fold-tools').hidden=active||teaching;
   $('#preventCrossing').checked=s.workflowSettings.preventCrossing;
   const collision=C.inspect(currentScene(s));$('#collisionStatus').textContent=lastGuard||!collision.complete?lastGuard||'检查未完成':collision.collisions.length?'发现 '+collision.collisions.length+' 组贯穿相交':collision.contacts.length?'未检出贯穿相交；共面贴合 '+collision.contacts.length+' 组':'当前姿态未检出贯穿相交';
   if(active||teaching){$('#foldAngle').parentElement.hidden=true;$('#localFoldRow').hidden=true;$('#secondFoldRow').hidden=true;$('#innerFoldControls').hidden=true}else $('#foldAngle').parentElement.hidden=false;
   for(const element of document.querySelectorAll('.tool,#clear,#importProject'))element.disabled=locked;
   if(locked)for(const id of ['deleteLine','removePiece','restorePieces','foldSheet','unfoldSheet','activateCreases','liftFlap'])$('#'+id).disabled=true;
   $('#recognition').parentElement.querySelector('h2').textContent=active||teaching?'建筑连接检查':'局部折痕检查';
   if(active||teaching){$('#recognition').textContent='建筑连接图：'+model.nodes.length+' 块刚性面板、'+model.hinges.length+' 条保留折边。';$('#outlineChecks').textContent='当前按全部面板与保留折边计算，不使用单段纸带近似。';$('#lineCount').textContent=s.lines.length+' 条手绘线 · '+model.nodes.length+' 块面板 · '+model.hinges.length+' 条折边 · 正交平行折联动';$('#foldLimit').textContent='建筑开合：0°闭合收纳，90°直角成型；展开制图是独立的平铺编辑状态。';$('#drawStatus').textContent=teaching?'正在演示本作品的制作步骤；退出演示后恢复原作品。':s.angle===0?'建筑展开制图：修改切口或折边后会重新检查连接关系。':'建筑联动中；如需修改线条，请先点击“展开制图”。';}
   $('#syncPaper').disabled=teaching;$('#stepPanel').hidden=!teaching;
  }
  app.attach({view,guard,update,startSteps,stepsForExport:generate,activateCreases:()=>{if(!compile().valid)return false;changePose(90);return true},locked:()=>teaching||(settings().oaActive&&state().angle!==0),invalidate:()=>{model=null;assessment=null;plan=null;stageView=null;projection=null;teaching=false;lastGuard=''}});
  if(state().enabled&&compile().valid&&model.nodes.length>4)changePose(90);
 }
 root.PaperWorkflow={mount};if(root.FolioBloom)mount(root.FolioBloom);
})(typeof window!=='undefined'?window:globalThis);
