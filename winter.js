'use strict';
const el=id=>document.getElementById(id);
const host=window.parent===window;
const audio=el('audio');
let board,key,busy=false;
// The projector tab on the host computer shares this origin, including after a reload.
const cueKey='winter-karaoke-line';
const ownerKey='winter-playback-owner', tabId=crypto.randomUUID();
const snowKey='winter-song-ended';
const snowfallDuration=24000;
let encoreImages=[];
let playingNumber=null, cachedText=null, timedLines=null, titleRevealed=false;
let returnTimer, animationFrame, stageReady;
function followAudio(){
  cancelAnimationFrame(animationFrame);
  if(audio.paused || audio.ended)return;
  updateLine();
  animationFrame=requestAnimationFrame(followAudio);
}
function fitLyrics(){
  const words=el('words');
  words.style.fontSize='';
  let size=parseFloat(getComputedStyle(words).fontSize);
  while(size>12 && (words.scrollHeight>words.clientHeight+1 || words.scrollWidth>words.clientWidth+1)){
    words.style.fontSize=(size-=1)+'px';
  }
}
function showStage(active, returnFocus){
  clearTimeout(returnTimer);
  const stage=el('single-stage');
  stage.inert=!active;
  document.querySelector('main').inert=active;
  document.body.classList.toggle('stage-return',!active && document.body.classList.contains('stage-open'));
  document.body.classList.toggle('stage-open',active);
  if(active)el('stage-back').focus({preventScroll:true});
  else if(returnFocus)document.querySelector('#grid .active')?.focus({preventScroll:true});
}
function updateLine(){
  const lyrics=board?.songs[board.current]?.lyrics||'';
  if(lyrics!==cachedText){
    cachedText=lyrics;
    timedLines=null;
    if(/^\s*\[\d+:/m.test(lyrics)) {
      try{timedLines=Lyrics.parse(lyrics)}catch(e){message(e)}
    }
  }
  let text=lyrics, lineIndex=-1,wordIndex=-1;
  if(host){
    if(localStorage.getItem(ownerKey)!==tabId || String(board.current)!==playingNumber)return;
    if(timedLines){
      if(!audio.ended)
        lineIndex=timedLines.findLastIndex(line=>line.time<=audio.currentTime);
      text=timedLines[lineIndex]?.text||'';
      if(text){
        const line=timedLines[lineIndex],end=timedLines[lineIndex+1]?.time||audio.duration;
        const parts=karaokeWords(line,end);
        wordIndex=parts.findLastIndex(w=>w.time<=audio.currentTime);
        text=parts.map(w=>w.text).join(' ');
      }
      if(text)titleRevealed=true;
    }else if(audio.currentTime>=6 || audio.ended){
      titleRevealed=true;
    }
    const cue=JSON.stringify({number:board.current,text:titleRevealed?text:'',lineIndex,wordIndex,titleRevealed});
    if(localStorage.getItem(cueKey)!==cue){
      localStorage.setItem(cueKey,cue);
      el('single-projector').contentWindow.updateLine?.();
    }
    return;
  }else{
    const cue=JSON.parse(localStorage.getItem(cueKey)||'null');
    const currentCue=board?.current!=null && String(cue?.number)===String(board.current)?cue:null;
    const snowStarted=Number(localStorage.getItem(snowKey));
    const showEncore=Boolean(snowStarted && Date.now()-snowStarted<snowfallDuration);
    const cardOpen=Boolean(currentCue && (!snowStarted || showEncore));
    el('projector-card').classList.toggle('card-open',cardOpen);
    el('current').inert=!cardOpen;
    el('card-closed').inert=cardOpen;
    el('encore-art').hidden=!showEncore;
    // An already-open desk may send a timed line without the reveal flag.
    const revealed=!snowStarted && Boolean(currentCue && (currentCue.titleRevealed ?? currentCue.text?.trim()));
    el('song').style.visibility=revealed?'visible':'hidden';
    text=revealed?(currentCue.text||''):'';
    lineIndex=revealed?(currentCue.lineIndex??-1):-1;
    wordIndex=revealed?(currentCue.wordIndex??-1):-1;
  }
  const words=el('words');
  if(words.textContent!==text || words.dataset.line!==String(lineIndex)||words.dataset.word!==String(wordIndex)){
    const changed=words.dataset.line!==String(lineIndex);
    words.dataset.word=String(wordIndex);
    words.dataset.line=String(lineIndex);
    words.textContent=text;
    if(wordIndex>=0){
      const parts=text.split(' ');
      const mark=document.createElement('span');mark.className='karaoke-active';
      mark.textContent=parts[wordIndex];
      words.replaceChildren(parts.slice(0,wordIndex).join(' ')+(wordIndex?' ':''),mark,
        (wordIndex+1<parts.length?' ':'')+parts.slice(wordIndex+1).join(' '));
    }
    if(changed && text)fitLyrics();
    if(changed && timedLines && text && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      words.animate([{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:160});
  }
}
async function request(url,method='GET',body){
  return Mobile.request(url,method,body);
}
function message(error){el('message').textContent=error.message}
function action(fn){return async event=>{try{el('message').textContent='';await fn(event)}catch(e){message(e)}}}
function drawEncore(){
  const gallery=el('encore-art');
  const mosaic=Math.random()<.5;
  const available=[...encoreImages];
  const photos=Array.from({length:mosaic?3:1},()=>{
    const [url]=available.splice(Math.floor(Math.random()*available.length),1);
    const image=new Image();
    image.src=url;
    image.alt='';
    return image;
  });
  gallery.classList.toggle('mosaic',mosaic);
  gallery.style.setProperty('--encore-image','url("'+photos[0].src+'")');
  gallery.replaceChildren(...photos);
}
function showSnow(remaining){
  const layer=el('snow');
  layer.replaceChildren();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Keep the snowfall finite even if the projector tab is temporarily hidden.
  const flakes=[];
  const count=reducedMotion?42:126;
  for(let i=0;i<count;i++){
    const flake=document.createElement('span');
    flake.textContent=i%3===0?'❅':'❄';
    flake.style.left=Math.random()*100+'%';
    flake.style.fontSize=(12+Math.random()*24)+'px';
    layer.append(flake);
    flakes.push(flake);
    if(reducedMotion){
      flake.style.top=Math.random()*100+'%';
      flake.style.opacity='.8';
      continue;
    }
    const drift=Math.round((Math.random()-.5)*140);
    const animation=flake.animate([
      {transform:'translateY(-8vh)',opacity:0},
      {opacity:.85,offset:.12},
      {transform:`translate(${drift}px, 105vh) rotate(${drift*3}deg)`,opacity:.25},
    ],{duration:(3600+Math.random()*2400)*remaining/snowfallDuration,
      delay:remaining*.75*i/(count-1)});
    animation.onfinish=()=>flake.remove();
  }
  setTimeout(()=>{
    flakes.forEach(flake=>flake.remove());
    updateLine();
  },remaining);
}
function teamCards(){
  el('teams').replaceChildren(...board.teams.map((team,i)=>{
    const card=document.createElement('article');
    if(host){
      const name=document.createElement('input'),score=document.createElement('input');
      name.value=team.name;name.maxLength=60;score.type='number';score.min=0;score.value=team.score;
      name.setAttribute('aria-label','Название команды '+(i+1));score.setAttribute('aria-label','Баллы команды '+(i+1));
      name.onchange=score.onchange=action(async()=>{
        await request('/api/winter/team/'+i,'PUT',{name:name.value,score:score.value===''?null:Number(score.value)});
      });
      card.append(name,score);
    }else{
      const points=document.createElement('strong');points.textContent=team.score;
      card.append(team.name,points);
    }
    return card;
  }));
}
function draw(){
  const n=board.current,t=board.songs[n];
  el('number').textContent=n?'БОЧОНОК № '+n:'ОЖИДАЕМ ПЕРВЫЙ БОЧОНОК';
  document.body.classList.toggle('singing',!!t);
  const title=host?t?.title:t?.title.replace(/\s*[—–-]\s*первый куплет и припев$/i,'');
  el('song').textContent=[title,t?.artist].filter(Boolean).join(' — ');
  updateLine();
  if(!host)return;
  el('again').disabled=!t;
  const transport=el('stage-toggle');
  const playing=!audio.paused && !audio.ended;
  const label=playing?'Пауза':'Воспроизвести';
  transport.classList.toggle('is-playing',playing);
  transport.setAttribute('aria-label',label);
  transport.title=label;
  for(const b of el('grid').children){
    const id=Number(b.textContent);
    b.disabled=!board.songs[id].file;
    const played=board.played.includes(id) && (String(id)!==playingNumber || audio.paused);
    const title=board.songs[id].title||'Загрузите трек в разделе «Музыка и тексты»';
    b.title=played?title+' · Уже звучала':title;
    b.setAttribute('aria-label',id+' — '+b.title);
    b.classList.toggle('active',id===n);
    b.classList.toggle('played',played);
  }
}
async function play(n){
  if(busy || !board.songs[n])return;
  busy=true;
  try{
    const track=board.songs[n];
    localStorage.setItem(ownerKey,tabId);
    localStorage.removeItem(snowKey);
    localStorage.removeItem(cueKey);
    titleRevealed=false;
    playingNumber=String(n);
    board=Mobile.select(n);
    audio.src=Mobile.assets[track.file];
    // Keep play() inside the tap handler for iOS.
    const playback=audio.play();
    el('single-projector').contentWindow.showBoard(board);
    draw();
    showStage(true);
    await playback;
    board=Mobile.markPlayed(n);
    draw();
  }catch(error){
    audio.pause();
    showStage(false,true);
    throw error;
  }finally{busy=false}
}

function fields(){
  const t=board.songs[el('slot').value];
  for(const id of ['title','artist','lyrics'])el(id).value=t[id];
}
function getWinterBoard(){return board}
function showBoard(next){
  board=next;
  teamCards();
  draw();
}
async function start(){
  const embedded=!host && window.parent!==window;
  if(!embedded)await Mobile.prepare();
  const assets=embedded?window.parent.Mobile.assets:Mobile.assets;
  encoreImages=Array.from({length:5},(_,i)=>assets['encore-'+(i+1)+'.png']);
  for(const link of document.querySelectorAll('[data-mobile-pdf]'))link.href=assets['cards.pdf'];
  board=embedded?window.parent.getWinterBoard():await request('/api/winter');
  for(const button of document.querySelectorAll('[data-open-rules]')){
    button.onclick=()=>{
      const frame=el('rules-frame');
      if(!frame.hasAttribute('src'))frame.src='./winter-rules.html';
      el('projector-rules').showModal();
    };
  }
  if(host){
    const frame=el('single-projector');
    stageReady=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));
    frame.src='./index.html?screen=1';
    await stageReady;
    window.addEventListener('storage',event=>{
      if(event.key===ownerKey && event.newValue!==tabId){
        audio.pause();
        showStage(false);
      }
    });
    audio.addEventListener('timeupdate',updateLine);
    audio.addEventListener('playing',followAudio);
    for(const event of ['playing','pause','ended'])audio.addEventListener(event,draw);
    audio.addEventListener('ended',()=>{
      if(localStorage.getItem(ownerKey)!==tabId)return;
      localStorage.setItem(snowKey,String(Date.now()));
      returnTimer=setTimeout(()=>showStage(false,true),snowfallDuration);
    });
    window.addEventListener('pagehide',()=>{if(localStorage.getItem(ownerKey)===tabId)localStorage.removeItem(cueKey)});
    document.body.classList.add('mobile-host');
    el('host').hidden=el('controls').hidden=el('host-footer').hidden=false;
    for(const n of Object.keys(board.songs)){
      const b=document.createElement('button');b.textContent=n;b.onclick=action(()=>play(n));
      el('grid').append(b);el('slot').add(new Option(n,n));
    }
    el('setup').onclick=()=>{el('edit').hidden=false;el('host-board').hidden=true;fields()};
    el('game').onclick=()=>{el('edit').hidden=true;el('host-board').hidden=false};
    el('slot').onchange=fields;
    el('batch').onchange=action(importSongs);
    el('lrc').onchange=action(async()=>{
      const file=el('lrc').files[0];
      if(!file)return;
      el('lrc').value='';
      const text=await file.text();
      Lyrics.parse(text);
      el('lyrics').value=text;
      el('message').textContent='Таймкоды прочитаны. Нажмите «Сохранить подписи и текст».';
    });
    el('upload').onchange=action(async()=>{
      const file=el('upload').files[0];if(!file)return;
      const n=el('slot').value;
      board=await request('/api/winter/audio/'+n+'?name='+encodeURIComponent(file.name),'PUT',file);
      el('upload').value='';fields();draw();el('message').textContent='Запись загружена для бочонка № '+n;
    });
    el('save').onclick=action(async()=>{
      if(/^\s*\[\d+:/m.test(el('lyrics').value))Lyrics.parse(el('lyrics').value);
      board=await request('/api/winter/song/'+el('slot').value,'PUT',Object.fromEntries(['title','artist','lyrics'].map(id=>[id,el(id).value])));
      draw();el('message').textContent='Сохранено';
    });
    el('again').onclick=action(()=>play(board.current));
    el('stop').onclick=()=>{
      playingNumber=null;
      audio.pause();
      audio.currentTime=0;
      if(localStorage.getItem(ownerKey)===tabId){
        localStorage.removeItem(cueKey);
        localStorage.removeItem(snowKey);
      }
      draw();
      showStage(false,true);
    };
    el('stage-back').onclick=()=>el('stop').click();
    el('stage-toggle').onclick=action(async()=>{
      if(busy)return;
      if(audio.ended)await play(board.current);
      else if(audio.paused)await audio.play();
      else audio.pause();
    });
    el('stage-stop').onclick=()=>{
      if(busy)return;
      clearTimeout(returnTimer);
      audio.pause();
      audio.currentTime=0;
      titleRevealed=false;
      localStorage.removeItem(snowKey);
      draw();
    };
    el('reset').onclick=action(async()=>{
      if(!confirm('Обнулить баллы и отметки сыгранных номеров?'))return;
      el('stop').click();board=await request('/api/winter/reset','POST');teamCards();draw();
    });
  }else{
    let lastSnow=null;
    function syncSnow(){
      const cue=localStorage.getItem(snowKey);
      if(cue===lastSnow)return;
      lastSnow=cue;
      const remaining=snowfallDuration-(Date.now()-Number(cue));
      if(cue && remaining>0){
        drawEncore();
        showSnow(remaining);
      }
      else el('snow').replaceChildren();
      updateLine();
    }
    window.addEventListener('storage',event=>{
      if(!embedded && event.key===cueKey)updateLine();
      if(event.key===snowKey)syncSnow();
    });
    document.body.classList.add('projector');
    for(const url of encoreImages)new Image().src=url;
    if(window.parent!==window)document.body.classList.add('projector-embedded');
    el('projector-card').hidden=false;
    syncSnow();
    let last=JSON.stringify(board);
    async function refresh(){
      syncSnow();
      updateLine();
      try{const next=await request('/api/winter');const value=JSON.stringify(next);
        if(value!==last){last=value;board=next;teamCards();draw()}el('message').textContent='';
      }catch(e){message(e)}finally{setTimeout(refresh,900)}
    }
    if(!embedded)setTimeout(refresh,900);
    window.addEventListener('resize',fitLyrics);
  }
  teamCards();draw();
}
start().catch(message);
