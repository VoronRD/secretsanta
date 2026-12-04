const express = require('express');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const db = new DatabaseSync('santa.db');

// ====== НАСТРОЙКИ ======
const ADMIN_LOGIN = 'Admin'; // логин, под которым ты зарегистрирован на сайте
const NAMES_VISIBLE_FROM = new Date('2026-12-20T00:00:00+03:00'); // с этой даты видно, кто написал пожелание

// ====== БАЗА ДАННЫХ ======
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT UNIQUE NOT NULL,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  about TEXT DEFAULT '',
  interests TEXT DEFAULT '',
  wishes TEXT DEFAULT '',
  redflags TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS assignments (
  giver_id INTEGER PRIMARY KEY,
  recipient_id INTEGER NOT NULL,
  revealed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS wishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL,
  to_id INTEGER,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);

// В старую базу добавляем колонку "ред-флаги", если её ещё нет
const userColumns = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userColumns.includes('redflags')) {
  db.exec("ALTER TABLE users ADD COLUMN redflags TEXT DEFAULT ''");
}

app.set('trust proxy', 1);
app.use(express.json());
app.use(express.static('public'));

// ====== ВСПОМОГАТЕЛЬНОЕ ======
const clip = (s, n = 1000) => String(s || '').trim().slice(0, n);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function getToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)token=([a-f0-9]+)/);
  return match ? match[1] : '';
}

function cookieFlags(req) {
  return 'HttpOnly; Path=/; SameSite=Lax' + (req.secure ? '; Secure' : '');
}

function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  res.setHeader('Set-Cookie', `token=${token}; Max-Age=2592000; ${cookieFlags(req)}`);
}

function getUser(req) {
  return db
    .prepare('SELECT u.id, u.login FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?')
    .get(getToken(req));
}

function getUserId(req) {
  const u = getUser(req);
  return u ? u.id : null;
}

function isAdmin(user) {
  return !!user && user.login.toLowerCase() === ADMIN_LOGIN.toLowerCase();
}

