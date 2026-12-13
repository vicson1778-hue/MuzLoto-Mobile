'use strict';

window.Mobile = (() => {
  const expectedNumbers = [0, 20, 30, 40, 50, 60, 70].flatMap(base =>
    Array.from({length: 7}, (_, index) => String(base + index + 1)));
  const assets = Object.create(null);
  const stateKey = 'muzloto-mobile-board-v1';
  let board;
  let database;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open('muzloto-mobile', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('pack');
      opening.onsuccess = () => resolve(opening.result);
      opening.onerror = () => reject(opening.error);
    });
  }

  function storePack(header, files) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction('pack', 'readwrite');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Сохранение прервано.'));
      const storage = tx.objectStore('pack');
      storage.clear();
      storage.put(header, 'header');
      for (const [name, file] of files) storage.put(file, name);
    });
  }

  function get(key) {
    return new Promise((resolve, reject) => {
      const reading = database.transaction('pack').objectStore('pack').get(key);
      reading.onsuccess = () => resolve(reading.result);
      reading.onerror = () => reject(reading.error);
    });
  }

  function assetType(name) {
    if (name.endsWith('.mp3')) return 'audio/mpeg';
    if (name.endsWith('.wav')) return 'audio/wav';
    if (name.endsWith('.ogg')) return 'audio/ogg';
    return name.endsWith('.pdf') ? 'application/pdf' : 'image/png';
  }

  async function importPack(file) {
    const prefix = await file.slice(0, 12).arrayBuffer();
    if (prefix.byteLength !== 12 || new TextDecoder().decode(prefix.slice(0, 8)) !== 'MUZLOTO1')
      throw new Error('Выберите файл комплекта с расширением .muzloto.');
    const length = new DataView(prefix).getUint32(8, true);
    if (!length || length > 1000000 || length + 12 > file.size)
      throw new Error('Комплект повреждён. Скачайте его снова.');
    const header = JSON.parse(await file.slice(12, length + 12).text());
    const songs = header.board?.songs || {};
    const validSongs = Object.keys(songs).length === 49 && expectedNumbers.every(number => {
      const song = songs[number];
      if (!song || !/^[a-z0-9-]+\.(mp3|wav|ogg)$/i.test(song.file) ||
          typeof song.title !== 'string' || typeof song.artist !== 'string') return false;
      return Lyrics.parse(song.lyrics).length > 0;
    });
    if (header.version !== 1 || !validSongs || header.board.teams?.length !== 3 || !Array.isArray(header.files))
      throw new Error('В комплекте должны быть три команды и 49 песен с таймкодами.');
    const expected = new Set([...Object.values(songs).map(song => song.file), 'cards.pdf',
      ...Array.from({length: 5}, (_, index) => 'encore-' + (index + 1) + '.png')]);
    let offset = 12 + length;
    const files = new Map();
    for (const entry of header.files) {
      if (!expected.delete(entry.name) || !Number.isSafeInteger(entry.bytes) ||
          entry.bytes < 1 || offset + entry.bytes > file.size)
        throw new Error('Комплект повреждён. Скачайте его снова.');
      files.set(entry.name, file.slice(offset, offset + entry.bytes, assetType(entry.name)));
      offset += entry.bytes;
    }
    if (expected.size || offset !== file.size) throw new Error('Комплект скачан не полностью.');
    await storePack(header, files);
    localStorage.removeItem(stateKey);
  }

  async function loadAssets(header) {
    const files = await Promise.all(header.files.map(entry => get(entry.name)));
    if (!files.every((file, index) => file?.size === header.files[index].bytes))
      throw new Error('На телефоне не хватает файлов. Выберите скачанный комплект ещё раз.');
    for (const url of Object.values(assets)) URL.revokeObjectURL(url);
    header.files.forEach((entry, index) => {
      assets[entry.name] = URL.createObjectURL(files[index]);
    });
    board = header.board;
    const saved = JSON.parse(localStorage.getItem(stateKey) || 'null');
    if (saved) Object.assign(board, saved, {current: null});
  }

  async function prepare() {
    const panel = document.getElementById('mobile-install');
    const status = document.getElementById('mobile-status');
    const input = document.getElementById('mobile-pack');
    const start = document.getElementById('mobile-start');
    panel.hidden = false;
    status.textContent = 'Проверяем офлайн-режим…';
    database = await openDatabase();
    const offline = 'serviceWorker' in navigator && await Promise.race([
      navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => true).catch(() => false),
      new Promise(resolve => setTimeout(() => resolve(false), 15000)),
    ]);
    async function ready() {
      const header = await get('header');
      if (!header) {
        status.textContent = 'Скачайте и выберите комплект.';
        return;
      }
      await loadAssets(header);
      status.textContent = offline ? '49 из 49 песен сохранены. Готово к игре без интернета.'
        : '49 песен сохранены. Для настройки запуска без интернета откройте страницу онлайн ещё раз.';
      start.disabled = false;
    }
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      input.disabled = true;
      start.disabled = true;
      status.textContent = 'Сохраняем песни и оформление на телефоне…';
      try {
        await importPack(file);
        await ready();
      } catch (error) {
        status.textContent = error.name === 'QuotaExceededError' ?
          'Недостаточно места для всех 49 песен. Освободите место и повторите загрузку.' : error.message;
        start.disabled = !board;
      } finally {
        input.value = '';
        input.disabled = false;
      }
    };
    await ready().catch(error => { status.textContent = error.message; });
    await new Promise(resolve => {
      start.onclick = () => {
        panel.hidden = true;
        resolve();
      };
    });
  }

  function save() {
    localStorage.setItem(stateKey, JSON.stringify({teams: board.teams, played: board.played}));
    return board;
  }

  function select(number) {
    board.current = Number(number);
    return board;
  }

  function markPlayed(number) {
    number = Number(number);
    if (!board.played.includes(number)) board.played.push(number);
    return save();
  }

  async function request(url, method, body) {
    if (url === '/api/winter' && method === 'GET') return board;
    const team = url.match(/^\/api\/winter\/team\/([0-2])$/);
    if (team && method === 'PUT') {
      if (!body.name.trim() || !Number.isFinite(body.score) || body.score < 0)
        throw new Error('Введите название команды и неотрицательный счёт.');
      board.teams[team[1]] = {name: body.name.trim(), score: body.score};
      return save();
    }
    if (url === '/api/winter/reset' && method === 'POST') {
      board.current = null;
      board.played = [];
      board.teams.forEach(team => { team.score = 0; });
      return save();
    }
    throw new Error('Команда недоступна в мобильной версии.');
  }

  return {prepare, request, assets, select, markPlayed};
})();

