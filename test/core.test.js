const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');

test('semester from code / name', () => {
  assert.equal(C.parseSemester('26S2-AB1C55', '').key, '26S2');
  assert.equal(C.parseSemester('', '26S1-AB1C11 - CIRCUIT').label, 'AY2026 · Semester 1');
  assert.equal(C.parseSemester('SHC-SEG-SL', 'SEG-SL - SEG STUDENT LIFE').key, 'other');
  assert.equal(C.parseSemester('PEM-EGDFPE-EC2603', 'PEM-EGDFPE-EC2603 - EC2603').key, 'other');
});

test('course name cleanup', () => {
  assert.deepEqual(C.parseCourseName('26S2-AB1C55 - DATA ANALYSIS'), { code: 'AB1C55', title: 'Data Analysis' });
  assert.deepEqual(C.parseCourseName('26S2-AB1C54 - IOT PROTOTYPE DEVELOPMENT'), { code: 'AB1C54', title: 'IoT Prototype Development' });
  assert.equal(C.parseCourseName('26S1-AB1C11 - CIRCUIT BUILDING WITH TROUBLESHOOTING').title, 'Circuit Building with Troubleshooting');
  assert.equal(C.parseCourseName('26S2-AB1C53 - PRODUCT MODELLING & PROTOTYPING').title, 'Product Modelling & Prototyping');
  assert.equal(C.parseCourseName('Student Life Academy', 'SDAR-SLAET').title, 'Student Life Academy');
});

test('group by semester, newest first, other last, overrides', () => {
  const items = [
    { OrgUnit: { Id: 1, Name: '26S1-AB1C11 - A', Code: '26S1-AB1C11' }, Access: { StartDate: '2026-03-21T00:00:00Z' } },
    { OrgUnit: { Id: 2, Name: '26S2-AB1C55 - DATA ANALYSIS', Code: '26S2-AB1C55' }, Access: { StartDate: '2026-09-18T00:00:00Z' } },
    { OrgUnit: { Id: 3, Name: 'Student Life Academy', Code: 'SDAR-SLAET' }, Access: {} },
  ];
  const courses = C.normalizeCourses(items);
  const g = C.groupBySemester(courses);
  assert.deepEqual(g.map((s) => s.key), ['26S2', '26S1', 'other']);
  assert.equal(C.currentSemester(g, '2026-11-30T04:00:00Z').key, '26S2');
  assert.equal(C.currentSemester(g, '2026-05-01T04:00:00Z').key, '26S1');
  const g2 = C.groupBySemester(courses, { 3: '26S2' });
  assert.equal(g2.find((s) => s.key === '26S2').courses.length, 2);
});

test('week ranges from real module titles', () => {
  assert.deepEqual(C.parseWeek('Week 1: Data Sources, Data Types & Organising Data in Excel (19 October 2026 to 23 October 2026)'),
    { week: 1, start: '2026-10-19', end: '2026-10-23' });
  assert.deepEqual(C.parseWeek('Week 3: Presenting Data in Charts & Tables (2 Nov 2026 to 6 Nov 2026)'),
    { week: 3, start: '2026-11-02', end: '2026-11-06' });
  assert.deepEqual(C.parseWeek('Week 12: AI Baseline Literacy (Home Based Learning, 4 Jan 2027 to 8 Jan 2027)'),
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
    { ModuleId: 11, Title: 'Week 6: Handling Bigger Datasets in Excel (23 Nov 2026 to 27 Nov 2026)', Modules: [], Topics: [
      { Identifier: 101, Title: 'Week 6 Handling Bigger Dataset', TypeIdentifier: 'File', Url: '/content/enforced/200120-26S2-AB1C55/Week 6 Handling Bigger Dataset.pdf', LastModifiedDate: '2026-11-20T01:00:00Z' },
      { Identifier: 102, Title: 'Self-Check Questions for Week 6', TypeIdentifier: 'Link', Url: '/d2l/common/dialogs/quickLink/quickLink.d2l?ou=200120&type=quiz' } ] },
    { ModuleId: 12, Title: 'Week 8: Scatter Plot & Correlation Analysis (7 Dec 2026 to 11 Dec 2026)', Modules: [], Topics: [
      { Identifier: 103, Title: 'Week 8 Scatter Plot', TypeIdentifier: 'File', Url: '/content/enforced/x/Week%208%20Correlation.pdf' } ] } ] } ] };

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
  assert.equal(C.normalizeEvent(ev(2, 'D2L.LE.Content.ContentObject.TopicCO', 'Tut 2 Solutions')), null);
  assert.equal(C.normalizeEvent(ev(3, 'D2L.LE.Content.ContentObject.ModuleCO', 'Week 3')), null);
  const due = C.normalizeEvent(ev(6, 'D2L.LE.Dropbox.Dropbox', 'Assignment 1'));
  assert.equal(due.kind, 'assignment'); assert.equal(due.role, 'due');
  assert.equal(due.href, '/d2l/lms/dropbox/user/folder_submit_files.d2l?db=55&ou=200111');
  const q = C.normalizeEvent(ev(2, 'D2L.LE.Quizzing.QuizSpecialAccess', 'Test 1 Group A1'));
  assert.equal(q.kind, 'quiz'); assert.equal(q.role, 'opens');
});