// ====== РЕГИСТРАЦИЯ И ВХОД ======
app.post('/api/register', (req, res) => {
  const login = clip(req.body.login, 50);
  const password = String(req.body.password || '');
  const password2 = String(req.body.password2 || '');
  const firstName = clip(req.body.firstName, 100);
  const lastName = clip(req.body.lastName, 100);

  if (!login || !password || !firstName || !lastName) {
    return res.status(400).json({ error: 'Заполни все поля' });
  }
  if (password !== password2) {
    return res.status(400).json({ error: 'Пароли не совпадают' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Пароль слишком короткий (минимум 4 символа)' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE login = ? COLLATE NOCASE').get(login);
  if (exists) {
    return res.status(400).json({ error: 'Такой логин уже занят' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const result = db
    .prepare('INSERT INTO users (login, pass_hash, salt, first_name, last_name) VALUES (?, ?, ?, ?, ?)')
    .run(login, hashPassword(password, salt), salt, firstName, lastName);
  startSession(req, res, Number(result.lastInsertRowid));
  res.json({ ok: true });
});

app.post('/api/login', (req, res) => {
  const login = clip(req.body.login, 50);
  const password = String(req.body.password || '');
  const user = db.prepare('SELECT * FROM users WHERE login = ? COLLATE NOCASE').get(login);
  if (!user || hashPassword(password, user.salt) !== user.pass_hash) {
    return res.status(400).json({ error: 'Неверный логин или пароль' });
  }
  startSession(req, res, user.id);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(getToken(req));
  res.setHeader('Set-Cookie', `token=; Max-Age=0; ${cookieFlags(req)}`);
  res.json({ ok: true });
});

// ====== ПРОФИЛЬ ======
app.get('/api/me', (req, res) => {
  const user = db
    .prepare(`SELECT u.id, u.login, u.first_name, u.last_name, u.about, u.interests, u.wishes, u.redflags
              FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`)
    .get(getToken(req));
  if (!user) return res.status(401).json({ error: 'Не авторизован' });
  res.json(user);
});

app.post('/api/profile', (req, res) => {
  const me = getUserId(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const firstName = clip(req.body.firstName, 100);
  const lastName = clip(req.body.lastName, 100);
  if (!firstName || !lastName) {
    return res.status(400).json({ error: 'Имя и фамилия обязательны' });
  }
  db.prepare('UPDATE users SET first_name = ?, last_name = ?, about = ?, interests = ?, wishes = ?, redflags = ? WHERE id = ?')
    .run(
      firstName,
      lastName,
      clip(req.body.about),
      clip(req.body.interests),
      clip(req.body.wishes),
      clip(req.body.redflags),
      me
    );
  res.json({ ok: true });
});

app.get('/api/participants', (req, res) => {
  const rows = db.prepare('SELECT first_name, last_name FROM users ORDER BY id').all();
  res.json(rows.map((r) => `${r.first_name} ${r.last_name.slice(0, 1)}.`));
});

// ====== ЖЕРЕБЬЁВКА ======
function recipientInfo(recipientId) {
  const u = db
    .prepare('SELECT first_name, last_name, about, interests, wishes, redflags FROM users WHERE id = ?')
    .get(recipientId);
  return {
    firstName: u.first_name,
    lastName: u.last_name,
    about: u.about,
    interests: u.interests,
    wishes: u.wishes,
    redflags: u.redflags,
  };
}

// Статус жеребьёвки. Имя получателя отдаём, только если человек уже нажал "узнать".
app.get('/api/recipient', (req, res) => {
  const me = getUserId(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const a = db.prepare('SELECT recipient_id, revealed FROM assignments WHERE giver_id = ?').get(me);
  if (!a) return res.json({ drawn: false });
  if (!a.revealed) return res.json({ drawn: true, revealed: false });
  res.json({ drawn: true, revealed: true, recipient: recipientInfo(a.recipient_id) });
});

app.post('/api/reveal', (req, res) => {
  const me = getUserId(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const a = db.prepare('SELECT recipient_id FROM assignments WHERE giver_id = ?').get(me);
  if (!a) return res.status(400).json({ error: 'Жеребьёвка ещё не проведена' });
  db.prepare('UPDATE assignments SET revealed = 1 WHERE giver_id = ?').run(me);
  res.json({ recipient: recipientInfo(a.recipient_id) });
});

// ====== ПОЖЕЛАНИЯ ======
// Список людей для выпадающего списка "Для кого"
app.get('/api/users', (req, res) => {
  const me = getUser(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const rows = db
    .prepare('SELECT id, first_name, last_name FROM users WHERE id != ? ORDER BY first_name')
    .all(me.id);
  res.json(rows.map((r) => ({ id: r.id, name: `${r.first_name} ${r.last_name}` })));
});

app.post('/api/wishes', (req, res) => {
  const me = getUser(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const text = clip(req.body.text, 300);
  if (!text) return res.status(400).json({ error: 'Напиши пожелание' });
  const n = Number(req.body.toId);
  const toId = Number.isInteger(n) && n > 0 ? n : null;
  db.prepare('INSERT INTO wishes (author_id, to_id, text, created_at) VALUES (?, ?, ?, ?)')
    .run(me.id, toId, text, Date.now());
  res.json({ ok: true });
});

// Каждый видит общие пожелания и те, что адресованы лично ему
app.get('/api/wishes', (req, res) => {
  const me = getUser(req);
  if (!me) return res.status(401).json({ error: 'Не авторизован' });
  const showNames = new Date() >= NAMES_VISIBLE_FROM;
  const rows = db
    .prepare(`
      SELECT w.id, w.text, w.to_id,
             a.first_name AS a_first, a.last_name AS a_last
      FROM wishes w
      JOIN users a ON a.id = w.author_id
      WHERE w.to_id IS NULL OR w.to_id = ?
      ORDER BY w.id DESC
      LIMIT 100`)
    .all(me.id);
  res.json({
    isAdmin: isAdmin(me),
    wishes: rows.map((r) => ({
      id: r.id,
      text: r.text,
      personal: r.to_id != null,
      from: showNames ? `${r.a_first} ${r.a_last}` : null, // до 20-го число имя вообще не уходит в браузер
    })),
  });
});

app.delete('/api/wishes/:id', (req, res) => {
  const me = getUser(req);
  if (!isAdmin(me)) return res.status(403).json({ error: 'Только для админа' });
  db.prepare('DELETE FROM wishes WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Сайт запущен: http://localhost:3000');
});