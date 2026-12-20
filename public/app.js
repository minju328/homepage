const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
let state = { items: [], settings: {}, admin: false, activeTags: new Set(), activeSites: new Set(), editing: null };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const dateText = value => value ? new Date(value).toLocaleDateString("ko-KR") : "";
const itemsOf = type => state.items.filter(x => x.type === type);
async function api(path, options={}) {
  const res = await fetch(path, { credentials:"same-origin", headers:{"content-type":"application/json", ...(options.headers||{})}, ...options });
  let data={}; try { data=await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || "요청을 처리하지 못했습니다.");
  return data;
}
async function load() {
  const data = await api("/api/data");
  state.items=data.items; state.settings=data.settings || {};
  $("#introText").textContent=state.settings.intro || "";
  $("#askLink").href=state.settings.askUrl || "#";
  renderAll();
}
function showRoute() {
  let hash=location.hash.slice(1) || "home";
  let view=hash==="admin"?"admin":hash==="characterDetail"?"characterDetail":hash;
  if (!["home","notice","characters","characterDetail","diary","admin"].includes(view)) view="home";
  $$(".view").forEach(el=>el.classList.toggle("active",el.id===view));
  if(view==="characterDetail") renderDetail();
  if(view==="admin") checkAdmin();
  window.scrollTo(0,0);
}
function renderAll(){renderPinned();renderNotices();renderCharacters();renderDiary();renderManage();}
function renderPinned(){
  const item=itemsOf("notice").find(x=>x.data.pinned);
  const el=$("#pinnedNotice");
  if(!item){el.innerHTML='<p class="empty">고정된 공지가 아직 없습니다.</p>';return;}
  el.innerHTML=`<div class="pinned-date"><span class="pin-label">📌 PINNED</span>${dateText(item.created_at)}</div><h3>${esc(item.data.title)}</h3><p>${esc(item.data.body)}</p>`;
}
function renderNotices(){
  const list=itemsOf("notice");
  $("#noticeList").innerHTML=list.length?list.map(x=>`<article class="post"><div class="post-meta">${x.data.pinned?'<span class="pin-label">📌 고정</span>':""}${dateText(x.created_at)}</div><h3>${esc(x.data.title)}</h3><p>${esc(x.data.body)}</p></article>`).join(""):'<p class="empty">등록된 공지가 없습니다.</p>';
}
function allTags(){return [...new Set(itemsOf("character").flatMap(x=>x.data.tags||[]))].sort((a,b)=>a.localeCompare(b,"ko"))}
function allSites(){return [...new Set(itemsOf("character").flatMap(x=>(x.data.sites||[]).map(s=>s.name)))].sort((a,b)=>a.localeCompare(b,"ko"))}
function renderChips(){
  const tags=allTags(), sites=allSites();
  $("#tagFilters").innerHTML=tags.length?`<button class="chip ${state.activeTags.size===0?"active":""}" data-clear-tags>전체</button>`+tags.map(t=>`<button class="chip ${state.activeTags.has(t)?"active":""}" data-tag="${esc(t)}">#${esc(t)}</button>`).join(""):'<span class="empty">등록된 태그가 없습니다.</span>';
  $("#siteFilters").innerHTML=sites.length?`<button class="chip ${state.activeSites.size===0?"active":""}" data-clear-sites>전체</button>`+sites.map(s=>`<button class="chip ${state.activeSites.has(s)?"active":""}" data-site="${esc(s)}">${esc(s)}</button>`).join(""):'<span class="empty">등록된 제작 사이트가 없습니다.</span>';
}
function renderCharacters(){
  renderChips();
  const query=$("#characterSearch").value.trim().toLocaleLowerCase();
  let chars=itemsOf("character").filter(x=>{
    const d=x.data, title=(d.title||"").toLocaleLowerCase();
    const tagOK=!state.activeTags.size || [...state.activeTags].every(t=>(d.tags||[]).includes(t));
    const siteOK=!state.activeSites.size || [...state.activeSites].some(s=>(d.sites||[]).some(z=>z.name===s));
    return title.includes(query)&&tagOK&&siteOK;
  });
  const sort=$("#sortSelect").value;
  chars.sort((a,b)=>sort==="oldest"?a.created_at.localeCompare(b.created_at):sort==="title"?(a.data.title||"").localeCompare(b.data.title||"","ko"):b.created_at.localeCompare(a.created_at));
  $("#resultCount").textContent=`${chars.length} CHARACTERS`;
  $("#noCharacters").hidden=chars.length!==0;
  $("#characterGrid").innerHTML=chars.map(x=>`<article class="character-card" data-open="${x.id}"><div class="cover"><img src="${esc(x.data.image)}" alt="${esc(x.data.title)}" loading="lazy" onerror="this.style.display='none'"><div class="cover-title">${esc(x.data.title)}</div></div><div class="card-tags">${(x.data.tags||[]).map(t=>`<span class="tag-text">#${esc(t)}</span>`).join("")}</div><div class="card-sites">${(x.data.sites||[]).map(s=>esc(s.name)).join(" · ")}</div></article>`).join("");
}
function renderDetail(){
  const id=location.hash.split("/")[1], item=itemsOf("character").find(x=>x.id===id);
  const el=$("#characterContent");
  if(!item){el.innerHTML='<p class="empty">캐릭터를 찾을 수 없습니다.</p>';return;}
  const d=item.data;
  const cast=(d.cast||[]).filter(Boolean).map(c=>typeof c==="string"?{name:c,image:"",tags:[]}:c);
  el.innerHTML=`<img class="detail-cover" src="${esc(d.image)}" alt="${esc(d.title)}"><h2 class="detail-title">${esc(d.title)}</h2><p class="detail-desc">${esc(d.description||"")}</p><div class="chips detail-tags">${(d.tags||[]).map(t=>`<span class="tag-text">#${esc(t)}</span>`).join("")}</div><section class="detail-section"><h3>↗ 제작 사이트 바로가기</h3><div class="site-links">${(d.sites||[]).map(s=>`<a class="site-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)} ↗</a>`).join("")||'<span class="empty">등록된 링크가 없습니다.</span>'}</div></section><section class="detail-section"><h3>✦ 등장인물</h3><div class="cast-card-grid">${cast.map(c=>`<article class="cast-card">${c.image?`<img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" onerror="this.style.display='none'">`:`<div class="cast-image-empty">NO IMAGE</div>`}<div class="cast-card-info"><h4>${esc(c.name||"이름 미정")}</h4><div class="cast-tags">${(c.tags||[]).map(t=>`<span class="tag-text">#${esc(t)}</span>`).join("")}</div></div></article>`).join("")||'<span class="sub">등록된 등장인물이 없습니다.</span>'}</div></section><section class="detail-section"><h3>✎ 작태코드 / 추가 정보</h3><div class="code-content">${esc(d.code||"등록된 내용이 없습니다.")}</div></section>`;
}
function renderDiary(){
  const list=itemsOf("diary");
  $("#diaryList").innerHTML=list.length?list.map(x=>`<article class="post"><div class="post-meta">${dateText(x.created_at)}</div><h3>${esc(x.data.title)}</h3><p>${esc(x.data.body)}</p></article>`).join(""):'<p class="empty">아직 작성된 사담이 없습니다.</p>';
}
function renderManage(){
  if(!state.admin)return;
  const types={notice:"공지",character:"캐릭터",diary:"사담"};
  $("#manageList").innerHTML=state.items.length?state.items.map(x=>`<div class="manage-item"><span>[${types[x.type]}] ${esc(x.data.title||"제목 없음")}${x.type==="notice"&&x.data.pinned?" 📌":""}</span><span class="manage-actions"><button data-edit="${x.id}">수정</button><button class="danger" data-delete="${x.id}">삭제</button></span></div>`).join(""):'<p class="empty">등록된 콘텐츠가 없습니다.</p>';
}
function addSiteRow(name="",url=""){
  const row=document.createElement("div");row.className="site-row";
  const n=document.createElement("input");n.placeholder="사이트 이름 (예: CRACK)";n.value=name;n.dataset.siteName="";
  const u=document.createElement("input");u.placeholder="사이트 URL (https://...)";u.type="url";u.value=url;u.dataset.siteUrl="";
  const b=document.createElement("button");b.type="button";b.textContent="삭제";b.onclick=()=>row.remove();
  row.append(n,u,b);$("#siteEditor").append(row);
}
function addCastRow(c={}){
  const row=document.createElement("div");row.className="cast-edit-row";
  const name=document.createElement("input");name.placeholder="등장인물 이름";name.value=c.name||"";name.dataset.castName="";
  const image=document.createElement("input");image.type="url";image.placeholder="인물 이미지 URL (https://...)";image.value=c.image||"";image.dataset.castImage="";
  const tags=document.createElement("input");tags.placeholder="인물 태그 (예: 남주, 흑발, 기사)";tags.value=(c.tags||[]).join(", ");tags.dataset.castTags="";
  const preview=document.createElement("img");preview.className="cast-edit-preview";preview.alt="이미지 미리보기";preview.hidden=!c.image;if(c.image)preview.src=c.image;
  image.addEventListener("input",()=>{preview.hidden=!image.value.trim();preview.src=image.value.trim();});
  const remove=document.createElement("button");remove.type="button";remove.textContent="삭제";remove.className="remove-row";remove.onclick=()=>row.remove();
  row.append(name,image,tags,preview,remove);$("#castEditor").append(row);
}
function resetForms(){
  ["noticeForm","characterForm","diaryForm"].forEach(id=>$("#"+id).reset());
  $("#siteEditor").innerHTML="";addSiteRow();
  $("#castEditor").innerHTML="";addCastRow();
  state.editing=null;
}
function formData(form){return Object.fromEntries(new FormData(form).entries())}
function splitList(value){return value.split(/[,\n]/).map(x=>x.trim().replace(/^#/,"")).filter(Boolean)}
async function saveItem(type,data,id=null){
  if(type==="notice" && data.pinned){
    for(const old of itemsOf("notice").filter(x=>x.data.pinned && x.id!==id)){
      await api("/api/items/"+old.id,{method:"PATCH",body:JSON.stringify({data:{...old.data,pinned:false}})});
    }
  }
  if(id) await api("/api/items/"+id,{method:"PATCH",body:JSON.stringify({data})});
  else await api("/api/items",{method:"POST",body:JSON.stringify({type,data})});
  await load();resetForms();$("#adminMessage").textContent="저장했습니다.";
}
async function checkAdmin(){
  try{
    await api("/api/admin-check");
    state.admin=true;
    $("#loginBox").hidden=true;
    $("#adminPanel").hidden=false;
    renderManage();
  }catch{
    state.admin=false;
    $("#loginBox").hidden=false;
    $("#adminPanel").hidden=true;
  }
}
async function login(password){
  await api("/api/login",{method:"POST",body:JSON.stringify({password})});
  state.admin=true;$("#loginBox").hidden=true;$("#adminPanel").hidden=false;
  renderManage();$("#adminMessage").textContent="관리자 모드로 로그인했습니다.";
}
function activateTab(id){
  $$(".editor-form,#managePanel").forEach(el=>el.hidden=el.id!==id);
  $$(".admin-tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));
  if(id==="settingsForm"){
    $("#settingsForm").elements.intro.value=state.settings.intro||"";
    $("#settingsForm").elements.askUrl.value=state.settings.askUrl||"";
  }
}
function editItem(item){
  state.editing=item.id;
  const type=item.type,d=item.data;
  if(type==="notice"){
    activateTab("noticeForm");const f=$("#noticeForm");f.title.value=d.title||"";f.body.value=d.body||"";f.pinned.checked=!!d.pinned;
  }else if(type==="diary"){
    activateTab("diaryForm");const f=$("#diaryForm");f.title.value=d.title||"";f.body.value=d.body||"";
  }else{
    activateTab("characterForm");const f=$("#characterForm");
    f.title.value=d.title||"";f.image.value=d.image||"";f.description.value=d.description||"";
    f.tags.value=(d.tags||[]).join(", ");f.code.value=d.code||"";
    $("#siteEditor").innerHTML="";(d.sites||[]).forEach(s=>addSiteRow(s.name,s.url));if(!(d.sites||[]).length)addSiteRow();
    $("#castEditor").innerHTML="";(d.cast||[]).forEach(c=>addCastRow(typeof c==="string"?{name:c}:c));if(!(d.cast||[]).length)addCastRow();
  }
  $("#adminMessage").textContent="수정할 내용을 입력한 뒤 저장 버튼을 눌러주세요.";
  window.scrollTo(0,$("#adminPanel").offsetTop);
}
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();$("#loginError").textContent="";try{await login($("#password").value);}catch(err){$("#loginError").textContent=err.message;}});
$("#logoutBtn").addEventListener("click",async()=>{await api("/api/logout",{method:"POST"});state.admin=false;$("#adminPanel").hidden=true;$("#loginBox").hidden=false;$("#password").value="";});
$("#addSite").addEventListener("click",()=>addSiteRow());
$("#addCast").addEventListener("click",()=>addCastRow());
$$(".admin-tabs button").forEach(b=>b.addEventListener("click",()=>activateTab(b.dataset.tab)));
$("#noticeForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;try{await saveItem("notice",{title:f.title.value.trim(),body:f.body.value,pinned:f.pinned.checked},state.editing);}catch(err){$("#adminMessage").textContent=err.message;}});
$("#diaryForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;try{await saveItem("diary",{title:f.title.value.trim(),body:f.body.value},state.editing);}catch(err){$("#adminMessage").textContent=err.message;}});
$("#characterForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const sites=$$(".site-row",$("#siteEditor")).map(r=>({name:$("[data-site-name]",r).value.trim(),url:$("[data-site-url]",r).value.trim()})).filter(s=>s.name&&s.url);const cast=$$(".cast-edit-row",$("#castEditor")).map(r=>({name:$(`[data-cast-name]`,r).value.trim(),image:$(`[data-cast-image]`,r).value.trim(),tags:splitList($(`[data-cast-tags]`,r).value)})).filter(c=>c.name||c.image||c.tags.length);const data={title:f.title.value.trim(),image:f.image.value.trim(),description:f.description.value,tags:splitList(f.tags.value),sites,cast,code:f.code.value};try{await saveItem("character",data,state.editing);}catch(err){$("#adminMessage").textContent=err.message;}});
$("#settingsForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;try{await api("/api/settings",{method:"PUT",body:JSON.stringify({intro:f.intro.value,askUrl:f.askUrl.value})});await load();$("#adminMessage").textContent="홈 설정을 저장했습니다.";}catch(err){$("#adminMessage").textContent=err.message;}});
$("#characterSearch").addEventListener("input",renderCharacters);
$("#sortSelect").addEventListener("change",renderCharacters);
$("#tagFilters").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-clear-tags"))state.activeTags.clear();else{const t=b.dataset.tag;state.activeTags.has(t)?state.activeTags.delete(t):state.activeTags.add(t);}renderCharacters();});
$("#siteFilters").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-clear-sites"))state.activeSites.clear();else{const s=b.dataset.site;state.activeSites.has(s)?state.activeSites.delete(s):state.activeSites.add(s);}renderCharacters();});
$("#characterGrid").addEventListener("click",e=>{const card=e.target.closest("[data-open]");if(card)location.hash="characterDetail/"+card.dataset.open;});
$("#manageList").addEventListener("click",async e=>{
 const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]");
 if(edit){const item=state.items.find(x=>x.id===edit.dataset.edit);if(item)editItem(item);}
 if(del&&confirm("이 항목을 삭제할까요?")){try{await api("/api/items/"+del.dataset.delete,{method:"DELETE"});await load();$("#adminMessage").textContent="삭제했습니다.";}catch(err){$("#adminMessage").textContent=err.message;}}
});
$("#adminShortcut").addEventListener("click",()=>{});
window.addEventListener("hashchange",showRoute);
addSiteRow();
addCastRow();
load().then(showRoute).catch(err=>console.error(err));
