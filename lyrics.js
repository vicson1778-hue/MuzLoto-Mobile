'use strict';
const Lyrics = (() => {
  const stamp = /\[(\d{1,4}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
  function parse(raw) {
    if (typeof raw !== 'string' || raw.length > 80000)
      throw new Error('Текст должен занимать до 80 000 символов.');
    const lines = [];
    let offset = 0;
    for (const [index, input] of raw
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .entries()) {
      const row = input.trim();
      if (!row) continue;
      const shift = /^\[offset:\s*([+-]?\d+)\s*\]$/i.exec(row);
      if (shift) {
        offset = Number(shift[1]) / 1000;
        continue;
      }
      if (/^\[[a-z]+:.*\]$/i.test(row)) continue;
      const tags = row.match(/^(?:\[\d{1,4}:[0-5]\d(?:[.:]\d{1,3})?\])+/)?.[0];
      if (!tags)
        throw new Error('Строка ' + (index + 1) + ' без метки времени. Нажмите «Разметить по музыке».');
      const text = row.slice(tags.length).trim();
      if (text.length > 350) throw new Error('Разделите длинную строку ' + (index + 1) + ' на две.');
      for (const match of tags.matchAll(stamp)) {
        lines.push({
          time: Number(match[1]) * 60 + Number(match[2]) + Number('0.' + (match[3] || 0)),
          text,
        });
      }
    }
    if (!lines.some((line) => line.text) || lines.length > 1200)
      throw new Error('Добавьте от 1 до 1200 строк с метками.');
    // A positive LRC offset displays a line earlier.
    lines.forEach((line) => {
      line.time = Math.max(0, Math.round((line.time - offset) * 1000) / 1000);
    });
    return lines.sort((a, b) => a.time - b.time);
  }
  function tag(seconds) {
    const cs = Math.round(seconds * 100);
    return (
      '[' +
      String(Math.floor(cs / 6000)).padStart(2, '0') +
      ':' +
      String(Math.floor(cs / 100) % 60).padStart(2, '0') +
      '.' +
      String(cs % 100).padStart(2, '0') +
      ']'
    );
  }
  function pair(lines, time, end) {
    let i = 0;
    while (i < lines.length && lines[i].time <= time) i++;
    return [lines[i - 1]?.text || '', lines[i]?.time < end ? lines[i].text : ''];
  }
  return { parse, tag, pair };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Lyrics;
