const T = (Identifier, Title, Url, mod) => ({ Identifier, Title, TypeIdentifier: Url.startsWith('/content/') ? 'File' : 'Link', Url, LastModifiedDate: mod || '2026-11-01T00:00:00Z' });
const tocDA = { Modules: [{ ModuleId: 1, Title: 'Learning Contents', Topics: [], Modules: [
  { ModuleId: 16, Title: 'Week 6: Handling Bigger Datasets in Excel (23 Nov 2026 to 27 Nov 2026)', Modules: [], Topics: [T(601, 'Week 6 Handling Bigger Dataset', '/content/enforced/da/Week 6 Handling Bigger Dataset.pdf')] },
  { ModuleId: 18, Title: 'Week 8: Scatter Plot & Correlation Analysis (7 Dec 2026 to 11 Dec 2026)', Modules: [], Topics: [T(801, 'Week 8 Scatter Plot & Correlation Analysis', '/content/enforced/da/Week 8 Correlation.pdf')] } ] }] };
const tocCalc = { Modules: [{ ModuleId: 2, Title: 'Learning Content', Topics: [], Modules: [
  { ModuleId: 27, Title: 'Week 7', Modules: [], Topics: [T(701, 'Video lecture for Week 7', '/d2l/x'), T(702, 'Tutorial 7', '/content/enforced/calc/Tutorial 7.pdf')] } ] }] };
const tocEca = { Modules: [{ ModuleId: 3, Title: 'Learning Content', Topics: [T(901, 'Topic 6 Combinational Logic', '/content/enforced/eca/Topic 6.pdf', '2026-11-25T00:00:00Z')], Modules: [] }] };
const R = {
  '/d2l/api/versions/': [{ ProductCode: 'le', LatestVersion: '1.100' }, { ProductCode: 'lp', LatestVersion: '1.64' }],
  '/d2l/api/lp/1.64/users/whoami': { FirstName: 'Alex' },
  '/d2l/api/lp/1.64/enrollments/myenrollments/?orgUnitTypeId=3': { PagingInfo: { HasMoreItems: false }, Items: [
    { OrgUnit: { Id: 200120, Name: '26S2-AB1C55 - DATA ANALYSIS', Code: '26S2-AB1C55' }, Access: { StartDate: '2026-09-18T00:00:00Z', IsActive: true } },
    { OrgUnit: { Id: 200111, Name: '26S2-AB1C51 - PROBLEM SOLVING WITH CALCULUS', Code: '26S2-AB1C51' }, Access: { StartDate: '2026-09-18T00:00:00Z', IsActive: true } },
    { OrgUnit: { Id: 200112, Name: '26S2-AB1C52 - ELECTRONIC CIRCUIT ANALYSIS', Code: '26S2-AB1C52' }, Access: { StartDate: '2026-09-18T00:00:00Z', IsActive: true } },
    { OrgUnit: { Id: 200038, Name: '26S1-AB1C11 - CIRCUIT BUILDING WITH TROUBLESHOOTING', Code: '26S1-AB1C11' }, Access: { StartDate: '2026-03-21T00:00:00Z', IsActive: true } },
    { OrgUnit: { Id: 523294, Name: 'Student Life Academy', Code: 'SDAR-SLAET' }, Access: { IsActive: true } } ] },
  '/d2l/api/le/1.100/200120/content/toc': tocDA, '/d2l/api/le/1.100/200111/content/toc': tocCalc, '/d2l/api/le/1.100/200112/content/toc': tocEca,
  '/d2l/api/le/1.100/200120/news/': [{ Id: 11, Title: 'Preparation of AB1C55 Test 1', StartDate: '2026-11-24T01:00:00Z', IsPublished: true, Body: { Html: '<p>Dear Learners,</p><ul><li>Bring your <b>laptop</b></li></ul><p><a href="https://www.respondus.com/">LockDown Browser</a><script>alert(1)</script><img src=x onerror=alert(2)></p>' }, Attachments: [] }],
  '/d2l/api/le/1.100/200111/news/': [{ Id: 12, Title: 'Old note', StartDate: '2026-10-01T01:00:00Z', IsPublished: true, Body: { Text: 'old' }, Attachments: [] }],
  '/d2l/api/le/1.100/200112/news/': [],
  'updates': { UnreadDiscussions: 0, UnreadAssignmentFeedback: 0 },
  'myItemsDue': { Objects: [{ OrgUnitId: '200111', ItemId: 4242, ItemName: 'Assignment 1', DueDate: '2026-12-16T15:59:59.000Z', ItemUrl: 'https://nyplms.polite.edu.sg/d2l/le/content/200111/viewContent/4242/View' }], Next: null },
  'calendar': { Objects: [
    { OrgUnitId: 200111, Title: 'Test 1 Group A1- Requires Respondus LockDown Browser', EventType: 2, StartDateTime: '2026-12-03T00:00:00.000Z', EndDateTime: '2026-12-03T00:00:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Quizzing.QuizSpecialAccess', AssociatedEntityId: 77 } },
    { OrgUnitId: 200111, Title: 'Test 1 Group A1- Requires Respondus LockDown Browser', EventType: 3, StartDateTime: '2026-12-03T02:00:00.000Z', EndDateTime: '2026-12-03T02:00:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Quizzing.QuizSpecialAccess', AssociatedEntityId: 77 } },
    { OrgUnitId: 200111, Title: 'Tut 2 Solutions', EventType: 2, StartDateTime: '2026-12-01T16:01:00.000Z', EndDateTime: '2026-12-01T16:01:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Content.ContentObject.TopicCO', AssociatedEntityId: 5 } },
    { OrgUnitId: 200111, Title: 'Assignment 1', EventType: 6, StartDateTime: '2026-12-16T15:59:00.000Z', EndDateTime: '2026-12-16T15:59:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Dropbox.Dropbox', AssociatedEntityId: 501 } } ], Next: null },
  '/d2l/api/le/1.100/200111/dropbox/folders/': [{ Id: 501, Name: 'Assignment 1', DueDate: '2026-12-16T15:59:59.000Z' }, { Id: 502, Name: 'Assignment #2 Submission', DueDate: '2026-02-04T15:59:59.000Z' }],
  '/d2l/api/le/1.100/200111/dropbox/folders/501/submissions/mysubmissions/': [],
};

