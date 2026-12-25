(() => {
  'use strict';
  const rates = ['10', '8', 'exempt', 'outside'];
  const rateLabel = { 10: '10%', 8: '8%（軽減）', exempt: '非課税', outside: '不課税' };
  const yen = v => '¥' + Number(v).toLocaleString('ja-JP');
  const nfmt = v => Number(v).toLocaleString('ja-JP', { maximumFractionDigits: 2 });
  const roundLine = (q, p) => Math.sign(p) * Math.floor((Math.round(q * 100) * Math.abs(p) + 50) / 100);

  function calculate(lines) {
    const base = Object.fromEntries(rates.map(r => [r, 0])), used = new Set();
    const items = lines.map(l => {
      const amount = roundLine(Number(l.qty) || 0, Number(l.price) || 0);
      base[l.rate] += amount;
      used.add(l.rate);
      return { ...l, amount };
    });
    const tax = { 10: Math.trunc(base[10] / 10), 8: Math.trunc(base[8] * 8 / 100), exempt: 0, outside: 0 };
    const subtotal = rates.reduce((n, r) => n + base[r], 0), taxTotal = tax[10] + tax[8];
    return { items, base, tax, used, subtotal, taxTotal, total: subtotal + taxTotal };
  }

  // Cabinet Office's published national holidays and substitute holidays for 2026 and 2027.
  const holidays = new Set([
    ...'01-01 01-12 02-11 02-23 03-20 04-29 05-03 05-04 05-05 05-06 07-20 08-11 09-21 09-22 09-23 10-12 11-03 11-23'.split(' ').map(d => '2026-' + d),
    ...'01-01 01-11 02-11 02-23 03-21 03-22 04-29 05-03 05-04 05-05 07-19 08-11 09-20 09-23 10-11 11-03 11-23'.split(' ').map(d => '2027-' + d),
  ]);

  function roadSurcharges(r) {
    const date = (r.request || '').slice(0, 10), time = (r.request || '').slice(11, 16);
    const night = !!time && (time >= '20:00' || time < '08:00');
    const sunday = !!date && new Date(date + 'T00:00:00Z').getUTCDay() === 0;
    const holiday = r.holidayoverride === 'yes' || (r.holidayoverride !== 'no' && (sunday || holidays.has(date)));
    const holidayKnown = !date || ['2026', '2027'].includes(date.slice(0, 4)) || sunday || r.holidayoverride !== 'auto';
    return { night, holiday, holidayKnown, highway: r.roadtype === 'highway' };
  }

  function elapsedMinutes(r) {
    if (!r.arrival || !r.finish) return null;
    const m = (Date.parse(r.finish + '+09:00') - Date.parse(r.arrival + '+09:00')) / 60000;
    return Number.isFinite(m) && m >= 0 ? Math.round(m) : null;
  }

  function plusDays(date, days) {
    if (!date) return '';
    const d = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(+d)) return '';
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function roadLines(r) {
    const out = [], flags = roadSurcharges(r);
    const add = (name, qty, unit, price, rate = '10') => out.push({ name, qty: String(qty), unit, price: String(price), rate });
    add('基本料金', 1, '式', 20000);
    if (+r.scene > 0) add('現場距離', +r.scene, 'km', 300);
    if (+r.tow > 0) add('搬送距離', +r.tow, 'km', 1000);
    const minutes = r.durationMode === 'auto' ? (elapsedMinutes(r) ?? 0) : +r.minutes || 0;
    if (minutes > 0) add('作業工数（1時間12,000円）', minutes, '分', 200);
    if (r.dolly) add('ドーリー使用', 1, '式', 5000);
    if (flags.highway) {
      add('高速道路加算（基本料金70%）', 1, '式', 14000);
      if (+r.toll > 0) add('高速道路通行料金', 1, '式', +r.toll, r.tolltax || '10');
    }
    if (r.weather) add('悪天候', 1, '式', 10000);
    if (r.safety) add('安全対策', 1, '式', 3000);
    if (r.cleanup) add('現場清掃', 1, '式', 3000);
    if (+r.workers > 0) add('追加作業員', +r.workers, '人', 5000);
    if (flags.night) add('夜間加算（基本料金70%）', 1, '式', 14000);
    if (flags.holiday) add('日曜・祝日加算', 1, '式', 5000);
    if (r.specialname.trim()) add(r.specialname, 1, '式', +r.specialprice || 0);
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { calculate, roundLine, roadSurcharges, roadLines, elapsedMinutes, plusDays };
    return;
  }

  const $ = id => document.getElementById(id), form = $('doc-form');
  if (!form) return;
  const ROAD = document.body.dataset.docMode === 'road';
  const BANK = '銀行振込\n七十七銀行　佐沼支店\n普通　9218122\nサトウ ハジメ';
  const roadFields = ['request', 'arrival', 'finish', 'insurance', 'phone', 'car', 'plate', 'vin', 'location', 'destination', 'workother', 'scene', 'tow', 'minutes', 'roadtype', 'toll', 'tolltax', 'workers', 'holidayoverride', 'specialname', 'specialprice'];
  const roadChecks = ['dolly', 'weather', 'safety', 'cleanup'];

  function readRoad() {
    if (!ROAD) return null;
    return {
      ...Object.fromEntries(roadFields.map(k => [k, $('road-' + k).value.trim()])),
      ...Object.fromEntries(roadChecks.map(k => [k, $('road-' + k).checked])),
      durationMode: $('road-duration-mode').value,
      work: [...form.querySelectorAll('[name=road-work]:checked')].map(x => x.value),
    };
  }

  function writeRoad(r) {
    if (!ROAD || !r) return;
    roadFields.forEach(k => { if (r[k] !== undefined) $('road-' + k).value = r[k]; });
    roadChecks.forEach(k => { $('road-' + k).checked = !!r[k]; });
    $('road-duration-mode').value = r.durationMode || 'auto';
    form.querySelectorAll('[name=road-work]').forEach(c => c.checked = r.work?.includes(c.value));
  }

  const linebox = $('doc-lines'), create = $('doc-create'), status = $('doc-status'), output = $('doc-output');
  const fields = ['number', 'date', 'customer', 'honorific', 'address', 'subject', 'workdate', 'duedate', 'payment', 'notes'];
  const type = () => form.querySelector('[name=doctype]:checked').value;
  const title = t => t === 'invoice' ? '請求書' : '見積書';
  const dateJP = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const docID = t => ((t === 'invoice' ? 'INV' : 'QT') + '-' + dateJP().replaceAll('-', '') + '-' + (crypto.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 10)).toUpperCase());
  let pdfFile = null, pdfURL = null, record = null, busy = false;

  const elem = (tag, txt, cls) => {
    const e = document.createElement(tag);
    if (txt !== undefined && txt !== null) e.textContent = txt;
    if (cls) e.className = cls;
    return e;
  };
  function labelled(row, name, control, field) {
    const l = elem('label');
    l.append(elem('span', name), control);
    control.dataset.field = field;
    control.setAttribute('aria-label', name);
    row.append(l);
  }
  function input(value, attrs = {}) {
    const e = elem('input');
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.value = value;
    return e;
  }

  function addLine(l = {}) {
    if (linebox.children.length >= 30) {
      setStatus('明細は30行まで追加できます。', true);
      return;
    }
    const row = elem('div', null, 'doc-line');
    labelled(row, '作業・商品名', input(l.name ?? '', { maxlength: '80', placeholder: '作業名', required: '' }), 'name');
    labelled(row, '数量', input(l.qty ?? '1', { type: 'number', min: '.01', max: '9999.99', step: '.01', inputmode: 'decimal', required: '' }), 'qty');
    labelled(row, '単位', input(l.unit ?? '式', { maxlength: '8', placeholder: '式' }), 'unit');
    labelled(row, '単価（円）', input(l.price ?? '', { type: 'number', min: '-99999999', max: '99999999', step: '1', inputmode: 'decimal', placeholder: '0', required: '' }), 'price');
    const sel = elem('select');
    rates.forEach(r => { const opt = elem('option', rateLabel[r]); opt.value = r; sel.append(opt); });
    sel.value = rates.includes(l.rate) ? l.rate : '10';
    labelled(row, '税区分', sel, 'rate');
    const amount = elem('output', '¥0', 'doc-line-amount');
    row.append(amount);
    const remove = elem('button', '×', 'doc-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', '明細を削除');
    remove.addEventListener('click', () => { row.remove(); if (!ROAD && !linebox.children.length) addLine(); refresh(); });
    row.append(remove);
    linebox.append(row);
    refresh();
    return row;
  }

  function items() {
    return [...linebox.children].map(row => Object.fromEntries([...row.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el.value.trim()])));
  }
  function data() {
    const extraLines = items(), road = readRoad();
    return {
      type: type(),
      ...Object.fromEntries(fields.map(k => [k, $('doc-' + k).value.trim()])),
      lines: ROAD ? [...roadLines(road), ...extraLines] : extraLines,
      extraLines,
      road,
    };
  }
  function summary(d) { return calculate(d.lines); }
  function summaryRow(label, amount, strong = false) {
    const row = elem('div', null, 'doc-summary-row' + (strong ? ' doc-sum-strong' : ''));
    row.append(elem('span', label), elem('span', yen(amount)));
    return row;
  }

  function refresh() {
    if (ROAD) {
      const r = readRoad(), f = roadSurcharges(r), elapsed = elapsedMinutes(r);
      $('doc-duedate').value = plusDays($('doc-workdate').value, 7);
      $('road-minutes').readOnly = r.durationMode === 'auto';
      if (r.durationMode === 'auto') $('road-minutes').value = elapsed ?? 0;
      $('road-duration-note').textContent = r.durationMode === 'auto'
        ? (elapsed === null ? '到着・完了日時の入力で自動計算' : '自動計算：' + Math.floor(elapsed / 60) + '時間 ' + elapsed % 60 + '分')
        : '手動指定';
      $('road-toll-label').hidden = $('road-toll-tax-label').hidden = !f.highway;
      $('road-night-result').textContent = !r.request ? '依頼日時を入力' : f.night ? '+14,000円' : '加算なし';
      $('road-night-result').classList.toggle('active', !!r.request && f.night);
      $('road-holiday-result').textContent = !r.request ? '依頼日時を入力' : !f.holidayKnown ? '祝日を確認・手動選択' : f.holiday ? '+5,000円' : '加算なし';
      $('road-holiday-result').classList.toggle('active', !!r.request && f.holiday);
      const list = $('road-generated');
      list.replaceChildren(...roadLines(readRoad()).map(l => {
        const row = elem('div');
        const left = elem('span', l.name);
        left.append(elem('small', nfmt(l.qty) + ' ' + l.unit + ' × ' + yen(l.price) + '／' + rateLabel[l.rate]));
        row.append(left, elem('strong', yen(roundLine(+l.qty, +l.price))));
        return row;
      }));
      $('road-arrival').required = $('road-finish').required = type() === 'invoice';
    }
    const d = data(), c = summary(d);
    $('doc-summary-heading').textContent = d.type === 'invoice' ? 'ご請求金額' : 'お見積金額';
    $('doc-total').textContent = yen(c.total);
    [...linebox.children].forEach((row, i) => row.querySelector('output').textContent = yen(roundLine(+d.extraLines[i]?.qty || 0, +d.extraLines[i]?.price || 0)));
    const list = $('doc-summary-rows');
    list.replaceChildren(summaryRow('税抜小計', c.subtotal));
    rates.filter(r => c.used.has(r)).forEach(r => {
      list.append(summaryRow(rateLabel[r] + ' 対象', c.base[r]));
      if (r === '10' || r === '8') list.append(summaryRow('消費税 ' + rateLabel[r], c.tax[r]));
    });
    list.append(summaryRow('税込合計', c.total, true));
    $('doc-work-label').textContent = ROAD ? '作業日（必須）' : d.type === 'invoice' ? '取引日・作業日' : '作業予定日（任意）';
    $('doc-workdate').required = ROAD || d.type === 'invoice';
    $('doc-due-label').textContent = ROAD ? 'お支払期限（作業日から7日後）' : d.type === 'invoice' ? 'お支払期限（任意）' : '見積有効期限（任意）';
    $('doc-add-line').disabled = linebox.children.length >= 30;
    if ($('doc-preset')) $('doc-preset').disabled = linebox.children.length >= 30;
  }

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }
  function switchType(t, resetDate = true) {
    form.querySelector('[name=doctype][value=' + t + ']').checked = true;
    $('doc-number').value = docID(t);
    if (resetDate) { $('doc-date').value = dateJP(); $('doc-duedate').value = ''; }
    if (t === 'invoice' && !$('doc-workdate').value) $('doc-workdate').value = dateJP();
    if (t === 'invoice' && !ROAD) $('doc-duedate').value = plusDays($('doc-workdate').value, 7);
    refresh();
  }

  form.querySelectorAll('[name=doctype]').forEach(r => r.addEventListener('change', () => switchType(type())));
  form.addEventListener('input', () => { refresh(); setStatus(''); });
  form.addEventListener('change', refresh);
  if (ROAD) $('road-request').addEventListener('change', () => { if ($('road-request').value) $('doc-workdate').value = $('road-request').value.slice(0, 10); refresh(); });
  if (!ROAD) $('doc-workdate').addEventListener('change', () => { if (type() === 'invoice') $('doc-duedate').value = plusDays($('doc-workdate').value, 7); refresh(); });
  $('doc-add-line').addEventListener('click', () => { const row = addLine(); row?.querySelector('input')?.focus(); });
  $('doc-preset')?.addEventListener('change', e => {
    if (!e.target.value) return;
    let row = [...linebox.children].find(r => !r.querySelector('[data-field=name]').value && !r.querySelector('[data-field=price]').value);
    if (row) { row.querySelector('[data-field=name]').value = e.target.value; } else row = addLine({ name: e.target.value });
    e.target.value = '';
    refresh();
    row?.querySelector('[data-field=price]').focus();
  });

  function restore(d) {
    if (!d || !['quote', 'invoice'].includes(d.type) || !Array.isArray(d.lines) || (ROAD ? (d.extraLines || []) : d.lines).length > 30) return false;
    form.querySelector('[name=doctype][value=' + d.type + ']').checked = true;
    fields.forEach(k => { $('doc-' + k).value = d[k] ?? ''; });
    linebox.replaceChildren();
    if (ROAD) writeRoad(d.road);
    (ROAD ? (d.extraLines || []) : d.lines).forEach(addLine);
    if (!ROAD && !linebox.children.length) addLine();
    refresh();
    return true;
  }

  const key = 'one-dream-staff-draft-' + (ROAD ? 'road' : 'other') + '-v1';
  function draftStatus(s) { $('doc-draft-status').textContent = s; }
  $('doc-draft-save').addEventListener('click', () => { try { localStorage.setItem(key, JSON.stringify(data())); draftStatus('この端末に下書きを保存しました。'); } catch { draftStatus('下書きを保存できませんでした。'); } });
  $('doc-draft-load').addEventListener('click', () => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) { draftStatus('保存された下書きがありません。'); return; }
      if (restore(JSON.parse(raw))) draftStatus('下書きを読み込みました。');
      else draftStatus('下書きを読み込めませんでした。');
    } catch { draftStatus('下書きを読み込めませんでした。'); }
  });
  $('doc-draft-clear').addEventListener('click', () => { try { localStorage.removeItem(key); draftStatus('この端末の下書きを削除しました。'); } catch { draftStatus('下書きを削除できませんでした。'); } });

  function valid(d, c) {
    if (ROAD) {
      const r = d.road, f = roadSurcharges(r);
      if (!r.request || !d.workdate) return '依頼日時と作業日を入力してください。';
      if (!r.work.length && !r.workother) return '作業内容を選択して、または入力してください。';
      if (d.type === 'invoice' && (!r.arrival || !r.finish)) return '請求書には到着日時と作業完了日時を入力してください。';
      if (r.arrival && r.request > r.arrival || r.finish && r.arrival && r.finish < r.arrival || r.finish && r.finish < r.request) return '依頼・到着・完了日時の順序を確認してください。';
      if (!f.holidayKnown) return '2028年以降の祝日は公式日程を確認し、日曜・祝日の加算有無を手動で選択してください。';
      if (+r.specialprice > 0 && !r.specialname) return '特殊作業の名称を入力してください。';
      if (r.durationMode === 'auto' && (!r.arrival || !r.finish) && d.type === 'invoice') return '自動工数には到着・完了日時が必要です。';
    }
    if (!d.customer || !d.number || !d.date) return 'お客様名、書類番号、発行日を入力してください。';
    if (d.type === 'invoice' && !d.workdate) return '請求書には取引日・作業日を入力してください。';
    if (!d.lines.length || d.lines.some(l => !l.name || l.price === '' || !Number.isFinite(+l.price) || !Number.isInteger(+l.price) || Math.abs(+l.price) > 99999999 || !Number.isFinite(+l.qty) || +l.qty <= 0 || +l.qty > 99999 || !rates.includes(l.rate))) return '明細名、数量、税抜単価、税区分を正しく入力してください。';
    if (rates.some(r => c.base[r] < 0)) return '値引き後の税率別小計がマイナスにならないようにしてください。';
    if (!ROAD && d.duedate && d.duedate < d.date) return '期限は発行日以降の日付を指定してください。';
    return '';
  }

  const fonts = '"Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",Meiryo,sans-serif', W = 1084, L = 78, R = 1162, BOTTOM = 1590;
  const ink = '#172019', muted = '#56635a', red = '#b91f29', line = '#d9dfda';
  function font(c, size, weight = 400) { c.font = weight + ' ' + size + 'px ' + fonts; c.textBaseline = 'top'; }
  function text(c, s, x, y, size = 27, weight = 400, color = ink, align = 'left') { font(c, size, weight); c.fillStyle = color; c.textAlign = align; c.fillText(String(s), x, y); c.textAlign = 'left'; }
  function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
  function wrap(c, str, width, size = 25, weight = 400) {
    font(c, size, weight);
    const out = [];
    for (const para of String(str ?? '').split('\n')) {
      if (!para) { out.push(''); continue; }
      let l = '';
      for (const ch of Array.from(para)) { if (l && c.measureText(l + ch).width > width) { out.push(l); l = ch; } else l += ch; }
      out.push(l);
    }
    return out;
  }
  function block(c, str, x, y, width, size = 25, leading = 34, weight = 400, color = ink) { for (const l of wrap(c, str, width, size, weight)) { text(c, l, x, y, size, weight, color); y += leading; } return y; }
  function rule(c, y) { rect(c, L, y, W, 2, line); }
  function dateJPLabel(s) { return s ? s.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1年$2月$3日') : ''; }
  function fit(c, s, x, y, width, size, weight = 400, color = ink, align = 'left') { font(c, size, weight); while (c.measureText(String(s)).width > width && size > 14) { font(c, --size, weight); } c.fillStyle = color; c.textAlign = align; c.fillText(String(s), x, y, width); c.textAlign = 'left'; }
  function loadImage(src) { return new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; }); }

  async function renderPages(d, cTotals) {
    await document.fonts?.ready;
    let logo = null;
    try { logo = await loadImage('/one-dream/assets/road-logo.png'); } catch {}
    const pages = []; let c, y;
    function header(isFirst) {
      const cv = document.createElement('canvas'); cv.width = 1240; cv.height = 1754;
      c = cv.getContext('2d'); pages.push(cv);
      rect(c, 0, 0, 1240, 1754, 'white'); rect(c, 0, 0, 1240, 12, red);
      text(c, title(d.type), L, 68, 53, 900);
      fit(c, 'No. ' + d.number, R, 69, 720, 24, 600, muted, 'right');
      text(c, '発行日：' + dateJPLabel(d.date), R, 107, 24, 400, muted, 'right');
      rule(c, 152);
      let left = 178;
      left = block(c, d.customer + (d.honorific ? ' ' + d.honorific : ''), L, left, 615, 34, 43, 800) + 8;
      if (d.address) left = block(c, d.address, L, left, 620, 22, 29, 400, muted) + 6;
      if (d.subject) left = block(c, '件名：' + d.subject, L, left, 620, 24, 33, 600) + 5;
      let right = 181;
      if (logo) { c.drawImage(logo, 95, 495, 887, 91, 797, right, 365, 37); right += 52; } else { text(c, 'ONE DREAM', R, right, 38, 900, ink, 'right'); right += 50; }
      text(c, '宮城県登米市南方町峯38番地', R, right, 22, 500, muted, 'right'); right += 31;
      text(c, 'TEL 090-1932-1763', R, right, 22, 500, muted, 'right'); right += 31;
      text(c, '登録番号：T3810769844112', R, right, 22, 600, ink, 'right'); right += 33;
      if (d.workdate) { text(c, (d.type === 'invoice' ? '取引日：' : '作業予定日：') + dateJPLabel(d.workdate), R, right, 22, 400, muted, 'right'); right += 31; }
      if (d.duedate) { text(c, (ROAD || d.type === 'invoice' ? 'お支払期限：' : '見積有効期限：') + dateJPLabel(d.duedate), R, right, 22, 400, muted, 'right'); right += 31; }
      y = Math.max(left, right) + 24;
      if (isFirst) {
        rect(c, L, y, W, 93, '#f1f4f1'); rect(c, L, y, 7, 93, red);
        text(c, d.type === 'invoice' ? 'ご請求金額（税込）' : 'お見積金額（税込）', L + 24, y + 29, 28, 700);
        fit(c, yen(cTotals.total), R - 23, y + 20, 510, 44, 900, ink, 'right');
        y += 121;
      } else { y += 8; }
    }
    function tableHeader() {
      rect(c, L, y, W, 54, '#203328');
      text(c, '作業・商品名', L + 14, y + 13, 23, 700, '#fff');
      text(c, '数量', 638, y + 13, 23, 700, '#fff', 'right');
      text(c, '単位', 728, y + 13, 23, 700, '#fff', 'right');
      text(c, '税抜単価', 898, y + 13, 23, 700, '#fff', 'right');
      text(c, '税率', 985, y + 13, 23, 700, '#fff', 'right');
      text(c, '税抜金額', R - 12, y + 13, 23, 700, '#fff', 'right');
      y += 54;
    }
    header(true);
    if (d.road) {
      const r = d.road, dt = s => s ? s.replace('T', ' ') : '未入力';
      const details = [
        ['作業内容', [...r.work, r.workother].filter(Boolean).join('・')],
        ['依頼日時', dt(r.request)], ['到着日時', dt(r.arrival)], ['作業完了日時', dt(r.finish)],
        ['保険会社・依頼元', r.insurance], ['お客様電話番号', r.phone],
        ['車両情報', [r.car, r.plate, r.vin ? '車台番号 ' + r.vin : ''].filter(Boolean).join(' ／ ')],
        ['現場所在地', r.location], ['搬送先', r.destination],
        ['道路区分', r.roadtype === 'highway' ? '高速道路' : '一般道'],
      ];
      const items = details.filter(([, v]) => v);
      rect(c, L, y, W, 41, '#e8f0e9'); text(c, 'ロードサービス 作業情報', L + 12, y + 8, 23, 700); y += 47;
      for (const [label, value] of items) {
        const rows = wrap(c, value, W - 265, 22, 400), h = Math.max(34, rows.length * 30 + 8);
        if (y + h > BOTTOM) { header(false); rect(c, L, y, W, 41, '#e8f0e9'); text(c, 'ロードサービス 作業情報（続き）', L + 12, y + 8, 23, 700); y += 47; }
        text(c, label, L + 12, y + 5, 21, 600, muted);
        block(c, value, L + 250, y + 4, W - 265, 22, 30, 400);
        y += h;
      }
      y += 20; if (y + 120 > BOTTOM) header(false);
    }
    tableHeader();
    for (const [i, item] of cTotals.items.entries()) {
      const itemName = item.name + (item.rate === '8' ? ' ※' : '');
      const rows = wrap(c, itemName, 448, 25, 500), h = Math.max(62, rows.length * 33 + 25);
      if (y + h > BOTTOM) { header(false); tableHeader(); }
      if (i % 2 === 1) rect(c, L, y, W, h, '#f6f8f6');
      block(c, itemName, L + 14, y + 13, 448, 25, 33, 500);
      fit(c, nfmt(item.qty), 638, y + 16, 112, 23, 400, ink, 'right');
      fit(c, item.unit, 728, y + 16, 88, 23, 400, ink, 'right');
      fit(c, nfmt(item.price), 898, y + 16, 166, 23, 400, ink, 'right');
      fit(c, item.rate === 'exempt' ? '非課税' : item.rate === 'outside' ? '不課税' : item.rate + '%', 985, y + 16, 85, 21, 400, ink, 'right');
      fit(c, nfmt(item.amount), R - 12, y + 16, 170, 23, 600, ink, 'right');
      y += h; rule(c, y);
    }
    const rows = [['税抜小計', cTotals.subtotal]];
    rates.filter(r => cTotals.used.has(r)).forEach(r => {
      rows.push([rateLabel[r] + '対象（税抜）', cTotals.base[r]]);
      if (r === '10' || r === '8') rows.push(['消費税 ' + rateLabel[r], cTotals.tax[r]]);
    });
    if (y + rows.length * 38 + 98 > BOTTOM) header(false);
    y += 24; const sx = 530, sw = 632;
    for (const [name, val] of rows) { text(c, name, sx + 10, y, 23, 500, muted); fit(c, yen(val), R - 10, y, 290, 25, 600, ink, 'right'); y += 38; }
    rule(c, y + 4); y += 17;
    rect(c, sx, y, sw, 65, '#e8f0e9');
    text(c, '税込合計', sx + 13, y + 18, 26, 800);
    fit(c, yen(cTotals.total), R - 13, y + 12, 340, 36, 900, ink, 'right');
    y += 84;
    if (cTotals.used.has('8')) { if (y + 35 > BOTTOM) header(false); text(c, '※ 軽減税率対象', L, y, 20, 400, muted); y += 33; }
    for (const [label, value] of [['お支払い方法・振込先', d.payment], ['備考', d.notes]]) {
      if (!value) continue;
      const rows = wrap(c, value, W - 28, 23, 400), h = 58 + rows.length * 32;
      if (y + h > BOTTOM) header(false);
      rect(c, L, y, W, 38, '#f0f3f0'); text(c, label, L + 12, y + 7, 23, 700); y += 47;
      y = block(c, value, L + 13, y, W - 26, 23, 32, 400) + 15;
    }
    return pages.map((cv, i) => {
      const cx = cv.getContext('2d');
      rect(cx, L, 1650, W, 2, line);
      text(cx, 'ONE DREAM', L, 1670, 23, 800, muted);
      fit(cx, 'No. ' + d.number, R - 100, 1670, 710, 19, 400, muted, 'right');
      text(cx, (i + 1) + ' / ' + pages.length, R, 1669, 20, 600, muted, 'right');
      const url = cv.toDataURL('image/jpeg', 0.94);
      return { url, bytes: Uint8Array.from(atob(url.split(',')[1]), ch => ch.charCodeAt(0)), width: cv.width, height: cv.height };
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
    pdfURL = null; pdfFile = null; record = null;
    $('doc-preview').replaceChildren(); $('doc-print-pages').replaceChildren();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const d = data(), c = summary(d), problem = valid(d, c);
    if (problem) { setStatus(problem, true); return; }
    setStatus('PDFを作成しています…'); busy = true; create.disabled = true;
    try {
      release();
      const pages = await renderPages(d, c);
      const blob = makePDF(pages), safeNo = d.number.replace(/[^\p{L}\p{N}._-]+/gu, '_');
      pdfFile = new File([blob], 'ONE_DREAM_' + title(d.type) + '_' + safeNo + '.pdf', { type: 'application/pdf' });
      pdfURL = URL.createObjectURL(blob); record = d;
      for (const [i, p] of pages.entries()) {
        const img = elem('img'); img.src = p.url; img.alt = title(d.type) + ' ' + (i + 1) + 'ページ';
        $('doc-preview').append(img);
        $('doc-print-pages').append(img.cloneNode());
      }
      $('doc-output-title').textContent = title(d.type) + 'の確認';
      $('doc-output-details').textContent = d.customer + (d.honorific ? ' ' + d.honorific : '') + '　' + yen(c.total) + '（税込）';
      $('doc-convert').hidden = d.type !== 'quote';
      $('doc-share-status').textContent = '';
      form.hidden = true; output.hidden = false; setStatus('');
      output.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (err) {
      console.error('Document rendering failed', err);
      release();
      setStatus('PDFを作成できませんでした。入力内容をご確認のうえ再試行してください。', true);
    } finally { busy = false; create.disabled = false; }
  });

  function download() {
    if (!pdfURL || !pdfFile) return;
    const a = elem('a'); a.href = pdfURL; a.download = pdfFile.name; a.rel = 'noopener';
    document.body.append(a); a.click(); a.remove();
    $('doc-share-status').textContent = 'PDFのダウンロードを開始しました。端末の保存先をご確認ください。';
  }
  $('doc-download').addEventListener('click', download);
  $('doc-share').addEventListener('click', async () => {
    if (!pdfFile) return;
    try {
      if (navigator.share && navigator.canShare?.({ files: [pdfFile] })) {
        await navigator.share({ files: [pdfFile], title: 'ONE DREAM ' + title(record.type) });
        $('doc-share-status').textContent = '共有操作が完了しました。選択したアプリで送信状況をご確認ください。';
      } else {
        $('doc-share-status').textContent = 'この端末はPDFの直接共有に対応していません。PDFを保存し、LINEやメールなどに添付してください。';
      }
    } catch (e) {
      $('doc-share-status').textContent = e.name === 'AbortError' ? '共有をキャンセルしました。' : '直接共有できませんでした。PDFを保存してから共有してください。';
    }
  });
  $('doc-print').addEventListener('click', () => { if (record) window.print(); });
  function edit() { output.hidden = true; form.hidden = false; release(); form.scrollIntoView({ block: 'start' }); }
  $('doc-edit').addEventListener('click', edit);
  $('doc-convert').addEventListener('click', () => {
    if (record?.type !== 'quote') return;
    edit(); switchType('invoice');
    if (!ROAD) { $('doc-workdate').value = $('doc-workdate').value || dateJP(); $('doc-duedate').value = plusDays($('doc-workdate').value, 7); }
    setStatus('見積内容を引き継ぎました。作業日・支払期限を確認して請求書を作成してください。');
    refresh();
  });

  $('doc-date').value = dateJP(); $('doc-number').value = docID('quote'); $('doc-payment').value = BANK;
  if (ROAD) { $('doc-workdate').value = dateJP(); } else addLine();
  refresh();
  if (!ROAD) {
    try {
      const k = 'one-dream-garden-to-document-v1', raw = sessionStorage.getItem(k);
      if (raw) {
        sessionStorage.removeItem(k);
        const incoming = JSON.parse(raw);
        if (Array.isArray(incoming.lines) && incoming.lines.length && incoming.lines.length <= 7) {
          linebox.replaceChildren();
          incoming.lines.forEach(addLine);
          for (const f of ['customer', 'subject', 'notes']) $('doc-' + f).value = incoming[f] || '';
          refresh();
          const intro = document.querySelector('.doc-intro');
          const notice = elem('p', '草刈り・防草シートの見積明細を引き継ぎました。お客様名などをご確認ください。');
          const link = elem('a', '草刈り・防草シート見積りに戻る');
          link.href = '/one-dream/staff/garden/'; link.className = 'btn outline';
          intro.append(notice, link);
        }
      }
    } catch {}
  }
})();
