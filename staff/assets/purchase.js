(() => {
  'use strict';
  const $ = id => document.getElementById(id), form = $('purchase-form');
  if (!form) return;
  const fields = ['number', 'date', 'seller', 'address', 'phone', 'owner', 'authority', 'car', 'model', 'plate', 'vin', 'first', 'mileage', 'inspection', 'history', 'condition', 'price', 'method', 'paymentdate', 'handover', 'place', 'transfer', 'transferdate', 'papers', 'terms'];
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const yen = v => '¥' + Number(v || 0).toLocaleString('ja-JP');
  const status = $('p-status'), output = $('p-output');
  const sign = {};
  let pdfURL = null, file = null, busy = false, record = null;

  function writeStatus(s, error = false) {
    status.textContent = s;
    status.classList.toggle('error', error);
  }

  for (const role of ['seller', 'buyer']) {
    const canvas = $('p-sign-' + role), c = canvas.getContext('2d');
    let active = null, last = null, strokes = 0;
    const drawPoint = e => {
      const b = canvas.getBoundingClientRect();
      return [(e.clientX - b.left) / b.width * canvas.width, (e.clientY - b.top) / b.height * canvas.height];
    };
    canvas.addEventListener('pointerdown', e => {
      if (active !== null || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      active = e.pointerId;
      last = drawPoint(e);
      try { canvas.setPointerCapture(active); } catch {}
    });
    canvas.addEventListener('pointermove', e => {
      if (active !== e.pointerId) return;
      e.preventDefault();
      const next = drawPoint(e);
      if (Math.hypot(next[0] - last[0], next[1] - last[1]) > 1) {
        c.strokeStyle = '#121a15';
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(...last);
        c.lineTo(...next);
        c.stroke();
        strokes++;
        last = next;
        $('p-sign-' + role + '-status').textContent = '署名入力済み';
      }
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(name, e => {
        if (active === e.pointerId) { active = null; last = null; }
      });
    }
    const clear = () => {
      if (active !== null) return;
      c.clearRect(0, 0, canvas.width, canvas.height);
      strokes = 0;
      $('p-sign-' + role + '-status').textContent = '未署名';
      $('p-agree').checked = false;
    };
    form.querySelector('[data-clear=' + role + ']').addEventListener('click', clear);
    sign[role] = { canvas, signed: () => strokes > 0, clear };
  }

  function values() { return Object.fromEntries(fields.map(k => [k, $('p-' + k).value.trim()])); }
  $('p-price').addEventListener('input', () => $('p-total').textContent = yen($('p-price').value));
  form.addEventListener('input', e => {
    if (fields.some(k => e.target.id === 'p-' + k)) {
      $('p-agree').checked = false;
      if (sign.seller.signed() || sign.buyer.signed()) {
        sign.seller.clear();
        sign.buyer.clear();
        writeStatus('契約内容が変更されたため、再確認のうえ双方が署名してください。');
      }
    }
  });

  $('p-date').value = today();
  $('p-number').value = 'BUY-' + today().replaceAll('-', '') + '-' + (crypto.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 10)).toUpperCase();
  $('p-paymentdate').value = today();
  $('p-handover').value = today();

  const W = 1084, L = 78, R = 1162, BOTTOM = 1590, INK = '#172019', MUTED = '#56635a';
  const FONT = '"Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",Meiryo,sans-serif';
  function font(c, size, weight) { c.font = weight + ' ' + size + 'px ' + FONT; c.textBaseline = 'top'; }
  function text(c, t, x, y, size = 25, weight = 400, color = INK, align = 'left', max) {
    font(c, size, weight); c.fillStyle = color; c.textAlign = align;
    if (max) c.fillText(String(t), x, y, max); else c.fillText(String(t), x, y);
    c.textAlign = 'left';
  }
  function box(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function wrap(c, s, width, size = 25, weight = 400) {
    font(c, size, weight);
    const a = [];
    for (const p of String(s || '').split('\n')) {
      let l = '';
      for (const ch of Array.from(p)) {
        if (l && c.measureText(l + ch).width > width) { a.push(l); l = ch; } else l += ch;
      }
      a.push(l);
    }
    return a;
  }
  function block(c, s, x, y, w, size = 25, leading = 34, weight = 400, color = INK) {
    for (const l of wrap(c, s, w, size, weight)) { text(c, l, x, y, size, weight, color); y += leading; }
    return y;
  }
  const dateLabel = s => s ? s.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日') : '未記載';

  async function render(d, final) {
    await document.fonts?.ready;
    let logo = null;
    try {
      logo = await new Promise((ok, fail) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = fail;
        i.src = '/one-dream/assets/road-logo.png';
      });
    } catch {}
    const pages = [];
    let c, y;
    function header(first) {
      const cv = document.createElement('canvas'); cv.width = 1240; cv.height = 1754;
      c = cv.getContext('2d'); pages.push(cv);
      box(c, 0, 0, 1240, 1754, '#fff'); box(c, 0, 0, 1240, 12, '#b91f29');
      text(c, '自動車売買契約書', L, 65, 48, 900);
      text(c, 'No. ' + d.number, R, 70, 22, 600, MUTED, 'right', 610);
      text(c, '契約日 ' + dateLabel(d.date), R, 104, 23, 500, MUTED, 'right');
      if (logo) c.drawImage(logo, 95, 495, 887, 91, L, 133, 300, 31);
      if (!final || !first) {
        text(c, final ? '続き' : '署名前・確認用', R, 137, 23, 800, final ? MUTED : '#ad1f28', 'right');
      }
      box(c, L, 187, W, 2, '#d9dfda');
      y = 212;
    }
    function ensure(h) { if (y + h > BOTTOM) header(false); }
    function heading(s) { ensure(87); box(c, L, y, W, 43, '#e8f0e9'); text(c, s, L + 12, y + 8, 25, 800); y += 55; }
    function field(label, value) {
      const lines = wrap(c, value || '—', W - 285, 23);
      let h = Math.max(40, lines.length * 31 + 12);
      if (h > BOTTOM - 240) throw new Error('contract field too long');
      ensure(h);
      text(c, label, L + 12, y + 4, 21, 600, MUTED);
      block(c, value || '—', L + 270, y + 3, W - 285, 23, 31, 400);
      y += h;
      box(c, L, y, W, 1, '#e0e6e0');
      y += 4;
    }
    function paragraph(s) {
      const lines = wrap(c, s, W, 23);
      let h = lines.length * 33 + 15;
      ensure(h);
      y = block(c, s, L, y, W, 23, 33, 400) + 15;
    }

    header(true);
    paragraph('売主（甲）と買主（乙）は、以下に記載する車両の売買について、下記の条件で合意する。');
    heading('売主（甲）・買主（乙）');
    field('売主氏名・法人名', d.seller);
    field('売主住所', d.address);
    field('売主電話番号', d.phone);
    field('車検証上の所有者', d.owner);
    field('売却権限の確認', d.authority);
    field('買主', 'ONE DREAM　佐藤 一夢');
    field('買主所在地', '宮城県登米市南方町峯38番地');
    field('買主連絡先', '090-1932-1763 ／ 古物商許可 221160000730');
    y += 16;
    heading('対象車両');
    for (const [label, val] of [
      ['メーカー・車名', d.car], ['型式', d.model], ['車両登録番号', d.plate], ['車台番号', d.vin],
      ['初度登録年月', d.first], ['走行距離', d.mileage !== '' ? Number(d.mileage).toLocaleString('ja-JP') + ' km' : ''],
      ['車検有効期限', d.inspection ? dateLabel(d.inspection) : ''], ['修復歴', d.history], ['車両状態・申告事項', d.condition],
    ]) field(label, val);
    y += 16;
    heading('売買代金・引渡し条件');
    ensure(95);
    box(c, L, y, W, 73, '#f0f4f0');
    text(c, '売買代金（総額）', L + 15, y + 22, 26, 800);
    text(c, yen(d.price), R - 15, y + 12, 39, 900, INK, 'right', 420);
    y += 88;
    for (const [label, val] of [
      ['支払方法', d.method], ['支払期日', dateLabel(d.paymentdate)], ['車両引渡日', dateLabel(d.handover)],
      ['引渡場所', d.place], ['登録手続き担当', d.transfer], ['手続き予定日', d.transferdate ? dateLabel(d.transferdate) : ''],
      ['必要書類・鍵等の引渡し', d.papers], ['特約・その他合意事項', d.terms],
    ]) field(label, val);
    y += 18;
    ensure(final ? 400 : 350);
    heading('署名欄');
    paragraph('双方は上記契約内容を確認し、署名する。');
    if (final) paragraph('署名確認日時（端末日時・JST）：' + new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Tokyo' }).format(new Date()));
    ensure(230);
    const gap = 24, bw = (W - gap) / 2;
    for (const [idx, role, label] of [[0, 'seller', '売主（甲）　署名'], [1, 'buyer', '買主（乙）　署名']]) {
      const x = L + idx * (bw + gap);
      text(c, label, x, y, 24, 700);
      box(c, x, y + 40, bw, 167, '#f8faf8');
      c.strokeStyle = '#b9c5bb';
      c.lineWidth = 2;
      c.strokeRect(x, y + 40, bw, 167);
      if (final && sign[role].signed()) {
        const cv = sign[role].canvas, s = Math.min((bw - 24) / cv.width, 145 / cv.height);
        c.drawImage(cv, x + (bw - cv.width * s) / 2, y + 40 + (167 - cv.height * s) / 2, cv.width * s, cv.height * s);
      }
    }
    return pages.map((cv, i) => {
      const x = cv.getContext('2d');
      box(x, L, 1650, W, 2, '#d9dfda');
      text(x, 'ONE DREAM', L, 1670, 22, 800, MUTED);
      text(x, 'No. ' + d.number, R - 90, 1670, 18, 400, MUTED, 'right', 680);
      text(x, (i + 1) + ' / ' + pages.length, R, 1669, 20, 600, MUTED, 'right');
      const url = cv.toDataURL('image/jpeg', 0.94);
      return { url, bytes: Uint8Array.from(atob(url.split(',')[1]), k => k.charCodeAt(0)), width: cv.width, height: cv.height };
    });
  }

  function makePDF(images) {
    const enc = new TextEncoder(), parts = [], offsets = [0];
    let length = 0;
    const add = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); length += b.length; };
    const object = (n, body) => { offsets[n] = length; add(n + ' 0 obj\n'); if (Array.isArray(body)) body.forEach(add); else add(body); add('\nendobj\n'); };
    add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const kids = images.map((_, i) => (3 + i * 3) + ' 0 R').join(' ');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Count ' + images.length + ' /Kids [' + kids + '] >>');
    images.forEach((im, i) => {
      const n = 3 + 3 * i, commands = 'q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
      object(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>');
      object(n + 1, ['<< /Length ' + enc.encode(commands).length + ' >>\nstream\n', commands, 'endstream']);
      object(n + 2, ['<< /Type /XObject /Subtype /Image /Width ' + im.width + ' /Height ' + im.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n', im.bytes, '\nendstream']);
    });
    const xref = length, size = 3 + images.length * 3;
    add('xref\n0 ' + size + '\n0000000000 65535 f \n');
    for (let i = 1; i < size; i++) add(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    add('trailer\n<< /Size ' + size + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function release() {
    if (pdfURL) URL.revokeObjectURL(pdfURL);
    pdfURL = null; file = null; record = null;
    $('p-preview').replaceChildren();
    $('doc-print-pages').replaceChildren();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const d = values();
    if (fields.filter(k => ['number', 'date', 'seller', 'address', 'owner', 'authority', 'car', 'vin', 'price', 'paymentdate', 'handover', 'place', 'transfer'].includes(k)).some(k => !d[k])) {
      writeStatus('必須項目を入力してください。', true);
      return;
    }
    if (d.paymentdate < d.date || d.handover < d.date) {
      writeStatus('支払期日と引渡日は契約日以降を入力してください。', true);
      return;
    }
    const final = sign.seller.signed() && sign.buyer.signed() && $('p-agree').checked;
    if ($('p-agree').checked && !final) {
      writeStatus('署名済みとして発行するには、売主と買主の両方の署名が必要です。', true);
      return;
    }
    busy = true; $('p-create').disabled = true;
    writeStatus('契約書PDFを作成しています…');
    try {
      release();
      const pages = await render(d, final), blob = makePDF(pages);
      file = new File([blob], 'ONE_DREAM_車両売買契約書_' + d.number.replace(/[^\p{L}\p{N}._-]+/gu, '_') + '.pdf', { type: 'application/pdf' });
      pdfURL = URL.createObjectURL(blob);
      record = d;
      pages.forEach((p, i) => {
        const im = new Image(); im.src = p.url; im.alt = '自動車売買契約書 ' + (i + 1) + 'ページ';
        $('p-preview').append(im);
        $('doc-print-pages').append(im.cloneNode());
      });
      $('p-output-title').textContent = final ? '署名済み契約書の確認' : '署名前・確認用契約書';
      $('p-output-info').textContent = d.seller + '　' + d.car + '　' + yen(d.price);
      form.hidden = true; output.hidden = false;
      writeStatus(''); $('p-share-status').textContent = '';
      output.scrollIntoView({ block: 'start' });
    } catch (err) {
      console.error(err);
      release();
      writeStatus('契約書PDFを作成できませんでした。入力内容をご確認ください。', true);
    } finally {
      busy = false; $('p-create').disabled = false;
    }
  });

  $('p-download').addEventListener('click', () => {
    if (!file) return;
    const a = document.createElement('a'); a.href = pdfURL; a.download = file.name; a.rel = 'noopener';
    document.body.append(a); a.click(); a.remove();
    $('p-share-status').textContent = 'PDFのダウンロードを開始しました。';
  });
  $('p-share').addEventListener('click', async () => {
    if (!file) return;
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'ONE DREAM 車両売買契約書', files: [file] });
        $('p-share-status').textContent = '共有先で送信状況をご確認ください。';
      } else {
        $('p-share-status').textContent = 'この端末では直接共有できません。PDFを保存し、LINEやメールに添付してください。';
      }
    } catch (e) {
      $('p-share-status').textContent = e.name === 'AbortError' ? '共有をキャンセルしました。' : '共有できませんでした。PDF保存後に共有してください。';
    }
  });
  $('p-print').addEventListener('click', () => { if (record) window.print(); });
  $('p-edit').addEventListener('click', () => {
    release(); output.hidden = true; form.hidden = false; $('p-agree').checked = false; form.scrollIntoView({ block: 'start' });
  });
})();
