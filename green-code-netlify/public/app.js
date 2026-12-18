const $ = (s) => document.querySelector(s);
const state = { goals:[], days:[], projects:[], month: new Date(new Date().getFullYear(),new Date().getMonth(),1) };
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const parseISO = s => { const [y,m,d]=s.split("-").map(Number); return new Date(y,m-1,d); };
const dayMap = () => new Map(state.days.map(d=>[d.date,d]));
const fmt = n => new Intl.NumberFormat("pt-BR").format(n);
async function api(url, options={}) {
  const r=await fetch(url,{headers:{"Content-Type":"application/json"},...options});
  const data=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(data.error||"Ocorreu um erro.");
  return data;
}
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2800)}
async function load(){const d=await api("/api/dashboard");state.goals=d.goals;state.days=d.days;state.projects=d.projects;renderAll()}
function renderAll(){renderGoals();renderWeek();renderMonth();renderStats();renderProjects();updateChara()}
function renderGoals(){
  $("#goals-grid").innerHTML=state.goals.map(g=>`<article class="goal-card"><div class="goal-top"><span class="goal-icon">${g.icon}</span><span class="goal-percent">${g.progress}%</span></div><h3>${g.name}</h3><div class="progress-track"><div class="progress-fill" style="width:${g.progress}%"></div></div><div class="goal-bottom"><span>${g.study_days} dias estudados</span><button class="edit-progress" data-goal="${g.id}">EDITAR ↗</button></div></article>`).join("");
  document.querySelectorAll("[data-goal]").forEach(b=>b.onclick=async()=>{const g=state.goals.find(x=>x.id===b.dataset.goal);const v=prompt(`Progresso de ${g.name} (0 a 100):`,g.progress);if(v===null)return;const n=Number(v);if(!Number.isInteger(n)||n<0||n>100)return toast("Digite um número de 0 a 100.");try{await api(`/api/goals/${g.id}`,{method:"PUT",body:JSON.stringify({progress:n})});await load();toast("Meta atualizada!") }catch(e){toast(e.message)}});
}
function weekStart(date){const d=new Date(date);const offset=(d.getDay()+6)%7;d.setDate(d.getDate()-offset);d.setHours(0,0,0,0);return d}
function renderWeek(){
  const start=weekStart(new Date()), map=dayMap(), names=["SEG","TER","QUA","QUI","SEX","SÁB","DOM"];
  $("#week-label").textContent=`${iso(start)} — ${iso(new Date(start.getFullYear(),start.getMonth(),start.getDate()+6))}`;
  $("#week-grid").innerHTML=names.map((n,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);const key=iso(d),r=map.get(key),future=key>todayISO();return `<button class="week-day ${key===todayISO()?"today":""} ${r?(r.studied?"studied":"missed"):""} ${future?"future":""}" data-date="${key}" ${future?"disabled":""}><span class="day-name">${n}</span><span class="day-number">${d.getDate()}</span><span class="day-status">${r?(r.studied?"✓ ESTUDOU":"— PAUSA"):"＋ REGISTRAR"}</span></button>`}).join("");
  document.querySelectorAll(".week-day[data-date]").forEach(b=>b.onclick=()=>openDay(b.dataset.date));
}
function renderMonth(){
  const d=state.month,y=d.getFullYear(),m=d.getMonth(),first=new Date(y,m,1),last=new Date(y,m+1,0),offset=(first.getDay()+6)%7,map=dayMap();
  $("#month-label").textContent=d.toLocaleDateString("pt-BR",{month:"long",year:"numeric"});
  const labels=["SEG","TER","QUA","QUI","SEX","SÁB","DOM"];
  let html=labels.map(x=>`<div class="calendar-cell week-label">${x}</div>`).join("");
  for(let i=0;i<offset;i++)html+=`<div class="calendar-cell blank"></div>`;
  for(let n=1;n<=last.getDate();n++){const date=iso(new Date(y,m,n)),r=map.get(date);html+=`<button class="calendar-cell ${r?(r.studied?"studied":"missed"):""} ${date===todayISO()?"today":""} ${date>todayISO()?"blank":""}" data-date="${date}" ${date>todayISO()?"disabled":""}>${n}${r&&r.studied?`<span class="cell-minutes">${r.minutes||0} min</span>`:""}</button>`}
  $("#calendar-grid").innerHTML=html;
  document.querySelectorAll(".calendar-cell[data-date]").forEach(b=>b.onclick=()=>openDay(b.dataset.date));
  const monthRecords=state.days.filter(r=>r.date.startsWith(`${y}-${String(m+1).padStart(2,"0")}`));
  const studied=monthRecords.filter(r=>r.studied),minutes=studied.reduce((s,r)=>s+r.minutes,0),elapsed=Math.min(last.getDate(),d.getMonth()===new Date().getMonth()&&y===new Date().getFullYear()?new Date().getDate():last.getDate()),consistency=elapsed?Math.round(studied.length/elapsed*100):0;
  $("#month-stats").innerHTML=`<div class="month-stat"><small>DIAS PRODUTIVOS</small><b>${studied.length}</b></div><div class="month-stat"><small>TEMPO DE ESTUDO</small><b>${(minutes/60).toFixed(1)}h</b></div><div class="month-stat"><small>CONSISTÊNCIA</small><b>${consistency}%</b></div>`;
}
function calculateBest(set){
  let best=0,run=0,prev=null;
  [...set].sort().forEach(s=>{const d=parseISO(s);if(prev&&Math.round((d-prev)/86400000)===1)run++;else run=1;best=Math.max(best,run);prev=d});
  return best;
}
function streaks(records){
  const set=new Set(records.filter(r=>r.studied).map(r=>r.date));let current=0,check=parseISO(todayISO());
  const todayRecord = records.find(r => r.date === iso(check));
  if (todayRecord && !todayRecord.studied) return {current:0,best:calculateBest(set)};
  if(!set.has(iso(check)))check.setDate(check.getDate()-1);
  while(set.has(iso(check))){current++;check.setDate(check.getDate()-1)}
  return {current,best:calculateBest(set)};
}
function renderStats(){
  const studied=state.days.filter(r=>r.studied),totalMin=studied.reduce((s,r)=>s+r.minutes,0),st=streaks(state.days),completed=state.projects.filter(p=>p.status==="Concluído").length;
  const counts={};studied.forEach(r=>{if(r.language)counts[r.language]=(counts[r.language]||0)+r.minutes});
  const favorite=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0]||"—";
  const elapsed=state.days.filter(r=>r.date<=todayISO()).length,consistency=elapsed?Math.round(studied.length/elapsed*100):0;
  const cards=[["DIAS ESTUDADOS",studied.length],["SEQUÊNCIA ATUAL",`${st.current} dias`],["MAIOR SEQUÊNCIA",`${st.best} dias`],["HORAS DE CÓDIGO",`${(totalMin/60).toFixed(1)}h`],["PROJETOS CONCLUÍDOS",completed],["CONSISTÊNCIA",`${consistency}%`]];
  $("#stats-grid").innerHTML=cards.map(c=>`<div class="stat-card"><small>${c[0]}</small><b>${c[1]}</b></div>`).join("");
  const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const r=dayMap().get(iso(d));days.push({label:["DOM","SEG","TER","QUA","QUI","SEX","SÁB"][d.getDay()],min:r&&r.studied?r.minutes:0})}
  const max=Math.max(60,...days.map(x=>x.min));
  $("#activity-chart").innerHTML=days.map(x=>`<div class="bar-item"><div class="bar" title="${x.min} minutos" style="height:${Math.max(3,x.min/max*100)}%"></div><span class="bar-label">${x.label}</span></div>`).join("");
  state.favorite=favorite;
}
function renderProjects(){
  $("#projects-list").innerHTML=state.projects.length?state.projects.map(p=>`<article class="project-card"><div class="project-top"><div><h3>${esc(p.name)}</h3><p>${esc(p.description||"Sem descrição adicionada.")}</p></div><span class="chip">${esc(p.status)}</span></div><div class="project-meta"><span class="chip">${esc(p.language||"Sem linguagem")}</span>${p.github?`<a class="chip" href="${safeUrl(p.github)}" target="_blank" rel="noopener">GITHUB ↗</a>`:""}</div><div class="project-actions"><button class="small-btn" data-edit="${p.id}">EDITAR</button><button class="small-btn" data-eval="${p.id}">✳ AVALIAR COM IA</button><button class="small-btn danger" data-delete="${p.id}">EXCLUIR</button></div></article>`).join(""):`<div class="empty-state">Nenhum projeto por aqui ainda. Seu primeiro build está esperando. <br><br>＋ Clique em “NOVO PROJETO” para começar.</div>`;
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editProject(Number(b.dataset.edit)));
  document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("Excluir este projeto?"))return;try{await api(`/api/projects/${b.dataset.delete}`,{method:"DELETE"});await load();toast("Projeto excluído.")}catch(e){toast(e.message)}});
  document.querySelectorAll("[data-eval]").forEach(b=>b.onclick=()=>evaluateProject(Number(b.dataset.eval)));
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function safeUrl(s){try{const u=new URL(s);return ["http:","https:"].includes(u.protocol)?u.href:"#"}catch{return "#"}}
function openDay(date){
  if(date>todayISO())return;
  const r=dayMap().get(date);$("#day-date").value=date;$("#day-title").textContent=parseISO(date).toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
  $(`input[name="studied"][value="${r?(r.studied?"yes":"no"):"yes"}"]`).checked=true;
  $("#day-language").value=r?.language||"";$("#day-minutes").value=r?.minutes??60;$("#day-notes").value=r?.notes||"";
  $("#delete-day").style.visibility=r?"visible":"hidden";$("#day-dialog").showModal();
}
$("#day-form").onsubmit=async e=>{e.preventDefault();const date=$("#day-date").value,studied=$('input[name="studied"]:checked').value==="yes";try{await api("/api/days",{method:"POST",body:JSON.stringify({date,studied,language:$("#day-language").value,minutes:Number($("#day-minutes").value),notes:$("#day-notes").value})});$("#day-dialog").close();await load();toast("Registro salvo automaticamente.");}catch(err){toast(err.message)}};
$("#delete-day").onclick=async()=>{const date=$("#day-date").value;try{await api(`/api/days/${date}`,{method:"DELETE"});$("#day-dialog").close();await load();toast("Registro removido.")}catch(e){toast(e.message)}};
$("#prev-month").onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()-1,1);renderMonth()};
$("#next-month").onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()+1,1);renderMonth()};
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$("#"+b.dataset.close).close());
function editProject(id){const p=state.projects.find(x=>x.id===id);if(!p)return;$("#project-title").textContent="Editar projeto";$("#project-id").value=p.id;$("#project-name").value=p.name;$("#project-description").value=p.description;$("#project-language").value=p.language;$("#project-status").value=p.status;$("#project-github").value=p.github;$("#project-code").value=p.code;$("#project-dialog").showModal()}
$("#new-project").onclick=()=>{$("#project-form").reset();$("#project-id").value="";$("#project-title").textContent="Adicionar projeto";$("#project-dialog").showModal()};
$("#project-form").onsubmit=async e=>{e.preventDefault();const id=$("#project-id").value,p={name:$("#project-name").value,description:$("#project-description").value,language:$("#project-language").value,status:$("#project-status").value,github:$("#project-github").value,code:$("#project-code").value};try{await api(id?`/api/projects/${id}`:"/api/projects",{method:id?"PUT":"POST",body:JSON.stringify(p)});$("#project-dialog").close();await load();toast("Projeto salvo.")}catch(e){toast(e.message)}};
async function evaluateProject(id){$("#evaluation-content").textContent="A Chara está analisando seu código...";$("#evaluation-dialog").showModal();try{const r=await api(`/api/projects/${id}/evaluate`,{method:"POST"});$("#evaluation-content").innerHTML=markdown(r.evaluation)}catch(e){$("#evaluation-content").textContent=e.message}}
function markdown(s){return esc(s).replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/\*\*(.*?)\*\*/g,"<b>$1</b>").replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\n/g,"<br>")}
function updateChara(){
  const sorted=state.days.slice().sort((a,b)=>b.date.localeCompare(a.date)),last=sorted[0],st=streaks(state.days),studiedToday=dayMap().get(todayISO());
  let line,context;
  if(studiedToday?.studied){line=["Hmph! Finalmente fez alguma coisa útil.","Até que você não é tão ruim assim.","Impressionante. Você realmente conseguiu!"][Math.min(st.current,2)];context=`${st.current} dia(s) de sequência. Continue assim. Não quero ver você desistindo.`}
  else if(last&&last.date<todayISO()&&!last.studied){line="Então ontem foi dia de descanso? Espero que tenha sido muito produtivo...";context="Um novo dia é uma nova chance de registrar progresso. Sem drama: abra o editor."}
  else if(st.current>0){line="Olha só, mantendo a sequência. Não estrague isso.";context=`${st.current} dias consecutivos. Estou de olho.`}
  else{line="Hmph. Ainda esperando você provar sua determinação.";context="Registre seus estudos para desbloquear comentários que acompanham sua evolução."}
  $("#welcome-line").textContent=line;$("#chara-message").textContent=line;$("#chara-context").textContent=context;$("#chat-time").textContent=new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
}
$("#chara-talk").onclick=()=>{const studied=dayMap().get(todayISO())?.studied;const lines=studied?["Não fique convencido. Um dia produtivo não faz um mestre.","Bom trabalho. Amanhã quero ver mais uma conquista.","Seu código está ficando melhor. Talvez."]:["Você sabe onde fica o botão de registrar estudo, não sabe?","Menos scroll, mais código. É uma ideia revolucionária.","Não precisa ser perfeito. Só precisa começar."];$("#chara-message").textContent=lines[Math.floor(Math.random()*lines.length)];$("#chara-context").textContent="Conselho da Chara · baseado no seu estado de hoje."};
load().catch(e=>toast(e.message));
