(function () {
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function updateRevealButton() {
    const btn = $('reveal');
    const note = $('reveal-note');
    const res = await fetch('/api/recipient');
    if (!res.ok) return;
    const data = await res.json();
    if (!data.drawn) {
      btn.disabled = true;
      note.textContent = 'Жеребьёвка ещё не проведена. Кнопка включится, когда она пройдёт.';
    } else if (!data.revealed) {
      btn.disabled = false;
      note.textContent = 'Жеребьёвка готова! Жми, если не боишься 😈';
    } else {
      btn.disabled = true;
      note.innerHTML = 'Ты уже всё узнал. Смотри в <a href="/profile.html">профиле</a>.';
    }
  }
  window.updateRevealButton = updateRevealButton;

  function fireworks(duration) {
    const canvas = $('fx');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.display = 'block';
    let particles = [];
    const colors = ['#ff3b7a', '#ffd23f', '#3fd1a1', '#5aa9ff', '#ffffff'];

    function burst() {
      const x = Math.random() * canvas.width * 0.8 + canvas.width * 0.1;
      const y = Math.random() * canvas.height * 0.5 + canvas.height * 0.1;
      const color = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 70; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 1;
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
      }
    }

    const end = Date.now() + duration;
    let last = 0;
    function frame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (Date.now() < end && Date.now() - last > 350) {
        burst();
        last = Date.now();
      }
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life -= 0.012;
        ctx.globalAlpha = Math.max(p.life, 0);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      particles = particles.filter((p) => p.life > 0);
      if (Date.now() < end || particles.length) {
        requestAnimationFrame(frame);
      } else {
        canvas.style.display = 'none';
      }
    }
    frame();
  }

  async function runRoulette(target, fullName) {
    const overlay = $('overlay');
    const track = $('big-track');
    const result = $('result');
    result.style.display = 'none';
    overlay.style.display = 'flex';

    let names = [];
    try {
      names = await (await fetch('/api/participants')).json();
    } catch (e) {}
    if (names.length === 0) names = [target];

    const STRIDE = 232; // ширина карточки 220 + отступы 12
    const TARGET_INDEX = 60;
    const emojis = ['🛵', '📦', '🎄', '🎁', '⭐', '🧃'];

    track.style.transition = 'none';
    track.style.transform = 'translateX(0)';
    track.innerHTML = '';
    for (let i = 0; i < 70; i++) {
      const name = i === TARGET_INDEX ? target : names[Math.floor(Math.random() * names.length)];
      const card = document.createElement('div');
      card.className = 'big-item';
      const emoji = document.createElement('span');
      emoji.textContent = emojis[i % emojis.length];
      card.appendChild(emoji);
      card.appendChild(document.createTextNode(name));
      track.appendChild(card);
    }

    const center = window.innerWidth / 2;
    const cardCenter = TARGET_INDEX * STRIDE + STRIDE / 2;
    const exact = -(cardCenter - center);
    const jitter = Math.random() * 120 - 60;

    track.getBoundingClientRect(); // заставляем браузер применить начальное положение
    track.style.transition = 'transform 10s cubic-bezier(0.12, 0.6, 0.05, 1)';
    track.style.transform = `translateX(${exact + jitter}px)`;
    await wait(10200);

    // Финальный "прыжок" точно на имя
    track.style.transition = 'transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1)';
    track.style.transform = `translateX(${exact}px)`;
    await wait(400);

    track.children[TARGET_INDEX].classList.add('winner');
    $('result-name').textContent = fullName;
    result.style.display = 'block';
    fireworks(6000);
  }

  $('reveal').addEventListener('click', async () => {
    const btn = $('reveal');
    btn.disabled = true;
    const res = await fetch('/api/reveal', { method: 'POST' });
    if (!res.ok) {
      updateRevealButton();
      return;
    }
    const { recipient } = await res.json();
    const target = recipient.firstName + ' ' + recipient.lastName.slice(0, 1) + '.';
    const fullName = recipient.firstName + ' ' + recipient.lastName;
    await runRoulette(target, fullName);
    updateRevealButton();
  });

  $('close-overlay').addEventListener('click', () => {
    $('overlay').style.display = 'none';
  });

  updateRevealButton();
})();