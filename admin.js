const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const [cmd, arg, arg2] = process.argv.slice(2);
const yes = process.argv.includes('--yes');
const force = process.argv.includes('--force');
const db = new DatabaseSync('santa.db');

// Ищем человека по логину или по номеру (id)
function findUser(key) {
  if (!key) return null;
  return db
    .prepare('SELECT id, login, first_name, last_name FROM users WHERE login = ? OR id = ?')
    .get(key, Number(key) || -1);
}

if (cmd === 'list') {
  // node admin.js list           - все
  // node admin.js list Иван      - поиск по части имени, фамилии или логина
  const q = (arg || '').toLowerCase();
  const rows = db
    .prepare('SELECT id, login, first_name, last_name FROM users ORDER BY id')
    .all()
    .filter((u) => !q || (u.login + ' ' + u.first_name + ' ' + u.last_name).toLowerCase().includes(q));
  rows.forEach((u) => console.log(u.id + ' | ' + u.login + ' | ' + u.first_name + ' ' + u.last_name));
  console.log('Всего: ' + rows.length);

} else if (cmd === 'delete') {
  // node admin.js delete ЛОГИН_или_НОМЕР          - проверка
  // node admin.js delete ЛОГИН_или_НОМЕР --yes    - удаление
  const u = findUser(arg);
  if (!u) {
    console.log('Не нашёл такого человека. Список: node admin.js list');
    process.exit(1);
  }
  console.log('Удаляем: ' + u.id + ' | ' + u.login + ' | ' + u.first_name + ' ' + u.last_name);

  const drawn = db.prepare('SELECT COUNT(*) AS c FROM assignments').get().c > 0;
  if (drawn && !force) {
    console.log('\nЖеребьёвка уже проведена, удаление человека её сломает.');
    console.log('Лучше сбрось ему пароль: node admin.js password ' + u.login + ' НОВЫЙ_ПАРОЛЬ');
    console.log('Если всё же удалить: добавь --force (потом придётся заново: node draw.js --force)');
    process.exit(1);
  }
  if (!yes) {
    console.log('\nЭто только проверка. Чтобы удалить, добавь --yes в конец команды.');
    process.exit(0);
  }

  const backup = 'santa-backup-' + Date.now() + '.db';
  fs.copyFileSync('santa.db', backup);
  console.log('Копия базы сохранена: ' + backup);

  try {
    db.exec('BEGIN');
    db.prepare('DELETE FROM wishes WHERE author_id = ? OR to_id = ?').run(u.id, u.id);
    if (drawn) db.exec('DELETE FROM assignments'); // жеребьёвку придётся провести заново
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    db.exec('COMMIT');
    console.log('Готово, ' + u.login + ' удалён.');
  } catch (e) {
    db.exec('ROLLBACK');
    console.log('Ошибка, ничего не изменилось: ' + e.message);
  }

} else if (cmd === 'password') {
  // node admin.js password ЛОГИН_или_НОМЕР НОВЫЙ_ПАРОЛЬ
  const u = findUser(arg);
  if (!u || !arg2 || arg2.length < 4) {
    console.log('Использование: node admin.js password ЛОГИН НОВЫЙ_ПАРОЛЬ (пароль минимум 4 символа)');
    process.exit(1);
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(arg2, salt, 64).toString('hex');
  db.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').run(hash, salt, u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  console.log('Пароль для ' + u.login + ' изменён. Новый пароль: ' + arg2);

} else {
  console.log('Команды:');
  console.log('  node admin.js list [часть имени]');
  console.log('  node admin.js delete ЛОГИН_или_НОМЕР [--yes]');
  console.log('  node admin.js password ЛОГИН_или_НОМЕР НОВЫЙ_ПАРОЛЬ');
}
