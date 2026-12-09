(() => {
  'use strict';

  const KEY = 'amens-entregaveis-v1';

  function loadAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (_) { return {}; }
  }

  function saveAll(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {}
  }

  function getNotes(book, id) {
    const all = loadAll();
    return (all[book] && all[book][id]) || {};
  }

  function setNotes(book, id, notes) {
    const all = loadAll();
    if (!all[book]) all[book] = {};
    all[book][id] = Object.assign({}, all[book][id] || {}, notes, { updatedAt: Date.now() });
    saveAll(all);
  }

  function doneCount(book, ids) {
    const all = loadAll()[book] || {};
    return ids.filter((id) => all[id] && (all[id].intencao || all[id].gratidao || all[id].reflexao || all[id].feito)).length;
  }

  function markDone(book, id, on) {
    setNotes(book, id, { feito: !!on });
  }

  window.ENTREGA = { getNotes, setNotes, doneCount, markDone };
})();
