(() => {
 'use strict';
 const pt = mm => mm * 72 / 25.4;
 const number = n => Number(n.toFixed(4));
 const rgb = hex => hex.match(/\w\w/g).map(v => number(parseInt(v,16) / 255)).join(' ');
 const ink = {
  cut: { color:'#b94546', width:.24, dash:[] },
  mountain: { color:'#346187', width:.24, dash:[2.1,.65,.5,.65] },
  valley: { color:'#40765c', width:.24, dash:[1.35,.85] },
  spine: { color:'#234f3d', width:.45, dash:[] }
 };
 const qr = [
  '111111100010111110110011101111111','100000100001011111101111001000001','101110100111010001101000101011101',
  '101110100110011110001001101011101','101110100100001000100101101011101','100000101110100111011110001000001',
  '111111101010101010101010101111111','000000000000000111100101100000000','100101101100111010000101010100000',
  '110101011101110010000010111100001','111011100101011011010110011110101','100000010000110110000100110011001',
  '100101110011001011010100111101001','001001000001001100111110101011111','011101110110010110001111111111010',
  '010001000100111011101111111100010','001111100011010101011111101010010','011010011110101010000111100101010',
  '110000101100101011100110100000111','010111011111100001100101010100000','110000100011011110010101110000011',
  '000100001011100100001100111000011','110001110100001010011010011101101','010111011011001110110101111011010',
  '101110111010000011001101111110000','000000001001110000011000100011001','111111100111101001100010101011110',
  '100000101000110101111100100010001','101110100100111101010110111111001','101110101101101010100101001011000',
  '101110100000100011100000100010101','100000100110110101000101110000000','111111101110000010000100111011010'
 ];
 const widthOnA4 = width => Math.min(width,200);
 function front(lines,axis,width,orient,labels=false){
  const x=(210-width)/2,y=(297+width)/2;
  const point=p=>{
   const [a,b]=orient(p);
   return [pt(x+a*width/400),pt(y-b*width/400)].map(number);
  };
  return PaperSteps.effective(lines).map(line=>{
   const spine=axis&&line.kind==='valley'&&[line.a,line.b].every(p=>Math.abs(axis.toUV(p)[1])<1e-5);
   const style=ink[spine?'spine':line.kind];
   const a=point(line.a),b=point(line.b);
   const stroke=[rgb(style.color)+' RG',number(pt(style.width))+' w',
    '['+style.dash.map(v=>number(pt(v))).join(' ')+'] 0 d',a.join(' ')+' m '+b.join(' ')+' l S'].join('\n');
   if(!labels)return stroke;
   const vertical=Math.abs(b[1]-a[1])>Math.abs(b[0]-a[0]);
   const labelX=number((a[0]+b[0])/2+(vertical?3:-2)),labelY=number((a[1]+b[1])/2+(vertical?-2:3));
   return stroke+`\nBT /LineLabels 6 Tf ${rgb(style.color)} rg ${labelX} ${labelY} Td (${line.label}) Tj ET`;
  }).join('\n');
 }
 function drawModel(ctx,drawing){
  if(!drawing){
   label(ctx,'尚未生成',14,34,2.6,{align:'center'});
   label(ctx,'90° 成形图',14,38,2.6,{align:'center'});
   return;
  }
  const {faces,edges,bounds:[x,y,w,h]}=drawing;
  const scale=Math.min(24/w,20/h);
  ctx.save();
  ctx.translate(14-w*scale/2,35-h*scale/2);
  ctx.scale(scale,scale);
  ctx.translate(-x,-y);
  for(const [shade,polygons] of faces){
   ctx.beginPath();
   for(const poly of polygons){
    poly.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
    ctx.closePath();
   }
   ctx.fillStyle=shade;
   ctx.fill();
  }
  ctx.strokeStyle='#424242';ctx.lineJoin='round';
  for(const edge of edges){
   ctx.lineWidth=(edge.kind==='border'?.16:.11)/scale;
   ctx.stroke(new Path2D(edge.path));
  }
  ctx.restore();
 }
 function label(ctx,text,x,y,size,{bold=false,align='left',max}={}){
  const font=s=>`${bold?700:400} ${s}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`;
  ctx.textAlign=align;
  ctx.textBaseline='middle';
  ctx.fillStyle='#171717';
  ctx.font=font(size);
  if(max){
   const width=ctx.measureText(text).width;
   if(width>max)ctx.font=font(Math.max(2.25,size*max/width));
   while(text.length>1&&ctx.measureText(text).width>max)text=text.replace(/.(…)?$/u,'…');
  }
  ctx.fillText(text,x,y);
 }
 function projectName(ctx,title){
  ctx.font='700 5.3px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  if(ctx.measureText(title).width<=41){label(ctx,title,2,13,5.3,{bold:true});return}
  const size=2.45,rows=[];
  let row='';
  ctx.font=`700 ${size}px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif`;
  for(const char of title){
   if(row&&ctx.measureText(row+char).width>41){rows.push(row);row=''}
   row+=char;
  }
  if(row)rows.push(row);
  rows.forEach((line,i)=>label(ctx,line,2,13+(i-(rows.length-1)/2)*2.7,size,{bold:true}));
 }
 async function titleBlock(title,numberText,width,originalWidth,drawing){
  const canvas=document.createElement('canvas'),density=20;
  canvas.width=76*density;canvas.height=52*density;
  const ctx=canvas.getContext('2d');
  ctx.scale(density,density);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,76,52);
  ctx.strokeStyle='#222';ctx.lineWidth=.2;
  ctx.strokeRect(.15,.15,75.7,51.7);
  ctx.beginPath();
  for(const [x,y,a,b] of [[0,8,76,8],[0,18,45,18],[0,24,45,24],[0,46,76,46],
   [45,0,45,52],[27,18,27,52]]){ctx.moveTo(x,y);ctx.lineTo(a,b)}
  ctx.stroke();
  label(ctx,'方寸生 Studio',2,4,3.8,{bold:true});
  label(ctx,'图号',47,4,2.6);
  label(ctx,numberText?'NO. '+numberText:'—',74,4,3.4,{align:'right',max:19});
  ctx.save();ctx.beginPath();ctx.rect(1,8.3,43,9.4);ctx.clip();
  projectName(ctx,title);
  ctx.restore();
  label(ctx,'90° 成形图',2,21,2.75);
  label(ctx,'裁折图例',29,21,2.75);
  drawModel(ctx,drawing);
  [['cut','切断'],['mountain','山折'],['valley','谷折'],['spine','脊线']].forEach(([kind,name],i)=>{
   const style=ink[kind],y=28+i*4.7;
   ctx.strokeStyle=style.color;ctx.lineWidth=style.width;ctx.setLineDash(style.dash);
   ctx.beginPath();ctx.moveTo(29,y);ctx.lineTo(36,y);ctx.stroke();
   label(ctx,name,38,y,2.65);
  });
  ctx.setLineDash([]);
  label(ctx,'纸构工坊',47,12,3.2,{bold:true});
  label(ctx,'ONLINE',74,12,2.3,{align:'right'});
  // https://paper-studio-combined.glazedmarigold1.chatgpt.site
  const pitch=.59;
  ctx.fillStyle='#000';
  qr.forEach((row,y)=>[...row].forEach((cell,x)=>{
   if(cell==='1')ctx.fillRect(50.75+x*pitch,17+y*pitch,pitch+.01,pitch+.01);
  }));
  label(ctx,'扫描进入在线纸构工坊',60.5,40,2.6,{align:'center'});
  label(ctx,'3D 模型预览 / 在线设计',60.5,43.5,2.15,{align:'center'});
  label(ctx,width<originalWidth?`纸样 ${width} / ${originalWidth} mm`:'折纸建筑',2,49,2.4,{max:23});
  label(ctx,'图幅',29,49,2.4);
  label(ctx,'A4',43,49,2.6,{align:'right'});
  label(ctx,'图纸背面',47,49,2.4);
  label(ctx,'BACK',74,49,2.3,{align:'right'});
  return canvasImage(canvas);
 }
 async function canvasImage(canvas){
  const image=await new Promise((accept,reject)=>canvas.toBlob(blob=>blob?accept(blob):reject(new Error('PDF 图像生成失败')),'image/jpeg',.98));
  return {bytes:new Uint8Array(await image.arrayBuffer()),width:canvas.width,height:canvas.height};
 }
 async function stepPages(plan,title,width,originalWidth){
  const pages=[],rows=16;
  for(let start=0;start<plan.steps.length;start+=rows){
   const canvas=document.createElement('canvas'),density=8;
   canvas.width=190*density;canvas.height=277*density;
   const ctx=canvas.getContext('2d');
   ctx.scale(density,density);
   ctx.fillStyle='#fff';ctx.fillRect(0,0,190,277);
   label(ctx,title,0,5,5.4,{bold:true,max:178});
   label(ctx,'裁折步骤',0,14,4.2,{bold:true});
   label(ctx,`纸样 ${width} mm`+(width===originalWidth?'':`（原 ${originalWidth} mm）`),190,14,3.15,{align:'right'});
   label(ctx,plan.foldable?'线号与第 1 页对应。按实际大小 100% 打印。':'当前纸样仅提供可生成的压痕和裁切步骤。',0,21,3.1);
   ctx.strokeStyle='#51685a';ctx.lineWidth=.25;ctx.beginPath();ctx.moveTo(0,26);ctx.lineTo(190,26);ctx.stroke();
   plan.steps.slice(start,start+rows).forEach((step,i)=>{
    const y=31+i*14.5;
    label(ctx,String(start+i+1).padStart(2,'0'),0,y,3.6,{bold:true});
    label(ctx,step.title,11,y,3.8,{bold:true,max:179});
    const lines=[];
    let line='';
    ctx.font='400 3.1px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
    const description=step.description.replace('观察高亮检查提示','确认各面板随脊线展开').replace('高亮','编号所指的');
    for(const char of description){
     if(line&&ctx.measureText(line+char).width>177){lines.push(line);line=''}
     line+=char;
    }
    if(line)lines.push(line);
    lines.forEach((text,index)=>label(ctx,text,11,y+4.6+index*3.4,3.1));
   });
   label(ctx,`制作步骤 ${Math.floor(start/rows)+1} / ${Math.ceil(plan.steps.length/rows)}`,190,271,3,{align:'right'});
   pages.push({image:await canvasImage(canvas),rect:[10,10,190,277]});
  }
  return pages;
 }
 function pdf(pages,{duplex=false}={}){
  const encoder=new TextEncoder(),parts=[],offsets=[0];
  let length=0;
  const put=value=>{
   const bytes=typeof value==='string'?encoder.encode(value):value;
   parts.push(bytes);length+=bytes.length;
  };
  const object=(id,contents)=>{
   offsets[id]=length;put(id+' 0 obj\n');
   for(const content of contents)put(content);
   put('\nendobj\n');
  };
  const stream=(id,data,dictionary='')=>{
   const bytes=typeof data==='string'?encoder.encode(data):data;
   object(id,[`<< ${dictionary} /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream']);
  };
  const box=`/MediaBox [0 0 ${number(pt(210))} ${number(pt(297))}]`;
  put('%PDF-1.4\n%');put(new Uint8Array([226,227,207,211,10]));
  object(1,[`<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None${duplex?' /Duplex /DuplexFlipLongEdge':''} >> >>`]);
  let id=3;
  const kids=[];
  for(const page of pages){
   const pageId=id++,content=id++;
   kids.push(pageId+' 0 R');
   let resources='',drawing=page.drawing;
   if(page.image){
    const imageId=id++,image=page.image,[x,y,w,h]=page.rect;
    resources=`/XObject << /View ${imageId} 0 R >>`;
    drawing=`q ${pt(w)} 0 0 ${pt(h)} ${pt(x)} ${pt(y)} cm /View Do Q`;
    stream(imageId,image.bytes,`/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`);
   }else if(page.labels)resources='/Font << /LineLabels << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >>';
   object(pageId,[`<< /Type /Page /Parent 2 0 R ${box} /Resources << ${resources} >> /Contents ${content} 0 R >>`]);
   stream(content,drawing);
  }
  object(2,[`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`]);
  const xref=length;
  put(`xref\n0 ${id}\n0000000000 65535 f \n`);
  for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n');
  put(`trailer\n<< /Size ${id} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'});
 }
 const dialog=document.createElement('dialog');
 dialog.className='paper-dialog';
 dialog.id='a4Export';
 dialog.setAttribute('aria-labelledby','a4ExportHeading');
 dialog.innerHTML=`<form>
  <div class="dialog-head"><h2 id="a4ExportHeading">导出 A4 PDF</h2><button type="button" id="cancelA4Pdf">关闭</button></div>
  <label>PDF 类型 <select name="kind">
   <optgroup label="当前作品"><option value="sheet">双面纸样</option><option value="steps">纸样与裁折步骤</option></optgroup>
   <optgroup label="内置示例"><option value="example">三层台阶试折</option></optgroup>
  </select></label>
  <label id="a4ProjectName">项目名称 <input name="title" type="text" maxlength="48" required></label>
  <label id="a4DrawingNumber">图号 <input name="drawingNumber" type="text" maxlength="12" placeholder="可选"></label>
  <p id="a4ExportNote" role="status"></p>
  <button type="submit">下载 PDF</button>
 </form>`;
 document.body.append(dialog);
 const form=dialog.querySelector('form'),nameField=form.elements.namedItem('title');
 const numberField=form.elements.namedItem('drawingNumber');
 const kindField=form.elements.namedItem('kind');
 const note=dialog.querySelector('#a4ExportNote'),submit=form.querySelector('[type="submit"]');
 const app=window.FolioBloom;
 let draft=null;
 document.querySelector('#exportA4Pdf').onclick=()=>{
  const state=app.state(),widthMm=state.workflowSettings.widthMm;
  const title=state.title||document.querySelector('#workName').textContent.trim();
  nameField.value=title.slice(0,48);
  numberField.value=title.match(/^(\d+)\s*号/)?.[1]||'';
  draft={lines:state.lines,removedAreas:state.removedAreas,widthMm,orient:p=>app.flatPaperPoint(p,state.title)};
  kindField.value='sheet';
  nameField.setCustomValidity('');
  update();
  dialog.showModal();
 };
 function update(){
  const {widthMm,lines}=draft,kind=kindField.value,sample=kind==='example';
  const nameLabel=dialog.querySelector('#a4ProjectName'),numberLabel=dialog.querySelector('#a4DrawingNumber');
  nameField.disabled=nameLabel.hidden=sample;
  numberField.disabled=numberLabel.hidden=kind!=='sheet';
  submit.disabled=!sample&&!lines.length;
  if(sample){note.textContent='下载内置的三层台阶试折示例。';return}
  const warnings=[];
  if(!lines.length)warnings.push('请先在绘制区添加线条，或选择内置示例。');
  else{
   if(widthMm>200)warnings.push(`纸样将从 ${widthMm} mm 等比缩到 200 mm，以适应 A4 的打印边距。`);
   warnings.push(kind==='sheet'?'正面是展开纸样，背面是图签和可生成的 90° 成形图。':'第 1 页是带线号的纸样，后面是当前作品的裁折步骤。');
  }
  note.textContent=warnings.join(' ');
 }
 kindField.onchange=update;
 dialog.querySelector('#cancelA4Pdf').onclick=()=>dialog.close();
 nameField.oninput=()=>nameField.setCustomValidity('');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||!draft)return;
  const kind=kindField.value;
  if(kind==='example'){
   const link=document.createElement('a');
   link.href='data:application/pdf;base64,'+window.PaperPdfExample;
   link.download='方寸生-三层台阶试折.pdf';
   link.click();
   dialog.close();
   return;
  }
  const title=nameField.value.trim();
  if(!title){nameField.setCustomValidity('请输入项目名称。');nameField.reportValidity();return}
  const job=draft;
  submit.disabled=true;
  try{
   const width=widthOnA4(job.widthMm);
   const isSteps=kind==='steps',plan=isSteps?app.stepsForExport():null;
   const model=plan?.model||PaperOA.compile(job.lines,job.removedAreas);
   const drawing=front(job.lines,model.axis,width,job.orient,isSteps);
   const pages=isSteps?await stepPages(plan,title,width,job.widthMm):
    [{image:await titleBlock(title,numberField.value.trim(),width,job.widthMm,app.exportFormedDrawing(model)),rect:[10,10,76,52]}];
   const url=URL.createObjectURL(pdf([{drawing,labels:isSteps},...pages],{duplex:!isSteps}));
   const link=document.createElement('a');
   link.href=url;
   link.download=title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+(isSteps?'-裁折步骤-A4.pdf':'-A4.pdf');
   link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   if(draft===job)dialog.close();
  }catch(error){
   if(draft===job)note.textContent='PDF 生成失败，请重试。';
   console.error(error);
  }finally{if(draft===job)submit.disabled=false}
 };
})();