module.exports = { T, tocDA, R };
// Grades (made-up values) for the Grades tab
{
  const g = '/d2l/api/le/1.100/200120/grades';
  module.exports.R[g + '/values/myGradeValues/'] = [
    { GradeObjectIdentifier: '9001', GradeObjectName: 'Lab Quiz 1', ReleasedDate: '2026-11-20T02:00:00.000Z', DisplayedGrade: '8 / 10',
      PointsNumerator: 8, PointsDenominator: 10, WeightedNumerator: 4, WeightedDenominator: 5, Comments: { Html: '<p>Good work on <b>Q3</b>.</p>', Text: 'Good work on Q3.' } },
    { GradeObjectIdentifier: '9002', GradeObjectName: 'Tutorial participation', ReleasedDate: '2026-11-27T02:00:00.000Z', DisplayedGrade: 'A',
      Comments: { Html: '', Text: '' } },
  ];
  module.exports.R[g + '/categories/'] = [{ Id: 70, Name: 'Coursework', DisplayPointsToUsers: true, DisplayWeightToUsers: false, Grades: [{ Id: 9001 }, { Id: 9002 }] }];
  module.exports.R[g + '/'] = [{ Id: 9001, CategoryId: 70, GradeType: 'Numeric' }, { Id: 9002, CategoryId: 70, GradeType: 'SelectBox' },
    { Id: 9003, CategoryId: 70, GradeType: 'Numeric' }, { Id: 9004, CategoryId: 70, GradeType: 'Numeric' }];
}
for (const ou of [200120, 200111, 200112]) module.exports.R[`/d2l/api/le/1.100/${ou}/quizzes/`] = { Objects: [], Next: null };
