import { makeApp } from './app.js';
import { taskStore } from './db.js';

const { MOODLE_LOGIN: login, MOODLE_FULL_NAME: fullName, API_TOKEN: token, DATABASE_URL, PORT = 3000 } = process.env;
if (![login, fullName, token, DATABASE_URL].every(Boolean)) throw new Error('Заполните настройки из .env.example');
makeApp({login, fullName, token, store: taskStore(DATABASE_URL, login)}).listen(PORT, () => console.log('Приложение запущено'));
