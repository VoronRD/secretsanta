const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('santa.db');

db.exec(`
CREATE TABLE IF NOT EXISTS assignments (
  giver_id INTEGER PRIMARY KEY,
  recipient_id INTEGER NOT NULL,
  revealed INTEGER NOT NULL DEFAULT 0
);
`);

const force = process.argv.includes('--force');
const already = db.prepare('SELECT COUNT(*) AS c FROM assignments').get().c;
if (already > 0 && !force) {
  console.log('Жеребьёвка уже проведена. Чтобы провести заново: node draw.js --force');
  process.exit(0);
}

const users = db.prepare('SELECT id FROM users').all().map((u) => u.id);
if (users.length < 2) {
  console.log('Нужно минимум 2 участника');
  process.exit(1);
}

// Перемешиваем участников случайным образом
for (let i = users.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [users[i], users[j]] = [users[j], users[i]];
}

// Каждый дарит следующему в кругу, последний дарит первому. Сам себе никто не достанется.
db.exec('DELETE FROM assignments');
const insert = db.prepare('INSERT INTO assignments (giver_id, recipient_id) VALUES (?, ?)');
users.forEach((giver, i) => insert.run(giver, users[(i + 1) % users.length]));

console.log('Готово! Распределено участников: ' + users.length);