test('merge: dropbox + calendar + myItems collapse to one, with submission status; stale and undated filtered', () => {
  const at = '2026-12-16T15:59:59.000Z';
  const cal = { source: 'calendar', ou: 200111, title: 'Assignment 1', kind: 'assignment', role: 'due', at: '2026-12-16T15:59:00.000Z', entityId: 7 };
  const my = C.normalizeMyItem({ OrgUnitId: '200111', ItemId: 4242, ItemName: 'Assignment 1', DueDate: at, ItemUrl: 'u' });
  const dbx = C.normalizeFolder({ Id: 7, Name: 'Assignment 1', DueDate: at }, 200111, [{ Submissions: [{ Id: 1 }], CompletionDate: null }]);
  const stale = C.normalizeFolder({ Id: 8, Name: 'ICA 3 Soccer', DueDate: '2023-02-06T15:59:59Z' }, 1032208, []);
  const undated = C.normalizeFolder({ Id: 9, Name: 'ICA 3 Yoga', DueDate: null }, 1032208, []);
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
  assert.equal(C.stripHtml('<p>Dear&nbsp;Learners,</p><ul><li>Bring laptop</li></ul>'), 'Dear Learners, Bring laptop');
});

test('undated "Week N" modules use the semester week map; long availability windows are ignored', () => {
  const calc = C.normalizeToc({ Modules: [{ ModuleId: 1, Title: 'Learning Content', Topics: [], Modules: [
    { ModuleId: 6, Title: 'Week 6 ', Topics: [], Modules: [] },
    { ModuleId: 7, Title: 'Week 7', Topics: [], Modules: [{ ModuleId: 71, Title: 'Video Lecture for Week 7', Topics: [], Modules: [] }] },
    { ModuleId: 8, Title: 'Week 8', Topics: [], Modules: [] } ] },
    { ModuleId: 9, Title: 'Video learning Inventor Ex 1 to Ex 21', StartDateTime: '2026-09-30T00:00:00Z', EndDateTime: '2027-03-31T00:00:00Z', Topics: [], Modules: [] },
    { ModuleId: 10, Title: 'Week-1: 5E Lesson: Orthographic View', Topics: [], Modules: [] } ] }, 1);
  const tw = C.thisWeek(calc, '2026-11-30', '2026-10-19');
  assert.equal(tw.current.id, 7);
  assert.equal(tw.next.id, 8);
  assert.equal(tw.latest.id, 6);
  assert.equal(C.flatten(calc, 'module').find((m) => m.id === 9).start, undefined);
  assert.equal(C.flatten(calc, 'module').find((m) => m.id === 10).week, 1);
  assert.equal(C.thisWeek(calc, '2026-11-30', null).current, null);
});

test('quiz opens/closes become one window; past quizzes and unknown-status items are not "missed"', () => {
  const q = (role, at) => ({ source: 'calendar', ou: 1, title: 'Test 1 Group A1', kind: 'quiz', role, at, day: C.dayKey(at) });
  const w = C.pairWindows([q('opens', '2026-11-27T00:00:00Z'), q('closes', '2026-11-27T02:00:00Z')]);
  assert.equal(w.length, 1); assert.equal(w[0].role, 'window'); assert.equal(w[0].opensAt, '2026-11-27T00:00:00Z');
  const g = C.groupDeadlines([...w,
    { kind: 'assignment', role: 'due', statusKnown: false, submitted: false, at: '2026-11-25T15:59:00Z', day: '2026-11-25' },
    { kind: 'assignment', role: 'due', statusKnown: true, submitted: false, at: '2026-11-26T15:59:00Z', day: '2026-11-26', title: 'missed' }], '2026-11-30');
  assert.deepEqual(g.past.map((x) => x.title), ['missed']);
});

test('real-data text fixes', () => {
  assert.equal(C.stripHtml('<p>week 9.&#160; Do check</p>'), 'week 9. Do check');
  assert.equal(C.stripHtml('It&rsquo;s &amp; &#x2014; done'), 'It’s & — done');
  assert.equal(C.dropLeadingTitle('E-Quiz (15%) Guidelines (Week 8) Handphone Policy', 'E-Quiz (15%) Guidelines (Week 8)'), 'Handphone Policy');
  assert.equal(C.titleCase('ALEX TAN WEI MING'), 'Alex Tan Wei Ming');
  const one = C.normalizeToc({ Modules: [{ ModuleId: 1, Title: 'Week-1: 5E Lesson', Topics: [], Modules: [] }, { ModuleId: 2, Title: 'Lab Activities', Topics: [], Modules: [] }] }, 1);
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

test('announcement dates: the real NYP phrasings', () => {
  const news = ['Reminder: Week 7 Practical Test 1 Schedule and Venue', 'Data Analysis Test 1 on next week (30 November 2026 to 4 December 2026)',
    'E-Quiz (15%) Guidelines (Week 8)', 'Week 5 tutorial slides uploaded'].map((title, id) => ({ id, ou: 1, title, text: '' }));
  news.push({ id: 9, ou: 1, title: 'ICA 2', text: 'Assessment of ICA 2 will begin this week. You will be assessed between week 6 to week 9.' });
  const got = C.findDatesInAnnouncements(news, '2026-10-19').map((s) => [s.sourceNewsId, s.start, s.end]);
  assert.deepEqual(got, [[0, '2026-11-30', '2026-12-04'], [1, '2026-11-30', '2026-12-04'], [2, '2026-12-07', '2026-12-11'], [9, '2026-11-23', '2026-12-18']]);
});
