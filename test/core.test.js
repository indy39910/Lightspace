const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');
const { colourEnrolments } = require('./fixtures.js');

test('visit summary counts changes from the saved snapshot', () => {
  const at = Date.parse('2026-11-30T06:00:00Z');
  const same = { ou: 1, title: 'Old deadline', at: '2026-12-01T05:00:00Z' };
  const added = { ...same, title: 'New deadline' };
  const snapshot = {
    news: [{ at: '2026-11-30T06:01:00Z' }, { at: '2026-11-30T06:00:00Z' }],
    newFileCount: 9,
    deadlines: [same, added, added],
    grades: { 1: [{ id: '1' }, { id: '2', released: '2026-11-30T06:02:00Z' }],
      3: [{ id: '2', released: '2026-11-30T05:00:00Z' }, { id: '3' }] },
    feedbackCount: 2,
  };
  assert.equal(C.sinceLastVisit(null, snapshot), null);
  assert.deepEqual(C.sinceLastVisit({ at, deadlineIds: [C.calendarId(same)], gradeIds: { 1: ['1'] } }, snapshot),
    { announcements: 1, files: 9, deadlines: 1, grades: 1, gradeCourses: [{ ou: '1', count: 1 }], feedback: 2 });
});

test('next assessments exclude completed, hidden and past items and show Singapore timing', () => {
  const assignment = (title, day, time = '10:00') => ({ ou: 1, title, day, kind: 'assignment', role: 'due', at: day + 'T' + time + ':00+08:00' });
  const now = Date.parse('2026-11-30T18:00:00+08:00');
  const today = '2026-11-30';
  const ignored = assignment('Locally done', today);
  const result = C.nextAssessments([
    assignment('Later', '2026-12-03'),
    { ...assignment('Submitted', today), submitted: true },
    { ...assignment('Hidden', today), ou: 3 },
    assignment('Yesterday', '2026-11-29'),
    ignored,
    assignment('Tomorrow', '2026-12-01', '08:00'),
    assignment('Today', today, '23:59'),
    { ou: 2, title: 'Practical', start: today, end: '2026-12-04', sourceNewsId: 5 },
  ], today, { now, limit: 4, done: new Set([C.doneKey(ignored)]), hidden: new Set([3]) });
  assert.deepEqual(result.map((item) => [item.title, item.when]), [
    ['Practical', 'Now · ends Fri 4 Dec'], ['Today', 'Today · due 23:59'],
    ['Tomorrow', 'in 14 h · Tue 1 Dec'], ['Later', 'in 3 days · Thu 3 Dec'],
  ]);
});

test('semester colours are distinct for six and seven courses and stable in legacy data', () => {
  const courses = C.normalizeCourses(colourEnrolments);
  const colours = (groups) => Object.fromEntries(groups.flatMap((s) => s.courses.map((c) => [c.id, c.color])));
  const groups = C.groupBySemester(courses);
  assert.deepEqual(groups.map((s) => new Set(s.courses.map((c) => c.color)).size), [6, 7]);
  assert.deepEqual(C.normalizeCourses([...colourEnrolments].reverse()).map((c) => c.color), courses.map((c) => c.color).reverse());
  const old = courses.map((c) => ({ ...c, color: '#000000' })).reverse();
  assert.deepEqual(colours(C.groupBySemester(old)), colours(groups));
  assert.equal(old[0].color, '#000000');
  const override = { 200182: '26S1' };
  const moved = C.groupBySemester(old, override);
  assert.deepEqual(moved.map((s) => new Set(s.courses.map((c) => c.color)).size), [5, 8]);
  assert.ok(moved[1].courses.some((c) => c.id === 200182));
  assert.deepEqual(colours(C.groupBySemester(courses, override)), colours(moved));
});

test('palette overflow wraps in code order, with stable numeric course-ID ties', () => {
  const courses = Array.from({ length: 10 }, (_, i) => ({ id: 500 + i, code: i < 2 ? 'SAME' : 'ZZ',
    semester: C.parseSemester('26S2', '') }));
  const [{ courses: colored }] = C.groupBySemester([...courses].reverse());
  assert.deepEqual(colored.map((c) => c.id), courses.map((c) => c.id));
  assert.equal(new Set(colored.slice(0, 8).map((c) => c.color)).size, 8);
  assert.equal(colored[8].color, colored[0].color);
  assert.equal(colored[9].color, colored[1].color);
});

