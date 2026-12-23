/* dsh-blocks 设计样张 · 仅演示用的三个开关（主题 / 宽度 / 语法）
 * 状态（设计工作台体检、截图用）：?state=light|dark|narrow|narrow-dark|src
 * 也仍支持旧参数 ?theme=dark&width=narrow&src=1。 */
(() => {
  const root = document.documentElement;
  const stage = document.getElementById('stage');
  const params = new URLSearchParams(location.search);
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const named = {
    'light': { theme: 'light', width: 'wide', src: false },
    'dark': { theme: 'dark', width: 'wide', src: false },
    'narrow': { theme: 'light', width: 'narrow', src: false },
    'narrow-dark': { theme: 'dark', width: 'narrow', src: false },
    'src': { theme: prefersDark ? 'dark' : 'light', width: 'wide', src: true },
  };
  const preset = named[params.get('state') || root.dataset.state] || null;

  const state = {
    theme: preset ? preset.theme
      : (params.get('theme') === 'dark' || params.get('theme') === 'light'
        ? params.get('theme')
        : (prefersDark ? 'dark' : 'light')),
    width: preset ? preset.width : (params.get('width') === 'narrow' ? 'narrow' : 'wide'),
    src: preset ? preset.src : params.get('src') === '1',
  };

  function stateName() {
    if (state.src) return 'src';
    if (state.width === 'narrow') return state.theme === 'dark' ? 'narrow-dark' : 'narrow';
    return state.theme === 'dark' ? 'dark' : 'light';
  }

  function render() {
    if (state.theme === 'dark') root.setAttribute('data-ds-dark-theme', '');
    else root.removeAttribute('data-ds-dark-theme');
    stage.dataset.width = state.width;
    root.toggleAttribute('data-show-src', state.src);

    document.querySelectorAll('[data-set-theme]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.setTheme === state.theme)));
    document.querySelectorAll('[data-set-width]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.setWidth === state.width)));
    document.getElementById('toggle-src').setAttribute('aria-pressed', String(state.src));
  }

  function syncUrl() {
    const p = new URLSearchParams();
    p.set('state', stateName());
    root.dataset.state = stateName();
    try {
      history.replaceState(null, '', '?' + p.toString());
    } catch (_) { /* file:// 下个别浏览器禁止 replaceState，忽略即可 */ }
  }

  document.querySelectorAll('[data-set-theme]').forEach((b) =>
    b.addEventListener('click', () => { state.theme = b.dataset.setTheme; render(); syncUrl(); }));
  document.querySelectorAll('[data-set-width]').forEach((b) =>
    b.addEventListener('click', () => { state.width = b.dataset.setWidth; render(); syncUrl(); }));
  document.getElementById('toggle-src').addEventListener('click', () => { state.src = !state.src; render(); syncUrl(); });

  render();
})();
