/* Дополнительные разделы игры. Игровые «ИИ-ответы» сочиняются локально,
   без отправки школьных данных внешним сервисам и без платного API. */
(function(){
  var G={homework:[],submissions:[],tests:[],exceptions:[],game:null,events:[],students:[]};
  var seedStarted=false;
  var $=function(id){return document.getElementById(id)};
  var esc=function(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
  var today=function(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
  var post=function(table,body,conflict){return api(table+(conflict?"?on_conflict="+conflict:""),{method:"POST",body:body,prefer:(conflict?"resolution=merge-duplicates,":"")+"return=representation"})};
  function gameBody(changes){var body={game_day:G.game.game_day,coins:G.game.coins,school_rating:G.game.school_rating,library_level:G.game.library_level,gym_level:G.game.gym_level,teacher_lounge_level:G.game.teacher_lounge_level||0,experience:Number(G.game.experience||0),school_level:Number(G.game.school_level||1),auto_lessons:G.game.auto_lessons!==false,last_report:G.game.last_report||""};return Object.assign(body,changes||{})}
  var namesA=["Алина","Тимур","София","Амир","Малика","Давид","Зарина","Илья","Диёра","Арсен","Нилуфар","Роман","Самира","Бекзод","Ева","Умар","Лола","Михаил","Сабина","Артём"];
  var namesB=["Каримова","Юсупов","Абдуллаева","Рахимов","Саидова","Иванов","Мирзаева","Петров","Хасанова","Алиев","Ким","Назаров","Шарипова","Смирнова","Турсунов","Алимова","Исмоилов","Ахмедова","Волкова","Файзиев"];
  var subjectsDefault=["Математика","Родной язык","Русский язык","Английский язык","История","Биология","География","Информатика","Физкультура","Искусство"];
  var teachersDefault=["Ольга Петрова","Дилшод Каримов","Мария Иванова","Азиза Юсупова","Антон Смирнов","Зухра Алиева","Игорь Ким","Севара Рахимова","Бахтиёр Саидов","Лилия Ахмедова"];
  async function seedStarter(){
    var changed=false,classes=data.classes.slice(),byName={};
    classes.forEach(function(c){byName[c.name]=c});
    var missing=[];for(var n=1;n<=11;n++){var label=n+"-А";if(!byName[label])missing.push({name:label})}
    if(missing.length){await post("school_classes",missing,"owner_id,name");classes=await api("school_classes?select=id,name&order=name.asc");changed=true}
    var subjects=data.subjects.slice();
    if(!subjects.length){subjects=await post("school_subjects",subjectsDefault.map(function(name,i){return {name:name,color:["#7357ff","#20a77a","#f29b38","#e35275","#3293cf"][i%5]}}));changed=true}
    var teachers=data.teachers.slice();
    if(!teachers.length){teachers=await post("school_teachers",teachersDefault.map(function(name,i){return {full_name:name,subject_id:subjects[i%subjects.length].id,main_subject:subjects[i%subjects.length].name,strictness:2+i%4,fatigue:15+i%25,integrity:i%4===0?2:3+i%3}}));changed=true}
    for(var ci=0;ci<classes.length;ci++){if(!classes[ci].homeroom_teacher_id&&teachers[ci%teachers.length]){await api("school_classes?id=eq."+encodeURIComponent(classes[ci].id),{method:"PATCH",body:{homeroom_teacher_id:teachers[ci%teachers.length].id},prefer:"return=minimal"});changed=true}}
    var pupils=[],traits=["Любознательный","Весёлый","Спокойный","Изобретательный","Спортсмен","Мечтатель","Старательный"];
    classes.forEach(function(cls,ci){var have=data.students.filter(function(s){return s.class_id===cls.id}).length;for(var j=have;j<6;j++){var k=(ci*6+j);pupils.push({class_id:cls.id,full_name:namesA[k%namesA.length]+" "+namesB[(k*7+ci)%namesB.length],personality:traits[k%traits.length],diligence:2+(k*3)%4,mood:58+(k*11)%40})}});
    if(pupils.length){await post("school_students",pupils);changed=true}
    var schedule=[],slots=[["08:00","08:45"],["08:55","09:40"],["09:50","10:35"],["10:55","11:40"],["11:50","12:35"]];
    classes.forEach(function(cls,ci){for(var day=1;day<=5;day++){if(data.schedules.some(function(s){return s.class_id===cls.id&&s.day_of_week===day}))continue;for(var slot=0;slot<5;slot++){var si=(ci+day+slot)%subjects.length,teacher=teachers[si%teachers.length];schedule.push({class_id:cls.id,subject_id:subjects[si].id,teacher_id:teacher.id,day_of_week:day,start_time:slots[slot][0],end_time:slots[slot][1],room:String(10+((ci+slot)%28)),teacher_name:teacher.full_name})}}});
    if(schedule.length){await post("school_schedule",schedule);changed=true}
    return changed;
  }
  async function afterBaseLoad(){
    if(!seedStarted){
      seedStarted=true;
      var missingBaseClass=[1,2,3,4,5,6,7,8,9,10,11].some(function(n){return !data.classes.some(function(c){return c.name===n+"-А"})});
      if(missingBaseClass||!data.subjects.length||!data.teachers.length||!data.students.length||!data.schedules.length){
        if(await seedStarter()){await loadAll();return}
      }
    }
    var result=await Promise.all([
      api("school_homework?select=*&order=due_date.desc"),
      api("school_homework_submissions?select=*&order=submitted_at.desc"),
      api("school_tests?select=*&order=test_date.asc"),
      api("school_schedule_exceptions?select=*&order=lesson_date.asc"),
      api("school_game_state?select=*&limit=1"),
      api("school_game_events?select=*&order=created_at.desc&limit=30"),
      api("school_students?select=id,class_id,full_name,personality,diligence,mood&order=full_name.asc")
    ]);
    G.homework=result[0]||[];G.submissions=result[1]||[];G.tests=result[2]||[];G.exceptions=result[3]||[];G.game=(result[4]||[])[0]||null;G.events=result[5]||[];G.students=result[6]||[];
    if(!G.game){var newState=await post("school_game_state",{game_day:today(),coins:100,school_rating:50,library_level:0,gym_level:0,teacher_lounge_level:0,experience:0,school_level:1,auto_lessons:true,last_report:""},"owner_id");G.game=(newState||[])[0]||{game_day:today(),coins:100,school_rating:50,library_level:0,gym_level:0,teacher_lounge_level:0,experience:0,school_level:1,auto_lessons:true,last_report:""}}
  }
  function fillSelect(id,rows,value,label,first){
    var el=$(id);if(!el)return;var old=el.value;
    el.innerHTML=(first?'<option value="">'+esc(first)+'</option>':"")+rows.map(function(r){return '<option value="'+esc(r[value])+'">'+esc(r[label])+"</option>"}).join("");
    if(rows.some(function(r){return String(r[value])===old}))el.value=old;
  }
  function statsStudent(student){
    var marks=data.grades.filter(function(g){return g.student_id===student.id}),mean=avg(marks.map(function(g){return g.value}));
    var abs=data.attendance.filter(function(a){return a.student_id===student.id&&a.status==="absent"}).length;
    var late=data.attendance.filter(function(a){return a.student_id===student.id&&a.status==="late"}).length;
    return {marks:marks,mean:mean,abs:abs,late:late};
  }
  function renderStudentsExtra(){
    var list=$("studentsList");if(!list)return;
    list.querySelectorAll(".entity-card").forEach(function(card){
      var title=card.querySelector(".entity-title");if(!title)return;
      var editButton=card.querySelector("[data-edit=student]");var student=G.students.find(function(s){return s.id===editButton?.dataset.id});if(!student)return;
      var st=statsStudent(student),sub=card.querySelector(".entity-subtitle");
      if(sub)sub.textContent=(data.classes.find(function(c){return c.id===student.class_id})||{}).name+" · средний "+(st.mean===null?"—":st.mean.toFixed(2))+" · пропусков "+st.abs+" · "+(student.personality||"характер не задан")+" · настроение "+student.mood;
      if(!card.querySelector("[data-student-stats]")){var button=document.createElement("button");button.className="button ghost small";button.textContent="Статистика";button.dataset.studentStats=student.id;card.querySelector(".entity-actions")?.appendChild(button)}
    });
    var page=$("view-students");if(page&&!$("studentDetail")){var panel=document.createElement("section");panel.className="panel";panel.innerHTML='<div class="panel-heading"><div><p class="eyebrow">КАРТОЧКА УЧЕНИКА</p><h2>Подробная статистика</h2></div></div><div id="studentDetail" class="muted">Нажмите «Статистика» у ученика.</div>';page.appendChild(panel)}
  }
  function renderTeacherJournal(){
    fillSelect("teacherJournalSelect",data.teachers,"id","full_name","Выберите учителя");
    var id=$("teacherJournalSelect").value,teacher=data.teachers.find(function(t){return t.id===id}),box=$("teacherJournal"),stats=$("teacherStats");
    if(!box||!stats)return;
    if(!teacher){box.innerHTML='<p class="empty-hint">Выберите учителя.</p>';stats.innerHTML="";return}
    var pairs=[];data.schedules.filter(function(s){return s.teacher_id===id}).forEach(function(s){var key=s.class_id+"|"+s.subject_id;if(!pairs.some(function(p){return p.key===key}))pairs.push({key:key,class_id:s.class_id,subject_id:s.subject_id})});
    var marks=data.grades.filter(function(g){return g.teacher_id===id||(!g.teacher_id&&pairs.some(function(p){return p.class_id===g.class_id&&p.subject_id===g.subject_id}))});
    var mean=avg(marks.map(function(g){return g.value}));
    stats.innerHTML='<article class="stat-card lilac"><div><strong>'+(mean===null?"—":mean.toFixed(2))+'</strong><small>средняя оценка в журнале</small></div></article><article class="stat-card mint"><div><strong>'+marks.length+'</strong><small>выставлено оценок</small></div></article><article class="stat-card peach"><div><strong>'+pairs.length+'</strong><small>классов и предметов</small></div></article><article class="stat-card sky"><div><strong>'+teacher.fatigue+'</strong><small>усталость · строгость '+teacher.strictness+' · честность '+teacher.integrity+'/5</small></div></article>';
    if(!pairs.length){box.innerHTML='<p class="empty-hint">Назначьте учителя в расписании, чтобы увидеть его журнал по классам.</p>';return}
    box.innerHTML='<p class="muted">Лист учителя: оценки и их источник. Подозрительные автоматические оценки помечены для вашей проверки; это игровая подсказка, не доказательство нарушения.</p><table class="journal-table"><thead><tr><th>Класс</th><th>Предмет</th><th>Дата</th><th>Ученик</th><th>Балл</th><th>Источник / проверка</th></tr></thead><tbody>'+marks.sort(function(a,b){return b.grade_date.localeCompare(a.grade_date)}).map(function(g){var st=G.students.find(function(s){return s.id===g.student_id});var c=data.classes.find(function(x){return x.id===g.class_id});var sub=data.subjects.find(function(x){return x.id===g.subject_id});var source={manual:"Директор",lesson:"Урок",homework:"Домашняя работа",test:"Контрольная"}[g.grade_source]||"Дневник";var audit=g.audit_status==="pending"?'<b class="audit-flag">⚠ Проверить</b><div class="audit-actions"><button class="button ghost small" data-review-grade="'+g.id+'" data-review-status="verified">Листок верный</button><button class="button danger small" data-review-grade="'+g.id+'" data-review-status="violation">Нарушение</button></div>':g.audit_status==="violation"?'<b class="audit-flag">Нарушение отмечено</b>':g.audit_status==="verified"?'<span class="audit-ok">Проверено</span>':'<span class="muted">Без замечаний</span>';return '<tr><td>'+esc(c?.name||"")+'</td><td>'+esc(sub?.name||"")+'</td><td>'+esc(g.grade_date)+'</td><td>'+esc(st?.full_name||"")+'</td><td><b>'+g.value+'</b></td><td>'+esc(source)+'<br>'+audit+(g.audit_note?'<small class="audit-note">'+esc(g.audit_note)+'</small>':"")+'</td></tr>'}).join("")+'</tbody></table>';
  }
  function renderExceptions(){
    var el=$("exceptionsList");if(!el)return;
    el.innerHTML=G.exceptions.length?G.exceptions.map(function(x){var c=data.classes.find(function(v){return v.id===x.class_id}),s=data.subjects.find(function(v){return v.id===x.subject_id}),time=x.start_time&&x.end_time?" · "+String(x.start_time).slice(0,5)+"–"+String(x.end_time).slice(0,5):"";return '<article class="entity-card"><div><div class="entity-title">'+esc(x.lesson_date)+" · "+esc(c?.name||"")+" · "+esc(s?.name||"")+'</div><div class="entity-subtitle">'+(x.status==="cancelled"?"Урок отменён":"Замена")+time+(x.room?" · каб. "+esc(x.room):"")+(x.reason?" · "+esc(x.reason):"")+"</div></div><button class=\"button danger small\" data-delete-exception=\""+x.id+"\">Удалить отметку</button></article>"}).join(""):'<p class="empty-hint">Здесь появятся отмены и замены уроков на отдельные даты.</p>';
  }
  function renderHomework(){
    var list=$("homeworkList");if(!list)return;
    fillSelect("homeworkClass",data.classes,"id","name","Выберите класс");fillSelect("homeworkSubject",data.subjects,"id","name","Выберите предмет");
    list.innerHTML=G.homework.length?G.homework.map(function(hw){
      var cls=data.classes.find(function(c){return c.id===hw.class_id}),sub=data.subjects.find(function(s){return s.id===hw.subject_id}),submissions=G.submissions.filter(function(s){return s.homework_id===hw.id});
      var rows=submissions.map(function(s){var st=G.students.find(function(x){return x.id===s.student_id});return '<tr><td>'+esc(st?.full_name||"")+'</td><td class="answer-cell">'+esc(s.answer)+'</td><td><select data-sub-grade="'+s.id+'"><option value="">—</option>'+[1,2,3,4,5].map(function(n){return '<option value="'+n+'" '+(Number(s.grade)===n?"selected":"")+'>'+n+"</option>"}).join("")+'</select> <button class="button primary small" data-save-sub="'+s.id+'">Оценить</button></td></tr>'}).join("");
      return '<article class="panel homework-card"><div class="panel-heading"><div><p class="eyebrow">'+esc(cls?.name||"")+" · "+esc(sub?.name||"")+' · сдать до '+esc(hw.due_date)+(hw.auto_assigned?' · выдал учитель автоматически':' · задание директора')+'</p><h2>'+esc(hw.title)+'</h2><p>'+esc(hw.description)+'</p></div><button class="button danger small" data-delete-homework="'+hw.id+'">Удалить</button></div><div class="quick-actions"><button class="button primary" data-generate-hw="'+hw.id+'">✨ Получить ответы / проверить ('+submissions.length+')</button></div>'+(submissions.length?'<div class="table-wrap"><table class="journal-table"><thead><tr><th>Ученик</th><th>Ответ игрового ученика</th><th>Оценка</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty-hint">Ответы появятся автоматически в игровой день. Можно также создать их сейчас кнопкой выше.</p>')+'</article>';
    }).join(""):'<div class="empty-card">Заданий пока нет. Создайте первое задание выше.</div>';
  }
  function renderTests(){
    fillSelect("testClass",data.classes,"id","name","Выберите класс");fillSelect("testSubject",data.subjects,"id","name","Выберите предмет");
    var el=$("testsList");if(!el)return;
    el.innerHTML=G.tests.length?G.tests.map(function(t){var c=data.classes.find(function(x){return x.id===t.class_id}),s=data.subjects.find(function(x){return x.id===t.subject_id}),count=G.tests.filter(function(q){return q.class_id===t.class_id&&q.test_date===t.test_date}).length;var title=esc(t.test_date)+' · '+esc(t.test_type||'Контрольная')+' · '+esc(c?.name||'')+' · '+esc(s?.name||'')+' · '+esc(t.title)+(t.auto_planned?' · запланировал учитель':' · план директора');var note=esc(t.notes||'Без заметок')+(count>1?' · ⚠ В этот день у класса несколько контрольных':'');return '<article class="entity-card"><div><div class="entity-title">'+title+'</div><div class="entity-subtitle">'+note+'</div></div><button class="button danger small" data-delete-test="'+t.id+'">Удалить</button></article>'}).join(''):'<div class="empty-card">Контрольных пока нет.</div>';
  }
  function renderGame(){
    if(!G.game)return;
    $("gameDayLabel").textContent=new Date(G.game.game_day+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short",year:"numeric"});
    $("coinCount").textContent=G.game.coins;$("ratingValue").textContent=G.game.school_rating;
    $("schoolLevel").textContent=G.game.school_level||1;$("xpValue").textContent=G.game.experience||0;
    $("autoLessonMarks").checked=G.game.auto_lessons!==false;$("dayReport").textContent=G.game.last_report||"Отчёт появится после первого игрового дня.";
    var targetDate=new Date(G.game.game_day+"T12:00:00");targetDate.setDate(targetDate.getDate()+1);var targetDay=targetDate.toISOString().slice(0,10),goal=missionFor(targetDay);
    $("missionBox").textContent="Цель следующего дня: "+goal.title+". "+goal.description+" Награда: +20 монет и +30 опыта.";
    $("upgradeInfo").textContent="Библиотека: уровень "+G.game.library_level+" · Спортзал: уровень "+G.game.gym_level+" · Комната учителей: уровень "+(G.game.teacher_lounge_level||0);
    var avgMark=avg(data.grades.map(function(x){return x.value})),abs=data.attendance.filter(function(x){return x.status==="absent"}).length;
    var achievements=[["Первый звонок",data.classes.length>0],["Школа 1–11",data.classes.length>=11],["Первый журнал",data.grades.length>=1],["Отличный старт",avgMark!==null&&avgMark>=4.5],["Без пропусков",data.attendance.length>0&&abs===0],["Домашний мастер",G.submissions.length>=10],["Знание сила",G.tests.length>=5],["Школьная библиотека",G.game.library_level>0],["Спортивная школа",G.game.gym_level>0],["Учительская",Number(G.game.teacher_lounge_level||0)>0],["Опытный директор",Number(G.game.school_level||1)>=5]];
    $("achievementCount").textContent=achievements.filter(function(a){return a[1]}).length;
    $("achievementsList").innerHTML=achievements.map(function(a){return '<span class="achievement '+(a[1]?"earned":"")+'">'+(a[1]?"🏅":"🔒")+" "+a[0]+"</span>"}).join("");
    var pending=G.events.find(function(e){return !e.choice});
    if(pending){$("eventTitle").textContent=pending.title;$("eventDescription").textContent=pending.description;$("eventChoices").innerHTML=(JSON.parse(pending.outcome||"[]")).map(function(o,i){return '<button class="quick-action" data-event-choice="'+i+'" data-event-id="'+pending.id+'">'+esc(o.label)+'</button>'}).join("")}
    else{$("eventTitle").textContent="Продвиньте день";$("eventDescription").textContent="Нажмите «Следующий день», чтобы симулировать посещаемость и получить событие.";$("eventChoices").innerHTML=""}
  }
  function missionFor(date){
    var d=new Date(date+"T12:00:00"),weekend=d.getDay()===0||d.getDay()===6;
    if(weekend)return {type:"rest",title:"Дать школе отдохнуть",description:"Выходной восстановит силы учителей и настроение учеников."};
    var due=G.homework.filter(function(h){return h.due_date===date}),homeworkTarget=0;
    due.forEach(function(h){homeworkTarget+=G.students.filter(function(s){return s.class_id===h.class_id}).length});
    if(homeworkTarget)return {type:"homework",target:Math.max(1,Math.ceil(homeworkTarget*.5)),title:"Сдать домашнюю работу",description:"Нужно получить ответы минимум от "+Math.max(1,Math.ceil(homeworkTarget*.5))+" учеников."};
    var weekday=d.getDay()||7,lessons=data.schedules.filter(function(s){return s.day_of_week===weekday&&!G.exceptions.some(function(x){return x.schedule_id===s.id&&x.lesson_date===date&&x.status==="cancelled"})});
    if(G.game.auto_lessons!==false&&lessons.length){var count=Math.max(1,Math.ceil(lessons.length*.65));return {type:"lessons",target:count,title:"Провести учебный день",description:"Получить не меньше "+count+" игровых оценок за обычные уроки."}}
    var attend=Math.ceil(G.students.length*.9);return {type:"attendance",target:attend,title:"Собрать класс",description:"Не менее "+attend+" учеников должны прийти или немного опоздать."};
  }
  function render(){
    if(!G.students.length&&!data.classes.length)return;
    renderStudentsExtra();renderTeacherJournal();renderExceptions();renderHomework();renderTests();renderGame();renderDiscipline();
  }
  var fineReason={uniform:"Нарушение формы",absence:"Пропуск без причины",late:"Опоздание",other:"Другое нарушение"};
  function renderDiscipline(){
    var type=$("disciplinePersonType"),person=$("disciplinePerson"),date=$("disciplineDate");if(!type||!person)return;
    var old=person.value,rows=type.value==="student"?G.students:data.teachers;
    person.innerHTML=rows.map(function(r){return '<option value="'+esc(r.id)+'">'+esc(r.full_name)+(type.value==="student"?' · '+esc((data.classes.find(function(c){return c.id===r.class_id})||{}).name||""):' · '+esc(r.main_subject||"учитель"))+'</option>'}).join("");
    if(rows.some(function(r){return r.id===old}))person.value=old;
    if(date&&!date.value)date.value=today();
    var list=$("disciplineList"),items=data.discipline||[];
    $("disciplineSummary").textContent="Зафиксировано: "+items.length+" · монет начислено школе: "+items.reduce(function(n,x){return n+Number(x.amount||0)},0);
    if(list)list.innerHTML=items.length?items.map(function(x){var actor=(x.person_type==="student"?G.students:data.teachers).find(function(r){return r.id===x.person_id}),cls=data.classes.find(function(c){return c.id===x.class_id});return '<article class="entity-card"><div><div class="entity-title">'+esc(actor?.full_name||"Персонаж удалён")+' · '+esc(fineReason[x.reason]||x.reason)+'</div><div class="entity-subtitle">'+esc(x.record_date)+(cls?' · '+esc(cls.name):"")+(x.note?' · '+esc(x.note):"")+'</div></div><b class="fine-amount">+'+Number(x.amount)+' 🪙</b></article>'}).join(""):'<p class="empty-hint">Нарушений пока нет.</p>';
  }
  async function issueFine(record){
    if(!G.game)throw new Error("Игровое состояние ещё не загружено.");
    await post("school_discipline",record);
    G.game=Object.assign({},G.game,{coins:Number(G.game.coins)+Number(record.amount||0)});await post("school_game_state",gameBody({coins:G.game.coins}),"owner_id");
  }
  async function issueFines(records){
    if(!records.length)return;if(!G.game)throw new Error("Игровое состояние ещё не загружено.");
    await post("school_discipline",records);var coins=Number(G.game.coins)+records.reduce(function(sum,r){return sum+Number(r.amount||0)},0);G.game=Object.assign({},G.game,{coins:coins});await post("school_game_state",gameBody({coins:coins}),"owner_id");
  }
  async function submitDiscipline(e){
    e.preventDefault();var type=$("disciplinePersonType").value,id=$("disciplinePerson").value,person=(type==="student"?G.students:data.teachers).find(function(r){return r.id===id});if(!person){showToast("Сначала добавьте ученика или учителя.");return}
    var reason=$("disciplineReason").value,date=$("disciplineDate").value,amount=Number($("disciplineAmount").value),duplicate=(data.discipline||[]).some(function(x){return x.person_type===type&&x.person_id===id&&x.reason===reason&&x.record_date===date});if(duplicate){showToast("Такое нарушение уже записано на эту дату.");return}
    try{await issueFine({person_type:type,person_id:id,class_id:type==="student"?person.class_id:null,reason:reason,amount:amount,record_date:date,note:$("disciplineNote").value.trim()});e.target.reset();$("disciplineDate").value=today();$("disciplineAmount").value="10";await loadAll();showToast("Игровой штраф записан. Монеты зачислены школе.")}catch(err){showToast(err.message)}
  }
  function answerFor(hw,student){
    var subject=(data.subjects.find(function(s){return s.id===hw.subject_id})||{}).name||"предмету",name=student.full_name.split(" ")[0],d=Number(student.diligence||3),m=Number(student.mood||60);
    var bank={
      "математ":["Я разобрал условие задачи, записал вычисления и проверил ответ обратным действием.","Сначала выполнил вычисления по порядку, затем проверил решение ещё раз.","Я составил краткую запись, решил пример и объяснил ход решения."],
      "истор":["Я прочитал тему и выписал главные события по порядку. Больше всего запомнились причины и последствия.","Я сравнил события из параграфа и составил короткий план ответа.","Выписал даты, имена и основные факты из темы."],
      "язык":["Я прочитал правило, подобрал примеры и проверил написание слов.","Составил ответ по теме и подчеркнул слова, которые проверял по правилу.","Прочитал текст, нашёл главную мысль и выполнил упражнение."],
      "биолог":["Я записал основные части темы и объяснил, какую работу они выполняют.","Составил схему и добавил к ней короткие пояснения своими словами.","Прочитал тему и выписал важные определения."],
      "географ":["Я нашёл объекты на карте и записал их особенности.","Составил краткое описание темы и отметил важные места на карте.","Я сравнил природные условия и записал вывод."],
      "информат":["Я описал последовательность действий и проверил результат на примере.","Выполнил задание по шагам и записал, что получилось.","Я составил алгоритм и проверил его на простом примере."]
    };
    var key=Object.keys(bank).find(function(k){return subject.toLowerCase().indexOf(k)>=0}),choices=bank[key]||["Я изучил тему, сделал краткий план и ответил на вопросы задания.","Прочитал материал и записал главные мысли своими словами.","Выполнил задание и проверил ответ по конспекту."];
    var answer=choices[Math.floor(Math.random()*choices.length)];
    if(d<=2)answer="Я начал выполнять задание, но успел сделать только часть. "+answer.split(".")[0]+".";
    else if(d>=4)answer+=" В конце проверил работу и добавил вывод.";
    if(m<35)answer+=" Сегодня мне было трудно сосредоточиться.";
    return name+": "+answer;
  }
  function teacherGrade(student,teacher,classId,subjectId,date,source,note,score){
    var value=Math.max(1,Math.min(5,Math.round(score))),risk=Math.max(0,(5-Number(teacher?.integrity||4))*.05),bribe=Number(student.diligence||3)<=2&&Math.random()<risk;
    if(bribe)value=5;
    return {class_id:classId,student_id:student.id,subject_id:subjectId,teacher_id:teacher?.id||null,grade_date:date,value:value,note:note,grade_source:source,audit_status:bribe?"pending":"none",audit_note:bribe?"Игровое подозрение: необычно высокая оценка при низкой старательности. Проверьте листок учителя.":""};
  }
  function nextSchoolDate(date){var d=new Date(date+"T12:00:00");do{d.setDate(d.getDate()+1)}while(d.getDay()===0||d.getDay()===6);return d.toISOString().slice(0,10)}
  async function generateHomework(id){
    var hw=G.homework.find(function(x){return x.id===id});if(!hw)return;
    var pupils=G.students.filter(function(s){return s.class_id===hw.class_id&&!G.submissions.some(function(sub){return sub.homework_id===hw.id&&sub.student_id===s.id})});
    if(!pupils.length){showToast("У всех учеников уже есть ответы. Выставьте им оценки.");return}
    var rows=pupils.map(function(s){return {homework_id:hw.id,class_id:hw.class_id,student_id:s.id,answer:answerFor(hw,s),grade:null}});
    try{await post("school_homework_submissions",rows,"homework_id,student_id");await loadAll();showToast("Игровые ответы учеников готовы. Проверьте и оцените их.")}catch(e){showToast(e.message)}
  }
  async function saveSubmission(id){
    var grade=document.querySelector("[data-sub-grade='"+id+"']").value;if(!grade){showToast("Выберите оценку.");return}
    var submission=G.submissions.find(function(s){return s.id===id}),hw=G.homework.find(function(h){return h.id===submission.homework_id});if(!submission||!hw)return;
    var teacher=hw.teacher_id||null;
    try{
      await api("school_homework_submissions?id=eq."+encodeURIComponent(id),{method:"PATCH",body:{grade:Number(grade),grade_source:"director",teacher_comment:"Оценка проверена директором."},prefer:"return=minimal"});
      await post("school_grades",{class_id:hw.class_id,student_id:submission.student_id,subject_id:hw.subject_id,teacher_id:teacher,grade_date:hw.due_date,value:Number(grade),note:"Домашнее задание: "+hw.title,grade_source:"manual",audit_status:"none",audit_note:""},"student_id,subject_id,grade_date");
      await loadAll();showToast("Оценка за домашнее задание сохранена в журнале.")
    }catch(e){showToast(e.message)}
  }
  async function cancelLesson(id){
    var s=data.schedules.find(function(x){return x.id===id});if(!s)return;
    var d=prompt("Введите дату отмены в формате ГГГГ-ММ-ДД",today());if(!d)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){showToast("Дата должна быть в формате ГГГГ-ММ-ДД.");return}
    if((new Date(d+"T12:00:00").getDay()+6)%7+1!==s.day_of_week){showToast("Выберите дату, которая совпадает с днём этого урока.");return}
    var reason=prompt("Причина отмены (необязательно)","");if(reason===null)return;
    try{await post("school_schedule_exceptions",{schedule_id:s.id,class_id:s.class_id,subject_id:s.subject_id,lesson_date:d,status:"cancelled",reason:reason},"schedule_id,lesson_date");await loadAll();showToast("Отмена урока сохранена.")}catch(e){showToast(e.message)}
  }
  async function replaceLesson(id){
    var s=data.schedules.find(function(x){return x.id===id});if(!s)return;
    var d=prompt("Дата замены (ГГГГ-ММ-ДД)",today());if(!d)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||(new Date(d+"T12:00:00").getDay()+6)%7+1!==s.day_of_week){showToast("Укажите правильную дату, совпадающую с днём урока.");return}
    var list=data.subjects.map(function(x,i){return (i+1)+". "+x.name}).join("\n"),n=Number(prompt("Номер предмета для замены:\n"+list,"1"));if(!n)return;
    var sub=data.subjects[n-1];if(!sub){showToast("Выберите номер предмета из списка.");return}
    var start=prompt("Начало урока",String(s.start_time).slice(0,5));if(!start)return;
    var end=prompt("Конец урока",String(s.end_time).slice(0,5));if(!end)return;
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end){showToast("Проверьте время начала и окончания.");return}
    var room=prompt("Кабинет",s.room||"");if(room===null)return;
    var reason=prompt("Причина замены","Перестановка в расписании");if(reason===null)return;
    try{await post("school_schedule_exceptions",{schedule_id:s.id,class_id:s.class_id,subject_id:sub.id,lesson_date:d,status:"replacement",reason:reason,start_time:start,end_time:end,room:room},"schedule_id,lesson_date");await loadAll();showToast("Замена сохранена на эту дату.")}catch(e){showToast("Не удалось сохранить замену: "+e.message)}
  }
  async function reviewGrade(id,status){
    var grade=data.grades.find(function(g){return g.id===id});if(!grade||grade.audit_status!=="pending")return;
    try{
      await api("school_grades?id=eq."+encodeURIComponent(id),{method:"PATCH",body:{audit_status:status},prefer:"return=minimal"});
      if(status==="violation"){
        var teacher=data.teachers.find(function(t){return t.id===grade.teacher_id});
        if(teacher)await api("school_teachers?id=eq."+encodeURIComponent(teacher.id),{method:"PATCH",body:{integrity:Math.max(1,Number(teacher.integrity||4)-1)},prefer:"return=minimal"});
        if(G.game)await post("school_game_state",gameBody({school_rating:Math.max(0,Number(G.game.school_rating)-5)}),"owner_id");
        await post("school_game_events",{event_date:today(),title:"Проверка оценочного листка",description:"Директор проверил необычную игровую оценку.",choice:"Отмечено нарушение",outcome:"Оценка зафиксирована в листе проверок."});
        showToast("Нарушение отмечено. Честность учителя снижена.");
      }else showToast("Оценочный листок подтверждён.");
      await loadAll();
    }catch(e){showToast("Не удалось сохранить проверку: "+e.message)}
  }
  var events=[
    {title:"Школьная олимпиада",description:"Ученикам предлагают выступить на городской олимпиаде. Поддержка поднимет престиж, но потребует средств.",choices:[{label:"Оплатить подготовку · −25 монет, +8 рейтинга",coins:-25,rating:8},{label:"Провести школьный отбор · +2 рейтинга",coins:0,rating:2},{label:"Отказаться · настроение −3",coins:0,rating:0,mood:-3}]},
    {title:"Визит проверяющего",description:"Проверяющий просит показать школьные журналы. Выберите, как подготовиться.",choices:[{label:"Организовать порядок · −15 монет, +7 рейтинга",coins:-15,rating:7},{label:"Попросить учителей помочь · +3 рейтинга",coins:0,rating:3},{label:"Перенести встречу · −4 рейтинга",coins:0,rating:-4}]},
    {title:"Учитель заболел",description:"Один из педагогов не сможет провести следующий урок. Как поступить?",choices:[{label:"Найти замену · −20 монет, +4 рейтинга",coins:-20,rating:4},{label:"Дать классу самостоятельную работу · +1 рейтинг",coins:0,rating:1},{label:"Отменить урок · настроение учеников −2",coins:0,rating:0,mood:-2}]},
    {title:"Разговор с родителями",description:"Родители хотят обсудить успехи класса. Можно устроить встречу или отправить отчёт.",choices:[{label:"Провести встречу · −10 монет, +5 рейтинга",coins:-10,rating:5},{label:"Показать статистику · +3 рейтинга",coins:0,rating:3},{label:"Назначить на другой день · −2 рейтинга",coins:0,rating:-2}]},
    {title:"Победа на соревнованиях",description:"Команда школы заняла призовое место. Выберите, как отметить учеников.",choices:[{label:"Праздник для школы · −20 монет, настроение +8",coins:-20,rating:4,mood:8},{label:"Купить инвентарь · −15 монет, рейтинг +5",coins:-15,rating:5},{label:"Похвалить на линейке · настроение +3",coins:0,rating:2,mood:3}]},
    {title:"Спор между учениками",description:"В одном классе возник конфликт. Ваше решение повлияет на настроение школы.",choices:[{label:"Разобраться спокойно · +4 рейтинга, настроение +2",coins:0,rating:4,mood:2},{label:"Провести классный час · −8 монет, настроение +5",coins:-8,rating:2,mood:5},{label:"Не вмешиваться · настроение −5",coins:0,rating:-2,mood:-5}]},
    {title:"Дар библиотеке",description:"Выпускники предлагают подарить школе книги.",choices:[{label:"Принять и поблагодарить · +10 монет, +3 рейтинга",coins:10,rating:3},{label:"Устроить книжный день · −5 монет, настроение +4",coins:-5,rating:2,mood:4},{label:"Отказаться · без изменений",coins:0,rating:0}]},
    {title:"Неделя контрольных",description:"Ученики устали от проверочных работ. Можно дать им передышку.",choices:[{label:"День без оценок · настроение +6",coins:0,rating:2,mood:6},{label:"Оставить план · без изменений",coins:0,rating:0},{label:"Добавить консультацию · −12 монет, настроение +3",coins:-12,rating:3,mood:3}]},
    {title:"Курсы для учителей",description:"Педагогам предложили пройти короткое обучение. Оно поможет урокам, но потребует небольших расходов.",choices:[{label:"Оплатить курсы · −25 монет, усталость −12",coins:-25,rating:3,fatigue:-12},{label:"Провести обмен опытом · усталость −5",coins:0,rating:2,fatigue:-5},{label:"Отложить обучение",coins:0,rating:0}]},
    {title:"Научная ярмарка",description:"Ученики хотят представить школьные проекты. Хорошая поддержка развивает их старательность.",choices:[{label:"Помочь с материалами · −20 монет, настроение +5",coins:-20,rating:5,mood:5,diligence:{amount:1,count:8}},{label:"Выделить время на подготовку · настроение +3",coins:0,rating:3,mood:3,diligence:{amount:1,count:4}},{label:"Провести только выставку · +1 рейтинг",coins:0,rating:1}]},
    {title:"Тёплая погода и усталость",description:"В классах стало душно, внимание учеников и учителей падает.",choices:[{label:"Купить вентиляторы · −30 монет, настроение +7",coins:-30,rating:3,mood:7,fatigue:-4},{label:"Сделать короткие перемены · настроение +4",coins:0,rating:2,mood:4,fatigue:-2},{label:"Ничего не менять · настроение −5",coins:0,rating:-2,mood:-5}]},
    {title:"Школьная команда волонтёров",description:"Ученики готовы помочь младшим с учёбой и школьными делами.",choices:[{label:"Запустить наставничество · −10 монет, старательность +1 у 6 учеников",coins:-10,rating:4,diligence:{amount:1,count:6}},{label:"Поблагодарить на линейке · настроение +4",coins:0,rating:2,mood:4},{label:"Отложить инициативу",coins:0,rating:0}]},
    {title:"Небольшая поломка в спортзале",description:"Нужен ремонт инвентаря. Решение повлияет на настроение и условия занятий.",choices:[{label:"Починить · −25 монет, настроение +4",coins:-25,rating:4,mood:4},{label:"Временно перенести занятия на улицу · +2 рейтинга",coins:0,rating:2},{label:"Закрыть зал на время · настроение −3",coins:0,rating:-2,mood:-3}]}
  ];
  async function nextDay(){
    var button=$("nextDayButton");button.disabled=true;
    try{
      var previousLevel=Number(G.game.school_level||1),d=new Date(G.game.game_day+"T12:00:00");d.setDate(d.getDate()+1);var date=d.toISOString().slice(0,10),pupils=G.students,isWeekend=d.getDay()===0||d.getDay()===6,weekday=d.getDay()||7;
      var workload=G.tests.filter(function(t){return t.test_date===date});
      var attendance=isWeekend?[]:pupils.map(function(s){var r=Math.random(),abs=s.diligence<=2?.13:.06;return {class_id:s.class_id,student_id:s.id,attendance_date:date,status:r<abs?"absent":r<abs+.06?"late":"present"}});
      if(attendance.length)await post("school_attendance",attendance,"student_id,attendance_date");
      var attendanceById={};attendance.forEach(function(a){attendanceById[a.student_id]=a.status});
      var dayLessons=isWeekend?[]:data.schedules.filter(function(s){return s.day_of_week===weekday&&!G.exceptions.some(function(x){return x.schedule_id===s.id&&x.lesson_date===date&&x.status==="cancelled"})}).map(function(s){var change=G.exceptions.find(function(x){return x.schedule_id===s.id&&x.lesson_date===date&&x.status==="replacement"});return change?Object.assign({},s,{subject_id:change.subject_id,start_time:change.start_time||s.start_time,end_time:change.end_time||s.end_time,room:change.room||s.room,is_replacement:true}):s});
      var gradeMap={};
      if(G.game.auto_lessons!==false){
        dayLessons.forEach(function(lesson){var sub=data.subjects.find(function(x){return x.id===lesson.subject_id}),teacher=data.teachers.find(function(x){return x.id===lesson.teacher_id});
          var present=pupils.filter(function(s){return s.class_id===lesson.class_id&&attendanceById[s.id]!=="absent"}),selected=present.filter(function(){return Math.random()<.28});
          if(present.length&&!selected.length)selected=[present[Math.floor(Math.random()*present.length)]];
          selected.forEach(function(s){
            var key=s.id+"|"+lesson.subject_id,already=data.grades.some(function(g){return g.student_id===s.id&&g.subject_id===lesson.subject_id&&g.grade_date===date});if(already||gradeMap[key])return;
            var variance=Math.floor(Math.random()*3)-1,score=Math.round(Number(s.diligence||3)+(Number(s.mood||60)-60)/35+(G.game.library_level*.12)-(Number(teacher?.strictness||3)-3)*.12-Number(teacher?.fatigue||0)/500+variance);
            gradeMap[key]=teacherGrade(s,teacher,lesson.class_id,lesson.subject_id,date,"lesson","Игровой урок: "+(sub?.name||"занятие"),score);
          });
        });
      }
      var dueHomework=G.homework.filter(function(h){return h.due_date===date}),submissions=[],homeworkGradeRows=[];
      dueHomework.forEach(function(hw){var teacher=data.teachers.find(function(t){return t.id===hw.teacher_id});pupils.filter(function(s){return s.class_id===hw.class_id}).forEach(function(s){
        var submission=G.submissions.find(function(old){return old.homework_id===hw.id&&old.student_id===s.id});
        if(!submission&&Math.random()<(.45+Number(s.diligence||3)*.1))submission={homework_id:hw.id,class_id:hw.class_id,student_id:s.id,answer:answerFor(hw,s)};
        if(!submission||submission.grade!==null&&submission.grade!==undefined)return;
        var score=Number(s.diligence||3)+(Number(s.mood||60)-50)/35+(G.game.library_level*.1)-(Number(teacher?.strictness||3)-3)*.15+(Math.random()*2-1),record=teacherGrade(s,teacher,hw.class_id,hw.subject_id,date,"homework","Домашнее задание: "+hw.title,score);
        submission=Object.assign({},submission,{grade:record.value,grade_source:"teacher",teacher_comment:record.audit_status==="pending"?"Работа оценена автоматически. Оценка отмечена для проверки директором.":record.value>=4?"Хорошая работа.":"Есть ошибки, повтори тему."});submissions.push(submission);
        if(!data.grades.some(function(g){return g.student_id===s.id&&g.subject_id===hw.subject_id&&g.grade_date===date}))homeworkGradeRows.push(record);
      })});
      if(submissions.length)await post("school_homework_submissions",submissions,"homework_id,student_id");
      homeworkGradeRows.forEach(function(g){gradeMap[g.student_id+"|"+g.subject_id]=g});
      workload.forEach(function(t){pupils.filter(function(s){return s.class_id===t.class_id&&attendanceById[s.id]!=="absent"}).forEach(function(s){if(data.grades.some(function(g){return g.student_id===s.id&&g.subject_id===t.subject_id&&g.grade_date===date}))return;var teacher=data.teachers.find(function(x){return x.id===t.teacher_id}),n=Number(s.diligence||3)+(Number(s.mood||60)-50)/25+(G.game.library_level*.12)-(Number(teacher?.strictness||3)-3)*.12-Number(teacher?.fatigue||0)/500;if(workload.filter(function(q){return q.class_id===t.class_id}).length>1)n--;var key=s.id+"|"+t.subject_id;gradeMap[key]=teacherGrade(s,teacher,t.class_id,t.subject_id,date,"test",(t.test_type||"Контрольная")+": "+t.title,n)});});
      var autoHomework=[],homeworkDueDate=nextSchoolDate(date),classesAssigned={};
      dayLessons.forEach(function(lesson){if(classesAssigned[lesson.class_id])return;classesAssigned[lesson.class_id]=true;
        var exists=G.homework.some(function(h){return h.class_id===lesson.class_id&&h.subject_id===lesson.subject_id&&h.due_date===homeworkDueDate})||autoHomework.some(function(h){return h.class_id===lesson.class_id});
        if(!exists){var sub=data.subjects.find(function(x){return x.id===lesson.subject_id}),teacher=data.teachers.find(function(x){return x.id===lesson.teacher_id});autoHomework.push({class_id:lesson.class_id,subject_id:lesson.subject_id,teacher_id:lesson.teacher_id||null,title:"Авто-ДЗ: "+(sub?.name||"тема урока"),description:(teacher?.full_name||"Учитель")+" просит повторить тему урока и записать краткий ответ.",due_date:homeworkDueDate,auto_assigned:true})}
      });
      if(autoHomework.length)await post("school_homework",autoHomework);
      var autoTests=[];
      if(!isWeekend&&weekday===1){
        var friday=new Date(date+"T12:00:00");friday.setDate(friday.getDate()+4);var fridayDate=friday.toISOString().slice(0,10),fridayLessons=data.schedules.filter(function(s){return s.day_of_week===5}),candidateClasses=[];
        fridayLessons.forEach(function(s){if(!candidateClasses.some(function(c){return c.id===s.class_id})&&!G.tests.some(function(t){return t.class_id===s.class_id&&t.test_date>=date&&t.test_date<=fridayDate}))candidateClasses.push({id:s.class_id,lesson:s})});
        candidateClasses.sort(function(){return Math.random()-.5}).slice(0,Math.min(3,candidateClasses.length)).forEach(function(entry,i){var lesson=entry.lesson,sub=data.subjects.find(function(x){return x.id===lesson.subject_id});autoTests.push({class_id:lesson.class_id,subject_id:lesson.subject_id,teacher_id:lesson.teacher_id||null,test_type:["Контрольная","СОР","СОЧ"][i%3],title:"Авто-проверка: "+(sub?.name||"тема недели"),test_date:fridayDate,notes:"План создан учителем автоматически в начале недели.",auto_planned:true})});
      }
      if(autoTests.length)await post("school_tests",autoTests);
      var lessonGradeCount=Object.keys(gradeMap).length,mission=missionFor(date),missionProgress=0,missionWon=false;
      if(mission.type==="attendance")missionProgress=attendance.filter(function(a){return a.status!=="absent"}).length;
      if(mission.type==="lessons")missionProgress=lessonGradeCount;
      if(mission.type==="homework")missionProgress=submissions.length;
      if(mission.type==="rest"){missionProgress=1;mission.target=1}
      missionWon=missionProgress>=mission.target;
      var grades=Object.keys(gradeMap).map(function(k){return gradeMap[k]});if(grades.length)await post("school_grades",grades,"student_id,subject_id,grade_date");
      var moodRows=pupils.map(function(s){var m=Number(s.mood||60),own=grades.filter(function(g){return g.student_id===s.id});if(own.some(function(g){return g.value>=4}))m+=2;if(own.length&&own.every(function(g){return g.value<=2}))m-=3;if(workload.filter(function(t){return t.class_id===s.class_id}).length>1)m-=8;else if(workload.length)m-=3;if(G.game.gym_level)m+=2;return {id:s.id,class_id:s.class_id,full_name:s.full_name,personality:s.personality,diligence:s.diligence,mood:Math.max(0,Math.min(100,m))}});
      if(moodRows.length)await post("school_students",moodRows,"id");
      var teacherRows=data.teachers.map(function(t){var teaching=dayLessons.some(function(s){return s.teacher_id===t.id});var rest=isWeekend?-8:-Number(G.game.teacher_lounge_level||0)*2;return {id:t.id,full_name:t.full_name,main_subject:t.main_subject,subject_id:t.subject_id||null,strictness:t.strictness,fatigue:Math.max(0,Math.min(100,Number(t.fatigue||0)+(teaching?7:2)+rest)),integrity:t.integrity||4}});
      if(teacherRows.length)await post("school_teachers",teacherRows,"id");
      var absentCount=attendance.filter(function(a){return a.status==="absent"}).length,dayAvg=avg(grades.map(function(g){return g.value})),attendanceRate=attendance.length?(attendance.length-absentCount)/attendance.length:1;
      var xp=Number(G.game.experience||0)+dayLessons.length*2+grades.length*2+submissions.length+workload.length*10+(missionWon?30:0),level=Math.floor(xp/1000)+1,levelBonus=Math.max(0,level-Number(G.game.school_level||1))*25;
      var rating=Math.max(0,Math.min(100,Number(G.game.school_rating)+Math.round((attendanceRate-.9)*10)+Math.round(((dayAvg||3)-3)*2)));
      var coins=Number(G.game.coins)+10+Math.floor((attendance.length-absentCount)/12)+(missionWon?20:0)+levelBonus;
      var report=date+": уроков — "+dayLessons.length+", оценок — "+grades.length+", пропусков — "+absentCount+", ответов и авто-оценок ДЗ — "+submissions.length+", контрольных проведено — "+workload.length+", новых ДЗ — "+autoHomework.length+", новых контрольных в плане — "+autoTests.length+". Цель дня: "+(missionWon?"выполнена":"не выполнена")+" ("+missionProgress+"/"+mission.target+"). Опыт: +"+(dayLessons.length*2+grades.length*2+submissions.length+workload.length*10+(missionWon?30:0))+", монеты: +"+(coins-Number(G.game.coins))+".";
      await post("school_game_state",gameBody({game_day:date,coins:coins,school_rating:rating,experience:xp,school_level:level,last_report:report}),"owner_id");
      var event=events[Math.floor(Math.random()*events.length)],saved=await post("school_game_events",{event_date:date,title:event.title,description:event.description,outcome:JSON.stringify(event.choices),choice:""});
      await loadAll();showView("game");showToast(level>previousLevel?"Новый уровень школы! "+report:report)
    }catch(e){showToast("Не получилось сменить день: "+e.message)}finally{button.disabled=false}
  }
  async function chooseEvent(index,id){
    var ev=G.events.find(function(x){return x.id===id});if(!ev)return;
    var options=JSON.parse(ev.outcome||"[]"),choice=options[index];if(!choice)return;
    var coins=Math.max(0,Number(G.game.coins)+Number(choice.coins||0)),rating=Math.max(0,Math.min(100,Number(G.game.school_rating)+Number(choice.rating||0)));
    try{
      await api("school_game_events?id=eq."+encodeURIComponent(id),{method:"PATCH",body:{choice:choice.label},prefer:"return=minimal"});
      await post("school_game_state",gameBody({coins:coins,school_rating:rating}),"owner_id");
      if(choice.mood){var updated=G.students.map(function(s){return {id:s.id,class_id:s.class_id,full_name:s.full_name,personality:s.personality,diligence:s.diligence,mood:Math.max(0,Math.min(100,Number(s.mood)+choice.mood))}});await post("school_students",updated,"id")}
      if(choice.diligence){var diligent=G.students.slice().sort(function(){return Math.random()-.5}).slice(0,Math.max(1,Math.min(G.students.length,Number(choice.diligence.count||5)))).map(function(s){return {id:s.id,class_id:s.class_id,full_name:s.full_name,personality:s.personality,diligence:Math.max(1,Math.min(5,Number(s.diligence||3)+Number(choice.diligence.amount))),mood:s.mood}});if(diligent.length)await post("school_students",diligent,"id")}
      if(choice.fatigue){var rested=data.teachers.map(function(t){return {id:t.id,full_name:t.full_name,main_subject:t.main_subject,subject_id:t.subject_id||null,strictness:t.strictness,fatigue:Math.max(0,Math.min(100,Number(t.fatigue||0)+Number(choice.fatigue))),integrity:t.integrity||4}});if(rested.length)await post("school_teachers",rested,"id")}
      await loadAll();showToast("Ваше решение сохранено.")
    }catch(e){showToast(e.message)}
  }
  async function upgrade(which){
    var cost=which==="library"?100:which==="gym"?120:150;if(Number(G.game.coins)<cost){showToast("Пока не хватает монет.");return}
    var body=gameBody({coins:Number(G.game.coins)-cost,school_rating:Math.min(100,Number(G.game.school_rating)+5),library_level:Number(G.game.library_level)+(which==="library"?1:0),gym_level:Number(G.game.gym_level)+(which==="gym"?1:0),teacher_lounge_level:Number(G.game.teacher_lounge_level||0)+(which==="lounge"?1:0)});
    try{await post("school_game_state",body,"owner_id");await loadAll();showToast("Школа стала лучше!")}catch(e){showToast(e.message)}
  }
  async function saveHomework(e){
    e.preventDefault();var subjectId=$("homeworkSubject").value,teacher=data.teachers.find(function(t){return t.subject_id===subjectId});if(!teacher){showToast("Сначала назначьте учителя этому предмету в разделе «Учителя».");return}var body={class_id:$("homeworkClass").value,subject_id:subjectId,teacher_id:teacher.id,title:$("homeworkTitle").value.trim(),description:$("homeworkDescription").value.trim(),due_date:$("homeworkDue").value};
    try{await post("school_homework",body);e.target.reset();$("homeworkDue").value=today();await loadAll();showToast("Домашнее задание выдано.")}catch(err){showToast(err.message)}
  }
  async function saveTest(e){
    e.preventDefault();var subjectId=$("testSubject").value,teacher=data.teachers.find(function(t){return t.subject_id===subjectId});if(!teacher){showToast("Сначала назначьте учителя этому предмету в разделе «Учителя».");return}var body={class_id:$("testClass").value,subject_id:subjectId,teacher_id:teacher.id,test_type:$("testType").value,title:$("testTitle").value.trim(),test_date:$("testDate").value,notes:$("testNotes").value.trim()};
    try{await post("school_tests",body);e.target.reset();$("testDate").value=today();await loadAll();showToast("Контрольная добавлена в календарь.")}catch(err){showToast(err.message)}
  }
  function openStudent(id){
    var st=G.students.find(function(s){return s.id===id});if(!st)return;
    var record=statsStudent(st),perSubject=data.subjects.map(function(sub){var values=record.marks.filter(function(g){return g.subject_id===sub.id}).map(function(g){return g.value});return values.length?'<li>'+esc(sub.name)+': '+avg(values).toFixed(2)+' ('+values.length+' оценок)</li>':""}).join("");
    var works=G.submissions.filter(function(x){return x.student_id===id}),completed=works.filter(function(x){return x.answer}).length;
    $("studentDetail").innerHTML='<div class="profile-stats"><b>'+esc(st.full_name)+'</b><span>Класс: '+esc((data.classes.find(function(c){return c.id===st.class_id})||{}).name||"")+'</span><span>Средний балл: '+(record.mean===null?"—":record.mean.toFixed(2))+'</span><span>Пропуски: '+record.abs+' · опоздания: '+record.late+'</span><span>Характер: '+esc(st.personality)+'</span><span>Старательность: '+st.diligence+'/5 · настроение: '+st.mood+'/100</span><span>Домашних ответов: '+completed+'</span></div><h3>Средний балл по предметам</h3><ul>'+perSubject+'</ul>';
  }
  async function remove(table,id){if(!confirm("Удалить эту запись?"))return;try{await api(table+"?id=eq."+encodeURIComponent(id),{method:"DELETE"});await loadAll();showToast("Запись удалена.")}catch(e){showToast(e.message)}}
  document.addEventListener("submit",function(e){if(e.target.id==="homeworkForm")saveHomework(e);if(e.target.id==="testForm")saveTest(e);if(e.target.id==="disciplineForm")submitDiscipline(e)});
  document.addEventListener("change",function(e){if(e.target.id==="teacherJournalSelect")renderTeacherJournal();if(e.target.id==="disciplinePersonType")renderDiscipline()});
  document.addEventListener("change",function(e){if(e.target.id==="autoLessonMarks"&&G.game){post("school_game_state",gameBody({auto_lessons:e.target.checked}),"owner_id").then(loadAll).then(function(){showToast("Настройка автоматических оценок сохранена.")}).catch(function(err){showToast(err.message)})}});
  document.addEventListener("click",function(e){
    var b=e.target.closest("[data-generate-hw]");if(b)generateHomework(b.dataset.generateHw);
    b=e.target.closest("[data-save-sub]");if(b)saveSubmission(b.dataset.saveSub);
    b=e.target.closest("[data-delete-homework]");if(b)remove("school_homework",b.dataset.deleteHomework);
    b=e.target.closest("[data-delete-test]");if(b)remove("school_tests",b.dataset.deleteTest);
    b=e.target.closest("[data-delete-exception]");if(b)remove("school_schedule_exceptions",b.dataset.deleteException);
    b=e.target.closest("[data-review-grade]");if(b)reviewGrade(b.dataset.reviewGrade,b.dataset.reviewStatus);
    b=e.target.closest("[data-student-stats]");if(b)openStudent(b.dataset.studentStats);
    b=e.target.closest("[data-event-choice]");if(b)chooseEvent(Number(b.dataset.eventChoice),b.dataset.eventId);
    b=e.target.closest("[data-upgrade]");if(b)upgrade(b.dataset.upgrade);
  });
  $("nextDayButton").addEventListener("click",nextDay);
  $("homeworkDue").value=today();$("testDate").value=today();
  window.schoolGame={afterBaseLoad:afterBaseLoad,render:render,viewChanged:function(v){if(v==="teachers")renderTeacherJournal()},cancelLesson:cancelLesson,replaceLesson:replaceLesson,issueFine:issueFine,issueFines:issueFines};
})();


