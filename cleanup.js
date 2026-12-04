const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const keepLogin = process.argv[2];
const confirmed = process.argv.includes('--yes');

if (!keepLogin) {
  console.log('Укажи свой логин: node cleanup.js ТВОЙ_ЛОГИН');
  process.exit(1);
}

const db = new DatabaseSync('santa.db');

const me = db
  .prepare('SELECT id, login, first_name, last_name FROM users WHERE login = ?')
  .get(keepLogin);
if (!me) {
  console.log('Пользователь с логином "' + keepLogin + '" не найден. Ничего не удалено.');
  process.exit(1);
}

const others = db
  .prepare('SELECT id, login, first_name, last_name FROM users WHERE id != ?')
  .all(me.id);

console.log('Останется: ' + me.login + ' (' + me.first_name + ' ' + me.last_name + ')');
console.log('Будет удалено аккаунтов: ' + others.length);
others.forEach((u) => console.log('  - ' + u.login + ' (' + u.first_name + ' ' + u.last_name + ')'));

if (!confirmed) {
  console.log('\nЭто только проверка, ничего не удалено. Чтобы удалить, добавь --yes:');
  console.log('node cleanup.js ' + keepLogin + ' --yes');
  process.exit(0);
}

const backup = 'santa-backup-' + Date.now() + '.db';
fs.copyFileSync('santa.db', backup);
console.log('\nКопия базы сохранена: ' + backup);

try {
  db.exec('BEGIN');
  // пожелания тестовых людей и пожелания, адресованные им
  db.prepare('DELETE FROM wishes WHERE author_id != ? OR (to_id IS NOT NULL AND to_id != ?)')
    .run(me.id, me.id);
  // результаты тестовой жеребьёвки (настоящую проведём заново)
  db.exec('DELETE FROM assignments');
  db.prepare('DELETE FROM sessions WHERE user_id != ?').run(me.id);
  db.prepare('DELETE FROM users WHERE id != ?').run(me.id);
  db.exec('COMMIT');
  console.log('Готово! Остался только ' + me.login + '.');
} catch (e) {
  db.exec('ROLLBACK');
  console.log('Ошибка, ничего не изменилось: ' + e.message);
}