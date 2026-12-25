(() => {
  const $ = id => document.getElementById(id);
  const get = $('get-location'), status = $('loc-status'), result = $('loc-result');
  const landmark=$('landmark'), details=$('details'), preview=$('loc-preview'), sms=$('send-sms'), copy=$('copy-msg');
  if (!get || !status || !result || !landmark || !details || !preview || !sms || !copy) return;
  let position = null;
  let message = '';
  const phone = '09019321763';
  const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const clean = s => s.trim();
  function refresh() {
    const address=clean(landmark.value), note=clean(details.value);
    const ready=Boolean(position || address);
    if (!ready) {
      message='';
      preview.textContent='現在地を取得するか、住所・目印を入力してください。';
      sms.removeAttribute('href');
      sms.setAttribute('aria-disabled','true');
      sms.classList.add('disabled');
      copy.disabled=true; return;
    }
    const lines=['ONE DREAMへの位置情報連絡'];
    if(position) {
      lines.push('現在地（地図）: '+position.url);
      if(Number.isFinite(position.accuracy)) lines.push('位置精度の目安: 約'+Math.round(position.accuracy)+'m');
    }
    if(address) lines.push('住所・目印: '+address);
    if(note) lines.push('状況: '+note);
    message=lines.join('\n');
    preview.textContent=message;
    sms.href='sms:'+phone+(isApple?'&body=':'?body=')+encodeURIComponent(message);
    sms.removeAttribute('aria-disabled'); sms.classList.remove('disabled'); copy.disabled=false;
  }
  get.addEventListener('click',()=>{
    if (!navigator.geolocation) { status.textContent='現在地取得に対応していません。住所・目印を手入力してください。'; return; }
    get.disabled=true;
    status.textContent='現在地を取得しています。位置情報の利用を求められた場合は許可してください。';
    navigator.geolocation.getCurrentPosition(p=>{
      const lat=Number(p.coords.latitude).toFixed(6), lng=Number(p.coords.longitude).toFixed(6);
      position={lat,lng,accuracy:p.coords.accuracy,url:'https://www.google.com/maps?q='+lat+','+lng};
      $('loc-coordinates').textContent=lat+', '+lng;
      $('loc-accuracy').textContent=Number.isFinite(position.accuracy)?'位置精度の目安：約'+Math.round(position.accuracy)+'m':'';
      $('loc-map').href=position.url;
      result.hidden=false;
      status.textContent='現在地を取得しました。地図と送信内容をご確認ください。';
      get.textContent='現在地を再取得'; get.disabled=false;
      refresh();
    },err=>{
      get.disabled=false;
      const reasons={1:'位置情報の利用が許可されませんでした。',2:'現在地を取得できませんでした。',3:'現在地の取得に時間がかかりました。'};
      status.textContent=(reasons[err.code]||'現在地を取得できませんでした。')+'再試行するか、住所・目印を手入力してください。';
    },{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  });
  landmark.addEventListener('input',refresh); details.addEventListener('input',refresh);
  sms.addEventListener('click',e=>{if(!message)e.preventDefault();});
  async function copyText(value, statusEl) {
    try {
      if(navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(value);
      else {
        const field=document.createElement('textarea'); field.value=value; field.style.position='fixed';field.style.opacity='0';document.body.appendChild(field);field.select();
        const success=document.execCommand('copy');field.remove();if(!success)throw new Error('copy unavailable');
      }
      statusEl.textContent='コピーしました。';
    } catch {statusEl.textContent='コピーできませんでした。テキストを選択してコピーしてください。';}
  }
  copy.addEventListener('click',()=>{if(message)copyText(message,$('copy-status'));});
  $('copy-page').addEventListener('click',()=>copyText($('page-url').value,$('page-copy-status')));
  refresh();
})();
