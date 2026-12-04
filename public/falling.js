(function () {
  const layer = document.createElement('div');
  layer.className = 'falling-layer';
  document.body.appendChild(layer);

  let wishes = [];
  let cursor = 0;

  async function load() {
    try {
      const res = await fetch('/api/wishes');
      if (res.ok) wishes = (await res.json()).wishes;
    } catch (e) {}
  }

  function spawn() {
    if (wishes.length === 0) return;
    const w = wishes[cursor % wishes.length];
    cursor++;

    const el = document.createElement('div');
    el.className = 'wish';
    el.appendChild(document.createTextNode('💌 ' + w.text));
    if (w.personal) {
      const s = document.createElement('small');
      s.textContent = '🤫 Только для тебя';
      el.appendChild(s);
      el.style.background = '#ffe0ea';
    }
    if (w.from) {
      const s = document.createElement('small');
      s.textContent = 'От: ' + w.from;
      el.appendChild(s);
    }
    el.style.left = Math.random() * Math.max(window.innerWidth - 240, 10) + 'px';
    el.style.animationDuration = 12 + Math.random() * 8 + 's';
    el.addEventListener('animationend', () => el.remove());
    layer.appendChild(el);
  }

  load();
  setInterval(spawn, 2500);   // новое пожелание каждые 2,5 секунды
  setInterval(load, 30000);   // подтягиваем свежие каждые 30 секунд
})();