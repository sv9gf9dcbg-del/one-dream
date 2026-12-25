(() => {
  'use strict';
  const DEFAULT_RATES = Object.freeze({ mow: 300, collect: 150, standard: 1200, premium: 1650, grade: 200, spray: 120 });
  const T = 400 / 121; // 1坪 = 3.305785...㎡
  const jobs = ['mow', 'collect', 'sheet', 'grade', 'spray'];
  const defaults = () => ({ area: 30, unit: 'tsubo', density: 1, sheet: 'standard', selected: Object.fromEntries(jobs.map(k => [k, true])), travel: 3000, discount: 0, customer: '', location: '', notes: '' });
  const rounding = v => Math.round(v / 100) * 100;
  const num = v => Number(v) || 0;
  const yen = n => Number(n).toLocaleString('ja-JP') + '円';
  const f = n => Number(n).toLocaleString('ja-JP', { maximumFractionDigits: 2 });
  const sqm = s => num(s.area) * (s.unit === 'tsubo' ? T : 1);

  function calculate(s, r) {
    const m = sqm(s);
    const v = {
      mow: rounding(m * r.mow * s.density),
      collect: rounding(m * r.collect),
      sheet: rounding(m * r[s.sheet]),
      grade: rounding(m * r.grade),
      spray: rounding(m * r.spray),
    };
    const names = {
      mow: '草刈り作業' + (s.density === 1.3 ? '（膝上・長め）' : s.density === 1.6 ? '（密生・背丈）' : ''),
      collect: '刈草の回収・処分',
      sheet: '防草シート貼り（' + (s.sheet === 'premium' ? '高耐久' : '標準') + '・材工共）',
      grade: '整地・石拾い',
      spray: '除草剤散布',
    };
    const lines = jobs.filter(k => s.selected[k]).map(k => ({ key: k, name: names[k], amount: v[k] }));
    if (num(s.travel) > 0) lines.push({ key: 'travel', name: '出張・諸経費', amount: num(s.travel) });
    if (num(s.discount) > 0) lines.push({ key: 'discount', name: 'お値引き', amount: -num(s.discount) });
    const subtotal = lines.reduce((a, x) => a + x.amount, 0);
    const tax = Math.trunc(subtotal / 10);
    return { m, v, lines, subtotal, tax, total: subtotal + tax };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { calculate, defaults, DEFAULT_RATES, T };
    return;
  }

  const $ = id => document.getElementById(id);
  const el = (tag, txt, cls) => {
    const e = document.createElement(tag);
    if (txt !== undefined) e.textContent = txt;
    if (cls) e.className = cls;
    return e;
  };
  const ratesKey = 'one-dream-garden-rates-v1';
  const returnKey = 'one-dream-garden-return-v1';
  const handoffKey = 'one-dream-garden-to-document-v1';
  let s = defaults(), r = { ...DEFAULT_RATES };

  try {
    const saved = JSON.parse(localStorage.getItem(ratesKey) || 'null');
    if (saved) for (const k in r) if (Number.isInteger(saved[k]) && saved[k] >= 0 && saved[k] <= 999999) r[k] = saved[k];
  } catch {}

  try {
    const back = JSON.parse(sessionStorage.getItem(returnKey) || 'null');
    if (back && ['tsubo', 'm2'].includes(back.unit) && back.selected && typeof back.selected === 'object') {
      s = { ...defaults(), ...back, selected: { ...defaults().selected, ...back.selected } };
      if (![1, 1.3, 1.6].includes(s.density)) s.density = 1;
      if (!['standard', 'premium'].includes(s.sheet)) s.sheet = 'standard';
    }
    sessionStorage.removeItem(returnKey);
  } catch {}

  function current() {
    return {
      ...s,
      area: Number($('g-area').value),
      travel: Number($('g-travel').value),
      discount: Number($('g-discount').value),
      customer: $('g-customer').value.trim(),
      location: $('g-location').value.trim(),
      notes: $('g-notes').value.trim(),
      selected: Object.fromEntries(jobs.map(k => [k, $('g-' + k).checked])),
    };
  }

  function valid(a, c) {
    if (!Number.isFinite(a.area) || a.area <= 0 || a.area > 99999) return '施工面積を0より大きい数値（99,999以下）で入力してください。';
    if (['travel', 'discount'].some(k => !Number.isInteger(a[k]) || a[k] < 0 || a[k] > 99999999)) return '出張費・値引きは0以上の整数で入力してください。';
    if (!jobs.some(k => a.selected[k])) return '作業内容を1つ以上選んでください。';
    if (c.subtotal < 0) return '値引き後の合計がマイナスにならないようにしてください。';
    if (c.lines.some(x => Math.abs(x.amount) > 99999999)) return '明細が99,999,999円を超えています。施工面積・単価を確認してください。';
    return '';
  }

  function areaLabel(a, c) {
    return a.unit === 'tsubo'
      ? f(a.area) + '坪（約' + f(Math.round(c.m * 10) / 10) + '㎡）'
      : f(a.area) + '㎡（約' + f(Math.round(c.m / T * 10) / 10) + '坪）';
  }

  function row(name, amount, cls) {
    const d = el('div', undefined, cls);
    d.append(el('span', name), el('strong', yen(amount)));
    return d;
  }

  function renderPresets() {
    const nums = s.unit === 'tsubo' ? [10, 20, 30, 50, 100, 150] : [30, 50, 100, 150, 300, 500];
    $('g-presets').replaceChildren(...nums.map(n => {
      const b = el('button', String(n));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(num($('g-area').value) === n));
      b.addEventListener('click', () => { $('g-area').value = n; refresh(); });
      return b;
    }));
  }

  function refresh() {
    const a = current(), c = calculate(a, r), error = valid(a, c);
    $('g-total').textContent = Number.isFinite(c.total) && c.total >= 0 ? yen(c.total) : '—';
    $('g-total-area').textContent = '施工面積：' + areaLabel(a, c);
    $('g-equivalent').textContent = a.unit === 'tsubo' ? '約 ' + f(Math.round(c.m * 10) / 10) + ' ㎡' : '約 ' + f(Math.round(c.m / T * 10) / 10) + ' 坪';
    $('g-area-unit').textContent = a.unit === 'tsubo' ? '坪' : '㎡';
    $('g-breakdown').replaceChildren(...c.lines.map(x => row(x.name, x.amount)), row('税抜小計', c.subtotal, 'g-subtotal'), row('うち消費税（10%）', c.tax, 'g-tax'));
    $('g-mow-rate').textContent = '基本 ' + yen(r.mow) + '/㎡（約' + yen(Math.round(r.mow * T)) + '/坪）';
    $('g-collect-rate').textContent = yen(r.collect) + '/㎡';
    $('g-sheet-rate').textContent = '標準 ' + yen(r.standard) + '/㎡・高耐久 ' + yen(r.premium) + '/㎡';
    $('g-grade-rate').textContent = yen(r.grade) + '/㎡';
    $('g-spray-rate').textContent = yen(r.spray) + '/㎡';
    for (const k of jobs) {
      $('g-' + k + '-price').textContent = a.selected[k] ? yen(c.v[k]) : '—';
      const w = document.querySelector('[data-work="' + k + '"]');
      w.classList.toggle('is-off', !a.selected[k]);
      w.querySelectorAll('.g-options button').forEach(b => b.disabled = !a.selected[k]);
    }
    for (const b of document.querySelectorAll('[data-unit]')) b.setAttribute('aria-pressed', String(b.dataset.unit === a.unit));
    for (const b of document.querySelectorAll('[data-density]')) b.setAttribute('aria-pressed', String(+b.dataset.density === a.density));
    for (const b of document.querySelectorAll('[data-sheet]')) b.setAttribute('aria-pressed', String(b.dataset.sheet === a.sheet));
    renderPresets();
    $('g-error').textContent = error;
    for (const id of ['g-line', 'g-present', 'g-pdf']) $(id).disabled = !!error;
  }

  function setInputs() {
    for (const k of ['area', 'travel', 'discount', 'customer', 'location', 'notes']) $('g-' + k).value = s[k];
    for (const k of jobs) $('g-' + k).checked = s.selected[k];
    refresh();
  }

  document.querySelectorAll('.g-editor input,.g-editor textarea').forEach(e => e.addEventListener('input', refresh));
  document.querySelectorAll('[data-unit]').forEach(b => b.addEventListener('click', () => {
    if (s.unit === b.dataset.unit) return;
    const m = sqm(current());
    s.unit = b.dataset.unit;
    $('g-area').value = String(Number((s.unit === 'tsubo' ? m / T : m).toFixed(8)));
    refresh();
  }));
  document.querySelectorAll('[data-density]').forEach(b => b.addEventListener('click', () => { s.density = +b.dataset.density; refresh(); }));
  document.querySelectorAll('[data-sheet]').forEach(b => b.addEventListener('click', () => { s.sheet = b.dataset.sheet; refresh(); }));

  $('g-reset').addEventListener('click', () => {
    if (!window.confirm('面積・選択・出張費・お客様情報を初期状態に戻しますか？ 設定した作業単価は保持します。')) return;
    s = defaults();
    setInputs();
  });

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => $(b.dataset.close).close()));
  function showRates(v) { for (const k in DEFAULT_RATES) $('g-rate-' + k).value = v[k]; }
  $('g-rates').addEventListener('click', () => { showRates(r); $('g-rates-status').textContent = ''; $('g-rates-dialog').showModal(); });
  $('g-rates-default').addEventListener('click', () => showRates(DEFAULT_RATES));
  $('g-rates-form').addEventListener('submit', e => {
    e.preventDefault();
    if (!e.target.reportValidity()) return;
    const next = Object.fromEntries(Object.keys(DEFAULT_RATES).map(k => [k, Number($('g-rate-' + k).value)]));
    if (Object.values(next).some(n => !Number.isInteger(n) || n < 0 || n > 999999)) return;
    r = next;
    try {
      localStorage.setItem(ratesKey, JSON.stringify(r));
    } catch {
      $('g-rates-status').textContent = 'この端末に単価を保存できませんでした。今回の設定のみ反映されます。';
      refresh();
      return;
    }
    refresh();
    $('g-rates-dialog').close();
  });

  function lineText(a, c) {
    return [
      a.customer ? a.customer + ' 様' : '',
      'ONE DREAMです。草刈り・防草シート施工の概算お見積りをご案内いたします。',
      '',
      '施工面積：' + areaLabel(a, c),
      a.location ? '施工場所：' + a.location : '',
      '【作業明細（税抜）】',
      ...c.lines.map(x => '・' + x.name + '　' + yen(x.amount)),
      '',
      '税抜小計：' + yen(c.subtotal),
      '消費税（10%）：' + yen(c.tax),
      '【お見積金額（税込）】' + yen(c.total),
      a.notes ? '備考：' + a.notes : '',
      '現地の状況・施工条件等により金額が変動する場合がございます。お気軽にご相談ください。',
      'ONE DREAM / 090-1932-1763',
    ].filter((x, i, arr) => x || i > 0 && arr[i - 1]).join('\n').trim();
  }

  $('g-line').addEventListener('click', () => {
    const a = current(), c = calculate(a, r);
    if (valid(a, c)) return;
    $('g-line-text').value = lineText(a, c);
    $('g-line-status').textContent = '';
    $('g-line-dialog').showModal();
  });

  $('g-copy').addEventListener('click', async () => {
    const t = $('g-line-text');
    try {
      await navigator.clipboard.writeText(t.value);
      $('g-line-status').textContent = 'コピーしました。LINEのトークに貼り付けてください。';
    } catch {
      t.focus();
      t.select();
      $('g-line-status').textContent = '文章を選択しました。コピーしてLINEに貼り付けてください。';
    }
  });

  $('g-share').addEventListener('click', async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ONE DREAM 概算お見積り', text: $('g-line-text').value });
        $('g-line-status').textContent = '共有先で送信内容をご確認ください。';
      } else {
        $('g-line-status').textContent = 'この端末は直接共有に対応していません。コピーしてLINE等へ貼り付けてください。';
      }
    } catch (e) {
      $('g-line-status').textContent = e.name === 'AbortError' ? '共有をキャンセルしました。' : '共有できませんでした。コピーして送信してください。';
    }
  });

  $('g-present').addEventListener('click', () => {
    const a = current(), c = calculate(a, r);
    if (valid(a, c)) return;
    const box = el('div', undefined, 'g-presentation-total');
    box.append(el('span', 'お見積金額（税込10%）'), el('strong', yen(c.total)), el('p', '施工面積：' + areaLabel(a, c), 'g-present-area'));
    const content = $('g-present-content');
    content.replaceChildren();
    if (a.customer) content.append(el('p', a.customer + ' 様', 'g-present-area'));
    if (a.location) content.append(el('p', '施工場所：' + a.location, 'g-present-area'));
    content.append(box, ...c.lines.map(x => row(x.name, x.amount, 'g-present-row')), row('税抜小計', c.subtotal, 'g-present-row'), row('消費税（10%）', c.tax, 'g-present-row'));
    if (a.notes) content.append(el('p', '備考：' + a.notes, 'g-present-note'));
    $('g-present-dialog').showModal();
  });

  $('g-pdf').addEventListener('click', () => {
    const a = current(), c = calculate(a, r), error = valid(a, c);
    if (error) return;
    try {
      sessionStorage.setItem(returnKey, JSON.stringify(a));
      sessionStorage.setItem(handoffKey, JSON.stringify({
        customer: a.customer,
        subject: '草刈り・防草シート施工',
        notes: [('施工面積：' + areaLabel(a, c)), a.location ? '施工場所：' + a.location : '', a.notes].filter(Boolean).join('\n'),
        lines: c.lines.map(x => ({ name: x.name, qty: '1', unit: '式', price: String(x.amount), rate: '10' })),
      }));
      location.assign('/one-dream/staff/other/');
    } catch {
      $('g-error').textContent = '端末の保存機能が利用できません。LINE用見積文をご利用ください。';
    }
  });

  setInputs();
})();
