const T = (Identifier, Title, Url, mod) => ({ Identifier, Title, TypeIdentifier: Url.startsWith('/content/') ? 'File' : 'Link', Url, LastModifiedDate: mod || '2026-11-01T00:00:00Z' });
function samplePdf() {
  const stream = 'BT /F1 20 Tf 35 95 Td (Synthetic lab sheet) Tj ET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const xref = pdf.length;
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(pdf, 'ascii').toString('base64');
}
const sampleAttachments = [
  { id: 501, name: 'Synthetic lab sheet.pdf', mime: 'application/pdf', binary: samplePdf() },
  { id: 502, name: 'Illustration.jpg', mime: 'image/jpeg', binary: '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAQACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxqiiivuz+VAooooA//9k=' },
  { id: 503, name: 'Restricted sample.pdf', statusCode: 403 },
  { id: 504, name: 'Removed sample.pdf', statusCode: 404 },
];
const longQuiz = (EventType, at) => ({ OrgUnitId: 200112, Title: 'Wellbeing review quiz', EventType,
  StartDateTime: at, EndDateTime: at, AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Quizzing.Quiz', AssociatedEntityId: 90 } });
const tocDA = { Modules: [{ ModuleId: 1, Title: 'Learning Contents', Topics: [], Modules: [
  { ModuleId: 16, Title: 'Week 6: Handling Bigger Datasets in Excel (23 Nov 2026 to 27 Nov 2026)', Modules: [], Topics: [T(601, 'Week 6 Handling Bigger Dataset', '/content/enforced/da/Week 6 Handling Bigger Dataset.pdf')] },
  { ModuleId: '18', Title: 'Week 8: Scatter Plot & Correlation Analysis (7 Dec 2026 to 11 Dec 2026)', Modules: [], Topics: [T('801', 'Week 8 Scatter Plot & Correlation Analysis', '/content/enforced/da/Week 8 Correlation.pdf')] } ] }] };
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
    { OrgUnit: { Id: 200138, Name: '26S1-AB1C50 - CIRCUIT BASICS', Code: '26S1-AB1C50' }, Access: { StartDate: '2026-03-21T00:00:00Z', IsActive: true } },
    { OrgUnit: { Id: 200199, Name: 'Sample Resources', Code: 'AB1C59' }, Access: { IsActive: true } } ] },
  '/d2l/api/le/1.100/200120/content/toc': tocDA, '/d2l/api/le/1.100/200111/content/toc': tocCalc, '/d2l/api/le/1.100/200112/content/toc': tocEca,
  '/d2l/api/le/1.100/200120/news/': [{ Id: 11, Title: 'Sample practice test guide', StartDate: '2026-11-24T01:00:00Z', IsPublished: true, Body: { Html: '<p>Fixture reader notice</p><ul><li>Open the <b>laptop</b> worksheet</li></ul><p><a href="https://example.invalid/">Example reference</a><script>alert(1)</script><img onerror=alert(2)></p>' },
    Attachments: sampleAttachments.map((file) => ({ FileId: file.id, FileName: file.name,
      ...(file.binary ? { [file.id === 501 ? 'Size' : 'FileSize']: Buffer.from(file.binary, 'base64').length } : {}) })) }],
  '/d2l/api/le/1.100/200111/news/': [{ Id: 12, Title: 'Sample course note', StartDate: '2026-11-28T01:00:00Z', IsPublished: true, Body: { Text: 'Sample reminder' }, Attachments: [] }],
  '/d2l/api/le/1.100/200112/news/': [{ Id: 13, Title: 'Sample Assessment (30 November 2026 to 4 December 2026)',
    StartDate: '2026-11-22T00:00:00Z', Body: { Text: 'Look at the practice prompts.' } },
    { Id: 14, Title: 'Sample lab report due 30 Nov, 23:59', StartDate: '2026-11-23T00:00:00Z', Body: { Text: 'Upload your report. The lab demonstration is this Friday, 2pm. The lab rehearsal is this week.' } }],
  '/d2l/api/le/1.100/200111/updates/myUpdates': { UnreadAssignmentFeedback: 1 },
  '/d2l/api/le/1.100/200120/updates/myUpdates': { UnreadAssignmentFeedback: 2 },
  '/d2l/api/le/1.100/200120/grades/values/myGradeValues/': [
    { GradeObjectIdentifier: '201', GradeObjectName: 'Worksheet A', DisplayedGrade: 'Satisfactory', PointsNumerator: 4, PointsDenominator: 5,
      WeightedNumerator: 2, WeightedDenominator: 3, ReleasedDate: '2026-11-27T16:10:00Z',
      Comments: { Html: '<p>Good explanation.</p><script>alert(3)</script>' } },
    { GradeObjectIdentifier: '202', GradeObjectName: 'Worksheet B', DisplayedGrade: 'Complete', PointsNumerator: 7, PointsDenominator: 9,
      WeightedNumerator: 8, WeightedDenominator: 9, ReleasedDate: '2026-11-28T04:00:00Z' },
  ],
  '/d2l/api/le/1.100/200120/grades/categories/': [{ Id: 12, Name: 'Practice', DisplayPointsToUsers: true, DisplayWeightToUsers: false }],
  '/d2l/api/le/1.100/200120/grades/': [{ Id: 201, CategoryId: 12 }, { Id: 202, CategoryId: 13 }, { Id: 203, Name: 'Unreleased title', CategoryId: 12 }],
  '/d2l/api/le/1.100/200111/grades/values/myGradeValues/': [],
  '/d2l/api/le/1.100/200111/grades/categories/': [],
  '/d2l/api/le/1.100/200111/grades/': [],
  '/d2l/api/le/1.100/200112/grades/values/myGradeValues/': { statusCode: 403 },
  '/d2l/api/le/1.100/200111/quizzes/': [{ QuizId: 77, Name: 'Practice quiz' }],
  '/d2l/api/le/1.100/200120/quizzes/': [{ QuizId: 82, Name: 'Undated quiz' }],
  '/d2l/api/le/1.100/200138/content/toc': { Modules: [] },
  '/d2l/api/le/1.100/200138/news/': [],
  '/d2l/api/le/1.100/200199/content/toc': { Modules: [] },
  '/d2l/api/le/1.100/200199/news/': [],
  'updates': { UnreadDiscussions: 0, UnreadAssignmentFeedback: 0 },
  'myItemsDue': { Objects: [{ OrgUnitId: '200111', ItemId: 7086, ItemName: 'Assignment 1', DueDate: '2026-12-16T15:59:59.000Z', ItemUrl: '/d2l/le/content/200111/viewContent/7086/View' }], Next: null },
  'calendar': { Objects: [
    longQuiz(2, '2026-11-04T09:00:00Z'),
    longQuiz(2, '2026-11-04T09:00:00Z'),
    longQuiz(3, '2026-11-18T15:59:00Z'),
    { OrgUnitId: 200111, Title: 'Practice quiz', EventType: 2, StartDateTime: '2026-11-29T00:00:00.000Z', EndDateTime: '2026-11-29T00:00:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Quizzing.QuizSpecialAccess', AssociatedEntityId: 77 } },
    { OrgUnitId: 200111, Title: 'Practice quiz', EventType: 3, StartDateTime: '2026-12-01T02:00:00.000Z', EndDateTime: '2026-12-01T02:00:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Quizzing.QuizSpecialAccess', AssociatedEntityId: 77 } },
    { OrgUnitId: 200111, Title: 'Sample exercise answers', EventType: 2, StartDateTime: '2026-12-01T16:01:00.000Z', EndDateTime: '2026-12-01T16:01:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Content.ContentObject.TopicCO', AssociatedEntityId: 5 } },
    { OrgUnitId: 200111, Title: 'Assignment 1', EventType: 6, StartDateTime: '2026-12-16T15:59:00.000Z', EndDateTime: '2026-12-16T15:59:00.000Z', AssociatedEntity: { AssociatedEntityType: 'D2L.LE.Dropbox.Dropbox', AssociatedEntityId: 501 } } ], Next: null },
  '/d2l/api/le/1.100/200111/dropbox/folders/': [{ Id: 501, Name: 'Assignment 1', DueDate: '2026-12-16T15:59:59.000Z' }, { Id: 502, Name: 'Assignment #2 Submission', DueDate: '2026-02-04T15:59:59.000Z' }],
  '/d2l/api/le/1.100/200111/dropbox/folders/501/submissions/mysubmissions/': [
    { Submissions: [], Feedback: { Score: 0, Feedback: { Html: '<p>Show the formula in your working.</p><script>throw Error("fixture feedback was not sanitised")</script>' } } },
  ],
};

const colourEnrolments = [[1, 7], [2, 6]].flatMap(([semester, size]) =>
  Array.from({ length: size }, (_, i) => {
    const id = 200160 + semester * 10 + i + 1;
    const code = `26S${semester}-AB1C5${i + 1}`;
    return { OrgUnit: { Id: id, Code: code, Name: code + ' - Synthetic course ' + id } };
  }));

for (const file of sampleAttachments) R['/d2l/api/le/1.100/200120/news/11/attachments/' + file.id] = file;

module.exports = { T, tocDA, R, colourEnrolments, sampleAttachments };
