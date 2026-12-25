(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const key = 'one-dream-staff-pin-v1';
  const sessionKey = 'one-dream-staff-unlocked-until';
  const base = '/one-dream/staff';
  const allowed = [
    base + '/',
    base + '/index.html',
    base + '/garden/',
    base + '/garden/index.html',
    base + '/other/',
    base + '/other/index.html',
    base + '/purchase/',
    base + '/purchase/index.html',
  ];
  const target = new URLSearchParams(location.search).get('next');
  const next = allowed.includes(target) ? target : base + '/';
  const form = $('login-form');
  const pin = $('login-pin');
  const confirm = $('login-confirm');
  const submit = $('login-submit');
  const status = $('login-status');
  let stored = null, busy = false, failures = 0, blockedUntil = 0;

  function message(t) { status.textContent = t; }
  function toHex(b) { return Array.from(b, n => n.toString(16).padStart(2, '0')).join(''); }
  function fromHex(h) { return Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16)); }
  async function derive(p, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']);
    return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 180000 }, k, 256)));
  }

  function show() {
    const setup = !stored;
    $('login-heading').textContent = setup ? '暗証番号の初回設定' : '業務用ログイン';
    $('login-description').textContent = setup
      ? 'この端末で利用する暗証番号を設定してください。'
      : '暗証番号を入力して業務用画面へ進みます。';
    $('login-confirm-label').hidden = !setup;
    confirm.required = setup;
    submit.textContent = setup ? '設定して見積り画面へ' : 'ログイン';
    $('login-reset').hidden = setup;
    pin.value = '';
    confirm.value = '';
    message('');
  }

  try {
    localStorage.setItem(key + '-check', '1');
    localStorage.removeItem(key + '-check');
    sessionStorage.removeItem(sessionKey);
    stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (stored && (!/^[0-9a-f]{32}$/.test(stored.salt) || !/^[0-9a-f]{64}$/.test(stored.hash))) stored = null;
    if (!crypto.subtle) throw new Error('secure context');
    show();
  } catch {
    message('暗証番号の設定には安全な接続とブラウザの保存機能が必要です。Safariなどの通常タブで開いてください。');
    submit.disabled = true;
    return;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy || !form.reportValidity()) return;
    if (Date.now() < blockedUntil) {
      message('入力回数が多いため、30秒後に再試行してください。');
      return;
    }
    busy = true;
    submit.disabled = true;
    message('確認しています…');
    try {
      const p = pin.value;
      if (!/^[0-9]{4,8}$/.test(p)) {
        message('数字4〜8桁で入力してください。');
        return;
      }
      if (!stored) {
        if (p !== confirm.value) {
          message('確認用の暗証番号が一致しません。');
          return;
        }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const fresh = { salt: toHex(salt), hash: await derive(p, salt) };
        localStorage.setItem(key, JSON.stringify(fresh));
        stored = fresh;
      } else if ((await derive(p, fromHex(stored.salt))) !== stored.hash) {
        failures++;
        pin.value = '';
        if (failures >= 5) {
          blockedUntil = Date.now() + 30000;
          failures = 0;
          message('入力回数が多いため、30秒後に再試行してください。');
        } else {
          message('暗証番号が違います。');
        }
        return;
      }
      sessionStorage.setItem(sessionKey, String(Date.now() + 30 * 60 * 1000));
      pin.value = '';
      confirm.value = '';
      location.replace(next);
    } catch {
      message('暗証番号を確認できませんでした。ブラウザの保存設定をご確認ください。');
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  $('login-reset').addEventListener('click', () => {
    if (busy || !window.confirm('この端末の暗証番号を再設定しますか？')) return;
    try {
      localStorage.removeItem(key);
      stored = null;
      failures = 0;
      blockedUntil = 0;
      show();
    } catch {
      message('暗証番号の再設定ができませんでした。');
    }
  });
})();
