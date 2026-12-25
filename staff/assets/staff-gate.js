(() => {
  const key = 'one-dream-staff-unlocked-until';
  const timeout = 30 * 60 * 1000;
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
  const path = location.pathname;
  function goLogin() {
    try { sessionStorage.removeItem(key); } catch {}
    document.documentElement.style.visibility = 'hidden';
    const next = allowed.includes(path) ? path : base + '/';
    location.replace(base + '/login/?next=' + encodeURIComponent(next));
  }
  try {
    const val = Number(sessionStorage.getItem(key));
    if (val <= Date.now() || !Number.isFinite(val)) {
      goLogin();
      return;
    }
  } catch {
    goLogin();
    return;
  }
  let last = Date.now();
  function touch() {
    try {
      const t = Date.now();
      if (Number(sessionStorage.getItem(key)) <= t) {
        goLogin();
        return;
      }
      if (t - last > 1000) {
        sessionStorage.setItem(key, String(t + timeout));
        last = t;
      }
    } catch {
      goLogin();
    }
  }
  for (const e of ['pointerdown', 'keydown', 'input', 'touchstart']) {
    window.addEventListener(e, touch, { passive: true });
  }
  window.addEventListener('pageshow', touch);
  let timer = setInterval(() => {
    try {
      if (Number(sessionStorage.getItem(key)) <= Date.now()) {
        clearInterval(timer);
        goLogin();
      }
    } catch {
      clearInterval(timer);
      goLogin();
    }
  }, 10000);
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('staff-lock')?.addEventListener('click', goLogin);
  });
})();
