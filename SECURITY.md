# Security

Lightspace runs inside your signed-in Brightspace session, so security problems matter even though it's read-only.

## Reporting
Please **don't open a public issue** for a vulnerability. Use GitHub's private reporting instead: **Security → Report a vulnerability** on this repository. Include the version (shown in Tampermonkey), steps to reproduce, and what an attacker could do.

Examples of what to report:
- Announcement, feedback or file content that runs script or injects HTML (everything should pass through the escaping and sanitising helpers).
- Any request that isn't a GET, or any request to a host other than Brightspace.
- Data leaving the browser, or being stored outside IndexedDB.

## Scope
Only the latest release is supported. Brightspace itself, Tampermonkey and your browser are out of scope; report those to their vendors.

Never include real grades, submissions or other students' data in a report.
