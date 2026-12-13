export function schoolDay(zone = 'UTC', instant = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone:zone || 'UTC', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(instant);
  return ['year','month','day'].map(type => parts.find(item => item.type === type).value).join('-');
}

export const dateLabel = (date, options = { day:'numeric', month:'short', year:'numeric' }) =>
  new Date(date).toLocaleDateString('en-GB', { ...options, timeZone:'UTC' });

export function shiftDate(date, days) {
  return new Date(Date.parse(date) + 86400000 * days).toISOString().slice(0,10);
}

export function shiftMonth(month, delta) {
  const start = new Date(month + '-01');
  start.setUTCMonth(start.getUTCMonth() + delta);
  return start.toISOString().slice(0,7);
}

// Only use the assignment records already scoped to this user's workspace.
export function dueDates(assignments, timeZone) {
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone:timeZone || 'UTC', hour:'2-digit', minute:'2-digit', timeZoneName:'short' });
  return assignments.filter(item => item.status === 'active' && Number.isFinite(Date.parse(item.dueAt)))
    .map(item => {
      const due = new Date(item.dueAt);
      return { _id:'assessment-' + item._id, __v:item.__v || 0, title:item.title, kind:'Deadline',
        date:schoolDay(timeZone, due), dueAt:item.dueAt, submitted:item.submitted,
        details:(item.submitted ? 'Submitted · ' : 'Assessment due · ') + clock.format(due) };
    });
}

export const orderEvents = (a,b) => a.date.localeCompare(b.date) || (a.dueAt || '').localeCompare(b.dueAt || '') || a.title.localeCompare(b.title);
const utcStamp = date => date.toISOString().replace(/[-:]|\.\d{3}/g,'');

// All-day events use a floating calendar date and an exclusive end date.
function escapeText(text) {
  return String(text || '').replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g, value => '\\' + value);
}
function fold(line) {
  let length = 0, value = '';
  for (const char of line) {
    const size = encodeURIComponent(char).replace(/%../g, '.').length;
    if (length + size > 75) { value += '\r\n '; length = 1; }
    length += size;
    value += char;
  }
  return value;
}
export function calendarFile(events) {
  const stamp = utcStamp(new Date());
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SchoolSphere//School Calendar//EN'];
  for (const item of events) {
    lines.push('BEGIN:VEVENT', 'UID:' + item._id + '@schoolsphere', 'SEQUENCE:' + item.__v, 'DTSTAMP:' + stamp,
      ...(item.dueAt ? ['DTSTART:' + utcStamp(new Date(item.dueAt))] : [
        'DTSTART;VALUE=DATE:' + item.date.replaceAll('-',''),
        'DTEND;VALUE=DATE:' + shiftDate(item.date,1).replaceAll('-','')
      ]),
      'SUMMARY:' + escapeText(item.title), 'LOCATION:' + escapeText(item.location),
      'DESCRIPTION:' + escapeText(item.details), 'END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
