# Brightspace API: what works for a student account

Probed read-only (GET only) on 30 Nov 2026 against `nyplms.polite.edu.sg`. API versions: **LE 1.100, LP 1.64**. Always read `/d2l/api/versions/` at startup instead of hard-coding versions. Requests run in the page with the user's cookies.

Paths below are under `/d2l/api/le/{v}` (LE) or `/d2l/api/lp/{v}` (LP).

| Feature | Endpoint | Result | Notes |
|---|---|---|---|
| Versions | `/d2l/api/versions/` | 200 | |
| Who am I | LP `/users/whoami` | 200 | FirstName comes in capitals with the full name in it, so title-case it and let the user override it. |
| Enrolments | LP `/enrollments/myenrollments/?orgUnitTypeId=3` | 200, about 60 ms | Paged by `PagingInfo.Bookmark`. Items have `OrgUnit{Id,Name,Code,HomeUrl}` and `Access{StartDate,EndDate,IsActive,LastAccessed}`. |
| Course offering | LP `/courses/{ou}` | **403** | So a course's semester can't be read. Use the `26S2-` prefix in its name. |
| Org structure, org unit types | LP `/orgstructure/{ou}/parents/`, `/outypes/` | **403** | |
| Content tree | `/{ou}/content/toc` | 200, **0.1–1 s** | The slowest call, so always cache it. Modules have `ModuleId, Title, Modules, Topics, LastModifiedDate`, and sometimes `StartDateTime`/`EndDateTime`, which are availability windows (often months long, so not "weeks"). Topics have `Identifier, Title, TypeIdentifier ('File'/'Link'), Url, LastModifiedDate`. |
| File bytes | the topic's own `Url` (`/content/enforced/…`) | 200 | Encode each path segment, because names contain spaces, `#` and `&`. **`/{ou}/content/topics/{id}/file` returns an HTML page, not the file. Don't use it.** |
| Course items | `/{ou}/content/myItems/` | 200, paged (`Objects`, `Next`) | |
| Due items (all courses) | `/content/myItems/due/?orgUnitIdsCSV=…` | 200 | Needs `orgUnitIdsCSV`, otherwise 400. Gives `ItemName, DueDate, ItemUrl, DateCompleted`. |
| Item counts | `/content/myItems/itemCounts/?orgUnitIdsCSV=…` | 200 | |
| Completions | `/{ou}/content/completions/mycount/` | 400 | Not usable. |
| Announcements | `/{ou}/news/` | 200 | `Id, Title, Body{Html,Text}, StartDate, CreatedDate, Attachments[], IsPinned, IsPublished`. No read status for students, so track it on the device. Page link: `/d2l/le/news/{ou}/{id}/view` (works). |
| Calendar (all courses) | `/calendar/events/myEvents/?orgUnitIdsCSV=…&startDateTime=…&endDateTime=…` | 200, about 0.8 s | `EventType`: **2 = opens/available, 3 = closes/ends, 6 = due** (as observed). `AssociatedEntity.AssociatedEntityType` tells quiz (`Quizzing`), assignment (`Dropbox`) and content (`Content…`) apart. Content events are releases such as "Tut 2 Solutions", not deadlines, so drop them. |
| Calendar (one course) | `/{ou}/calendar/events/myEvents/` | 400 without a date range | |
| Assignment folders | `/{ou}/dropbox/folders/` | 200 | `DueDate` can be left over from an earlier year (2023, Feb 2026), so filter by the semester window. |
| My submissions | `/{ou}/dropbox/folders/{id}/submissions/mysubmissions/` | 200, or **403 on some folders** | `[{Entity, Status, Feedback, Submissions[], CompletionDate}]`. Feedback comes in here. `/feedback/user/{id}` is 403. |
| Quizzes | `/{ou}/quizzes/` | 200 | Often no dates; many tests appear only in announcements. Quizzes from old semesters are still listed. |
| Quiz attempts | `/{ou}/quizzes/{id}/attempts/` | **403** | So "attempted" is unknown for quizzes. |
| News attachment | `/{ou}/news/{newsId}/attachments/{fileId}` | **200** (checked 30 Nov 2026, 3 files) | Real MIME type (`application/pdf`, `image/jpeg`), `Content-Disposition: attachment`, `Content-Length` equals the `Size` in the news item. No redirect. Preview via fetch → blob → object URL; a plain iframe or link would download instead. |
| Grades: mine | `/{ou}/grades/values/myGradeValues/` | 200 | Released items only: `DisplayedGrade, PointsNumerator/Denominator, Comments, ReleasedDate…`. |
| Grades: setup | `/{ou}/grades/` | 200 | Can list 100+ items, most not yet released. |
| Grades: categories | `/{ou}/grades/categories/` | 200 | Contains `DisplayPointsToUsers` and `DisplayWeightToUsers`, which must be respected. |
| Grades: final | `/{ou}/grades/final/values/myGradeValue` | 404 until released | |
| Grade scheme | `/{ou}/grades/setup/` | 200 | |
| Discussions | `/{ou}/discussions/forums/`, `…/forums/{id}/topics/` | 200 | Read-only use only. |
| Unread counts | `/{ou}/updates/myUpdates` | 200 | `UnreadDiscussions, UnreadAssignmentFeedback, UnattemptedQuizzes`. UnattemptedQuizzes includes self-checks, so it's noisy. |
| Checklists, surveys | `/{ou}/checklists/`, `/{ou}/surveys/` | 200 | |

## Brightspace page links (open in Brightspace)
- Quiz: `/d2l/lms/quizzing/user/quiz_summary.d2l?qi={quizId}&ou={ou}` (checked, 200)
- Assignment: `/d2l/lms/dropbox/user/folder_submit_files.d2l?db={folderId}&ou={ou}` (checked, 200)
- Content module: `/d2l/le/content/{ou}/Home?itemIdentifier=D2L.LE.Content.ContentObject.ModuleCO-{moduleId}`
- Content topic: `/d2l/le/content/{ou}/viewContent/{topicId}/View`

## Timing (first sync, 6 Sem 2 courses)
Courses list about 0.4 s. A full semester sync (6 content trees, announcements, unread counts and deadlines) takes about **5 s**. Loads after that come from the saved copy instantly.
