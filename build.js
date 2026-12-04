// Concatenate src/ into dist/lightspace.user.js (+ .meta.js, the header Tampermonkey checks for updates)
const fs = require('fs');
const pkg = { version: '0.5.5' };
const REPO = 'https://github.com/indy39910/lightspace';
const icon = 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync('docs/brand/lightspace-mark.svg', 'utf8')
  .replace(/<title>[\s\S]*?<\/title>\s*/, '')).toString('base64');
const header = `// ==UserScript==
// @name         Lightspace — a lighter Brightspace
// @namespace    https://github.com/indy39910
// @version      ${pkg.version}
// @description  A faster, cleaner front-end for NYP Brightspace, built on its own API. Unofficial and read-only. Open it at /d2l/home?lightspace
// @author       indy39910
// @license      MIT
// @icon         ${icon}
// @homepageURL  ${REPO}
// @supportURL   ${REPO}/issues
// @updateURL    ${REPO}/releases/latest/download/lightspace.meta.js
// @downloadURL  ${REPO}/releases/latest/download/lightspace.user.js
// @match        https://nyplms.polite.edu.sg/d2l/*
// @match        https://studapps.nyp.edu.sg/ifrs/bookfacility*
// @match        https://studapps.nyp.edu.sg/ifrs/bookingconfirmation*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==
`;
const files = ['core', 'data', 'kit', 'brand', 'attachments', 'course', 'calendar', 'search', 'courses', 'settings', 'printer-beta', 'ui', 'main'];
const parts = files.map((f) => `// ---- src/${f}.js ----\n` + fs.readFileSync(`src/${f}.js`, 'utf8'));
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/lightspace.user.js', header + '(function () {\n\'use strict\';\n' + parts.join('\n') + '\n})();\n');
fs.writeFileSync('dist/lightspace.meta.js', header);
console.log('built dist/lightspace.user.js', fs.statSync('dist/lightspace.user.js').size, 'bytes, version', pkg.version);
