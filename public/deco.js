(function () {
  // ===== Гирлянда =====
  const garland = document.createElement('div');
  garland.className = 'garland';
  for (let i = 0; i < 24; i++) {
    const bulb = document.createElement('span');
    bulb.className = 'bulb';
    bulb.style.animationDelay = (Math.random() * 1.6).toFixed(2) + 's';
    garland.appendChild(bulb);
  }
  document.body.prepend(garland);

  // ===== Ёлка (вставляется в любой блок с классом tree-slot) =====
  const TREE_SVG = `
<svg class="tree-svg" viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="starGlow">
      <stop offset="0%" stop-color="#fff7b0"/>
      <stop offset="100%" stop-color="#ffd23f" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle class="star-glow" cx="100" cy="28" r="36" fill="url(#starGlow)"/>
  <rect x="88" y="214" width="24" height="30" rx="3" fill="#7a4a2b"/>
  <polygon points="100,40 160,110 40,110" fill="#1f7a4a"/>
  <polygon points="100,75 172,155 28,155" fill="#27925a"/>
  <polygon points="100,115 184,215 16,215" fill="#2fae6d"/>
  <path d="M58 100 Q100 125 142 100" stroke="#ff3b7a" stroke-width="3" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
  <path d="M42 145 Q100 175 158 145" stroke="#ffd23f" stroke-width="3" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
  <path d="M32 200 Q100 232 168 200" stroke="#ffffff" stroke-width="3" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
  <circle class="orn" cx="85" cy="92" r="5" fill="#ff3b7a"/>
  <circle class="orn" cx="118" cy="82" r="5" fill="#ffd23f"/>
  <circle class="orn" cx="70" cy="138" r="5" fill="#5aa9ff"/>
  <circle class="orn" cx="130" cy="132" r="5" fill="#ff3b7a"/>
  <circle class="orn" cx="100" cy="122" r="5" fill="#ffd23f"/>
  <circle class="orn" cx="55" cy="195" r="5" fill="#ffd23f"/>
  <circle class="orn" cx="100" cy="188" r="5" fill="#5aa9ff"/>
  <circle class="orn" cx="146" cy="196" r="5" fill="#ff3b7a"/>
  <circle class="orn" cx="78" cy="165" r="5" fill="#ff3b7a"/>
  <circle class="orn" cx="125" cy="170" r="5" fill="#5aa9ff"/>
  <polygon class="star" points="100,6 105.3,20.7 120.9,21.2 108.6,30.8 112.9,45.8 100,37 87.1,45.8 91.4,30.8 79.1,21.2 94.7,20.7" fill="#ffd23f"/>
</svg>`;
  document.querySelectorAll('.tree-slot').forEach((el) => {
    el.innerHTML = TREE_SVG;
  });

  // ===== Нижнее меню (только для вошедших пользователей) =====
  fetch('/api/me')
    .then((res) => {
      if (!res.ok) return;
      const bar = document.createElement('nav');
      bar.className = 'tabbar';
      const items = [
        ['/', '🏠', 'Главная'],
        ['/profile.html', '👤', 'Профиль'],
        ['/wishes.html', '💌', 'Пожелания'],
      ];
      const path = location.pathname === '/index.html' ? '/' : location.pathname;
      items.forEach(([href, icon, label]) => {
        const a = document.createElement('a');
        a.href = href;
        if (href === path) a.className = 'active';
        const i = document.createElement('span');
        i.textContent = icon;
        a.appendChild(i);
        a.appendChild(document.createTextNode(label));
        bar.appendChild(a);
      });
      document.body.appendChild(bar);
    })
    .catch(() => {});
})();