const fs = require('node:fs');
const path = require('node:path');
const { chromium, firefox } = require('playwright-core');

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || [
  path.join(process.env.PROGRAMFILES || '', 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
  '/usr/bin/chromium', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((candidate) => fs.existsSync(candidate));

/** An installed Chrome, Edge or Chromium, without a display. BROWSER=firefox uses Playwright's Firefox (npx playwright-core install firefox). */
const isFirefox = process.env.BROWSER === 'firefox';
const launch = () => isFirefox ? firefox.launch() : chromium.launch(executablePath ? { executablePath } : {});

/** File names and contents of an uncompressed ZIP. */
function storedZipEntries(zip) {
  const entries = new Map();
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const size = zip.readUInt32LE(offset + 18);
    const nameSize = zip.readUInt16LE(offset + 26);
    const extra = zip.readUInt16LE(offset + 28);
    const name = zip.toString('utf8', offset + 30, offset + 30 + nameSize);
    const first = offset + 30 + nameSize + extra;
    entries.set(name, zip.subarray(first, first + size));
    offset = first + size;
  }
  return entries;
}
module.exports = { launch, isFirefox, storedZipEntries };
