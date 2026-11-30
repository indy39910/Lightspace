// Concatenate src/ into dist/satchel.user.js (+ .meta.js, the header Tampermonkey checks for updates)
const fs = require('fs');
const pkg = { version: '0.3.2' };
const REPO = 'https://github.com/indy39910/satchel';
const header = `// ==UserScript==
// @name         Satchel — fast Brightspace
// @namespace    https://github.com/indy39910
// @version      ${pkg.version}
// @description  A faster, cleaner front-end for NYP Brightspace, built on its own API. Unofficial and read-only. Open it at /d2l/home?satchel
// @author       indy39910
// @license      MIT
// @homepageURL  ${REPO}
// @supportURL   ${REPO}/issues
// @updateURL    ${REPO}/releases/latest/download/satchel.meta.js
// @downloadURL  ${REPO}/releases/latest/download/satchel.user.js
// @match        https://nyplms.polite.edu.sg/d2l/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==
`;
const files = ['core', 'data', 'kit', 'attachments', 'course', 'calendar', 'search', 'courses', 'settings', 'ui', 'main'];
const parts = files.map((f) => `// ---- src/${f}.js ----\n` + fs.readFileSync(`src/${f}.js`, 'utf8'));
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/satchel.user.js', header + '(function () {\n\'use strict\';\n' + parts.join('\n') + '\n})();\n');
fs.writeFileSync('dist/satchel.meta.js', header);
console.log('built dist/satchel.user.js', fs.statSync('dist/satchel.user.js').size, 'bytes, version', pkg.version);
