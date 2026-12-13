function karaokeWords(line,end){
  const markers=Array.from(line.text.matchAll(/<(\d+):([0-5]\d)(?:[.:](\d{1,3}))?>/g));
  if(markers.length){
    return markers.map((m,i)=>({time:Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||0)),
      text:line.text.slice(m.index+m[0].length,markers[i+1]?.index).trim()})).filter(w=>w.text);
  }
  const words=line.text.trim().split(/\s+/);
  const weights=words.map(w=>Math.max(1,(w.match(/[аеёиоуыэюяaeiouy]/gi)||[]).length));
  const total=weights.reduce((a,b)=>a+b,0);
  let weight=0;
  return words.map((text,i)=>{
    const time=line.time+(end-line.time)*weight/total;
    weight+=weights[i];return {text,time};
  });
}
async function importSongs(event){
  const files=Array.from(event.target.files);
  event.target.value='';
  const pairs=new Map();
  for(const file of files){
    const m=/^(\d+)\s*[-–—]\s*(.+)\.(mp3|wav|ogg|lrc)$/i.exec(file.name);
    if(!m||!board.songs[Number(m[1])])throw Error('Проверьте номер и имя файла: '+file.name);
    const n=Number(m[1]),p=pairs.get(n)||{title:m[2]};
    const type=m[3].toLowerCase()==='lrc'?'lrc':'audio';
    if(p[type]||p.title!==m[2])throw Error('Несовпадение имён или дубликат для № '+n);
    p[type]=file;pairs.set(n,p);
  }
  for(const [n,p] of pairs){
    if(!p.audio)throw Error('Нет аудио для № '+n);
    p.lyrics=p.lrc?await p.lrc.text():'';
    if(p.lrc)Lyrics.parse(p.lyrics);
  }
  if(!pairs.size||!confirm('Загрузить записи на номера '+[...pairs.keys()].join(', ')+'? Прежние записи и тексты этих номеров будут заменены.'))return;
  let count=0;
  for(const [n,p] of pairs){
    try{
      board=await request('/api/winter/audio/'+n+'?name='+encodeURIComponent(p.audio.name),'PUT',p.audio);
      board=await request('/api/winter/song/'+n,'PUT',{title:p.title,artist:'',lyrics:p.lyrics});
      count++;
    }catch(err){throw Error('Загружено: '+count+'. Повторите загрузку с № '+n+'. '+err.message)}
  }
  fields();draw();el('message').textContent='Загружено песен: '+count;
}
