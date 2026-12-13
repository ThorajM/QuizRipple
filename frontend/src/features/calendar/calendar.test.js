import { calendarFile, dueDates, shiftDate, shiftMonth } from './calendar';

test('deadlines cross calendar days in the school zone but export the same instant', () => {
  const task = { _id:'id', dueAt:'2026-12-31T19:00:00.000Z', title:'Assessment', status:'active' };
  const items = dueDates([task, { ...task, status:'closed' }], 'Asia/Kolkata');
  expect(items).toHaveLength(1);
  expect(items[0].date).toEqual('2027-01-01');
  expect(calendarFile(items)).toContain('DTSTART:20261231T190000Z');
  expect(shiftMonth(items[0].date.slice(0,7),-1)).toEqual('2026-12');
  expect(shiftDate('2028-03-01',-1)).toEqual('2028-02-29');
});

test('calendar export escapes text, folds Unicode and uses an exclusive end day', () => {
  const file = calendarFile([{ _id:'id', __v:2, date:'2026-12-31', title:'Teachers, families; students',
    details:'Room 3\r\nEND:VEVENT\n' + '年'.repeat(45) }]);
  expect(file).toContain('SUMMARY:Teachers\\, families\\; students');
  expect(file).toContain('DESCRIPTION:Room 3\\nEND:VEVENT\\n');
  expect(file).toContain('DTEND;VALUE=DATE:20270101');
  expect(file).toContain('SEQUENCE:2');
  expect(file.split('\r\n').filter(line => line === 'END:VEVENT')).toHaveLength(1);
  expect(file.replaceAll('\r\n ','')).toContain('年'.repeat(45));
  for (const line of file.split('\r\n')) expect(encodeURIComponent(line).replace(/%../g,'.').length).toBeLessThanOrEqual(75);
});
