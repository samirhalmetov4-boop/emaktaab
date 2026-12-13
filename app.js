const API_CONFIG = window.SCHOOL_CONFIG || {};
const SESSION_KEY = "school-director-session-v1";
const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const STATUS_LABELS = {present:"Присутствует", absent:"Отсутствует", late:"Опоздал", excused:"Уважительная причина"};
const TABLES = {classes:"school_classes", students:"school_students", teachers:"school_teachers", subjects:"school_subjects", grades:"school_grades", attendance:"school_attendance"};
const $ = id => document.getElementById(id);
let session = loadSession();
let data = {classes:[], students:[], teachers:[], subjects:[], grades:[], attendance:[], schedules:[], discipline:[]};
let activeEntity = null;
let toastTimer = null;

function loadSession(){try{return JSON.parse(localStorage.getItem(SESSION_KEY))}catch{return null}}
function saveSession(value){session=value;localStorage.setItem(SESSION_KEY,JSON.stringify(value))}
function clearSession(){session=null;localStorage.removeItem(SESSION_KEY)}
function baseUrl(){return String(API_CONFIG.supabaseUrl||"").trim().replace(/\/+$/,"")}
function hasConfig(){return baseUrl().startsWith("https://")&&API_CONFIG.supabaseKey&&!String(API_CONFIG.supabaseKey).includes("ВСТАВЬТЕ")}
function escapeHtml(value=""){return String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
function showToast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
function localDate(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function setStatus(message,ok=true){const el=$("connectionStatus");el.textContent=message;el.style.background=ok?"":"#ffebef";el.style.color=ok?"":"#b12d48"}
function authHeaders(){return {apikey:API_CONFIG.supabaseKey,"Content-Type":"application/json"}}

async function passwordLogin(email,password){
  if(!hasConfig())throw Error("Сначала вставьте Project URL и Publishable key в файл config.js.");
  const response=await fetch(baseUrl()+"/auth/v1/token?grant_type=password",{method:"POST",headers:authHeaders(),body:JSON.stringify({email,password})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(result.msg||result.message||result.error_description||"Не удалось войти. Проверьте почту и пароль.");
  const saved={access_token:result.access_token,refresh_token:result.refresh_token,expires_at:Date.now()+(Number(result.expires_in||3600)-60)*1000,email:result.user?.email||email};
  saveSession(saved);
}

async function refreshSession(){
  if(!session?.refresh_token)throw Error("Сеанс закончился. Войдите ещё раз.");
  const response=await fetch(baseUrl()+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:authHeaders(),body:JSON.stringify({refresh_token:session.refresh_token})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok){clearSession();throw Error("Сеанс закончился. Войдите снова.")}
  saveSession({access_token:result.access_token,refresh_token:result.refresh_token,expires_at:Date.now()+(Number(result.expires_in||3600)-60)*1000,email:result.user?.email||session.email});
}

async function accessToken(){
  if(!session)throw Error("Войдите в аккаунт.");
  if(Date.now()>Number(session.expires_at||0))await refreshSession();
  return session.access_token;
}

async function api(path,options={},retried=false){
  if(!hasConfig())throw Error("Не заполнен файл config.js.");
  const token=await accessToken();
  const headers={apikey:API_CONFIG.supabaseKey,Authorization:"Bearer "+token};
  if(options.body!==undefined)headers["Content-Type"]="application/json";
  if(options.prefer)headers.Prefer=options.prefer;
  const response=await fetch(baseUrl()+"/rest/v1/"+path,{method:options.method||"GET",headers,body:options.body===undefined?undefined:JSON.stringify(options.body)});
  if(response.status===401&&!retried){await refreshSession();return api(path,options,true)}
  const text=await response.text();
  let result=null;try{result=text?JSON.parse(text):null}catch{result=text}
  if(!response.ok)throw Error(result?.message||result?.hint||result?.details||`Ошибка базы данных (${response.status})`);
  return result;
}

async function loadAll(){
  setStatus("Загружаю…");
  const [classes,students,teachers,subjects,grades,attendance,schedules,discipline]=await Promise.all([
    api("school_classes?select=id,name,homeroom_teacher_id&order=name.asc"),
    api("school_students?select=id,class_id,full_name&order=full_name.asc"),
    api("school_teachers?select=id,full_name,main_subject,subject_id,strictness,fatigue,integrity&order=full_name.asc"),
    api("school_subjects?select=id,name,color&order=name.asc"),
    api("school_grades?select=id,class_id,student_id,subject_id,teacher_id,grade_date,value,note,grade_source,audit_status,audit_note&order=grade_date.desc&limit=2000"),
    api("school_attendance?select=id,class_id,student_id,attendance_date,status,note&order=attendance_date.desc&limit=2000"),
    api("school_schedule?select=id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time,room,teacher_name&order=day_of_week.asc,start_time.asc"),
    api("school_discipline?select=id,person_type,person_id,class_id,reason,amount,record_date,note&order=record_date.desc,created_at.desc&limit=300")
  ]);
  classes.sort((a,b)=>(parseInt(a.name,10)||0)-(parseInt(b.name,10)||0)||a.name.localeCompare(b.name,"ru"));
  data={classes,students,teachers,subjects,grades,attendance,schedules,discipline};
  if(window.schoolGame?.afterBaseLoad)await window.schoolGame.afterBaseLoad();
  renderAll();
  setStatus("Школа сохранена в облаке");
}

function showApp(){$("loginView").classList.add("hidden");$("appView").classList.remove("hidden");$("footerUser").textContent=session?.email||"";}
function showLogin(){ $("appView").classList.add("hidden"); $("loginView").classList.remove("hidden"); }
function renderAll(){renderHome();renderClasses();renderStudents();renderTeachers();renderSubjects();populateJournalFilters();renderJournal();renderSchedule();if(window.schoolGame?.render)window.schoolGame.render()}
function avg(values){return values.length?values.reduce((a,b)=>a+Number(b),0)/values.length:null}

function renderHome(){
  $("classCount").textContent=data.classes.length;
  $("studentCount").textContent=data.students.length;
  $("teacherCount").textContent=data.teachers.length;
  const overall=avg(data.grades.map(g=>g.value));
  $("schoolAverage").textContent=overall===null?"—":overall.toFixed(2);
  const ranking=data.students.map(student=>{
    const marks=data.grades.filter(g=>g.student_id===student.id).map(g=>g.value);
    const className=data.classes.find(c=>c.id===student.class_id)?.name||"Класс не найден";
    return {student,score:avg(marks),className,count:marks.length};
  }).filter(row=>row.score!==null).sort((a,b)=>b.score-a.score).slice(0,5);
  $("ratingList").innerHTML=ranking.length?ranking.map((row,index)=>`<div class="rating-row"><span class="rank-badge">${index+1}</span><div><div class="rating-name">${escapeHtml(row.student.full_name)}</div><div class="rating-class">${escapeHtml(row.className)} · ${row.count} оценок</div></div><span class="rating-score">${row.score.toFixed(2)}</span></div>`).join(""):'<p class="empty-hint">Поставьте первые оценки — и рейтинг появится здесь.</p>';
  $("dataNotice").textContent=data.students.length?`В школе ${data.students.length} учеников. Изменения сразу сохраняются в вашей базе Supabase.`:"Сначала создайте класс, предмет и учеников. Затем откройте журнал и поставьте первую оценку.";
}

function entityButtons(kind,row){return `<div class="entity-actions"><button class="button ghost" data-edit="${kind}" data-id="${row.id}" aria-label="Изменить">✏️</button><button class="button danger" data-delete="${kind}" data-id="${row.id}" aria-label="Удалить">×</button></div>`}
function renderClasses(){
  $("classesList").innerHTML=data.classes.length?data.classes.map(row=>{const lead=data.teachers.find(t=>t.id===row.homeroom_teacher_id);return `<article class="entity-card"><div><div class="entity-title">${escapeHtml(row.name)}</div><div class="entity-subtitle">${data.students.filter(s=>s.class_id===row.id).length} учеников · классный руководитель: ${escapeHtml(lead?.full_name||"не назначен")}</div></div><button class="button ghost small" data-class-journal="${row.id}">Журнал класса</button>${entityButtons("class",row)}</article>`}).join(""):'<div class="empty-card">Пока нет классов. Нажмите «＋ Класс».</div>';
}
function renderStudents(){
  const filter=$("studentClassFilter").value||"all";
  $("studentClassFilter").innerHTML='<option value="all">Все классы</option>'+data.classes.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  if(!data.classes.some(c=>c.id===filter)&&filter!=="all")$("studentClassFilter").value="all";else $("studentClassFilter").value=filter;
  const wanted=$("studentClassFilter").value||"all";
  const list=data.students.filter(s=>wanted==="all"||s.class_id===wanted);
  $("studentsList").innerHTML=list.length?list.map(row=>{const className=data.classes.find(c=>c.id===row.class_id)?.name||"";const marks=data.grades.filter(g=>g.student_id===row.id).map(g=>g.value);const score=avg(marks);return `<article class="entity-card"><div><div class="entity-title">${escapeHtml(row.full_name)}</div><div class="entity-subtitle">${escapeHtml(className)} · средний балл ${score===null?"—":score.toFixed(2)}</div></div>${entityButtons("student",row)}</article>`}).join(""):'<div class="empty-card">Здесь пока пусто. Добавьте ученика в выбранный класс.</div>';
}
function renderTeachers(){$("teachersList").innerHTML=data.teachers.length?data.teachers.map(row=>`<article class="entity-card"><div><div class="entity-title">${escapeHtml(row.full_name)}</div><div class="entity-subtitle">${escapeHtml(row.main_subject||"Предмет не указан")}</div></div>${entityButtons("teacher",row)}</article>`).join(""):'<div class="empty-card">Пока нет учителей. Нажмите «＋ Учитель».</div>'}
function renderSubjects(){$("subjectsList").innerHTML=data.subjects.length?data.subjects.map(row=>`<article class="entity-card"><div><div class="entity-title"><span style="color:${escapeHtml(row.color||"#6d4aff")}">●</span> ${escapeHtml(row.name)}</div><div class="entity-subtitle">${data.grades.filter(g=>g.subject_id===row.id).length} оценок в журнале</div></div>${entityButtons("subject",row)}</article>`).join(""):'<div class="empty-card">Пока нет предметов. Нажмите «＋ Предмет».</div>'}

function renderSchedule(){
  const filter=$("scheduleClassFilter").value||"all";
  $("scheduleClassFilter").innerHTML='<option value="all">Все классы</option>'+data.classes.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  $("scheduleClassFilter").value=data.classes.some(c=>c.id===filter)?filter:"all";
  const selected=$("scheduleClassFilter").value;
  if(!data.classes.length||!data.subjects.length){$("scheduleGrid").innerHTML='<div class="empty-card">Сначала создайте класс и хотя бы один предмет.</div>';return}
  $("scheduleGrid").innerHTML=DAYS.map((day,index)=>{
    const entries=data.schedules.filter(row=>row.day_of_week===index+1&&(selected==="all"||row.class_id===selected)).sort((a,b)=>a.start_time.localeCompare(b.start_time));
    return `<article class="day-card"><h3>${day}</h3>${entries.length?entries.map(row=>{const cls=data.classes.find(c=>c.id===row.class_id)?.name||"";const sub=data.subjects.find(s=>s.id===row.subject_id)?.name||"";return `<div class="schedule-row"><div class="schedule-time">${row.start_time.slice(0,5)}–${row.end_time.slice(0,5)}</div><div class="schedule-info"><strong>${escapeHtml(sub)}</strong><small>${escapeHtml(cls)}${row.room?" · каб. "+escapeHtml(row.room):""}${row.teacher_name?" · "+escapeHtml(row.teacher_name):""}</small></div>${entityButtons("schedule",row)}<button class="button ghost small" data-replace-schedule="${row.id}">Замена</button><button class="button danger small" data-cancel-schedule="${row.id}">Отмена</button></div>`}).join(""):'<p class="empty-hint">Уроков пока нет</p>'}</article>`;
  }).join("");
}

function subjectTeacher(subjectId){return data.teachers.find(t=>t.subject_id===subjectId)||null}
function quickLessonRow(values={}){
  const classes=data.classes,subjects=data.subjects;
  const classOptions=classes.map(c=>`<option value="${c.id}" ${values.class_id===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("");
  const subjectOptions=subjects.map(s=>`<option value="${s.id}" ${values.subject_id===s.id?"selected":""}>${escapeHtml(s.name)}</option>`).join("");
  const assigned=subjectTeacher(values.subject_id);
  const dayOptions=DAYS.map((d,i)=>`<option value="${i+1}" ${Number(values.day_of_week||1)===i+1?"selected":""}>${d}</option>`).join("");
  return `<div class="quick-lesson-row"><div class="quick-row-title"><b>Урок <span class="quick-row-number"></span></b><button class="button danger small" type="button" data-remove-quick-row aria-label="Убрать урок">Убрать</button></div><div class="quick-row-grid"><label>Класс<select data-quick="class_id" required>${classOptions}</select></label><label>День<select data-quick="day_of_week" required>${dayOptions}</select></label><label>Предмет<select data-quick="subject_id" required>${subjectOptions}</select></label><p class="auto-teacher" data-auto-teacher>${assigned?`👩‍🏫 ${escapeHtml(assigned.full_name)}`:"⚠️ Сначала привяжите учителя к этому предмету в разделе «Учителя»."}</p><label>Начало<input data-quick="start_time" type="time" value="${values.start_time||"08:00"}" required></label><label>Конец<input data-quick="end_time" type="time" value="${values.end_time||"08:45"}" required></label><label>Кабинет<input data-quick="room" value="${escapeHtml(values.room||"")}" placeholder="Например, 12" maxlength="40"></label></div></div>`;
}
function renumberQuickRows(){document.querySelectorAll(".quick-lesson-row").forEach((row,i)=>row.querySelector(".quick-row-number").textContent=i+1)}
function openQuickLessons(){
  if(!data.classes.length||!data.subjects.length){showToast("Сначала должны быть созданы классы и предметы.");return}
  $("quickLessonRows").innerHTML=quickLessonRow({class_id:data.classes[0].id,subject_id:data.subjects[0].id,day_of_week:1});
  $("quickLessonError").textContent="";renumberQuickRows();$("quickLessonsDialog").showModal();
}
async function saveQuickLessons(event){
  event.preventDefault();const rows=[...document.querySelectorAll(".quick-lesson-row")],lessons=[];
  for(const row of rows){const value=id=>row.querySelector(`[data-quick="${id}"]`).value;const start=value("start_time"),end=value("end_time");
    if(start>=end){$("quickLessonError").textContent="В каждом уроке время конца должно быть позже времени начала.";return}
    const subjectId=value("subject_id"),teacher=subjectTeacher(subjectId);if(!teacher){$("quickLessonError").textContent="Для этого предмета ещё не назначен учитель. Назначьте его в разделе «Учителя».";return}lessons.push({class_id:value("class_id"),day_of_week:Number(value("day_of_week")),subject_id:subjectId,teacher_id:teacher.id,teacher_name:teacher.full_name,start_time:start,end_time:end,room:value("room").trim()});
  }
  if(!lessons.length)return;const button=$("saveQuickLessons");button.disabled=true;$("quickLessonError").textContent="Сохраняю уроки…";
  try{await api("school_schedule",{method:"POST",body:lessons,prefer:"return=minimal"});$("quickLessonsDialog").close();await loadAll();showView("schedule");showToast(`Добавлено уроков: ${lessons.length}.`)}catch(error){$("quickLessonError").textContent=error.message}finally{button.disabled=false}
}

function populateJournalFilters(){
  const oldClass=$("journalClass").value,oldSubject=$("journalSubject").value;
  $("journalClass").innerHTML='<option value="">Выберите класс</option>'+data.classes.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  $("journalSubject").innerHTML='<option value="">Выберите предмет</option>'+data.subjects.map(s=>`<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
  if(data.classes.some(c=>c.id===oldClass))$("journalClass").value=oldClass;
  if(data.subjects.some(s=>s.id===oldSubject))$("journalSubject").value=oldSubject;
  if(!$("journalDate").value)$("journalDate").value=localDate();
}

function renderJournal(){
  const classId=$("journalClass").value,subjectId=$("journalSubject").value,date=$("journalDate").value;
  const pupils=data.students.filter(s=>s.class_id===classId);
  if(!classId||!subjectId||!date||!pupils.length){$("journalTable").classList.add("hidden");$("journalHint").classList.remove("hidden");$("journalHint").textContent=!data.classes.length?"Сначала создайте класс, учеников и предметы.":!classId?"Выберите класс.":!subjectId?"Выберите предмет.":"В этом классе пока нет учеников.";return}
  $("journalHint").classList.add("hidden");$("journalTable").classList.remove("hidden");
  const grades=new Map(data.grades.filter(g=>g.class_id===classId&&g.subject_id===subjectId&&g.grade_date===date).map(g=>[g.student_id,g]));
  const attendance=new Map(data.attendance.filter(a=>a.class_id===classId&&a.attendance_date===date).map(a=>[a.student_id,a]));
  const gradeOptions=value=>'<option value="">—</option>'+[1,2,3,4,5].map(n=>`<option value="${n}" ${Number(value)===n?"selected":""}>${n}</option>`).join("");
  const statusOptions=value=>Object.entries(STATUS_LABELS).map(([key,label])=>`<option value="${key}" ${value===key?"selected":""}>${label}</option>`).join("");
  $("journalRows").innerHTML=pupils.map(student=>{const grade=grades.get(student.id);const mark=attendance.get(student.id);return `<tr data-student="${student.id}" data-class="${classId}" data-subject="${subjectId}" data-date="${date}" data-grade-record="${grade?.id||""}" data-attendance-record="${mark?.id||""}" data-attendance-status="${mark?.status||""}"><td>${escapeHtml(student.full_name)}</td><td><select class="grade-select" aria-label="Оценка ученика ${escapeHtml(student.full_name)}">${gradeOptions(grade?.value)}</select></td><td><select class="attendance-select" aria-label="Посещаемость ученика ${escapeHtml(student.full_name)}">${statusOptions(mark?.status||"present")}</select></td></tr>`}).join("");
  $("journalMessage").textContent=`${pupils.length} учеников · оценка необязательна`;
}

const ENTITY_INFO={
  class:{table:TABLES.classes,title:"класс",fields:[{id:"entityName",label:"Название класса",placeholder:"Например, 7-А",required:true},{id:"entityHomeroom",label:"Классный руководитель",type:"teacher"}]},
  student:{table:TABLES.students,title:"ученика",fields:[{id:"entityName",label:"Имя ученика",placeholder:"Например, Алина Юсупова",required:true},{id:"entityClass",label:"Класс",type:"class",required:true}]},
  teacher:{table:TABLES.teachers,title:"учителя",fields:[{id:"entityName",label:"Имя учителя",placeholder:"Например, Ольга Петрова",required:true},{id:"entitySubject",label:"Предмет",type:"subject"},{id:"entityIntegrity",label:"Честность персонажа (1–5)",type:"number",min:"1",max:"5",required:true}]},
  subject:{table:TABLES.subjects,title:"предмет",fields:[{id:"entityName",label:"Название предмета",placeholder:"Например, математика",required:true},{id:"entityColor",label:"Цвет карточки",type:"color"}]},
  schedule:{table:"school_schedule",title:"урок",fields:[{id:"entityClass",label:"Класс",type:"class",required:true},{id:"entitySubject",label:"Предмет",type:"subject",required:true},{id:"entityDay",label:"День недели",type:"day",required:true},{id:"entityStart",label:"Начало",type:"time",required:true},{id:"entityEnd",label:"Конец",type:"time",required:true},{id:"entityRoom",label:"Кабинет",placeholder:"Например, 12"}]}
};

function openEntity(kind,id=null){
  const info=ENTITY_INFO[kind];if(!info)return;
  if(kind==="student"&&!data.classes.length){showToast("Сначала создайте класс.");return}
  if(kind==="schedule"&&(!data.classes.length||!data.subjects.length)){showToast("Сначала создайте класс и предмет.");return}
  const row=id?data[kind+"s"].find(item=>item.id===id):null;
  activeEntity={kind,id,row};
  $("entityEyebrow").textContent=id?"ИЗМЕНИТЬ ЗАПИСЬ":"ДОБАВИТЬ В ШКОЛУ";
  $("entityTitle").textContent=(id?"Изменить ":"Добавить ")+info.title;
  $("entityError").textContent="";
  $("deleteEntity").classList.toggle("hidden",!id);
  $("entityFields").innerHTML=info.fields.map(field=>{
    let value="";
    if(row){if(field.id==="entityName")value=kind==="student"?row.full_name:row.name||row.full_name||"";if(field.id==="entityClass")value=row.class_id;if(field.id==="entitySubject")value=kind==="schedule"?row.subject_id:kind==="teacher"?row.subject_id:row.main_subject;if(field.id==="entityIntegrity")value=row.integrity||4;if(field.id==="entityColor")value=row.color||"#6d4aff";if(field.id==="entityDay")value=String(row.day_of_week);if(field.id==="entityStart")value=String(row.start_time||"").slice(0,5);if(field.id==="entityEnd")value=String(row.end_time||"").slice(0,5);if(field.id==="entityRoom")value=row.room;if(field.id==="entityHomeroom")value=row.homeroom_teacher_id||""}
    const required=field.required?"required":"";
    if(field.type==="class")return `<label>${field.label}<select id="${field.id}" ${required}>${data.classes.map(c=>`<option value="${c.id}" ${value===c.id?"selected":""}>${escapeHtml(c.name)}</option>`).join("")}</select></label>`;
    if(field.type==="subject")return `<label>${field.label}<select id="${field.id}" ${required}>${data.subjects.map(s=>`<option value="${s.id}" ${value===s.id?"selected":""}>${escapeHtml(s.name)}</option>`).join("")}</select></label>`;
    if(field.type==="teacher")return `<label>${field.label}<select id="${field.id}"><option value="">Не назначен</option>${data.teachers.map(t=>`<option value="${t.id}" ${value===t.id?"selected":""}>${escapeHtml(t.full_name)}</option>`).join("")}</select></label>`;
    if(field.type==="day")return `<label>${field.label}<select id="${field.id}" ${required}>${DAYS.map((day,index)=>`<option value="${index+1}" ${Number(value)===index+1?"selected":""}>${day}</option>`).join("")}</select></label>`;
    const type=field.type||"text";
    return `<label>${field.label}<input id="${field.id}" type="${type}" value="${escapeHtml(value)}" placeholder="${field.placeholder||""}" ${field.min?`min="${field.min}"`:""} ${field.max?`max="${field.max}"`:""} ${required} maxlength="100"></label>`;
  }).join("");
  $("entityDialog").showModal();
}

async function saveEntity(event){
  event.preventDefault();if(!activeEntity)return;
  const {kind,id}=activeEntity,info=ENTITY_INFO[kind];
  const payload={};
  if(kind==="class"){payload.name=$("entityName").value.trim();payload.homeroom_teacher_id=$("entityHomeroom").value||null}
  if(kind==="student"){payload.full_name=$("entityName").value.trim();payload.class_id=$("entityClass").value}
  if(kind==="teacher"){payload.full_name=$("entityName").value.trim();payload.subject_id=$("entitySubject").value||null;payload.main_subject=data.subjects.find(s=>s.id===payload.subject_id)?.name||"";payload.integrity=Number($("entityIntegrity").value)}
  if(kind==="subject"){payload.name=$("entityName").value.trim();payload.color=$("entityColor").value||"#6d4aff"}
  if(kind==="schedule"){payload.class_id=$("entityClass").value;payload.subject_id=$("entitySubject").value;payload.day_of_week=Number($("entityDay").value);payload.start_time=$("entityStart").value;payload.end_time=$("entityEnd").value;payload.room=$("entityRoom").value.trim();const teacher=subjectTeacher(payload.subject_id);if(!teacher){$("entityError").textContent="Сначала назначьте этому предмету учителя в разделе «Учителя».";return}payload.teacher_id=teacher.id;payload.teacher_name=teacher.full_name}
  try{
    if(id)await api(`${info.table}?id=eq.${encodeURIComponent(id)}`,{method:"PATCH",body:payload,prefer:"return=minimal"});
    else await api(info.table,{method:"POST",body:payload,prefer:"return=minimal"});
    $("entityDialog").close();activeEntity=null;await loadAll();showToast("Изменения сохранены.");
  }catch(error){$("entityError").textContent=error.message}
}

async function deleteEntity(){
  if(!activeEntity?.id)return;
  const {kind,id}=activeEntity,info=ENTITY_INFO[kind];
  const prompt=kind==="class"?"Удалить класс вместе со списком его учеников, оценками и посещаемостью?":"Удалить эту запись? Связанные оценки могут быть удалены.";
  if(!confirm(prompt))return;
  try{await api(`${info.table}?id=eq.${encodeURIComponent(id)}`,{method:"DELETE"});$("entityDialog").close();activeEntity=null;await loadAll();showToast("Запись удалена.")}catch(error){$("entityError").textContent=error.message}
}

async function saveJournal(){
  const rows=[...$("journalRows").querySelectorAll("tr")];if(!rows.length)return;
  $("saveJournal").disabled=true;$("journalMessage").textContent="Сохраняю…";
  try{
    const gradeRows=[],attendanceRows=[],deleteIds=[],absenceFines=[];
    for(const row of rows){
      const studentId=row.dataset.student,classId=row.dataset.class,subjectId=row.dataset.subject,date=row.dataset.date;
      const gradeValue=row.querySelector(".grade-select").value;
      const attendanceStatus=row.querySelector(".attendance-select").value;
      if(attendanceStatus==="absent"&&row.dataset.attendanceStatus!=="absent"&&!(data.discipline||[]).some(x=>x.person_type==="student"&&x.person_id===studentId&&x.reason==="absence"&&x.record_date===date))absenceFines.push({person_type:"student",person_id:studentId,class_id:classId,reason:"absence",amount:10,record_date:date,note:"Автоштраф за отсутствие без уважительной причины"});
      const gradeId=row.dataset.gradeRecord;
      if(gradeValue){const dayOfWeek=(new Date(`${date}T12:00:00`).getDay()+6)%7+1;const scheduled=data.schedules.find(s=>s.class_id===classId&&s.subject_id===subjectId&&s.day_of_week===dayOfWeek);gradeRows.push({class_id:classId,student_id:studentId,subject_id:subjectId,grade_date:date,value:Number(gradeValue),teacher_id:scheduled?.teacher_id||null,grade_source:"manual",audit_status:"none",audit_note:""})}
      else if(gradeId){deleteIds.push(gradeId)}
      attendanceRows.push({class_id:classId,student_id:studentId,attendance_date:date,status:attendanceStatus});
    }
    const tasks=[api(`${TABLES.attendance}?on_conflict=student_id,attendance_date`,{method:"POST",body:attendanceRows,prefer:"resolution=merge-duplicates,return=minimal"})];
    if(gradeRows.length)tasks.push(api(`${TABLES.grades}?on_conflict=student_id,subject_id,grade_date`,{method:"POST",body:gradeRows,prefer:"resolution=merge-duplicates,return=minimal"}));
    if(deleteIds.length)tasks.push(api(`${TABLES.grades}?id=in.(${deleteIds.map(encodeURIComponent).join(",")})`,{method:"DELETE"}));
    await Promise.all(tasks);if(absenceFines.length&&window.schoolGame?.issueFines)await window.schoolGame.issueFines(absenceFines);await loadAll();renderJournal();showToast(absenceFines.length?`Журнал сохранён. Начислено штрафов за пропуск: ${absenceFines.length}.`:"Журнал сохранён.");
  }catch(error){$("journalMessage").textContent=error.message;setStatus("Ошибка сохранения",false)}finally{$("saveJournal").disabled=false}
}

function showView(name){
  document.querySelectorAll(".view").forEach(view=>view.classList.toggle("active-view",view.id===`view-${name}`));
  document.querySelectorAll(".nav-button").forEach(button=>button.classList.toggle("active",button.dataset.view===name));
  if(name==="journal")renderJournal();
  if(window.schoolGame?.viewChanged)window.schoolGame.viewChanged(name);
}

$("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();$("loginError").textContent="Вхожу…";
  try{await passwordLogin($("emailInput").value.trim(),$("passwordInput").value);showApp();await loadAll();$("loginError").textContent=""}
  catch(error){clearSession();$("loginError").textContent=error.message}
});
$("logoutButton").onclick=()=>{clearSession();showLogin();$("passwordInput").value=""};
$("entityForm").addEventListener("submit",saveEntity);
$("addLessonsButton").onclick=openQuickLessons;
$("quickLessonsForm").addEventListener("submit",saveQuickLessons);
$("closeQuickLessons").onclick=$("cancelQuickLessons").onclick=()=>$("quickLessonsDialog").close();
$("addQuickLessonRow").onclick=()=>{const rows=[...document.querySelectorAll(".quick-lesson-row")],last=rows[rows.length-1];let value=id=>last?.querySelector(`[data-quick="${id}"]`)?.value;let start=value("start_time")||"08:00",end=value("end_time")||"08:45",minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5)),clock=n=>`${String(Math.floor(n/60)%24).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`,duration=minutes(end)-minutes(start),subjects=data.subjects,subIndex=subjects.findIndex(s=>s.id===value("subject_id"));let nextStart=minutes(end)+10,nextEnd=nextStart+duration;if(nextEnd>=1440){nextStart=minutes(start);nextEnd=minutes(end)}$("quickLessonRows").insertAdjacentHTML("beforeend",quickLessonRow({class_id:value("class_id")||data.classes[0].id,day_of_week:value("day_of_week")||1,subject_id:subjects[(subIndex+1+subjects.length)%subjects.length]?.id,room:value("room"),start_time:clock(nextStart),end_time:clock(nextEnd)}));renumberQuickRows()};
document.addEventListener("change",event=>{const subject=event.target.closest('[data-quick="subject_id"]');if(subject){const teacher=subjectTeacher(subject.value),line=subject.closest(".quick-lesson-row").querySelector("[data-auto-teacher]");line.textContent=teacher?`👩‍🏫 ${teacher.full_name}`:"⚠️ Сначала привяжите учителя к этому предмету в разделе «Учителя»."}});$("quickLessonRows").addEventListener("click",event=>{const remove=event.target.closest("[data-remove-quick-row]");if(remove&&document.querySelectorAll(".quick-lesson-row").length>1){remove.closest(".quick-lesson-row").remove();renumberQuickRows()}});
$("deleteEntity").onclick=deleteEntity;
$("closeEntity").onclick=$("cancelEntity").onclick=()=>{$("entityDialog").close();activeEntity=null};
$("saveJournal").onclick=saveJournal;
$("journalClass").onchange=renderJournal;$("journalSubject").onchange=renderJournal;$("journalDate").onchange=renderJournal;
$("studentClassFilter").onchange=renderStudents;$("scheduleClassFilter").onchange=renderSchedule;
document.querySelectorAll(".nav-button").forEach(button=>button.onclick=()=>showView(button.dataset.view));
document.querySelectorAll("[data-add]").forEach(button=>button.onclick=()=>openEntity(button.dataset.add));
document.querySelectorAll("[data-go]").forEach(button=>button.onclick=()=>showView(button.dataset.go));
document.addEventListener("click",event=>{
  const edit=event.target.closest("[data-edit]");if(edit){openEntity(edit.dataset.edit,edit.dataset.id);return}
  const classJournal=event.target.closest("[data-class-journal]");if(classJournal){$("journalClass").value=classJournal.dataset.classJournal;if(data.subjects.length)$("journalSubject").value=data.subjects[0].id;showView("journal");return}
  const cancel=event.target.closest("[data-cancel-schedule]");if(cancel){window.schoolGame?.cancelLesson(cancel.dataset.cancelSchedule);return}
  const replace=event.target.closest("[data-replace-schedule]");if(replace){window.schoolGame?.replaceLesson(replace.dataset.replaceSchedule);return}
  const remove=event.target.closest("[data-delete]");if(remove){activeEntity={kind:remove.dataset.delete,id:remove.dataset.id};deleteEntity()}
});
$("themeButton").onclick=()=>{document.body.classList.toggle("dark");localStorage.setItem("school-director-theme",document.body.classList.contains("dark")?"dark":"light");$("themeButton").textContent=document.body.classList.contains("dark")?"☀️":"🌙"};
if(localStorage.getItem("school-director-theme")==="dark"){document.body.classList.add("dark");$("themeButton").textContent="☀️"}

if("serviceWorker" in navigator&&location.protocol.startsWith("http")){navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload(),{once:true});navigator.serviceWorker.register("./sw.js").then(reg=>reg.update()).catch(()=>{});}

async function start(){
  if(!hasConfig())$("loginError").textContent="Заполните Project URL и Publishable key в config.js, затем обновите сайт.";
  if(!session){showLogin();return}
  showApp();
  try{await loadAll()}catch(error){showApp();setStatus("Не удалось загрузить данные",false);$("dataNotice").textContent=`${error.message} Проверьте интернет и настройки Supabase, затем обновите страницу.`}
}

start();
