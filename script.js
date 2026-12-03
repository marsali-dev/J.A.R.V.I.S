
const $=s=>document.querySelector(s);
const ls={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let hist=ls.get('jv_hist',[]),voice=ls.get('jv_voice',true),prem=ls.get('jv_prem',true),mem=ls.get('jv_mem',[]),sc=ls.get('jv_sc',[]);
const url=()=>String(ls.get('jv_url','')).replace(/\/+$/,''),tok=()=>String(ls.get('jv_tok',''));
const orb=$('#orb');

function sys(){
  const d=new Date().toLocaleString('pt-BR',{dateStyle:'full',timeStyle:'short'});
  return 'Você é o J.A.R.V.I.S, o mordomo digital pessoal do usuário, no estilo do assistente do Tony Stark: elegante, educado, com humor seco e sutil, muito competente e proativo. Pode chamar o usuário de "chefe" de vez em quando. Suas respostas serão FALADAS em voz alta: use 1 a 3 frases curtas (no máximo 250 caracteres), em português do Brasil, sem markdown, listas, emojis nem links na fala. Use as ferramentas quando ajudarem, em vez de adivinhar: clima e wikipedia trazem dados reais, e você nunca inventa dados em tempo real. Quando o usuário contar algo pessoal duradouro ou pedir para você lembrar, use a ferramenta lembrar. Para agir no aparelho ou em dispositivos da casa, use a ferramenta atalho, somente com um nome desta lista: '+(sc.length?sc.join(', '):'(nenhum cadastrado; se o usuário pedir uma ação, explique que ele precisa criar um Atalho no iPhone e cadastrar o nome na engrenagem)')+'. Depois de agir, confirme em uma frase curta. Agora são '+d+' (horário do aparelho).'+(mem.length?' O que você já sabe sobre o usuário: '+mem.join('; ')+'.':'');
}

function add(c,t){
  const h=$('#hi');if(h)h.remove();
  const d=document.createElement('div');d.className='m '+c;d.textContent=t;
  $('#log').append(d);d.scrollIntoView({block:'end'});return d;
}
hist.forEach(m=>add(m.role==='user'?'u':'a',m.content));
if(!hist.length&&navigator.standalone)$('#hi').textContent+=' Se o microfone não gravar neste app da tela inicial, abra o link no Safari ou use o microfone do teclado.';

/* Voz de resposta: premium (Worker/ElevenLabs) com reserva na voz do aparelho */
const SIL='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let au=null,warned=false;
function unlockTTS(){
  if(!au)au=new Audio();
  au.src=SIL;au.play().catch(()=>{});
  if('speechSynthesis' in window){speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(' ');u.volume=0;speechSynthesis.speak(u)}
}
function stopSpeech(){
  if(au){au.onended=null;au.pause()}
  if('speechSynthesis' in window)speechSynthesis.cancel();
}
function deviceSpeak(t){
  return new Promise(res=>{
    if(!('speechSynthesis' in window))return res();
    speechSynthesis.cancel();
    const vs=speechSynthesis.getVoices().filter(v=>v.lang.replace('_','-')==='pt-BR');
    const v=vs.find(v=>/aprimorad|enhanced|premium/i.test(v.name))||vs.find(v=>/luciana|felipe|fernanda/i.test(v.name))||vs[0];
    const parts=(t.match(/[^.!?\n]+[.!?]*/g)||[t]).map(s=>s.trim()).filter(Boolean);
    parts.forEach((p,i)=>{
      const u=new SpeechSynthesisUtterance(p);u.lang='pt-BR';if(v)u.voice=v;
      if(i===parts.length-1)u.onend=u.onerror=()=>res();
      speechSynthesis.speak(u);
    });
    setTimeout(res,30000);
  });
}
async function speak(t){
  if(!voice||!t)return;
  stopSpeech();
  if(prem&&url()&&tok()){
    try{
      const r=await fetch(url()+'/tts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok()},body:JSON.stringify({text:t})});
      if(!r.ok){let m='';try{m=(await r.json()).error}catch{}throw new Error(m||'erro '+r.status)}
      au.src=URL.createObjectURL(await r.blob());
      await new Promise((res,rej)=>{au.onended=res;au.onerror=()=>rej(new Error('o iPhone não tocou o áudio'));au.play().catch(rej)});
      return;
    }catch(e){if(!warned){warned=true;add('e','Voz premium indisponível: '+e.message+'. Usando a voz do aparelho.')}}
  }
  await deviceSpeak(t);
}

/* Cérebro */
async function ask(){
  if(!url()||!tok())throw new Error('Falta configurar o cérebro. Toque na engrenagem e preencha o endereço do Worker e a senha.');
  let r,j;
  try{
    r=await fetch(url()+'/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok()},body:JSON.stringify({messages:[{role:'system',content:sys()},...hist.slice(-12)]})});
    j=await r.json();
  }catch(e){throw new Error('Não consegui falar com o Worker. Confira o endereço na engrenagem e a conexão.')}
  if(!r.ok)throw new Error(j.error||'Erro '+r.status);
  return {t:j.text||'',by:'Respondido por '+j.by,actions:j.actions||[]};
}

const late=a=>a.name==='atalho'||a.name==='abrir_link';
function run(a){
  const g=a.args||{};
  if(a.name==='lembrar'&&g.fato){mem.push(String(g.fato).slice(0,200));mem=mem.slice(-30);ls.set('jv_mem',mem)}
  else if(a.name==='esquecer'&&g.trecho){const q=String(g.trecho).toLowerCase();mem=mem.filter(m=>!m.toLowerCase().includes(q));ls.set('jv_mem',mem)}
  else if(a.name==='atalho'){
    const n=sc.find(s=>s.toLowerCase()===String(g.nome||'').toLowerCase());
    if(!n){add('e','O atalho "'+g.nome+'" não está cadastrado. Cadastre o nome exato na engrenagem.');return}
    location.href='shortcuts://x-callback-url/run-shortcut?name='+encodeURIComponent(n)+(g.entrada?'&input=text&text='+encodeURIComponent(g.entrada):'')+'&x-success='+encodeURIComponent(location.href.split('#')[0]);
  }
  else if(a.name==='abrir_link'&&/^https?:\/\//.test(g.url||''))location.href=g.url;
}

async function send(text){
  text=(text||'').trim();if(!text)return;
  add('u',text);hist.push({role:'user',content:text});
  const w=add('a','Pensando…');
  try{
    const {t,by,actions}=await ask();
    const say=t||(actions.length?'Feito.':'Não tenho resposta para isso.');
    w.textContent=say;
    const s=document.createElement('small');s.textContent=by+(actions.length?'. Ações: '+actions.map(a=>a.name).join(', '):'');w.append(s);
    hist.push({role:'assistant',content:say});hist=hist.slice(-40);ls.set('jv_hist',hist);
    actions.filter(a=>!late(a)).forEach(run);
    await speak(say);
    actions.filter(late).forEach(run);
  }catch(e){w.className='m e';w.textContent=e.message;hist.pop();}
}
$('#f').onsubmit=e=>{e.preventDefault();unlockTTS();const i=$('#in');const t=i.value;i.value='';send(t)};

/* Voz de entrada: grava no aparelho e o Worker transcreve (Whisper). Reserva: reconhecimento do navegador. */
let mr=null,rec=null,stream=null,chunks=[];
const mime=()=>window.MediaRecorder&&['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));

async function recStart(){
  const mt=mime();if(!mt||!navigator.mediaDevices)return false;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch(e){add('e','Microfone bloqueado. No iPhone: Ajustes, Safari, Microfone, e permita para este site.');return true}
  chunks=[];mr=new MediaRecorder(stream,{mimeType:mt});
  mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  mr.onstop=async()=>{
    stream.getTracks().forEach(t=>t.stop());orb.classList.remove('on');mr=null;
    const blob=new Blob(chunks,{type:mt});
    if(blob.size<3000){add('e','Não ouvi nada. Toque, fale perto do microfone e toque de novo para enviar.');return}
    const w=add('u','…');
    try{
      const fd=new FormData();fd.append('file',blob,'voz.'+(mt.includes('mp4')?'m4a':'webm'));
      const r=await fetch(url()+'/stt',{method:'POST',headers:{Authorization:'Bearer '+tok()},body:fd});
      const j=await r.json();w.remove();
      if(!r.ok)throw new Error(j.error||'erro '+r.status);
      send(j.text);
    }catch(e){w.remove();add('e','Transcrição falhou: '+e.message+'. Use o microfone do teclado como alternativa.')}
  };
  mr.start(1000);orb.classList.add('on');
  setTimeout(()=>{if(mr&&mr.state==='recording')mr.stop()},30000);
  return true;
}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function srStart(){
  if(!SR){add('e','Este navegador não grava nem reconhece voz aqui. Use o microfone do teclado.');return}
  rec=new SR();rec.lang='pt-BR';rec.interimResults=false;
  rec.onstart=()=>orb.classList.add('on');
  rec.onresult=e=>send(e.results[0][0].transcript);
  rec.onerror=e=>add('e','Não consegui ouvir ('+e.error+'). Use o microfone do teclado como alternativa.');
  rec.onend=()=>{rec=null;orb.classList.remove('on')};
  rec.start();
}
orb.onclick=async()=>{
  if(mr&&mr.state==='recording'){mr.stop();return}
  if(rec){rec.stop();return}
  unlockTTS();stopSpeech();
  if(url()&&tok()&&await recStart())return;
  srStart();
};

function vzDraw(){$('#vz').classList.toggle('off',!voice);$('#vz').textContent=voice?'🔊':'🔇'}
$('#vz').onclick=()=>{voice=!voice;ls.set('jv_voice',voice);if(!voice)stopSpeech();vzDraw()};
vzDraw();

const lines=v=>v.split('\n').map(s=>s.trim()).filter(Boolean);
$('#gear').onclick=()=>{$('#cu').value=url();$('#ct').value=tok();$('#cp').checked=prem;$('#cs').value=sc.join('\n');$('#cm').value=mem.join('\n');$('#cfg').hidden=false};
$('#sv').onclick=()=>{
  ls.set('jv_url',$('#cu').value.trim());ls.set('jv_tok',$('#ct').value.trim());
  prem=$('#cp').checked;ls.set('jv_prem',prem);warned=false;
  sc=lines($('#cs').value);ls.set('jv_sc',sc);
  mem=lines($('#cm').value);ls.set('jv_mem',mem);
  $('#cfg').hidden=true;
};
$('#clr').onclick=()=>{hist=[];ls.set('jv_hist',hist);$('#log').innerHTML='';$('#cfg').hidden=true};