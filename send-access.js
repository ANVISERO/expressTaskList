import { readFile } from 'node:fs/promises';

// Sends one private Moodle message. A failed or uncertain send is never retried automatically.
const {PUBLIC_URL, REVIEW_DATABASE_URL, API_TOKEN, MOODLE_WS_TOKEN, MOODLE_LOGIN, TEACHER_ID} = process.env;
if (![PUBLIC_URL, REVIEW_DATABASE_URL, API_TOKEN, MOODLE_WS_TOKEN, MOODLE_LOGIN].every(Boolean) ||
    !/^[1-9]\d*$/.test(TEACHER_ID || '')) throw new Error('Заполните настройки приложения, проверяющего и Moodle');
const base = URL.parse(PUBLIC_URL);
if (!base || base.protocol !== 'https:' || base.username || base.password) throw new Error('Нужен публичный HTTPS-адрес');
const author = await fetch(new URL('/api/author/', base), {
  redirect: 'error', signal: AbortSignal.timeout(90000), headers: {Authorization: 'Bearer ' + API_TOKEN}
});
if (!author.ok || (await author.json()).login !== MOODLE_LOGIN) throw new Error('Проверка автора по HTTPS не пройдена');
const {query} = await import('./db.js');
const role = await query(REVIEW_DATABASE_URL, 'SELECT to_json(current_user::text);');
if (role !== 'todo_review') throw new Error('Используйте отдельную роль todo_review');

async function moodle(wsfunction, params = {}) {
  const response = await fetch('https://node-server.ru/m/webservice/rest/server.php', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    body: new URLSearchParams({wstoken: MOODLE_WS_TOKEN, wsfunction, moodlewsrestformat: 'json', ...params})
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

const profile = await moodle('core_webservice_get_site_info');
if (profile?.username !== MOODLE_LOGIN || !Number.isInteger(profile.userid) || profile.userid === Number(TEACHER_ID)) {
  throw new Error('Сверьте аккаунт Moodle и идентификатор преподавателя');
}
const reviewUrl = new URL(REVIEW_DATABASE_URL);
const certPath = reviewUrl.searchParams.get('sslrootcert');
const message = ['Здравствуйте! Передаю доступ к итоговой работе «Список дел».',
  base.origin, 'Токен API: ' + API_TOKEN, 'Таблица: todo.tasks'];
if (certPath) {
  const certificate = (await readFile(certPath, 'utf8')).trim();
  if (!/^-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END CERTIFICATE-----$/.test(certificate)) {
    throw new Error('В sslrootcert укажите файл с одним сертификатом CA в формате PEM');
  }
  reviewUrl.searchParams.delete('sslrootcert');
  message.push('PostgreSQL: ' + reviewUrl.href,
    'Сохраните сертификат ниже в todo-336587-postgres.crt и укажите абсолютный путь к нему в параметре sslrootcert.',
    certificate);
} else {
  message.push('PostgreSQL: ' + reviewUrl.href);
}
try {
  const result = await moodle('core_message_send_instant_messages', {
    'messages[0][touserid]': TEACHER_ID, 'messages[0][text]': message.join('\n'), 'messages[0][textformat]': '2'
  });
  if (!(Number(result?.[0]?.msgid) > 0) || result[0].errormessage) throw new Error();
  console.log('Moodle подтвердил отправку. ID сообщения', result[0].msgid);
} catch {
  throw new Error('Отправка не подтверждена. Проверьте личный диалог в Moodle.');
}
