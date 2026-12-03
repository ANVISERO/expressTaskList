const el = id => document.getElementById(id);
let token = '', runId = 'manual';
async function api(path, method = 'GET', body) {
  const res = await fetch('/api/' + path, { method, headers: {
    Authorization: 'Bearer ' + token, ...(body && {'Content-Type':'application/json'})
  }, body: body && JSON.stringify(body) });
  if (res.status === 204) return;
  const result = await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}
function action(node, event, fn) {
  node.addEventListener(event, async e => {
    e.preventDefault();
    el('status').textContent = '';
    try { await fn(); } catch (error) { el('status').textContent = error.message; }
  });
}
function button(label, fn) {
  const b = document.createElement('button');
  b.textContent = label;
  action(b, 'click', fn);
  return b;
}
async function refresh() {
  const current = runId;
  const tasks = await api('tasks/?runId=' + encodeURIComponent(current));
  if (current !== runId || !token) return;
  el('heading').textContent = 'Список · ' + current;
  el('tasks').replaceChildren(...tasks.map(task => {
    const row = document.createElement('li');
    const done = document.createElement('input'), title = document.createElement('input');
    const path = 'tasks/' + task.id + '/';
    done.type = 'checkbox'; done.checked = task.done; done.setAttribute('aria-label','Выполнено: ' + task.title);
    title.type = 'text'; title.value = task.title; title.setAttribute('aria-label','Название дела');
    action(done, 'change', async () => {
      try { await api(path,'PATCH',{done:done.checked}); }
      catch (err) { done.checked = !done.checked; throw err; }
    });
    row.append(done, title, button('Сохранить', async () => {
      const updated = await api(path,'PATCH',{title:title.value}); title.value = updated.title;
    }), button('Удалить', async () => { await api(path,'DELETE'); await refresh(); }));
    return row;
  }));
  if (!tasks.length) el('status').textContent = 'Список пуст.';
}
action(el('auth'),'submit',async () => {
  token = el('auth').elements.token.value;
  const author = await api('author/');
  el('author').textContent = author.fullName + ' · ' + author.login;
  el('auth').reset(); el('auth').hidden = true; el('workspace').hidden = false;
  await refresh();
});
action(el('logout'),'click',() => location.reload());
action(el('filter'),'submit',async () => {
  runId = el('filter').elements.run.value; el('tasks').replaceChildren(); await refresh();
});
action(el('add'),'submit',async () => {
  await api('tasks/','POST',{title:el('add').elements.title.value,runId});
  el('add').reset(); await refresh();
});