test('search ranks title matches first and escapes highlighted input', () => {
  const entries = [
    { title: 'Course announcements', body: 'Take Test 1' },
    { title: 'TEST guide', body: 'Test 1 comes next' },
    { title: 'Test 1 preparation' },
    { title: 'Test 10 preparation' },
  ];
  assert.deepEqual(C.rankSearch(entries, 'test 1'), [entries[2], entries[1], entries[0]]);
  assert.equal(C.highlightSearch('<Test & "practice">', 'test prac'), '&lt;<mark>Test</mark> &amp; &quot;<mark>prac</mark>tice&quot;&gt;');
});

test('announcement assessments resolve the five documented date phrasings', () => {
  const titles = [
    'Notice: Week 7 Lab Test 2 logistics',
    'Week 6: Study guide for Week 7 Practical Quiz 2 (20%)',
    'Workshop Test 2 takes place next week (30 November 2026 to 4 December 2026)',
    'ICA 2',
    'Online quiz (10%) instructions (Week 8)',
  ];
  const news = titles.map((title, i) => ({ ou: 7, id: i + 1, title, text: i === 3 ?
    'The skills assessment begins this week. Lab groups will be assessed between week 6 to week 9.' : '' }));
  const found = C.findDatesInAnnouncements(news, '2026-10-19');
  assert.deepEqual(found.map((d) => [d.ou, d.sourceNewsId, d.title, d.start, d.end]), [
    [7, 1, titles[0], '2026-11-30', '2026-12-04'],
    [7, 2, titles[1], '2026-11-30', '2026-12-04'],
    [7, 3, titles[2], '2026-11-30', '2026-12-04'],
    [7, 4, titles[3], '2026-11-23', '2026-12-18'],
    [7, 5, titles[4], '2026-12-07', '2026-12-11'],
  ]);
  assert.deepEqual(C.findDatesInAnnouncements(news, undefined).map((d) => d.sourceNewsId), [3]);
  assert.equal(C.findDatesInAnnouncements([{ ...news[2], title: 'Week 2 quiz (30 November 2026 to 4 December 2026)' }], '2026-10-19')[0].start, '2026-11-30');
  assert.deepEqual(C.findDatesInAnnouncements([{ ...news[0], title: 'The test is next week', at: '2026-12-01' }], '2026-10-19'),
    [{ ou: 7, title: 'The test is next week', start: '2026-12-07', end: '2026-12-11', approx: true, phrase: 'next week', sourceNewsId: 1 }]);
  assert.deepEqual(C.parseWeek('Test 31 Feb 2026 to 4 Mar 2026'), {});
});

test('announcement single dates use Singapore days, local time and dated Brightspace deduplication', () => {
  const examples = [
    ['Lab report submission due 16 Dec 2026, 23:59.', '2026-11-20', '2026-12-16', '23:59'],
    ['Please submit by 11.59pm on 4th December.', '2026-11-20', '2026-12-04', '23:59'],
    ['Presentation on 7 Jan', '2026-12-15', '2027-01-07'],
    ['Slides for 16 Dec are uploaded', '2026-11-20'],
    ['Quiz this Friday', '2026-11-20', '2026-11-20'],
    ['Week 5 practice slides uploaded', '2026-11-20'],
    ['Assignment due 15 Nov', '2026-11-20'],
    ['Assignment details https://example.invalid/assignment/16-Dec', '2026-11-20'],
    ['Assignment due 16 Dec 2359', '2026-11-20', '2026-12-16', '23:59'],
  ];
  for (const [title, at, day, time] of examples) {
    const news = [{ ou: 2, id: 5, title, at }];
    const items = C.findDatesInAnnouncements(news, null);
    if (!day) { assert.deepEqual(items, [], title); continue; }
    const [{ phrase, ...item }] = items;
    assert.ok(phrase && title.includes(phrase), title);
    assert.deepEqual([item], [{ ou: 2, title, start: day, end: day, sourceNewsId: 5, ...(time && { time }) }], title);
  }
  const news = [{ ou: 2, id: 5, title: 'Lab report submission due 16 Dec 2026', at: '2026-11-20' }];
  assert.deepEqual(C.findDatesInAnnouncements(news, null, [{ ou: 2, title: 'Lab report', day: '2026-12-16' }]), []);
  assert.equal(C.findDatesInAnnouncements([{ ...news[0], text: 'Lab due 17 Dec. Lab due 18 Dec. Lab due 19 Dec.' }], null).length, 3);
  const [item] = C.findDatesInAnnouncements(news, null);
  assert.match(C.calendarICS([{ ...item, time: '07:59' }]), /DTSTART:20261215T235900Z/);
  assert.match(C.calendarICS([item]), /DTSTART;VALUE=DATE:20261216/);
});

