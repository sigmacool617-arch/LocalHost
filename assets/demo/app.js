(function () {
  'use strict';

  var KEY = 'localhost-demo-theme';
  var root = document.documentElement;

  function apply(theme) {
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    Array.prototype.forEach.call(document.querySelectorAll('.theme-btn'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-theme') === theme);
    });
    try { localStorage.setItem(KEY, theme); } catch (e) { }
  }

  try {
    var saved = localStorage.getItem(KEY);
    if (saved === 'dark' || saved === 'light') apply(saved);
  } catch (e) { }

  Array.prototype.forEach.call(document.querySelectorAll('.theme-btn'), function (b) {
    b.addEventListener('click', function () { apply(b.getAttribute('data-theme')); });
  });

  var pingBtn = document.getElementById('pingBtn');
  var pingCount = document.getElementById('pingCount');
  var clicks = 0;
  if (pingBtn && pingCount) {
    pingBtn.addEventListener('click', function () {
      clicks++;
      pingCount.textContent = String(clicks);
      pingBtn.style.transform = 'scale(.95)';
      setTimeout(function () { pingBtn.style.transform = ''; }, 130);
    });
  }

  var addr = document.getElementById('addr');
  if (addr && location.host) addr.textContent = location.host;

  var hostEl = document.getElementById('serverAddr');
  if (hostEl) hostEl.textContent = location.host || '127.0.0.1:8080';
})();
