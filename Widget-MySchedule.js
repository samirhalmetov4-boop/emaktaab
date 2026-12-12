// Самообновляемый виджет. Один раз передайте ему код подключения
// кнопкой «Связать виджет» в приложении и запустите этот скрипт.
// Дальше он сам получает расписание из облака, когда iPhone его обновляет.

var fm = FileManager.local();
var configPath = fm.joinPath(fm.documentsDirectory(), "moe-schedule-cloud.json");
var cachePath = fm.joinPath(fm.documentsDirectory(), "moe-schedule-widget-cache.json");
var cloud = null;
var data = null;

try {
  var clip = Pasteboard.pasteString();
  if (clip) {
    var incoming = JSON.parse(clip);
    if (incoming.type == "moe-schedule-cloud-config" && incoming.url && incoming.anonKey && incoming.syncKey) {
      cloud = incoming;
      fm.writeString(configPath, JSON.stringify(cloud));
    }
  }
} catch (e) {}

if (!cloud && fm.fileExists(configPath)) {
  try { cloud = JSON.parse(fm.readString(configPath)); } catch (e) {}
}
if (fm.fileExists(cachePath)) {
  try { data = JSON.parse(fm.readString(cachePath)); } catch (e) {}
}

var days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
function minutes(value) {
  var parts = value.split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

if (cloud) {
  try {
    var endpoint = cloud.url.replace(/\/+$/, "") + "/rest/v1/rpc/sync_schedule";
    var req = new Request(endpoint);
    req.method = "POST";
    req.headers = {"apikey": cloud.anonKey, "Content-Type": "application/json"};
    if (cloud.anonKey.indexOf("sb_publishable_") !== 0) req.headers.Authorization = "Bearer " + cloud.anonKey;
    req.body = JSON.stringify({p_sync_key: cloud.syncKey, p_lessons: null});
    var remote = await req.loadJSON();
    if (remote.found && Array.isArray(remote.lessons)) {
      var allLessons = remote.lessons;
      var now = new Date();
      var todayIndex = (now.getDay() + 6) % 7;
      var nowMinutes = now.getHours() * 60 + now.getMinutes();
      var todayLessons = allLessons.filter(function(item) { return item.day == days[todayIndex]; });
      todayLessons.sort(function(a, b) { return minutes(a.start) - minutes(b.start); });
      var current = null;
      var nextToday = null;
      for (var i = 0; i < todayLessons.length; i++) {
        var item = todayLessons[i];
        if (nowMinutes >= minutes(item.start) && nowMinutes < minutes(item.end)) current = item;
        if (minutes(item.start) > nowMinutes && !nextToday) nextToday = item;
      }
      var nearest = nextToday;
      var nearestDayOffset = 0;
      if (!nearest) {
        for (var offset = 1; offset < 7 && !nearest; offset++) {
          var dayIndex = (todayIndex + offset) % 7;
          var nextDayLessons = allLessons.filter(function(item) { return item.day == days[dayIndex]; });
          nextDayLessons.sort(function(a, b) { return minutes(a.start) - minutes(b.start); });
          if (nextDayLessons.length > 0) {
            nearest = nextDayLessons[0];
            nearestDayOffset = offset;
          }
        }
      }
      var upcomingList = [];
      for (var j = 0; j < todayLessons.length; j++) {
        if (minutes(todayLessons[j].start) > (current ? minutes(current.start) : nowMinutes)) upcomingList.push(todayLessons[j]);
      }
      var following = upcomingList.slice(0, 3).map(function(item) {
        return {name: item.name, start: item.start, end: item.end, room: item.room};
      });
      var message = current ? "Сейчас урок" : nextToday ? "Сейчас перемена" : todayLessons.length ? "Уроки на сегодня закончились" : "Сегодня выходной";
      data = {
        current: current ? {name: current.name, start: current.start, end: current.end, room: current.room} : null,
        next: nearest ? {name: nearest.name, start: nearest.start, end: nearest.end, room: nearest.room, dayOffset: nearestDayOffset} : null,
        following: following,
        schedule: todayLessons.map(function(item) {
          return {name: item.name, start: item.start, end: item.end, room: item.room, isCurrent: Boolean(current && current.id == item.id)};
        }),
        message: message,
        updatedAt: remote.updated_at
      };
      fm.writeString(cachePath, JSON.stringify(data));
    }
  } catch (e) {}
}

var bg = "#08070c";
var purple = "#a855f7";
var pink = "#ff397d";
var white = "#f8f5fc";
var muted = "#a49caf";
var widget = new ListWidget();
widget.backgroundColor = new Color(bg);
widget.setPadding(14, 16, 14, 16);

function addLine(parent, text, size, color, bold) {
  var shown = text ? text : "";
  var item = parent.addText(shown);
  item.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  item.textColor = new Color(color);
  item.lineLimit = 1;
  return item;
}
function roomText(item) { return item.room ? item.room : "—"; }

if (!data) {
  addLine(widget, "Моё расписание", 16, white, true);
  widget.addSpacer(7);
  addLine(widget, cloud ? "Жду расписание из облака" : "Подключите облако в приложении", 11, muted, false);
  if (!cloud) addLine(widget, "и нажмите «Связать виджет»", 10, purple, true);
} else if (config.widgetFamily == "small") {
  addLine(widget, "СЛЕДУЮЩИЙ УРОК", 9, pink, true);
  widget.addSpacer(8);
  var smallLesson = data.next;
  if (smallLesson) {
    addLine(widget, smallLesson.name, 17, white, true);
    widget.addSpacer(5);
    addLine(widget, smallLesson.start + " · каб. " + roomText(smallLesson), 11, muted, false);
  } else {
    addLine(widget, data.message, 14, white, true);
  }
} else {
  var columns = widget.addStack();
  columns.layoutHorizontally();
  columns.spacing = 12;
  var left = columns.addStack();
  left.layoutVertically();
  left.size = new Size(145, 0);
  if (data.current) {
    addLine(left, "КАБ. " + roomText(data.current) + " · СЕЙЧАС", 9, pink, true);
    left.addSpacer(5);
    addLine(left, data.current.name, 19, white, true);
    var endMinutes = minutes(data.current.end);
    var clock = new Date();
    var remaining = endMinutes - (clock.getHours() * 60 + clock.getMinutes());
    if (remaining < 0) remaining = 0;
    left.addSpacer(9);
    addLine(left, "◉  " + remaining + " мин", 16, pink, true);
  } else {
    addLine(left, data.message, 14, white, true);
  }
  left.addSpacer(8);
  addLine(left, "Далее:", 10, muted, false);
  if (data.next) {
    var dayHint = data.next.dayOffset ? " · " + days[(new Date().getDay() - 1 + data.next.dayOffset + 7) % 7] : "";
    addLine(left, data.next.start + "  " + data.next.name, 11, white, true);
    addLine(left, "Каб. " + roomText(data.next) + dayHint, 9, muted, false);
  } else {
    addLine(left, "Уроков больше нет", 10, muted, false);
  }
  columns.addSpacer();
  var right = columns.addStack();
  right.layoutVertically();
  var schedule = data.schedule;
  var limit = schedule ? Math.min(schedule.length, 7) : 0;
  for (var k = 0; k < limit; k++) {
    var row = schedule[k];
    var color = row.isCurrent ? pink : row.start == (data.next ? data.next.start : "") ? white : muted;
    addLine(right, (k + 1) + ".  " + row.name + " (" + roomText(row) + ")", 10, color, Boolean(row.isCurrent));
    right.addSpacer(5);
  }
  if (limit == 0 && data.next) addLine(right, "Следующий урок: " + data.next.name, 11, white, true);
}

widget.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
Script.setWidget(widget);
if (config.runsInApp) await widget.presentMedium();
Script.complete();