test('announcement weekdays and relative days use the Singapore publication date', () => {
  const examples = [
    ['Quiz this Friday, 2pm', '2026-12-04', '14:00', 'this Friday, 2pm'],
    ['Quiz on Friday', '2026-12-04'],
    ['Quiz coming Wednesday', '2026-12-09'],
    ['Quiz next Friday', '2026-12-11'],
    ['Quiz today at noon', '2026-12-03', '12:00', 'today at noon'],
    ['Quiz tonight at 11.59 pm', '2026-12-03', '23:59'],
    ['Quiz tomorrow at 2359hrs', '2026-12-04', '23:59'],
    ['Test by midnight Friday', '2026-12-04', '23:59', 'midnight Friday'],
    ['Test last Friday'],
    ['Slides will be available on Friday'],
  ];
  const find = (title, at = '2026-12-02T16:00:00Z') => C.findDatesInAnnouncements([{ ou: 200111, id: 20, title, at }], null);
  for (const [title, day, time, phrase] of examples) {
    const [result] = find(title);
    assert.equal(result?.start, day, title);
    assert.equal(result?.time, time, title);
    if (phrase) assert.equal(result.phrase, phrase);
  }
  assert.equal(find('Quiz Fri', '2026-12-30T01:00:00Z')[0].start, '2027-01-01');
  assert.equal(find('Quiz Fri', '2026-12-05')[0].start, '2026-12-11');
  const [week] = find('There is a quiz this week');
  assert.deepEqual([week.start, week.end, week.approx, week.phrase], ['2026-11-30', '2026-12-04', true, 'this week']);
  assert.deepEqual(find('There is a quiz this week', '2026-12-05'), []);
});

test('standalone weekday abbreviations in announcements require a capital letter', () => {
  const find = (title) => C.findDatesInAnnouncements([{ ou: 200111, id: 23, title, at: '2026-12-01' }], null);
  for (const wording of [
    'Students who sat the test',
    'Students who sat the test last week',
    'Bring your laptop, we will sun-dry the samples before the lab',
    'Quiz on sat', 'Quiz this sat', 'Quiz next sat', 'Quiz coming sat',
  ]) assert.deepEqual(find(wording), [], wording);

  const [abbreviated] = find('Quiz on Sat 2pm');
  assert.deepEqual([abbreviated.start, abbreviated.time], ['2026-12-05', '14:00']);
  assert.equal(find('quiz this saturday')[0].start, '2026-12-05');
});

test('announcement weekdays tied to a teaching week require a known week and cannot be in the past', () => {
  for (const wording of ['Friday of Week 8', 'Week 8 Friday', 'Week 8 (Fri)', 'Week 8 (fri)']) {
    const news = [{ ou: 200111, id: 21, title: 'Quiz ' + wording, at: '2026-12-03' }];
    assert.deepEqual(C.findDatesInAnnouncements(news, null), [], wording);
    const [item] = C.findDatesInAnnouncements(news, '2026-10-19');
    assert.deepEqual([item.start, item.end, item.phrase], ['2026-12-11', '2026-12-11', wording]);
    assert.deepEqual(C.findDatesInAnnouncements([{ ...news[0], at: '2026-12-12' }], '2026-10-19'), []);
  }
});

test('announcement numeric dates are day-first and reject scores, versions, and URLs', () => {
  const find = (text) => C.findDatesInAnnouncements([{ ou: 200111, id: 22, title: 'Schedule', at: '2026-12-01', text }], null);
  for (const date of ['16/12', '16/12/2026', '16-12-26', '16.12.2026', 'Dec 16', 'December 16th', 'Dec. 16']) {
    const [item] = find('The assignment is due ' + date + ' at 2pm.');
    assert.deepEqual([item.start, item.time, item.phrase], ['2026-12-16', '14:00', date + ' at 2pm']);
  }
  for (const text of [
    'Quiz score 1/2', 'Quiz 30/40 marks', 'Quiz 4/10 marks', 'Test results 16/12 points',
    'Assignment v1.2', 'Assignment version 16.12.2026', 'Assignment due 32/12', 'Assignment due 16/13',
    'Assignment due 31/02/2027', 'Assignment due 16/12/2025', 'Assignment details at https://example.invalid/16/12/2026',
    'Assignment details at /quiz/16/12/2026', 'Assignment on Friday, 20 November 2026',
  ]) assert.deepEqual(find(text), [], text);
  const [item] = find('The quiz starts this Friday after the introductory announcements and a short practice briefing at 2pm.');
  assert.equal(item.phrase, 'this Friday');
  assert.equal(item.time, '14:00');
});

