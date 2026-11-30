// Builds test/harness.html: the real UI code running in Chrome against fixture data (no network).
const fs = require('fs');
const { R } = require('./fixtures.js');
const src = ['core', 'data', 'kit', 'course', 'calendar', 'search', 'courses', 'settings', 'ui'].map((f) => fs.readFileSync(`${__dirname}/../src/${f}.js`, 'utf8')).join('\n');
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Satchel harness</title></head><body><div id="r"></div><script>
const NOW='2026-11-30T06:00:00.000Z';const RD=Date;class FD extends RD{constructor(...a){super(...(a.length?a:[NOW]))}static now(){return RD.parse(NOW)}};window.Date=FD;
const R=${JSON.stringify(R).replace(/</g, "\\u003c")};
window.fetch=async(u)=>{u=String(u);let b=R[u];if(b===undefined){if(u.includes('/updates/myUpdates'))b=R.updates;else if(u.includes('/content/myItems/due/'))b=R.myItemsDue;else if(u.includes('/calendar/events/myEvents/'))b=R.calendar;else if(u.includes('/dropbox/folders/'))b=[];}
 if(b===undefined)return{ok:false,status:404,redirected:false,url:u,headers:{get:()=>'application/json'},json:async()=>({})};
 return{ok:true,status:200,redirected:false,url:u,headers:{get:()=>'application/json'},json:async()=>JSON.parse(JSON.stringify(b))};};
Object.defineProperty(window,'indexedDB',{value:undefined});
${src}
UI.mount(document.getElementById('r'));
</script></body></html>`;
fs.writeFileSync(`${__dirname}/harness.html`, page);
