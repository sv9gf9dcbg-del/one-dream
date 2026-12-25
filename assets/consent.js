(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const form=$('consent-form'); if(!form)return;
  const checks=[...document.querySelectorAll('.notice-check')];
  const terms=[...document.querySelectorAll('.consent-term')].map((el,i)=>({number:i+1,title:el.querySelector('h3').textContent,body:el.querySelector('.term-body').textContent}));
  const legal=$('legal-note').textContent;
  const name=$('customer-name'),vehicle=$('vehicle-number'),work=$('work-type'),final=$('final-consent'),complete=$('complete-consent');
  const pad=$('signature-pad'),ctx=pad.getContext('2d'),placeholder=$('signature-placeholder'),undo=$('undo-signature'),clear=$('clear-signature');
  let strokes=[],active=null,pointer=null,record=null,pdfBlob=null,pdfFile=null,pdfUrl=null,busy=false;
  const validStroke=()=>strokes.some(stroke=>stroke.some(p=>Math.hypot(p[0]-stroke[0][0],p[1]-stroke[0][1])>=7));
  const checkedCount=()=>checks.filter(c=>c.checked).length;
  function ready(){return checkedCount()===7 && name.value.trim().length>0 && validStroke() && final.checked;}
  function refresh(){
    const count=checkedCount();
    $('notice-count').textContent=count+' / 7 項目確認済み';
    $('notice-progress').value=count;
    checks.forEach(c=>c.closest('.consent-term').classList.toggle('checked',c.checked));
    const signed=validStroke();
    $('signature-status').textContent=signed?'署名を入力済みです。':'署名はまだ入力されていません。';
    placeholder.hidden=strokes.length>0;
    undo.disabled=strokes.length===0;clear.disabled=strokes.length===0;
    complete.disabled=!ready()||busy;
  }
  function redraw(){
    ctx.clearRect(0,0,pad.width,pad.height);
    ctx.strokeStyle='#141a16';ctx.fillStyle='#141a16';ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
    for(const stroke of strokes){
      if(!stroke.length)continue;
      ctx.beginPath();ctx.arc(stroke[0][0],stroke[0][1],2.5,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(stroke[0][0],stroke[0][1]);
      for(let i=1;i<stroke.length;i++)ctx.lineTo(stroke[i][0],stroke[i][1]);ctx.stroke();
    }
  }
  function point(e){
    const r=pad.getBoundingClientRect();
    return [Math.max(0,Math.min(pad.width,(e.clientX-r.left)/r.width*pad.width)),Math.max(0,Math.min(pad.height,(e.clientY-r.top)/r.height*pad.height))];
  }
  pad.addEventListener('pointerdown',e=>{
    if(pointer!==null || busy || (e.pointerType==='mouse' && e.button!==0))return;
    e.preventDefault();pointer=e.pointerId;active=[point(e)];strokes.push(active);
    try{pad.setPointerCapture(pointer);}catch{}
    redraw();refresh();
  });
  pad.addEventListener('pointermove',e=>{
    if(pointer!==e.pointerId || !active)return;
    e.preventDefault();
    const events=e.getCoalescedEvents?.();
    for(const ev of (events?.length?events:[e])) active.push(point(ev));
    redraw();refresh();
  });
  function end(e){if(pointer!==e.pointerId)return;pointer=null;active=null;refresh();}
  pad.addEventListener('pointerup',end);pad.addEventListener('pointercancel',end);pad.addEventListener('lostpointercapture',end);
  undo.addEventListener('click',()=>{if(pointer!==null)return;strokes.pop();redraw();refresh();});
  clear.addEventListener('click',()=>{if(pointer!==null)return;strokes=[];redraw();refresh();});
  form.addEventListener('input',refresh);form.addEventListener('change',refresh);
  function timeString(date){
    return new Intl.DateTimeFormat('ja-JP',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Tokyo'}).format(date)+' (JST)';
  }
  function idString(){
    const date=new Date();const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
    const part=type=>parts.find(p=>p.type===type)?.value||'';
    const nonce=globalThis.crypto?.randomUUID?.().slice(0,8).toUpperCase() || Math.random().toString(36).slice(2,10).toUpperCase();
    return 'OD-'+part('year')+part('month')+part('day')+'-'+nonce;
  }
  async function loadImage(src){
    return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
  }
  const fonts='"Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
  function setFont(c,size,weight='400'){c.font=weight+' '+size+'px '+fonts;c.textBaseline='top';}
  function linesFor(c,text,maxWidth){
    const rows=[];
    for(const para of String(text).split('\n')){
      if(!para){rows.push('');continue;}
      let line='';
      for(const ch of Array.from(para)){
        if(line && c.measureText(line+ch).width>maxWidth){rows.push(line);line=ch;}else line+=ch;
      }
      rows.push(line);
    }
    return rows;
  }
  function textBlock(c,text,x,y,maxWidth,size=27,leading=38,weight='400',color='#26312a'){
    setFont(c,size,weight);c.fillStyle=color;
    for(const line of linesFor(c,text,maxWidth)){c.fillText(line,x,y);y+=leading;}
    return y;
  }
  function rect(c,x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
  function rule(c,y){rect(c,78,y,1084,2,'#d5dcd6');}
  async function pageImages(r){
    await document.fonts?.ready;
    const signature=await loadImage(r.signature);
    let logo=null;try{logo=await loadImage('../assets/road-logo.png');}catch{}
    const result=[];
    for(let p=0;p<2;p++){
      const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;
      const c=canvas.getContext('2d');const W=1084;
      rect(c,0,0,1240,1754,'#fff');
      rect(c,0,0,1240,10,'#bc1c23');
      if(logo){c.drawImage(logo,73,382,685,70,78,50,340,35);}
      else textBlock(c,'ONE DREAM',78,48,380,36,43,'900','#111a14');
      setFont(c,20,'500');c.fillStyle='#606961';c.textAlign='right';c.fillText(r.id,1162,58);c.textAlign='left';
      textBlock(c,'ロードサービス 注意事項・作業同意書',78,118,W,40,50,'800','#151e18');
      textBlock(c,'署名日時（端末日時）: '+r.date,78,174,W,23,34,'500','#526158');
      rule(c,222);
      let y=249;
      if(p===0){
        setFont(c,23,'400');const rows=linesFor(c,legal,W-44),h=rows.length*32+32;
        rect(c,78,y,W,h,'#f0f4f0');textBlock(c,legal,100,y+15,W-44,23,32,'400','#3e5243');y+=h+28;
      }
      for(const term of terms.slice(p===0?0:4,p===0?4:7)){
        const titleY=y;
        y=textBlock(c,term.title,78,y,W-180,29,38,'800','#172019')+9;
        rect(c,1000,titleY,162,40,'#e8f2e8');textBlock(c,'確認済み',1026,titleY+6,140,22,30,'700','#1f6334');
        y=textBlock(c,term.body,78,y,W,27,38,'400','#28332b')+18;
        rule(c,y);y+=23;
      }
      if(p===1){
        y+=5;y=textBlock(c,'お客様のご署名',78,y,W,31,41,'800','#172019')+8;
        y=textBlock(c,'上記7項目の注意事項を読み、確認したうえで、ロードサービスの作業を依頼します。',78,y,W,25,35,'500','#28332b')+6;
        y=textBlock(c,'お名前：'+r.name,78,y,W,28,38,'700','#172019');
        y=textBlock(c,'車両登録番号：'+(r.vehicle||'記載なし')+'　　作業内容：'+(r.work||'記載なし'),78,y,W,24,33,'400','#28332b')+12;
        const signatureHeight=Math.min(210,1585-y);
        if(signatureHeight<100)throw new Error('PDF layout overflow');
        rect(c,78,y,W,signatureHeight,'#f7f9f7');c.strokeStyle='#b4c3b6';c.lineWidth=2;c.strokeRect(78,y,W,signatureHeight);
        const ratio=Math.min((W-36)/signature.width,(signatureHeight-18)/signature.height);
        const sw=signature.width*ratio,sh=signature.height*ratio;
        c.drawImage(signature,78+(W-sw)/2,y+(signatureHeight-sh)/2,sw,sh);y+=signatureHeight+16;
      }
      if(y>1625)throw new Error('PDF layout overflow');
      rule(c,1651);textBlock(c,'ONE DREAM　宮城県登米市南方町峯38番地　TEL 090-1932-1763',78,1670,W-100,21,29,'500','#59665d');
      setFont(c,20,'500');c.textAlign='right';c.fillStyle='#59665d';c.fillText((p+1)+' / 2',1162,1670);c.textAlign='left';
      const data=canvas.toDataURL('image/jpeg',0.94).split(',')[1];
      const bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
      result.push({bytes,width:canvas.width,height:canvas.height});
    }
    return result;
  }
  // Build a portable two-page PDF from the rendered, high-resolution A4 page images.
  function makePDF(images){
    const enc=new TextEncoder(),parts=[],offsets=[0];let length=0;
    const add=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);length+=b.length;};
    const object=(n,body)=>{offsets[n]=length;add(n+' 0 obj\n');if(Array.isArray(body))body.forEach(add);else add(body);add('\nendobj\n');};
    add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
    const kids=images.map((_,i)=>(3+i*3)+' 0 R').join(' ');
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+kids+'] >>');
    images.forEach((im,i)=>{
      const n=3+3*i,commands='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
      object(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');
      object(n+1,['<< /Length '+enc.encode(commands).length+' >>\nstream\n',commands,'endstream']);
      object(n+2,['<< /Type /XObject /Subtype /Image /Width '+im.width+' /Height '+im.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.bytes.length+' >>\nstream\n',im.bytes,'\nendstream']);
    });
    const xref=length,size=3+images.length*3;
    add('xref\n0 '+size+'\n0000000000 65535 f \n');
    for(let i=1;i<size;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
    add('trailer\n<< /Size '+size+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }
  function printMarkup(r) {
    const doc=$('print-document');doc.replaceChildren();
    const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;};
    for(let page=0;page<2;page++){
      const sheet=el('div',null,'print-sheet');
      sheet.append(el('h1','ONE DREAM　ロードサービス 注意事項・作業同意書'),el('p',r.id+'　署名日時（端末日時）：'+r.date));
      if(page===0)sheet.append(el('p',legal,'print-legal'));
      for(const t of terms.slice(page===0?0:4,page===0?4:7)){
        const item=el('article',null,'print-term');item.append(el('h2',t.title+'　［確認済み］'),el('p',t.body));sheet.append(item);
      }
      if(page===1){
        const signed=el('div',null,'print-signed');
        signed.append(el('h2','お客様のご署名'),el('p','上記7項目の注意事項を読み、確認したうえで、ロードサービスの作業を依頼します。'),el('p','お名前：'+r.name),el('p','車両登録番号：'+(r.vehicle||'記載なし')+'　　作業内容：'+(r.work||'記載なし')));
        const im=document.createElement('img');im.src=r.signature;im.alt='お客様の手書き署名';signed.append(im);sheet.append(signed);
      }
      sheet.append(el('p','ONE DREAM　TEL 090-1932-1763　　'+(page+1)+' / 2','print-footer'));doc.append(sheet);
    }
  }
  const receipt=$('receipt'),status=$('consent-status'),receiptStatus=$('receipt-status');
  const save=$('save-pdf'),share=$('share-pdf'),print=$('print-pdf');
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||!ready()){status.textContent='7項目、お名前、署名、最終確認をご入力ください。';return;}
    busy=true;refresh();status.textContent='署名済みPDFを作成しています…';
    record={id:idString(),date:timeString(new Date()),name:name.value.trim(),vehicle:vehicle.value.trim(),work:work.value,signature:pad.toDataURL('image/png')};
    $('receipt-id').textContent=record.id;$('receipt-date').textContent=record.date;$('receipt-name').textContent=record.name;$('receipt-signature').src=record.signature;
    printMarkup(record);
    try{
      const images=await pageImages(record);pdfBlob=makePDF(images);
      pdfFile=new File([pdfBlob],'ONE_DREAM_作業同意書_'+record.id+'.pdf',{type:'application/pdf'});
      if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(pdfBlob);
      save.disabled=false;share.disabled=false;receiptStatus.textContent='PDFを作成しました。保存するか、担当者へ共有してください。';
    }catch(err){
      pdfBlob=null;pdfFile=null;save.disabled=true;share.disabled=true;receiptStatus.textContent='PDFの直接作成ができませんでした。「印刷・PDF保存」から保存してください。';
    }
    status.textContent='';form.hidden=true;receipt.hidden=false;busy=false;
    receipt.scrollIntoView({block:'start',behavior:'smooth'});
  });
  save.addEventListener('click',()=>{
    if(!pdfFile||!pdfUrl)return;
    const a=document.createElement('a');a.href=pdfUrl;a.download=pdfFile.name;a.rel='noopener';document.body.append(a);a.click();a.remove();receiptStatus.textContent='PDFのダウンロードを開始しました。端末の保存先をご確認ください。';
  });
  share.addEventListener('click',async()=>{
    if(!pdfFile)return;
    try{
      if(navigator.share&&navigator.canShare?.({files:[pdfFile]})) {await navigator.share({files:[pdfFile],title:'ONE DREAM 作業同意書'});receiptStatus.textContent='共有操作が完了しました。';}
      else receiptStatus.textContent='この端末ではPDFの直接共有に対応していません。PDFを保存後、LINE・SMS・メールなどで共有してください。';
    }catch(e){receiptStatus.textContent=e.name==='AbortError'?'共有をキャンセルしました。':'共有できませんでした。PDFを保存してから共有してください。';}
  });
  print.addEventListener('click',()=>{if(record)window.print();});
  $('edit-consent').addEventListener('click',()=>{
    receipt.hidden=true;form.hidden=false;record=null;pdfBlob=null;pdfFile=null;
    if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}
    $('print-document').replaceChildren();receiptStatus.textContent='';refresh();form.scrollIntoView({block:'start'});
  });
  $('copy-consent-url').addEventListener('click',async()=>{
    const u=$('consent-url'),s=$('consent-copy-status');
    try{if(!navigator.clipboard)throw new Error();await navigator.clipboard.writeText(u.value);s.textContent='URLをコピーしました。';}
    catch{u.select();s.textContent='URLを選択しました。コピーして共有してください。';}
  });
  refresh();
})();