test('feedback counts unseen assignment rows and subtracts all visible rows from Brightspace totals', () => {
  const first = { ou: 200111, kind: 'assignment', title: 'Sample assignment', day: '2026-12-04', hasFeedback: true };
  const second = { ...first, title: 'Sample project' };
  const deadlines = [first, second, { ...first, ou: 200112 }, { ...first, ou: 200113, hasFeedback: false }, { ...first, ou: 200113, kind: 'quiz' }];
  const seen = new Set([C.doneKey(first)]);
  const updates = { 200111: { feedback: 4 }, 200113: { feedback: 2 }, 200114: { feedback: 0 } };
  assert.deepEqual(C.feedbackCounts(deadlines, seen, updates), {
    200111: { items: 1, more: 2 },
    200112: { items: 1, more: 0 },
    200113: { items: 0, more: 2 },
    200114: { items: 0, more: 0 },
  });
  assert.deepEqual(C.feedbackCounts([first], seen, { 200111: { feedback: 0 } }), { 200111: { items: 0, more: 0 } });
  assert.deepEqual(C.feedbackCounts(), {});
});

test('ICS exports Singapore date ranges in UTC with escaped fields and stable UIDs', () => {
  const item = { ou: 1, title: 'Test, part 1; bring a \\ ruler\nRoom A', start: '2026-11-30', end: '2026-12-04', sourceNewsId: 2 };
  const event = { ou: 2, title: 'Boundary', at: '2026-12-04T16:00:00Z', day: '2026-12-05' };
  const result = C.calendarICS([item, event], new Date('2026-11-30T00:00:00Z'));
  assert.match(result, /^BEGIN:VCALENDAR\r\n/);
  assert.ok(result.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!result.replace(/\r\n/g, '').includes('\n'));
  assert.match(result, /DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261205/);
  assert.match(result, /DTSTART:20261204T160000Z\r\nSUMMARY:Boundary/);
  assert.ok(result.includes('SUMMARY:Test\\, part 1\\; bring a \\\\ ruler\\nRoom A'));
  const unfolded = (ics) => ics.replace(/\r\n /g, '').match(/UID:[^\r]+/)[0];
  assert.equal(unfolded(result), unfolded(C.calendarICS([item], new Date('2026-12-01T00:00:00Z'))));
  assert.ok(result.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
});

test('grades only expose fields explicitly permitted for that released item', () => {
  const values = [1, 2, 3].map((id) => ({ GradeObjectIdentifier: id, GradeObjectName: 'Exercise ' + id,
    DisplayedGrade: 'Pass', PointsNumerator: 0, PointsDenominator: 4, WeightedNumerator: 0, WeightedDenominator: 2 }));
  const result = C.releasedGrades(values,
    [{ Id: 1, DisplayPointsToUsers: true, DisplayWeightToUsers: false },
      { Id: 2, DisplayWeightToUsers: true, Grades: [{ Id: 2 }] }],
    [{ Id: 1, CategoryId: 1 }, { Id: 3, CategoryId: 99 }, { Id: 4 }, { Id: 5, GradeType: 'FinalCalculated' }],
    { DisplayedGrade: 'B', ReleasedDate: '2026-11-28T16:05:00Z' });
  assert.deepEqual(result.rows.map((r) => [r.displayed, r.points, r.weight]), [
    ['Pass', [0, 4], null], ['Pass', null, [0, 2]], ['Pass', null, null],
  ]);
  assert.equal(result.more, 1);
  assert.equal(result.final, 'B');
  assert.equal(C.releasedGrades([], [], [], null).final, null);
  assert.equal(C.releasedGrades([], [], [], { DisplayedGrade: 'B' }).final, 'B');
});

test('a Sunday-to-Tuesday Singapore quiz intersects both weeks once', () => {
  const quiz = { opensAt: '2026-11-28T16:00:00Z', at: '2026-12-01T02:00:00Z' };
  for (const day of ['2026-11-29', '2026-11-30']) {
    const monday = C.weekStart(day);
    assert.equal([quiz].filter((item) => C.intersectsDays(item, monday, C.addDays(monday, 6))).length, 1);
  }
  assert.equal(C.intersectsDays(quiz, '2026-12-07', '2026-12-13'), false);
});

test('semester from code / name', () => {
  assert.equal(C.parseSemester('26S2-AB1C55', '').key, '26S2');
  assert.equal(C.parseSemester('', '26S1-AB1C56 - CIRCUIT').label, 'AY2026 · Semester 1');
  assert.equal(C.parseSemester('RES-CAMPUS', 'RES-CAMPUS - CAMPUS RESOURCES').key, 'other');
  assert.equal(C.parseSemester('RES-CLUB01', 'RES-CLUB01 - Club resources').key, 'other');
});

test('course name cleanup', () => {
  assert.deepEqual(C.parseCourseName('26S2-AB1C55 - DATA ANALYSIS'), { code: 'AB1C55', title: 'Data Analysis' });
  assert.deepEqual(C.parseCourseName('26S2-AB1C54 - IOT PROTOTYPE DEVELOPMENT'), { code: 'AB1C54', title: 'IoT Prototype Development' });
  assert.equal(C.parseCourseName('26S1-AB1C56 - CIRCUIT BUILDING WITH TROUBLESHOOTING').title, 'Circuit Building with Troubleshooting');
  assert.equal(C.parseCourseName('26S2-AB1C53 - PRODUCT MODELLING & PROTOTYPING').title, 'Product Modelling & Prototyping');
  assert.equal(C.parseCourseName('Orientation Resources', 'RES-ORIENT').title, 'Orientation Resources');
});

test('group by semester, newest first, other last, overrides', () => {
  const items = [
    { OrgUnit: { Id: 1, Name: '26S1-AB1C56 - A', Code: '26S1-AB1C56' }, Access: { StartDate: '2026-03-21T00:00:00Z' } },
    { OrgUnit: { Id: 2, Name: '26S2-AB1C55 - DATA ANALYSIS', Code: '26S2-AB1C55' }, Access: { StartDate: '2026-09-18T00:00:00Z' } },
    { OrgUnit: { Id: 3, Name: 'Orientation Resources', Code: 'RES-ORIENT' }, Access: {} },
  ];
  const courses = C.normalizeCourses(items);
  const g = C.groupBySemester(courses);
  assert.deepEqual(g.map((s) => s.key), ['26S2', '26S1', 'other']);
  assert.equal(C.currentSemester(g, '2026-11-30T04:00:00Z').key, '26S2');
  assert.equal(C.currentSemester(g, '2026-05-01T04:00:00Z').key, '26S1');
  const g2 = C.groupBySemester(courses, { 3: '26S2' });
  assert.equal(g2.find((s) => s.key === '26S2').courses.length, 2);
});

test('week ranges from module titles', () => {
  assert.deepEqual(C.parseWeek('Week 1: Organising workshop records in spreadsheets (19 October 2026 to 23 October 2026)'),
    { week: 1, start: '2026-10-19', end: '2026-10-23' });
  assert.deepEqual(C.parseWeek('Week 3: Comparing measures in charts (2 Nov 2026 to 6 Nov 2026)'),
    { week: 3, start: '2026-11-02', end: '2026-11-06' });
  assert.deepEqual(C.parseWeek('Week 12: Digital Research (Independent Study, 4 Jan 2027 to 8 Jan 2027)'),
    { week: 12, start: '2027-01-04', end: '2027-01-08' });
  assert.deepEqual(C.parseWeek('Week 9 (28 Dec to 1 Jan 2027)'), { week: 9, start: '2026-12-28', end: '2027-01-01' });
  assert.deepEqual(C.parseWeek('Overview'), {});
});

test('SGT dates: 15:59Z is 23:59 local, same day', () => {
  assert.equal(C.dayKey('2026-12-16T15:59:59.000Z'), '2026-12-16');
  assert.equal(C.timeSGT('2026-12-16T15:59:59.000Z'), '23:59');
  assert.equal(C.dayKey('2026-12-16T16:30:00.000Z'), '2026-12-17');
  assert.equal(C.weekStart('2026-12-03'), '2026-11-30');
  assert.equal(C.relDays('2026-11-30', '2026-12-04'), 'in 4 days');
});

const TOC = { Modules: [
  { ModuleId: 10, Title: 'Learning Contents', Topics: [], Modules: [
    { ModuleId: 11, Title: 'Week 6: Organising Large Sample Data (23 Nov 2026 to 27 Nov 2026)', Modules: [], Topics: [
      { Identifier: 101, Title: 'Week 6 Sample Data', TypeIdentifier: 'File', Url: '/content/enforced/200120-26S2-AB1C55/Week 6 Sample Data.pdf', LastModifiedDate: '2026-11-20T01:00:00Z' },
      { Identifier: 102, Title: 'Self-Check Questions for Week 6', TypeIdentifier: 'Link', Url: '/d2l/common/dialogs/quickLink/quickLink.d2l?ou=200120&type=quiz' } ] },
    { ModuleId: 12, Title: 'Week 8: Plotting Sensor Readings (7 Dec 2026 to 11 Dec 2026)', Modules: [], Topics: [
      { Identifier: 103, Title: 'Week 8 Sensor Plot', TypeIdentifier: 'File', Url: '/content/enforced/x/Week%208%20Correlation.pdf' } ] } ] } ] };

test('toc normalisation, files, diff, this week', () => {
  const tree = C.normalizeToc(TOC, 200120);
  const files = C.flatten(tree, 'file');
  assert.equal(files.length, 2);
  assert.equal(files[0].ext, 'pdf');
  assert.equal(files[1].ext, 'pdf');
  assert.equal(C.flatten(tree, 'link')[0].href, '/d2l/le/content/200120/viewContent/102/View');
  const idx = C.fileIndex(files);
  assert.deepEqual(C.diffFiles(idx, files), []);
  assert.deepEqual(C.diffFiles(null, files), []);
  const changed = [{ ...files[0], modified: '2026-11-29T00:00:00Z' }, files[1], { id: 999, title: 'new', modified: '' }];
  assert.deepEqual(C.diffFiles(idx, changed).map((f) => f.id), [101, 999]);
  const w1 = C.semesterWeek1([tree]);
  assert.equal(w1, '2026-10-19');
  assert.equal(C.weekNumber(w1, '2026-11-30'), 7);
  const tw = C.thisWeek(tree, '2026-11-30', w1);
  assert.equal(tw.week, 7);
  assert.equal(tw.current, null);
  assert.equal(tw.next.id, 12);
  assert.equal(tw.latest.id, 11);
  assert.equal(C.thisWeek(tree, '2026-11-25', w1).current.id, 11);
});

test('calendar events: releases dropped, quiz windows and dropbox due kept', () => {
  const ev = (EventType, type, Title, extra = {}) => ({ OrgUnitId: 200111, Title, EventType, StartDateTime: '2026-12-16T15:59:00.000Z',
    EndDateTime: '2026-12-16T15:59:00.000Z', AssociatedEntity: { AssociatedEntityType: type, AssociatedEntityId: 55 }, ...extra });
  assert.equal(C.normalizeEvent(ev(2, 'D2L.LE.Content.ContentObject.TopicCO', 'Workshop 2 Solutions')), null);
  assert.equal(C.normalizeEvent(ev(3, 'D2L.LE.Content.ContentObject.ModuleCO', 'Week 3')), null);
  const due = C.normalizeEvent(ev(6, 'D2L.LE.Dropbox.Dropbox', 'Assignment 1'));
  assert.equal(due.kind, 'assignment'); assert.equal(due.role, 'due');
  assert.equal(due.href, '/d2l/lms/dropbox/user/folder_submit_files.d2l?db=55&ou=200111');
  const q = C.normalizeEvent(ev(2, 'D2L.LE.Quizzing.QuizSpecialAccess', 'Practice Quiz Group C'));
  assert.equal(q.kind, 'quiz'); assert.equal(q.role, 'opens');
});

test('merge: dropbox + calendar + myItems collapse to one, with submission status; stale and undated filtered', () => {
  const at = '2026-12-16T15:59:59.000Z';
  const cal = { source: 'calendar', ou: 200111, title: 'Assignment 1', kind: 'assignment', role: 'due', at: '2026-12-16T15:59:00.000Z', entityId: 7 };
  const my = C.normalizeMyItem({ OrgUnitId: '200111', ItemId: 310014, ItemName: 'Assignment 1', DueDate: at, ItemUrl: 'u' });
  const dbx = C.normalizeFolder({ Id: 7, Name: 'Assignment 1', DueDate: at }, 200111, [{ Submissions: [{ Id: 1 }], CompletionDate: null }]);
  const stale = C.normalizeFolder({ Id: 8, Name: 'Sports Lab 1', DueDate: '2023-02-06T15:59:59Z' }, 200122, []);
  const undated = C.normalizeFolder({ Id: 9, Name: 'Sports Lab 2', DueDate: null }, 200122, []);
  const out = C.mergeDeadlines([[cal], [my], [dbx, stale, undated]], { fromKey: '2026-09-18', toKey: '2027-04-30' });
  assert.equal(out.length, 1);
  assert.equal(out[0].source, 'dropbox');
  assert.equal(out[0].submitted, true);
  assert.equal(C.mergeDeadlines([[undated]], { keepUndated: true }).length, 1);
});

test('grouping for the Due panel', () => {
  const mk = (day, extra = {}) => ({ title: day, at: `${day}T08:00:00.000Z`, day, ...extra });
  const A = { kind: 'assignment', role: 'due', statusKnown: true };
  const g = C.groupDeadlines([mk('2026-11-27', A), mk('2026-11-26', { ...A, submitted: true }), mk('2026-12-03'), mk('2026-12-10'), mk('2027-01-20'), { title: 'x', at: null }], '2026-11-30');
  assert.deepEqual(g.past.map((x) => x.title), ['2026-11-27']);
  assert.deepEqual(g.week.map((x) => x.title), ['2026-12-03']);
  assert.deepEqual(g.soon.map((x) => x.title), ['2026-12-10']);
  assert.deepEqual(g.later.map((x) => x.title), ['2027-01-20']);
  assert.equal(g.undated.length, 1);
});

test('html helpers', () => {
  assert.equal(C.esc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  assert.equal(C.stripHtml('<p>Fixture&nbsp;reader notice</p><ul><li>Open the worksheet</li></ul>'), 'Fixture reader notice Open the worksheet');
});

test('undated "Week N" modules use the semester week map; long availability windows are ignored', () => {
  const calc = C.normalizeToc({ Modules: [{ ModuleId: 1, Title: 'Learning Content', Topics: [], Modules: [
    { ModuleId: 6, Title: 'Week 6 ', Topics: [], Modules: [] },
    { ModuleId: 7, Title: 'Week 7', Topics: [], Modules: [{ ModuleId: 71, Title: 'Video Lecture for Week 7', Topics: [], Modules: [] }] },
    { ModuleId: 8, Title: 'Week 8', Topics: [], Modules: [] } ] },
    { ModuleId: 9, Title: 'CAD practice recordings', StartDateTime: '2026-09-30T00:00:00Z', EndDateTime: '2027-03-31T00:00:00Z', Topics: [], Modules: [] },
    { ModuleId: 10, Title: 'Week-1: Workshop: Orthographic Views', Topics: [], Modules: [] } ] }, 1);
  const tw = C.thisWeek(calc, '2026-11-30', '2026-10-19');
  assert.equal(tw.current.id, 7);
  assert.equal(tw.next.id, 8);
  assert.equal(tw.latest.id, 6);
  assert.equal(C.flatten(calc, 'module').find((m) => m.id === 9).start, undefined);
  assert.equal(C.flatten(calc, 'module').find((m) => m.id === 10).week, 1);
  assert.equal(C.thisWeek(calc, '2026-11-30', null).current, null);
});

test('quiz opens/closes become one window; past quizzes and unknown-status items are not "missed"', () => {
  const q = (role, at) => ({ source: 'calendar', ou: 1, title: 'Practice Quiz Group C', kind: 'quiz', role, at, day: C.dayKey(at) });
  const w = C.pairWindows([q('opens', '2026-11-27T00:00:00Z'), q('closes', '2026-11-27T02:00:00Z')]);
  assert.equal(w.length, 1); assert.equal(w[0].role, 'window'); assert.equal(w[0].opensAt, '2026-11-27T00:00:00Z');
  const g = C.groupDeadlines([...w,
    { kind: 'assignment', role: 'due', statusKnown: false, submitted: false, at: '2026-11-25T15:59:00Z', day: '2026-11-25' },
    { kind: 'assignment', role: 'due', statusKnown: true, submitted: false, at: '2026-11-26T15:59:00Z', day: '2026-11-26', title: 'missed' }], '2026-11-30');
  assert.deepEqual(g.past.map((x) => x.title), ['missed']);
});

test('announcement text cleanup', () => {
  assert.equal(C.stripHtml('<p>week 9.&#160; Do check</p>'), 'week 9. Do check');
  assert.equal(C.stripHtml('It&rsquo;s &amp; &#x2014; done'), 'It’s & — done');
  assert.equal(C.dropLeadingTitle('Online quiz (10%) instructions (Week 8) Device policy', 'Online quiz (10%) instructions (Week 8)'), 'Device policy');
  assert.equal(C.titleCase('ALEX EXAMPLE'), 'Alex Example');
  const one = C.normalizeToc({ Modules: [{ ModuleId: 1, Title: 'Week-1: Sample Workshop', Topics: [], Modules: [] }, { ModuleId: 2, Title: 'Lab Activities', Topics: [], Modules: [] }] }, 1);
  assert.equal(C.isWeekBased(one), false);
  const many = C.normalizeToc({ Modules: [1, 2, 3].map((n) => ({ ModuleId: n, Title: `Week ${n}`, Topics: [], Modules: [] })) }, 1);
  assert.equal(C.isWeekBased(many), true);
});

test('ics: dated ranges are all-day DATE values; quiz windows keep times; text is escaped', () => {
  const ics = C.calendarICS([
    { ou: 1, title: 'Test 1, part A; B', start: '2026-11-30', end: '2026-12-04', sourceNewsId: 7, course: 'Data Analysis' },
    { ou: 2, title: 'Quiz', role: 'window', opensAt: '2026-12-03T00:00:00Z', at: '2026-12-03T02:00:00Z', day: '2026-12-03' },
  ], new Date('2026-11-30T00:00:00Z'));
  assert.match(ics, /DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261205/);
  assert.match(ics, /DTSTART:20261203T000000Z\r\nDTEND:20261203T020000Z/);
  assert.ok(ics.includes('SUMMARY:Test 1\\, part A\\; B'));
  assert.ok(ics.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75));
});

test('grades: final shows when the call returns a value; categories gate points and weights', () => {
  const g = C.releasedGrades(
    [{ GradeObjectIdentifier: 1, GradeObjectName: 'Lab', DisplayedGrade: '8 / 10', PointsNumerator: 8, PointsDenominator: 10, WeightedNumerator: 4, WeightedDenominator: 5 }],
    [{ Id: 9, Name: 'CW', DisplayPointsToUsers: true, DisplayWeightToUsers: false, Grades: [{ Id: 1 }] }],
    [{ Id: 1, CategoryId: 9 }, { Id: 2, CategoryId: 9 }], { DisplayedGrade: 'A' });
  assert.deepEqual(g.rows[0].points, [8, 10]);
  assert.equal(g.rows[0].weight, null);
  assert.equal(g.more, 1);
  assert.equal(g.final, 'A');
  assert.equal(C.releasedGrades([], [], [], null).final, null);
});

test('window deadlines that open on an earlier day do not read as a few hours', () => {
  const at = '2026-12-01T02:00:00Z';
  assert.equal(C.dueTime({ role: 'window', opensAt: '2026-11-29T00:00:00Z', at }), 'until 10:00');
  assert.equal(C.dueTime({ role: 'window', opensAt: '2026-12-01T00:00:00Z', at }), '08:00–10:00');
  assert.equal(C.dueTime({ role: 'due', at }), '10:00');
  assert.equal(C.dueTime({ role: 'due', at, allDay: true }), 'All day');
  assert.equal(C.dueLabel({ role: 'due', at }), 'Due 10:00');
  assert.equal(C.dueLabel({ role: 'due', at, allDay: true }), 'Due all day');
  assert.equal(C.dueLabel({ role: 'window', opensAt: '2026-11-29T00:00:00Z', at }), 'Quiz window · until 10:00');
});

test('Singapore dates match Intl across the day boundary and new year', () => {
  const intl = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit' });
  for (const iso of ['2026-12-31T15:59:59Z', '2026-12-31T16:00:00Z', '2026-02-28T16:00:00Z', '2027-01-01T00:00:00+08:00']) {
    assert.equal(C.dayKey(iso), intl.format(new Date(iso)));
  }
  assert.throws(() => C.dayKey('not a date'), RangeError);
});

test('each course sets its own announcement baseline once', () => {
  const news = { 1: [{ id: 'old', at: '2026-11-01T00:00:00Z' }, { id: 'new', at: '2026-11-29T00:00:00Z' }], 2: [] };
  const cutoff = Date.parse('2026-11-23T00:00:00Z');
  const first = C.seedSeenNews(news, [], [], cutoff);
  assert.deepEqual(first, { seen: ['old'], seeded: ['1', '2'] });
  assert.equal(C.seedSeenNews(news, first.seen, first.seeded, cutoff), null);
  // Upgrading: a course the student already read keeps its unread marks.
  const upgrade = C.seedSeenNews({ 1: [{ id: 'read', at: '2026-11-01T00:00:00Z' }, { id: 'unread', at: '2026-11-02T00:00:00Z' }] }, ['read'], [], cutoff);
  assert.deepEqual(upgrade.seen, ['read']);
});

test('CSV cells keep quoted commas, quotes and line breaks', () => {
  assert.deepEqual(C.parseCSV('\uFEFFname,note\r\n"Tan, A","say ""hi"""\n\n"two\nlines",3'), [['name', 'note'], ['Tan, A', 'say "hi"'], ['two\nlines', '3']]);
  assert.equal(C.parseCSV('a\nb\nc', 2).length, 2);
  assert.deepEqual(C.parseCSV(''), []);
});

test('dates from the API are checked, and distant ones show their year', () => {
  assert.equal(C.validDate('soon'), null);
  assert.equal(C.validDate(null), null);
  assert.equal(C.fmtDate('2026-11-30T01:00:00Z', '2026-12-01'), 'Mon 30 Nov');
  assert.equal(C.fmtDate('2025-11-28T01:00:00Z', '2026-12-01'), 'Fri 28 Nov 2025');
  assert.equal(C.fmtDate('', '2026-12-01'), '');
});
