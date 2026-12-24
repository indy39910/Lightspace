/* Lightspace UI shell: routing, sidebar and Home. The course view lives in course.js. Needs Core, Data, Kit, CourseView. */
const UI = (() => {
  const { esc } = Core;

  const CSS = `
  :root{--bg:#F6F5F1;--side:#FBFAF7;--card:#fff;--line:#E2E0D8;--line2:#EEECE6;--ctl:#8E8A80;--ink:#16181D;--mute:#5B616E;
    --acc:#0F766E;--acc-ink:#0B5F58;--acc-soft:#E7F1EF;--warn:#92400E;--warn-soft:#FDEFD9;--bad:#9F1239;--ok:#166534;--ok-soft:#DDF3E4}
  *{box-sizing:border-box} html,body{margin:0;background:var(--bg);color:var(--ink)}
  body{font:14px/1.45 Inter,"Segoe UI Variable Text","Segoe UI",ui-sans-serif,system-ui,Roboto,sans-serif}
  .due .w,.due-row,.badge,.pill,.date,.cal-grid,.grades-table,.meta,.foot,.search-info small{font-variant-numeric:tabular-nums}
  h1,h2,.card .m{text-wrap:balance} .note,.sub,.empty{text-wrap:pretty}
  .icon{flex:none;vertical-align:-.16em}
  a{color:inherit;text-decoration:none} a:hover{color:var(--acc-ink)} button{font:inherit;color:inherit}
  :focus-visible{outline:2px solid var(--acc);outline-offset:2px}
  :is(h1,h2)[tabindex="-1"]:focus{outline:none}
  .skip-link{position:fixed;top:8px;left:8px;z-index:20;transform:translateY(-150%)}
  .skip-link:focus{transform:none}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
  @media(prefers-reduced-motion:reduce){*,::before,::after,::backdrop{animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important}}
  .btn,.hov,.tr,.chip-b,.link,.tabs a,.menu button,.search-result{transition:background-color .12s,border-color .12s,color .12s}
  :root[data-lightspace-switching] *{transition:none!important}
  .btn:not([disabled],[aria-disabled=true]):active,.chip-b:active{transform:translateY(1px)}
  @keyframes appear{from{opacity:0;transform:translateY(-4px)}} @keyframes fade{from{opacity:0}} @keyframes spin{to{transform:rotate(360deg)}}
  .menu{animation:appear .12s ease-out} .search-dialog[open]{animation:appear .14s ease-out} .search-dialog[open]::backdrop{animation:fade .14s ease-out}
  [data-a=refresh][aria-disabled=true] .icon{animation:spin 1s linear infinite}
  .sync-toast{position:fixed;right:24px;bottom:24px;z-index:9;width:min(360px,calc(100vw - 48px));box-shadow:0 10px 30px rgba(22,24,29,.14);animation:fade .2s}
  .h{font-family:"Space Grotesk",Inter,"Segoe UI Variable Display","Segoe UI",ui-sans-serif,system-ui,sans-serif;letter-spacing:-.01em}
  .app{display:flex;min-height:100vh}
  .side{flex:0 0 272px;background:var(--side);border-right:1px solid var(--line);padding:20px 14px 0;display:flex;flex-direction:column;gap:14px;position:sticky;top:0;height:100vh;overflow:auto;scroll-padding-bottom:130px}
  .side>*{flex:none}
  .brand{display:flex;align-items:center;height:28px;padding:0 6px;color:var(--ink)} .brand-word{display:block;height:28px;width:auto}
  .lbl{font-size:12px;color:var(--mute);letter-spacing:.04em;text-transform:uppercase;font-weight:600;margin:0}
  .lbl.warn{color:var(--warn)} .lbl.bad{color:var(--bad)}
  .sem{position:relative}
  .sem>button{width:100%;min-height:52px;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;border:1px solid var(--ctl);border-radius:10px;background:#fff;cursor:pointer;text-align:left}
  .menu{position:absolute;z-index:10;top:58px;left:0;right:0;background:#fff;border:1px solid var(--ctl);border-radius:10px;box-shadow:0 10px 30px rgba(22,24,29,.14);padding:6px}
  .menu button{width:100%;min-height:44px;display:flex;justify-content:space-between;align-items:center;padding:6px 10px;border:0;border-radius:8px;background:none;cursor:pointer;text-align:left}
  .sem .menu button{padding:6px 8px;gap:8px;font-size:13px;white-space:nowrap}
  .sem ul{list-style:none;margin:0}
  .menu .icon-check{color:var(--acc-ink)}
  .menu button[aria-current=true],.menu button[aria-checked=true]{background:var(--acc-soft);font-weight:600}
  .hov:hover,.menu button:hover{background:#ECEBE5}
  .navl{display:flex;flex-direction:column;gap:2px}
  .side-search{width:100%;min-height:40px;padding:0 10px;gap:8px;border-color:var(--line);color:var(--mute)}
  .side-search span{flex:1;text-align:left} .side-search:hover{color:var(--ink)}
  .side-search kbd{border-color:var(--ctl);background:none;padding:0 5px}
  .navl.primary .crs{min-height:40px}
  kbd{font:inherit;font-size:12px;color:var(--mute);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:2px 6px}
  .search-dialog{width:min(720px,90vw);margin:80px auto 0;border:1px solid var(--line);border-radius:14px;padding:0;
    color:var(--ink);background:var(--card);box-shadow:0 24px 60px #16181d47;max-height:calc(100vh - 100px)}
  .search-dialog::backdrop{background:rgba(22,24,29,.38)}
  .search-top,.search-scopes,.search-dialog footer{display:flex;align-items:center;gap:12px;padding:8px 18px;border-bottom:1px solid var(--line2)}
  .search-dialog input{flex:1;min-width:0;min-height:44px;font:inherit;font-size:17px;font-weight:500;border:0;border-radius:6px;padding:4px 8px;background:none;color:inherit}
  .search-dialog input:focus-visible{outline:none} .search-top:focus-within:not(:has(button:focus-visible)){box-shadow:inset 0 -2px 0 var(--acc)}
  #search-results:empty{display:none} .search-hint{margin:0;padding:22px 24px 24px;color:var(--mute)} .search-hint b{color:var(--ink);font-weight:600}
  ::placeholder{color:var(--mute);opacity:1}
  .search-more{margin:4px 10px 8px}
  .search-dialog input::-webkit-search-cancel-button{display:none}
  .search-top svg{color:var(--mute);flex:none}.search-top button{padding:0 5px}
  .search-scopes{justify-content:space-between;flex-wrap:wrap;color:var(--mute);font-size:12px}
  .search-scopes [role=group]{display:flex;flex-wrap:wrap;gap:6px}
  .search-scopes button{border-radius:999px;font-size:12px}
  .search-scopes button[aria-pressed=true]{background:var(--ink);color:#fff;border-color:var(--ink)}
  #search-results{max-height:min(51vh,560px);overflow:auto;padding:0 8px}
  .search-group{padding:10px 10px 4px}
  .search-result{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 10px;border-radius:9px}
  .search-result:hover,a.file:hover,a.due:hover{color:inherit} .search-result:hover{background:var(--side)}.search-result[aria-selected=true]{background:var(--acc-soft)}
  .search-info{flex:1;min-width:0}.search-info strong,.search-info small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .search-info small,.search-enter{color:var(--mute);font-size:12px}.search-info .dot{width:8px;height:8px;margin-right:6px}
  .search-enter{display:none}.search-result[aria-selected=true] .search-enter{display:inline}
  .search-badge{width:44px;flex:none;padding:3px 0;border-radius:5px;text-align:center;font-size:12px;font-weight:600;background:var(--line2);color:var(--mute)}
  #search-results{padding-bottom:10px}
  .search-badge--news{background:var(--acc-soft);color:var(--acc-ink)}.search-badge--deadline,mark{background:var(--warn-soft);color:inherit}
  mark{border-radius:2px}
  .search-load:not(:empty){padding:8px 18px;display:flex;flex-wrap:wrap;gap:8px}
  .search-load .empty{width:100%;margin:0;padding:5px 0}
  .search-dialog footer{flex-wrap:wrap;gap:16px;background:var(--side);border:0;border-top:1px solid var(--line2);color:var(--mute);font-size:12px}
  .search-dialog footer span:last-child{margin-left:auto}
  .course-inner{width:100%;max-width:1160px;margin:0 auto;padding:28px 36px;overflow:auto}
  .grades-wrap{display:grid;grid-auto-rows:max-content;gap:16px}
  .grades-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .grades-summary .panel{padding:16px 18px}
  .grades-summary .sub,.grades-table small{font-size:12px;color:var(--mute);display:block}
  .grades-count{font-size:28px;display:block;margin-top:4px} .grades-count .sub{display:inline;font-size:15px;font-weight:500}
  .grades-final{font-size:20px;display:block;margin-top:8px}
  .grades-summary p,.grades-empty p{margin:8px 0 0}
  .grades-table{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:auto}
  .grades-table table{border-collapse:collapse;width:100%;text-align:left}
  .grades-table th{background:var(--side);color:var(--mute);font-size:12px}
  .grades-table th,.grades-table td{padding:12px} .grades-table :is(th,td):first-child{padding-left:20px}
  .grades-table :is(th,td):last-child{padding-right:20px} .grades-table :is(th,td):nth-child(4){text-align:right}
  .grades-table tr:not(.grade-feedback){border-bottom:1px solid var(--line2)}
  .grades-table tr.grade-feedback{border-bottom:1px solid var(--line2)} .grades-table tr:has(+.grade-feedback:not([hidden])){border-bottom:0} .grades-table tbody tr:last-child{border-bottom:0}
  .grade-feedback h3{margin-bottom:6px} .grade-feedback td{padding-top:0} .grade-feedback td>div{padding:12px 16px;background:var(--bg);border-radius:10px}
  .grades-empty{border-style:dashed;border-color:var(--ctl)}
  .calendar-wrap{gap:16px}
  .assessment-strip .due:first-of-type{background:var(--warn-soft);border-radius:8px}
  .assessment-strip .due{grid-template-columns:minmax(135px,auto) minmax(0,1fr) auto}
  .assessment-strip .note a,.assessment-strip .empty a{color:var(--acc-ink);text-decoration:underline}
  .feedback-item{border-top:1px solid var(--line2);padding:10px 0}
  .feedback-item .feedback-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .feedback-item .sub .dot{margin-right:6px;width:8px;height:8px}
  .feedback-item .link{min-height:40px}
  .feedback-detail{background:var(--bg);border-radius:8px;padding:12px;margin-top:8px;overflow-wrap:anywhere}
  .feedback-detail img{max-width:100%} :is(.feedback-detail,.grade-feedback) :is(p,ul,ol):first-child{margin-top:0} :is(.feedback-detail,.grade-feedback) :is(p,ul,ol):last-child{margin-bottom:0}
  .visit-summary{display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap}
  .visit-summary>div{flex:1;display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap}
  .visit-summary a,.visit-summary summary{color:var(--acc-ink);text-decoration:underline}
  .visit-summary details>div{display:grid;gap:6px;margin-top:6px}
  .visit-summary .visit-link{min-height:40px;display:inline-flex;align-items:center}
  .visit-summary summary{cursor:pointer;min-height:40px;align-content:center}
  .calendar-wrap .page-head h1{margin-right:8px;min-width:210px}
  .calendar-wrap [data-a=cal-month]{min-width:44px;justify-content:center}
  .cal-switch{display:flex;padding:3px;background:var(--line2);border-radius:10px}
  .cal-switch .btn{border:0;background:none}
  .cal-switch button[aria-pressed=true]{background:var(--card);box-shadow:inset 0 0 0 1px var(--ctl)}
  .cal-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,320px);gap:16px;align-items:start}
  .cal-grid{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
  .cal-grid{--week-width:52px;--day-heading:26px;--day-padding:6px;--range-track:28px}
  .cal-row{display:grid;grid-template-columns:var(--week-width) repeat(7,minmax(0,1fr))}
  .cal-week-row{position:relative}
  .cal-row+.cal-row{border-top:1px solid var(--line2)}
  .cal-week,.cal-weekdays{background:var(--side);color:var(--mute);font-size:12px;font-weight:600}
  .cal-weekdays span,.cal-week{padding:9px 8px} .cal-week{text-align:center}
  .cal-day{min-height:112px;min-width:0;background:var(--card);border:0;border-left:1px solid var(--line2);padding:6px;cursor:pointer;
    display:flex;flex-direction:column;gap:4px;text-align:left}
  .cal-day.outside,.cal-day:hover{background:var(--side)}
  .cal-day[aria-pressed=true]{background:var(--acc-soft);box-shadow:inset 0 0 0 2px var(--acc)}
  .cal-day:focus-visible{outline:3px solid var(--ink);outline-offset:-5px}
  .cal-day-head{display:flex;align-items:center;justify-content:space-between;gap:4px;width:100%;font-size:13px;font-weight:600}
  .cal-week-row .cal-day-head{min-height:var(--day-heading);margin-bottom:calc(var(--range-lanes) * var(--range-track))}
  .cal-day-head small,.cal-chip>span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cal-text{display:grid;min-width:0} .cal-text b,.cal-text small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600} .cal-text small{font-size:11px;font-weight:400;color:var(--mute)}
  .cal-day .cal-chip{position:relative;margin-inline:-3px;max-width:none;padding:3px 3px 3px 8px;line-height:1.2;overflow:hidden} .cal-day .cal-chip::before{content:"";position:absolute;inset:0 auto 0 0;width:3px;background:var(--course-color)}
  .cal-day .cal-text b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;overflow-wrap:break-word;hyphens:auto} .cal-more{padding:0 6px;font-size:11px;color:var(--mute)}
  .cal-day-head>span{white-space:nowrap;flex:none}
  .cal-chip.window,.cal-chip.announcement{font-size:11px}
  .cal-suggestion .btn.done:disabled{opacity:1}
  .cal-day-head small{font-weight:500;color:var(--mute)}
  .cal-day-head>span{min-height:26px;min-width:26px;display:grid;place-content:center;border-radius:99px}
  .cal-today{color:white;background:var(--acc)}
  .cal-chip{display:flex;align-items:center;gap:5px;max-width:100%;padding:3px 6px;font-size:12px;line-height:1.25;
    border:1px solid var(--ctl);border-radius:6px;background:var(--card)}
  .cal-chip .dot{width:7px;height:7px;border-radius:2px}
  .cal-chip.deadline{background:var(--warn-soft);background:color-mix(in srgb,var(--course-color,var(--warn)) 13%,white);border-color:transparent}
  .cal-chip.announcement{border-style:dashed}
  .cal-ranges{position:absolute;pointer-events:none;inset:calc(var(--day-padding) + var(--day-heading) + 4px) 0 auto var(--week-width);
    display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-auto-rows:var(--range-track)}
  .cal-range{margin:0 6px 4px;min-width:0;color:var(--ink);font-weight:600}
  .cal-range.window{background:var(--side)}
  .cal-range.continues-left{margin-left:1px;border-top-left-radius:0;border-bottom-left-radius:0}
  .cal-range.continues-right{margin-right:1px;border-top-right-radius:0;border-bottom-right-radius:0}
  .cal-aside{display:grid;gap:14px}
  .cal-aside .panel{padding:16px 18px} .cal-aside .note{margin:4px 0 0;padding:0;border:0}
  .cal-event,.cal-suggestion{display:flex;gap:10px;align-items:flex-start;margin-top:10px;padding-top:10px;border-top:1px solid var(--line2)}
  .cal-event .dot{margin-top:5px} .cal-event strong a{margin-block:-10px} .cal-suggestion .dot{margin-top:15px}
  .cal-aside small,.cal-agenda small{display:block;color:var(--mute);font-size:12px}
  .cal-suggestion>div{flex:1;min-width:0} .cal-suggestion a{color:inherit} .cal-suggestion a:hover{color:var(--acc-ink);text-decoration:underline}
  .cal-suggestion small b{font-weight:600;color:var(--ink)}
  .cal-suggestion .btn{font-size:12px;padding:0 12px}
  .cal-filter{display:flex;align-items:center;gap:10px;min-height:40px;cursor:pointer}
  .cal-filter span{flex:1}.cal-filter input{width:17px;height:17px;margin:0}
  .cal-key{display:grid;gap:6px;margin-top:8px;padding-top:10px;border-top:1px solid var(--line2);font-size:12px;color:var(--mute)}
  .cal-key span{display:flex;align-items:center;gap:8px}.cal-key i{width:22px;height:14px;padding:0;flex:none}
  .cal-agenda-row{display:grid;grid-template-columns:115px 1fr;gap:16px;padding:12px 0;border-bottom:1px solid var(--line2)}
  .cal-agenda .cal-event{border:0;padding:0;margin:0 0 8px}
  .manage-wrap{gap:20px}
  .manage-search{min-height:44px;width:min(280px,100%);border:1px solid var(--ctl);border-radius:9px;padding:8px 12px;font:inherit;background:var(--card)}
  .manage-group+.manage-group{margin-top:16px}
  .manage-group summary{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;list-style:none}
  .manage-group summary::-webkit-details-marker{display:none}
  .manage-group summary>.icon{color:var(--mute);transition:transform .15s} .manage-group[open]>summary>.icon,.tr[aria-expanded=true] .icon{transform:rotate(90deg)}
  .manage-group summary strong{font-size:18px;font-weight:600}
  .manage-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:10px}
  .manage-card{position:relative;gap:7px;padding:14px 16px}.manage-card:focus-within{border-color:var(--ctl)}
  .manage-card.is-hidden{background:var(--side);color:var(--mute)}
  .manage-link{font-size:15px;font-weight:600;line-height:1.3}
  .manage-link::after{content:"";position:absolute;inset:0;border-radius:12px}
  .manage-link:focus-visible::after{outline:2px solid var(--acc)}
  .manage-code{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute)}
  .manage-code .dot{width:8px;height:8px;border-radius:2px}
  .manage-bottom{margin-top:auto;min-height:40px;border-top:1px solid var(--line2);display:flex;align-items:center;justify-content:space-between;gap:8px}
  .manage-bottom>small{font-size:12px;color:var(--mute)}.manage-bottom>small.warn{color:var(--warn)}
  .manage-options{position:relative;z-index:1}
  .manage-options .btn{min-height:40px}
  .manage-options .btn.ellipsis{width:40px;padding:0;justify-content:center;color:var(--mute)}
  .manage-options:has([aria-expanded=true]){z-index:3}
  .manage-menu{left:auto;top:100%;right:0;width:240px}
  .manage-menu hr{margin:4px 6px;border:0;border-top:1px solid var(--line2)}
  .manage-menu.up{top:auto;bottom:100%}
  .manage-menu button{min-height:40px}.manage-menu .lbl{padding:7px 10px 3px;font-size:11px}
  .manage-menu button[aria-current=true]{background:var(--acc-soft);font-weight:600}
  .manage-list .manage-code{font-size:14px} .settings-course:not(.is-hidden) .manage-code{color:var(--ink)}
  .page.settings-wrap{gap:18px;max-width:892px}
  .settings-wrap .panel{display:grid;gap:12px;padding:18px 22px}
  .settings-wrap h2{font-size:16px}
  .settings-wrap p{margin:0}
  .settings-name{display:grid;gap:6px;max-width:450px}
  .settings-name .row-gap{flex-wrap:nowrap}.settings-name input{min-width:0;flex:1}
  .settings-wrap input[type=text],.settings-wrap select{min-height:42px;padding:0 12px;border:1px solid var(--ctl);border-radius:9px;font:inherit;background:var(--card);color:var(--ink)}
  .settings-course{display:grid;grid-template-columns:minmax(145px,1fr) minmax(145px,220px) 74px 40px;gap:10px;align-items:center;
    min-height:52px;border-top:1px solid var(--line2)}
  .settings-course.is-hidden{color:var(--mute)}.settings-course>.manage-options{justify-self:end}
  .settings-course label,.sync-option{display:flex;align-items:center;gap:8px;min-height:40px;cursor:pointer}
  .settings-course input,.sync-option input{width:17px;height:17px;accent-color:var(--acc);margin:0}
  .sync-option{padding:0 8px;margin-inline:-8px;border-radius:8px} .page .settings-course>.manage-code{gap:8px}
  .sync-option:hover{background:var(--side)}.sync-option small{display:block}
  .settings-actions{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}
  .theme-options{display:flex;flex-wrap:wrap;gap:4px 28px}
  .settings-wrap .danger{border-color:var(--bad);color:var(--bad)}
  .settings-confirm{padding:12px;border:1px solid var(--line);border-radius:9px;background:var(--side);display:grid;gap:8px}
  .settings-keys{display:grid;grid-template-columns:160px 1fr;gap:8px 16px;margin:0;font-size:13px;align-items:center}
  .settings-keys dd{margin:0}
  .settings-shortcut-label{margin-bottom:4px;font-weight:500}
  @media(max-width:940px){.settings-course{grid-template-columns:minmax(130px,1fr) minmax(130px,1fr) 56px 40px}}
  
  .cal-day{container-type:inline-size} @container (max-width:80px){.cal-verb{display:none}}
  @media(max-width:1120px){.manage-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:1280px){.cal-layout{grid-template-columns:minmax(0,1fr)}.cal-aside{grid-template-columns:repeat(2,minmax(0,1fr))}.cal-aside>[aria-label='Found in announcements']{grid-column:1/-1;order:1}}
  .crs{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 10px;border-radius:8px}
  .crs.on{background:var(--acc-soft)} .crs.on b{font-weight:600}
  .dot{width:10px;height:10px;border-radius:3px;flex:none;display:inline-block}
  .crs .t{flex:1;min-width:0;display:flex;flex-direction:column} .crs .t b{font-weight:500;line-height:1.3} .crs .t b,.tr .tt b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal}
  .navl:not(.primary) .crs{padding-block:4px}
  .crs .t small{font-size:12px;color:var(--mute)}
  .badge{font-size:12px;font-weight:600;color:var(--acc-ink);background:#DCEDEA;border-radius:999px;padding:1px 8px}
  .foot{margin-top:auto;position:sticky;bottom:0;background:var(--side);border-top:1px solid var(--line);padding:12px 0 12px 10px;display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--mute)}
  @media(max-height:800px){.navl:not(.primary) .crs small{display:none}.navl .crs{min-height:40px}.foot{padding-block:6px;gap:0}}
  .foot .row{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .btn{min-height:40px;padding:0 14px;border:1px solid var(--ctl);border-radius:9px;background:#fff;cursor:pointer;font-weight:500;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
  .btn:hover{color:inherit;background:#FBFAF7} .btn[disabled],.btn[aria-disabled=true]:not(.done){opacity:.5;cursor:default}
  .btn.sm{min-height:40px;padding:0 10px;font-size:12px}
  .btn.pri{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:600} .btn.pri:hover{background:var(--acc-ink)}
  .btn.ghost{border-color:transparent;background:none;color:var(--acc-ink)}
  .btn.done{background:var(--ok-soft);border-color:var(--ok-soft);color:var(--ok)}
  .link{color:var(--acc-ink);font-weight:500;border:0;background:none;cursor:pointer;min-height:40px;padding:0;display:inline-flex;align-items:center;gap:4px}
  .row-gap{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  main{flex:1;min-width:0}
  .page{max-width:1160px;margin:0 auto;padding:28px 36px;display:flex;flex-direction:column;gap:26px}
  .page.wide{max-width:none;margin:0}
  .page-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px}
  .page-head .outlook-link{min-height:44px;background:var(--card)}
  .page-head h1{margin:4px 0 0;font-size:28px;font-weight:600}
  .sub{font-size:13px;color:var(--mute)} small.sub{font-size:12px}
  h2{margin:0;font-size:15px;font-weight:600}
  .cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:8px;transition:border-color .12s}
  a.card:hover{border-color:var(--ctl);color:inherit}
  .card .c{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--mute)}.card .c .course-label{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.course-code{flex:none;margin-left:-4px}
  .card .m{font-weight:600;font-size:15px;line-height:1.3}
  .card .d{font-size:13px;color:var(--mute)}
  .card .cta{margin-top:auto;font-size:13px;color:var(--acc-ink);font-weight:500}
  .grid{display:grid;grid-template:auto auto 1fr/minmax(0,7fr) minmax(0,5fr);gap:24px;align-items:start}
  .grid>.panel{grid-column:1} .grid>.news-panel{grid-column:2;grid-row:1/span 3}
  @media (max-width:1100px){.grid{grid-template:none/minmax(0,1fr)} .grid>.news-panel{grid-column:1;grid-row:auto}}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px} .panel:has(>.ph){padding-top:10px}
  .start{display:grid;gap:10px;justify-items:start}
  .cap::first-letter{text-transform:uppercase}
  .ph{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:40px}
  .grp{margin-top:12px} .grp .lbl{padding-bottom:4px}
  .due{display:grid;grid-template-columns:92px minmax(0,1fr) auto;gap:12px;align-items:center;min-height:56px;padding:6px 8px;margin:0 -8px;border-radius:8px}
  .due .w{font-size:12px;font-weight:600;line-height:1.25}
  .due .tt,.due-row .tt{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .due .mt{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mute)}
  .chip{font-size:12px;font-weight:600;border-radius:999px;padding:2px 9px;white-space:nowrap} .chip.ok{color:var(--ok);background:var(--ok-soft)} .chip.warn{color:var(--warn);background:var(--warn-soft)}
  .ann{display:flex;gap:10px;padding:10px 8px;margin:2px -8px 0;border-radius:8px;border:0;background:none;width:calc(100% + 16px);text-align:left;cursor:pointer}
  .tree-pane .ann{margin:2px 0 0;width:100%}
  .ann,.tr{position:relative} .ann.sel::before,.tr.sel::before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:3px;border-radius:3px;background:var(--acc)} .ann.sel{background:var(--acc-soft)}
  .u.seen{border:1.5px solid var(--ctl)} .u.unread{background:var(--acc)}
  .ann .u{flex:none;margin-top:6px;width:8px;height:8px;border-radius:50%}
  .ann .pv{display:block;font-size:13px;color:var(--mute);line-height:1.4;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ann .meta{display:block;font-size:12px;color:var(--mute);margin-top:4px}
  .ann-body{margin:4px 0 10px 18px;padding:12px 14px;background:var(--bg);border-radius:10px;font-size:14px;line-height:1.55;overflow-wrap:anywhere}
  .ann-html>:first-child{margin-top:0} .ann-html>:last-child{margin-bottom:0}
  .file{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 8px;margin:0 -8px;border-radius:8px;border:0;background:none;width:calc(100% + 16px);text-align:left;cursor:pointer}
  .ext{display:inline-block;flex:none;width:44px;font-size:12px;font-weight:600;text-align:center;border-radius:5px;padding:3px 0;color:var(--mute);background:#EEECE6}
  .ext--red{color:#9F1239;background:#FCE7EC} .ext--green{color:#166534;background:#DDF3E4} .ext--blue{color:#1E40AF;background:#E3EAFB}
  .ext--orange{color:#9A3412;background:#FDE8DC} .ext--indigo{color:#3730A3;background:#E6E7FB}
  .file .n{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500} .file small{font-size:12px;color:var(--mute)}
  .empty{font-size:13px;color:var(--mute);margin:10px 0 4px}
  .note{font-size:12px;color:var(--mute);margin:10px 0 0} .note.warn{color:var(--warn)}
  .bar{height:6px;background:var(--line2);border-radius:3px;overflow:hidden;flex:1} .bar i{display:block;height:100%;background:var(--acc);transition:width .2s}
  .banner{display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:10px;margin:0;background:var(--warn-soft);color:#7C2D12;font-size:13px}
  .foot-alert{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:40px;padding:4px 10px;margin:0 -10px;border-radius:8px;background:var(--warn-soft);color:var(--warn);font-weight:500}
  .foot-alert a{display:inline-flex;align-items:center;min-height:40px;text-decoration:underline;color:inherit}
  .skel{background:linear-gradient(90deg,#EEECE6,#F6F5F1,#EEECE6);background-size:200% 100%;animation:sk 1.6s linear infinite;border-radius:8px;height:120px}
  .skel-row{display:grid;align-content:center}
  @keyframes sk{to{background-position:-200% 0}}
  /* course view */
  main.course{height:100vh;display:flex;flex-direction:column;min-width:0}
  .ch{padding:16px 28px 0;background:var(--side);border-bottom:1px solid var(--line)}
  .ch-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px}
  .ch-top>:first-child{flex:1;min-width:min(320px,100%)}
  .ch-title{margin:2px 0 0;display:flex;align-items:center;gap:10px;font-size:24px;font-weight:600}
  .tabs{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}
  .tabs a{min-height:44px;display:flex;align-items:center;gap:6px;padding:0 14px;color:var(--mute);font-weight:500;box-shadow:inset 0 -2px 0 transparent}
  .tabs a.on{color:var(--ink);font-weight:600;box-shadow:inset 0 -2px 0 var(--acc)}
  .pill{font-size:12px;font-weight:600;color:var(--mute);background:#EEECE6;border-radius:999px;padding:1px 8px;white-space:nowrap;flex:none}
  .pill.warn{color:var(--warn);background:var(--warn-soft)} .pill.ok{color:var(--acc-ink);background:#DCEDEA}
  .cv{flex:1;min-height:0;display:flex}
  .tree-pane{flex:0 0 380px;max-width:42%;background:#fff;border-right:1px solid var(--line);padding:12px;display:flex;flex-direction:column;gap:10px;overflow:auto}
  .search{display:flex;align-items:center;gap:8px;min-height:42px;padding:0 12px;border:1px solid var(--ctl);border-radius:9px;color:var(--mute)}
  .search:focus-within{box-shadow:0 0 0 2px var(--acc)} .search input{border:0;outline:0;flex:1;font:inherit;background:none;color:var(--ink)}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chip-b{min-height:40px;padding:0 12px;border-radius:999px;border:1px solid var(--ctl);background:#fff;font-size:12px;font-weight:500;cursor:pointer}
  .chip-b.on{background:var(--ink);border-color:var(--ink);color:#fff}
  @media(max-width:1120px){.chips{gap:4px}.chip-b{padding:0 9px}}
  .tree{display:flex;flex-direction:column;gap:1px}
  .tr{display:flex;align-items:center;gap:8px;min-height:40px;padding:4px 8px;border:0;border-radius:7px;background:none;cursor:pointer;text-align:left;width:100%}
  .tr:hover{background:#F1F0EB;color:inherit} .tr.sel{background:var(--acc-soft)}
  .tr .chev{flex:none;display:flex;width:14px;color:var(--mute)}
  .tr .tt{flex:1;min-width:0;display:flex;flex-direction:column;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tr .tt>span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:normal;line-height:1.35} .tr .tt b{font-weight:600;line-height:1.3} .tr .tt small{font-size:12px;color:var(--mute)}
  .preview-pane{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px;padding:18px 24px;overflow:auto}
  .pv-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:flex-start}
  .pv-head .btn.ghost{padding:0 6px;margin:0 -6px}
  .pv-title{margin:2px 0;font-size:20px;font-weight:600}
  .pv-frame{flex:1;min-height:480px;width:100%;border:1px solid var(--line);border-radius:10px;background:#fff}
  .pv-box{flex:1;min-height:320px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px;text-align:center}
  .pv-box.text{align-items:stretch;justify-content:flex-start;text-align:left;overflow:auto} .pv-box pre{margin:0;font:12.5px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap}
  .csv{border-collapse:collapse;font-size:13px} .csv td,.csv th{border:1px solid var(--line2);padding:4px 8px;text-align:left;white-space:nowrap} .csv th{background:var(--side)}
  .dlbar{display:flex;align-items:center;gap:12px}
  [hidden]{display:none!important}
  .tree-pane[aria-label="Announcement list"]{padding-inline:12px}
  .breadcrumb ol{display:flex;align-items:center;gap:6px;list-style:none;margin:0;padding:0}.breadcrumb li+li::before{content:'›';margin-right:6px}
  .course-download{position:relative}.course-download summary{cursor:pointer}.course-download .menu{top:44px;left:auto;min-width:175px}
  .pv-missing{margin:auto;max-width:420px;text-align:center}.pv-missing .row-gap{justify-content:center}
  .mod-list{display:flex;flex-direction:column;gap:2px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 16px}
  .reader .ann-html{max-width:720px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px 26px;font-size:15px;line-height:1.6;overflow-wrap:anywhere;overflow-x:auto}
  .ann-html a{color:var(--acc-ink);text-decoration:underline} .ann-html img{max-width:100%;height:auto} .ann-html table{border-collapse:collapse} .ann-html :is(td,th){overflow-wrap:normal} .ann-html td,.ann-html th{border:1px solid var(--line2);padding:4px 8px}
  .attachment-panel{max-width:720px;margin-top:16px}
  .attachment-panel h3{margin:0;font-size:15px}
  .attachment-entry{border-top:1px solid var(--line2)}
  .attachment-row{display:flex;align-items:center;gap:8px;padding:4px 0}
  .attachment-row .file{flex:1;min-width:0;width:auto;margin:0;color:inherit;text-align:left}
  .attachment-row .file[aria-pressed=true]{background:var(--acc-soft)}
  .attachment-row .n{overflow-wrap:anywhere;white-space:normal}
  .attachment-error{margin:0 8px 6px} .attachment-error .link{min-height:24px}
  .attachment-error a{color:var(--acc-ink);text-decoration:underline}
  .attachment-preview{margin-top:12px;border-top:1px solid var(--line2);padding-top:12px;overflow-wrap:anywhere}
  .attachment-preview img,.attachment-preview video{display:block;max-width:100%;max-height:65vh;margin-top:8px}
  .attachment-preview iframe.pv-frame{height:65vh;min-height:280px;margin-top:8px}
  .attachment-preview pre{white-space:pre-wrap}
  .attachment-preview a{color:var(--acc-ink);text-decoration:underline}
  .due-wrap{display:flex;flex-direction:column;gap:14px}
  .due-group+.due-group{border-top:1px solid var(--line);padding-top:12px;margin-top:12px}
  .due-actions{display:grid;grid-template-columns:112px auto;align-items:center;justify-items:start;gap:8px}
  .due-row [data-a=c-feedback]{margin-top:6px} .due-row:has([data-a=c-feedback])>:is(.date,.due-actions){align-self:start}
  .due-row>.feedback-detail{grid-column:2/-1}
  .due-row{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:14px;align-items:center;min-height:60px;padding:8px 0;border-top:1px solid var(--line2)}
  .due-row:first-of-type{border-top:0}
  .date{text-align:center;line-height:1.1} .date span{display:block;font-size:12px;font-weight:600;color:var(--mute);text-transform:uppercase} .date b{font-size:22px;font-weight:600}
  details.panel summary{cursor:pointer;min-height:40px;display:flex;align-items:center}
  .page a:not(.card,.due,.file,.search-result),.cal-event a,.cal-suggestion a,.course-inner .panel>a,.settings-course>a,.attachment-preview a{display:inline-flex;align-items:center;gap:4px;min-height:40px}
  .settings-course select{appearance:none;padding-right:28px;background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='m2 4 4 4 4-4' fill='none' stroke='%235B616E'/%3E%3C/svg%3E") no-repeat right 8px center}
  /* narrow windows and browser zoom */
  @media(max-width:900px){.side{flex-basis:208px;padding-inline:10px}.page,.course-inner{padding:20px 18px}.ch{padding-inline:18px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}
    .cv{position:relative;flex-direction:column;overflow:auto}.cv>*{position:relative}.settings-name .row-gap{flex-wrap:wrap}.cv .tree-pane{flex:none;max-width:none;max-height:50vh;border-right:0;border-bottom:1px solid var(--line)}.cv .preview-pane{flex:none;overflow:visible}
    .due .tt,.due-row .tt,.tr .tt>span,.file .n{white-space:normal}.cal-aside{grid-template-columns:minmax(0,1fr)!important}.side-search kbd{display:none}}
  @media(max-width:800px){.cal-day .cal-text,.cal-more{display:none}.cal-day .cal-chip{height:10px}}
  :root[data-lightspace-dark]{
    color-scheme:dark;
    --bg:#111418;--side:#171B20;--card:#1E242B;--line:#38424E;--line2:#2A333D;--ctl:#758394;
    --ink:#F2F4F6;--mute:#B1BCC8;--acc:#75D7C5;--acc-ink:#9BE8DA;--acc-soft:#203D3B;
    --warn:#FFD196;--warn-soft:#49331E;--bad:#FF9EB5;--ok:#9AE6B4;--ok-soft:#233C30;
  }
  :where(:root[data-lightspace-dark]) :is(.sem>button,.menu,.btn,.tree-pane,.chip-b,.pv-frame,.pv-box,.mod-list,.reader .ann-html){
    background-color:var(--card);
  }
  :where(:root[data-lightspace-dark]) .btn.ghost{background-color:transparent}
  :where(:root[data-lightspace-dark]) :is(.hov:hover:not(.on,.sel),.menu button:hover:not([aria-current=true],[aria-checked=true]),
    .btn:hover:not(.pri,.done),.tr:hover:not(.sel)){background-color:var(--line2)}
  :where(:root[data-lightspace-dark]) :is(.btn.pri,.cal-today){color:var(--bg);background:var(--acc)}
  :where(:root[data-lightspace-dark]) .btn.pri:hover{background:var(--acc-ink)}
  :where(:root[data-lightspace-dark]) :is(.chip-b.on,.search-scopes button[aria-pressed=true]){color:var(--bg);background:var(--ink)}
  :where(:root[data-lightspace-dark]) .pill{background:var(--line2)}
  :where(:root[data-lightspace-dark]) :is(.badge,.pill.ok){background:var(--acc-soft)}
  :where(:root[data-lightspace-dark]) .banner{color:var(--warn)}
  :where(:root[data-lightspace-dark]) .skel{background-image:linear-gradient(90deg,var(--line2),var(--card),var(--line2))}
  :where(:root[data-lightspace-dark]) .cal-chip.deadline{background:color-mix(in srgb,var(--course-color,var(--warn)) 20%,var(--card))}
  :where(:root[data-lightspace-dark]) .settings-course select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='m2 4 4 4 4-4' fill='none' stroke='%23B1BCC8'/%3E%3C/svg%3E")}
  :root[data-lightspace-dark] .dot{filter:brightness(1.35) saturate(.8)}
  :root[data-lightspace-dark] .cal-day .cal-chip::before{filter:brightness(1.35) saturate(.8)}
  :root[data-lightspace-dark] .cal-switch .btn{background:none} :root[data-lightspace-dark] .cal-switch .btn[aria-pressed=true]{background:var(--acc-soft);color:var(--acc-ink)}
  :root[data-lightspace-dark] .btn.done{background:var(--ok-soft)}
  :root[data-lightspace-dark] .ext{background:var(--line2)}
  :root[data-lightspace-dark] .ext--red{color:#FFA9BD;background:#472330} :root[data-lightspace-dark] .ext--green{color:#9AE6B4;background:#233C30}
  :root[data-lightspace-dark] .ext--blue{color:#B0C6FF;background:#253356} :root[data-lightspace-dark] .ext--orange{color:#FFC09E;background:#4A2C1C}
  :root[data-lightspace-dark] .ext--indigo{color:#C7C8FF;background:#302F5C}
  `;

  const S = { semKey: null, semOpen: false, shortcuts: true, open: new Set(), syncing: null, error: null, signedOut: false, vm: null, route: { view: 'home' } };
  let side, main, live, headingRoute, timer = null, viewRevision = 0, renderRevision = 0;
  let lastVisit = null, homeShownAt = null, dismissed = false;
  const pages = { calendar: CalendarView, courses: CoursesView, settings: SettingsView };
  const nav = [['home', 'Home'], ...Object.entries(pages).map(([key, page]) => [key, page.title])];
  let chordUntil = 0;

  const parseRoute = () => {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (p[0] === 'course' && /^\d+$/.test(p[1] || '')) {
      let sel = null;
      try { if (p[3]) sel = decodeURIComponent(p[3]); } catch { /* Fall back to the default selection. */ }
      return { view: 'course', ou: Number(p[1]), tab: ['content', 'news', 'due', 'grades'].includes(p[2]) ? p[2] : 'content', sel };
    }
    if (p.length === 1 && Object.hasOwn(pages, p[0])) return { view: p[0] };
    return { view: 'home' };
  };
  const navigate = (h) => { if (location.hash === h) onRoute(); else location.hash = h; };

  /** Set the read baseline for courses whose announcements loaded for the first time. Must run before anything in them is marked read. */
  async function seedNews(newsByCourse) {
    const [seen, seeded] = await Promise.all([Data.Prefs.get('seenNews', []), Data.Prefs.get('seededNews', [])]);
    const seeds = Core.seedSeenNews(newsByCourse, seen, seeded, Date.now() - 7 * 864e5);
    if (!seeds) return seen;
    // Read marks first: if this stops halfway, the course is simply set up again next time.
    const read = await Data.Prefs.update('seenNews', [], (saved) => [...new Set([...saved, ...seeds.seen])]);
    await Data.Prefs.update('seededNews', [], (saved) => [...new Set([...saved, ...seeds.seeded])]);
    return read;
  }

  // ---------- view model ----------
  async function buildVM(route, selected) {
    const today = Core.dayKey(new Date());
    const [c, me] = await Promise.all([Data.courses().catch((error) => ({ value: null, error })), Data.me().catch(() => null)]);
    const [overrides, pinnedList, hiddenList, displayName] = await Promise.all([
      Data.Prefs.get('semOverrides', {}), Data.Prefs.get('pinned', []), Data.Prefs.get('hiddenCourses', []), Data.Prefs.get('displayName', ''),
    ]);
    const pinned = new Set(pinnedList), hidden = new Set(hiddenList);
    const sems = Core.groupBySemester(c.value || [], overrides);
    const originals = Core.groupBySemester(c.value || []).map((sem) => ({ ...sem, courses: [] }));
    const catalog = [{ ...Core.parseSemester('', ''), courses: [] }, ...originals, ...sems];
    const semesters = [...new Map(catalog.map((sem) => [sem.key, sem])).values()].sort((a, b) => b.order - a.order);
    const allById = Object.fromEntries(sems.flatMap((s) => s.courses.map((x) => [x.id, x])));
    const curKey = (Core.currentSemester(sems, new Date().toISOString()) || {}).key;
    const courseSemester = route.view === 'course' && sems.find((s) => s.courses.some((c) => c.id === route.ou));
    const effective = semesters.find((s) => s.key === (courseSemester?.key || selected || curKey)) || sems[0] || semesters[0];
    const visible = effective.courses.filter((x) => !hidden.has(x.id));
    const ids = visible.map((x) => x.id);
    const byId = Object.fromEntries(visible.map((x) => [x.id, x]));

    // Never wait for the network here: draw what is saved, and fill in the rest as it arrives.
    const read = (fn, key) => fn(key, { wait: false }).catch(() => ({ value: null }));
    const [treeReads, newsReads, dueRead] = await Promise.all([
      Promise.all(ids.map((ou) => read(Data.toc, ou))), Promise.all(ids.map((ou) => read(Data.news, ou))), read(Data.deadlines, effective)]);
    const trees = treeReads.map((r) => r.value), newsL = newsReads.map((r) => r.value), semesterDeadlines = dueRead.value;
    const dl = semesterDeadlines?.filter((item) => byId[item.ou]) ?? null;

    const week1 = Core.semesterWeek1(trees.filter(Boolean));
    const isCurrent = effective.key === curKey;
    const week = isCurrent ? Core.weekNumber(week1, today) : null;

    const seenFiles = await Data.Prefs.get('seenFiles', {});
    const firstIndex = {}, newFiles = [];
    trees.forEach((t, i) => {
      if (!t) return; const ou = ids[i]; const files = Core.flatten(t, 'file');
      if (!seenFiles[ou]) firstIndex[ou] = Core.fileIndex(files);
      else for (const f of Core.diffFiles(seenFiles[ou], files)) newFiles.push({ ...f, course: byId[ou] });
    });
    if (Object.keys(firstIndex).length) await Data.Prefs.update('seenFiles', {}, (saved) => ({ ...firstIndex, ...saved }));

    const allNews = newsL.flat().filter(Boolean).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const seen = new Set(await seedNews(Object.fromEntries(ids.flatMap((ou, i) => newsL[i] ? [[ou, newsL[i]]] : []))));

    const cards = visible.map((course, i) => {
      const t = trees[i]; if (!t) return { course, kind: treeReads[i].pending ? 'loading' : 'missing' };
      const tw = Core.thisWeek(t, today, week1);
      if (isCurrent && tw.current) return { course, kind: 'week', mod: tw.current, files: Core.flatten(tw.current.children || [], 'file').length };
      if (isCurrent && (tw.next || tw.latest) && week && Core.isWeekBased(t)) return { course, kind: 'gap', next: tw.next, latest: tw.latest };
      return { course, kind: 'recent', files: Core.recentFiles(t, 2) };
    });

    const unseenBy = {}; for (const n of allNews) if (!seen.has(n.id)) unseenBy[n.ou] = (unseenBy[n.ou] || 0) + 1;

    const calendarAdds = await Data.Prefs.get('calendarAdds', {});
    const done = new Set(await Data.Prefs.get('doneItems', []));
    const next = Core.nextAssessments([...(dl || []), ...Object.values(calendarAdds).filter((item) => byId[item.ou])],
      today, { done, hidden });
    const suggested = Core.findDatesInAnnouncements(allNews, week1, dl || []).filter((item) => item.end >= today && !Object.hasOwn(calendarAdds, Core.calendarId(item))).length;
    const seenFeedback = new Set(await Data.Prefs.get('seenFeedback', []));
    const feedback = (dl || []).filter((item) => item.kind === 'assignment' && item.hasFeedback)
      .map((item) => ({ ...item, key: Core.doneKey(item), course: byId[item.ou] })).reverse();
    const feedbackCourses = route.view === 'courses' ? Object.values(allById) : effective.courses;
    const otherDeadlines = route.view === 'courses' ? await Promise.all(sems.filter((sem) => sem.key !== effective.key)
      .map(async (sem) => (await Data.Cache.getRec(Data.deadlineKey(sem)))?.v || [])) : [];
    const updatesByCourse = Object.fromEntries(await Promise.all(feedbackCourses.map(async (course) =>
      [course.id, (await Data.Cache.getRec('updates:' + course.id))?.v])));
    const feedbackBy = Core.feedbackCounts([...(semesterDeadlines || []), ...otherDeadlines.flat()], seenFeedback, updatesByCourse);
    const gradePairs = route.view === 'home' ? await Promise.all(visible.map(async (course) => {
      const saved = await Data.Cache.getRec('grades:' + course.id);
      return saved?.v?.available ? [[course.id, saved.v.rows]] : [];
    })) : [];
    const cachedGrades = Object.fromEntries(gradePairs.flat());
    return { today, week, week1, isCurrent, sems, semesters, curKey, sem: effective, visible, byId, allById, pinned, hidden, overrides,
      first: displayName || me?.value?.first || '', brightspaceName: me?.value?.first || '', displayName, noCoursesSaved: !c.value, coursesError: c.error,
      cards, deadlines: dl, done, groups: dl ? Core.groupDeadlines(dl, today) : null, allNews, calendarAdds, next, suggested,
      feedback, feedbackBy, seenFeedback, cachedGrades, newFileCount: newFiles.length,
      duePending: !!dueRead.pending, datesIncomplete: dueRead.partial, newsPending: newsReads.some((r) => r.pending),
      newsMissing: newsReads.some((r) => !r.value && !r.pending), seen, newFiles: newFiles.sort((a, b) => (b.modified || '').localeCompare(a.modified || '')).slice(0, 8),
      unseenBy, syncedAt: c.at, loading: treeReads.some((r) => r.pending) };
  }

  // ---------- sidebar ----------
  function sidebar(vm) {
    const s = vm.sem, curOu = S.route.view === 'course' ? S.route.ou : null;
    const courses = [...vm.visible].sort((a, b) => Number(vm.pinned.has(b.id)) - Number(vm.pinned.has(a.id)));
    const monday = Core.weekStart(vm.today);
    const count = (vm.deadlines || []).filter((d) => Core.intersectsDays(d, monday, Core.addDays(monday, 6))).length;
    return `<div class="brand">${Brand.wordmark('Lightspace', 'class="brand-word"')}</div>
      ${vm.noCoursesSaved ? '' : `<div class="sem">
        <button type="button" data-a="sem" aria-expanded="${S.semOpen}" ${S.semOpen ? 'aria-controls="semester-options"' : ''}><span><span class="lbl" style="display:block;font-size:11px">Semester</span><b>${esc(s.label)}</b></span>${Kit.icon('down', 16)}</button>
        ${S.semOpen ? `<ul class="menu" id="semester-options">${vm.semesters.filter((x) => x.courses.length || x.key === s.key).map((x) => `<li><button data-a="pick" data-k="${esc(x.key)}" ${x.key === s.key ? 'aria-current="true"' : ''}><span>${esc(x.label)} ${x.key === s.key ? Kit.icon('check') : ''}</span><small style="color:var(--mute)">${((n) => n + (n === 1 ? ' course' : ' courses'))(x.courses.filter((course) => !vm.hidden.has(course.id)).length)}</small></button></li>`).join('')}</ul>` : ''}
      </div>`}
      <button class="btn side-search" data-a="search" aria-haspopup="dialog" aria-keyshortcuts="Control+K">${Kit.icon('search', 15)}<span>Search</span><kbd aria-hidden="true">Ctrl K</kbd></button>
        <div class="navl primary">${nav.map(([view, label]) => {
        const active = S.route.view === view;
        return `<a class="crs hov${active ? ' on' : ''}" href="#/${view === 'home' ? '' : view}" ${active ? 'aria-current="page"' : ''}><span class="t"><b>${label}</b></span>${view === 'calendar' && count ? `<span class="pill warn"><span aria-hidden="true">${count} this week</span><span class="sr-only">${count} due this week</span></span>` : ''}</a>`;
      }).join('')}</div>
      <div class="navl">
        ${vm.noCoursesSaved ? '' : `<div class="lbl" style="padding:0 10px 6px">Courses · ${esc(s.short)}</div>`}
        ${courses.map((c) => {
          const news = vm.unseenBy[c.id] || 0, counts = vm.feedbackBy[c.id];
          const feedback = counts ? counts.items + counts.more : 0;
          const total = news + feedback;
          const breakdown = [news && `${news} announcement${news === 1 ? '' : 's'}`, feedback && `${feedback} feedback`].filter(Boolean).join(', ');
          const status = esc(`${total} new: ${breakdown}`);
          return `<a class="crs hov${curOu === c.id ? ' on' : ''}" href="#/course/${c.id}" ${curOu === c.id ? 'aria-current="page"' : ''}><span class="dot" style="background:${c.color}" aria-hidden="true"></span><span class="t" title="${esc(c.name)}"><b>${esc(c.name)}</b><small>${esc(c.code)}</small></span>${total ? `<span class="badge" role="img" aria-label="${status}" title="${status}">${total}</span>` : ''}</a>`;
        }).join('')}
      </div>
      <div class="foot">
        ${S.signedOut ? '<div class="foot-alert"><span>Signed out of Brightspace</span><a href="/d2l/home">Sign in</a></div>'
          : S.error && S.route.view !== 'home' ? `<div class="foot-alert"><span>${esc(S.error)}</span></div>` : ''}
        <div class="row"><span data-sync-text>${S.syncing ? 'Syncing…' : vm.syncedAt ? `Synced ${Kit.ago(vm.syncedAt)}` : ''}</span><button class="btn sm" data-a="refresh" aria-disabled="${!!S.syncing}">${Kit.icon('refresh')}Refresh</button></div>
        <a class="link" href="/d2l/home">Open in Brightspace ${Kit.outGlyph}</a>
      </div>`;
  }

  // ---------- home ----------
  function weekCards(vm) {
    return `<section aria-labelledby="tw"><div class="ph" style="margin-bottom:6px"><h2 id="tw">${vm.isCurrent && vm.week ? (vm.cards.some((card) => card.kind === 'recent') ? 'This week' : `Week ${vm.week} in your courses`) : 'Your courses'}</h2></div>
      <div class="cards">${vm.cards.map((k) => {
        const c = k.course, head = `<span class="c"><span class="dot" style="background:${c.color};width:8px;height:8px" aria-hidden="true"></span><span class="course-label" title="${esc(c.name)}">${esc(c.name)}</span><span class="course-code">· ${esc(c.code)}</span></span>`;
        if (k.kind === 'loading') return `<div class="card" aria-busy="true">${head}<div class="skel" style="height:19px;width:80%"></div><div class="skel" style="height:19px;width:45%"></div><div style="height:19px"></div></div>`;
        if (k.kind === 'missing') return `<a class="card" href="#/course/${c.id}">${head}<span class="m">Not loaded yet</span><span class="d">This course’s content isn’t saved. Use Refresh to try again.</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
        if (k.kind === 'week') return `<a class="card" href="#/course/${c.id}/content/m:${esc(k.mod.id)}">${head}<span class="m">${esc(Kit.cleanTitle(k.mod.title))}</span>
          <span class="d">${esc(Kit.range(k.mod.start, k.mod.end))}${k.files ? ` · ${k.files} file${k.files > 1 ? 's' : ''}` : ''}</span><span class="cta">Open week ${Kit.icon('go')}</span></a>`;
        if (k.kind === 'gap') return `<a class="card" href="#/course/${c.id}">${head}<span class="m">No Week ${vm.week} module</span>
          <span class="d">${k.latest ? `Latest: ${esc(Kit.cleanTitle(k.latest.title))}` : ''}${k.latest && k.next ? '<br>' : ''}${k.next ? `Next: ${esc(Kit.cleanTitle(k.next.title))}, from ${esc(Core.fmtDay(k.next.start))}` : ''}</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
        return `<a class="card" href="#/course/${c.id}">${head}<span class="m">Recently updated</span>
          <span class="d">${k.files.length ? k.files.map((f) => esc(f.title)).join('<br>') : 'No dated files'}</span><span class="cta">Open course ${Kit.icon('go')}</span></a>`;
      }).join('')}</div></section>`;
  }

  function dueRow(vm, d) {
    const c = vm.allById[d.ou] || { name: 'Course', color: '#5B616E' };
    const when = Core.dueTime(d);
    const what = d.role === 'window' ? 'Quiz window' : d.role === 'opens' ? `${d.kind === 'quiz' ? 'Quiz' : 'Item'} opens` : d.role === 'closes' ? 'Closes' : d.kind === 'quiz' ? 'Quiz due' : '';
    const status = d.kind !== 'assignment' && vm.done.has(Core.doneKey(d)) ? `<span class="chip ok">Done ${Kit.icon('check', 12)}</span>` : d.kind === 'assignment' && d.statusKnown ? (d.submitted ? `<span class="chip ok">Submitted ${Kit.icon('check', 12)}</span>` : `<span class="chip warn">Not submitted</span>`) : `<span class="sub cap">${esc(Core.relDays(vm.today, d.day))}</span>`;
    return `<a class="due hov" href="${esc(Kit.safeHref(d.href))}" target="_blank" rel="noopener">
      <span class="w" style="color:${d.day < vm.today ? 'var(--bad)' : d.day <= Core.addDays(vm.today, 3) ? 'var(--warn)' : 'var(--ink)'}">${esc(Core.fmtDay(d.day))}<br><span style="font-weight:500;color:var(--mute)">${esc(when)}</span></span>
      <span style="min-width:0"><span class="tt" title="${esc(d.title)}">${esc(d.title)}</span><span class="mt"><span class="dot" style="background:${c.color};width:8px;height:8px" aria-hidden="true"></span>${esc([c.name, what].filter(Boolean).join(' · '))}</span></span>${status}${Kit.blankNote}</a>`;
  }

  function duePanel(vm) {
    if (!vm.groups) return `<section class="panel" aria-labelledby="due" aria-busy="${vm.duePending}"><div class="ph"><h2 id="due">Due in the next 14 days</h2></div>${vm.duePending ? Kit.skelRows(5, 56) : `<p class="empty">Deadlines aren’t loaded. Use Refresh to try again.</p>`}</section>`;
    const g = vm.groups, block = (label, items, color) => items.length ? `<div class="grp"><div class="lbl" style="color:${color || 'var(--mute)'}">${label}</div>${items.map((d) => dueRow(vm, d)).join('')}</div>` : '';
    const body = block('Past due date · not submitted', g.past, 'var(--bad)') + block('This week', g.week, 'var(--warn)') + block('Next 14 days', g.soon);
    const shown = g.past.length + g.week.length + g.soon.length;
    const laterBlock = shown < 4 && g.later.length ? block('Later', g.later.slice(0, 4 - shown)) : '';
    return `<section class="panel" aria-labelledby="due"><div class="ph"><h2 id="due">Due in the next 14 days</h2></div>
      ${body || `<p class="empty">Nothing due in the next 14 days.</p>`}${laterBlock}
      ${vm.datesIncomplete ? `<p class="note warn" role="status">${Kit.INCOMPLETE}</p>` : ''}
      <p class="note">From assignment folders, quiz windows and the Brightspace calendar. Quizzes your lecturer hasn’t given dates in Brightspace can’t appear here.</p></section>`;
  }

  const NEWS_SHOWN = 6;
  function newsPanel(vm) {
    const anyUnseen = vm.allNews.some((n) => !vm.seen.has(n.id));
    const news = S.allNews ? vm.allNews : vm.allNews.slice(0, NEWS_SHOWN);
    return `<section class="panel news-panel" aria-labelledby="ann"><div class="ph"><h2 id="ann">Announcements</h2>${anyUnseen ? `<button class="link" data-a="newsSeen" title="Read status is kept on this device">Mark all seen</button>` : ''}</div>
      ${news.length ? news.map((n) => { const c = vm.allById[n.ou] || {}; const unseen = !vm.seen.has(n.id), open = S.open.has('n' + n.id);
        return `<button class="ann hov" data-a="news" data-id="${esc(n.id)}" aria-expanded="${open}"><span class="u ${unseen ? 'unread' : 'seen'}" role="img" aria-label="${unseen ? 'Unread' : 'Seen'}"></span>
          <span style="min-width:0;flex:1"><span style="display:block;font-weight:${unseen ? 600 : 500}">${esc(n.title)}</span>${open ? '' : `<span class="pv">${esc(Kit.preview(n.text))}</span>`}
          <span class="meta">${esc([c.name, n.at && Core.relDays(vm.today, Core.dayKey(n.at)).replace(/^in /, '')].filter(Boolean).join(' · '))}</span></span></button>
          ${open ? `<div class="ann-body"><div class="ann-html" data-news-body="${esc(n.id)}"></div><div style="margin-top:8px">${n.attachments ? `<span class="sub">${n.attachments} attachment${n.attachments === 1 ? '' : 's'} · </span>` : ''}<a class="link" href="#/course/${n.ou}/news/${n.id}" aria-label="Open in course: ${esc(n.title)}">Open in course ${Kit.icon('go')}</a></div></div>` : ''}`; }).join('')
        : vm.newsPending ? Kit.skelRows(NEWS_SHOWN, 102) : `<p class="empty">${vm.newsMissing ? "Announcements aren’t loaded. Use Refresh to try again." : 'No announcements this semester.'}</p>`}
      ${vm.allNews.length > NEWS_SHOWN ? `<button class="link" data-a="newsAll" aria-expanded="${!!S.allNews}">${S.allNews ? 'Show fewer' : `Show all ${vm.allNews.length}`}</button>` : ''}</section>`;
  }

  function filesPanel(vm) {
    return `<section class="panel" aria-labelledby="nf"><div class="ph"><h2 id="nf">New since you last checked</h2>${vm.newFiles.length ? `<button class="link" data-a="filesSeen">Mark all seen</button>` : ''}</div>
      ${vm.newFiles.length ? vm.newFiles.map((f) => `<a class="file hov" href="#/course/${f.course.id}/content/f:${esc(f.id)}">${Kit.extBadge(f.ext)}<span style="min-width:0;flex:1"><span class="n">${esc(f.title)}</span><small>${esc(f.course.name)} › ${esc(Kit.cleanTitle(f.path[f.path.length - 1] || ''))}</small></span></a>`).join('')
        : `<p class="empty">Nothing new. Files added to your courses from now on will show up here.</p>`}</section>`;
  }

  function feedbackPanel(vm) {
    const moreFeedback = vm.visible.filter((course) => vm.feedbackBy[course.id]?.more > 0);
    if (!vm.feedback.length && !moreFeedback.length) return '';
    const rows = vm.feedback.map((item, i) => {
      const open = S.open.has('feedback:' + item.key);
      const detail = item.feedbackHtml || item.feedbackText;
      return `<div class="feedback-item"><div class="feedback-row"><div><strong>${esc(item.title)}</strong>
        ${!vm.seenFeedback.has(item.key) ? ' <span class="pill ok">New</span>' : ''}
        <div class="sub"><span class="dot" aria-hidden="true" style="background:${item.course.color}"></span>${esc(item.course.name)}${item.score != null ? ' · Score ' + esc(item.score) : ''}</div>
        </div><button type="button" class="btn" data-a="feedback" data-i="${i}" aria-expanded="${open}" aria-controls="feedback-detail-${i}">Read</button></div>
        <a class="link" href="${esc(Kit.safeHref(item.href))}" target="_blank" rel="noopener">Open in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a>
        <div class="feedback-detail" id="feedback-detail-${i}" ${open ? '' : 'hidden'}>
        ${open && detail ? `<div data-feedback-body="${i}"></div>` : '<p class="sub">No written feedback is available here.</p>'}</div></div>`;
    }).join('');
    const more = moreFeedback.map((course) => `<div class="feedback-item"><div class="feedback-row">
      <span class="sub"><span class="dot" aria-hidden="true" style="background:${course.color}"></span>${esc(course.name)}</span>
      <a class="link" href="${esc(Kit.safeHref(course.homeUrl))}" target="_blank" rel="noopener">${vm.feedbackBy[course.id].more} more in Brightspace ${Kit.outGlyph}${Kit.blankNote}</a></div></div>`).join('');
    return `<section class="panel" aria-labelledby="feedback"><div class="ph"><h2 id="feedback">Feedback</h2></div>
      ${rows}${more}<p class="note">Brightspace still counts feedback as unread until you open it there.</p></section>`;
  }

  function home(vm) {
    const hr = Number(new Intl.DateTimeFormat('en-GB', { timeZone: Core.TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
    const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const dateLine = new Intl.DateTimeFormat('en-GB', { timeZone: Core.TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return `<div class="page">
      ${S.signedOut ? `<div class="banner" role="alert"><b>You’ve been signed out of Brightspace.</b><span style="flex:1">Sign in on the usual NYP page, then come back.</span><a class="btn" href="/d2l/home">Sign in</a></div>` : ''}
      ${S.error ? `<div class="banner" role="status"><span style="flex:1">${esc(S.error)}</span><button class="btn sm" data-a="refresh">Retry</button></div>` : ''}
      ${Kit.pageHead(dateLine + (vm.week > 0 ? ` · Week ${vm.week} of ${vm.sem.short}` : vm.isCurrent || vm.noCoursesSaved ? '' : ` · ${vm.sem.label}`), greet + (vm.first ? `, ${vm.first}` : ''),
        `<a class="btn outlook-link" href="${esc(Kit.safeOutHref('https://www.outlook.com/mail/?realm=mymail.nyp.edu.sg'))}" target="_blank" rel="noopener noreferrer">Outlook ${Kit.outGlyph}<span class="sr-only"> (opens in a new tab)</span></a>`)}
      ${visitSummary(vm)}
      ${vm.noCoursesSaved ? noCourses(vm) : ''}
      ${S.syncing && vm.loading ? `<div class="panel sync-toast" data-sync-panel><div class="ph"><h2>Getting your courses ready</h2><span class="sub" data-sync-count></span></div>${Kit.progressBar('Course sync')}<p class="note">Only the first visit takes this long. After that, Lightspace opens straight away.</p></div>` : ''}
      ${vm.noCoursesSaved ? '' : `${assessmentStrip(vm)}
      ${weekCards(vm)}
      <div class="grid">${duePanel(vm)}${newsPanel(vm)}${feedbackPanel(vm)}${filesPanel(vm)}</div>`}
    </div>`;
  }

  function noCourses(vm) {
    if (S.signedOut) return '';
    const [title, text] = vm.coursesError
      ? ["Couldn’t reach Brightspace", 'Check your connection, then try again.']
      : ['No courses saved yet', 'Use Refresh to read your courses from Brightspace.'];
    return `<section class="panel start"><h2>${title}</h2><p class="sub">${text}</p><button class="btn pri" data-a="refresh">Refresh</button></section>`;
  }

  function visitSummary(vm) {
    if (!lastVisit || dismissed) return '';
    const feedbackCount = vm.visible.reduce((total, course) => {
      const { items = 0, more = 0 } = vm.feedbackBy[course.id] || {};
      return total + items + more;
    }, 0);
    const changes = Core.sinceLastVisit(lastVisit, {
      news: vm.allNews, newFileCount: vm.newFileCount, deadlines: vm.deadlines, grades: vm.cachedGrades, feedbackCount,
    });
    if (!changes) return '';
    const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
    const jump = (target, label) => `<a class="visit-link" href="#${target}" data-a="visit-jump" data-k="${target}">${label}</a>`;
    const gradeLink = ({ ou, count: released }, label) => `<a class="visit-link" href="#/course/${encodeURIComponent(ou)}/grades">${esc(label || vm.byId[ou].name + ' · ' + count(released, 'grade'))}</a>`;
    const links = [
      changes.announcements && jump('ann', count(changes.announcements, 'announcement')),
      changes.files && jump('nf', count(changes.files, 'file')),
      changes.deadlines && `<a class="visit-link" href="#/calendar">${count(changes.deadlines, 'new deadline')}</a>`,
      changes.grades === 1 || changes.gradeCourses.length === 1 ? gradeLink(changes.gradeCourses[0], count(changes.grades, 'grade')) :
        changes.grades && `<details><summary>${count(changes.grades, 'grade')}</summary><div>${changes.gradeCourses.map((entry) => gradeLink(entry)).join('')}</div></details>`,
      changes.feedback && jump('feedback', count(changes.feedback, 'feedback item')),
    ].filter(Boolean);
    if (!links.length) return '';
    const day = Core.fmtDay(Core.dayKey(lastVisit.at)), time = Core.timeSGT(lastVisit.at);
    return `<section class="panel visit-summary" aria-label="Since you were last here"><div><strong>Since ${esc(day)}, ${esc(time)}:</strong>
      ${links.join('<span aria-hidden="true">·</span>')}${S.syncing ? '<span class="sub">Checking for more…</span>' : ''}</div>
      <button class="btn" data-a="visit-dismiss">Dismiss</button></section>`;
  }

  async function saveVisit(vm = S.vm) {
    if (!vm || vm.noCoursesSaved || !vm.deadlines) return;
    const at = Date.now();
    const baseline = lastVisit;
    const visible = vm.sems.flatMap((semester) => semester.courses).filter((course) => !vm.hidden.has(course.id));
    const [deadlineRecords, gradeRecords] = await Promise.all([
      Promise.all(vm.sems.filter((semester) => semester.key !== vm.sem.key).map((semester) => Data.Cache.getRec(Data.deadlineKey(semester)))),
      Promise.all(visible.filter((course) => !vm.byId[course.id]).map(async (course) => {
        const saved = await Data.Cache.getRec('grades:' + course.id);
        return saved?.v?.available ? [[course.id, saved.v.rows.map((row) => String(row.id))]] : [];
      })),
    ]);
    if (lastVisit !== baseline) return;
    const oldDeadlines = (baseline?.deadlineIds || []).filter((id) => !vm.visible.some((course) => id.startsWith(course.id + '|')));
    const saved = deadlineRecords.flatMap((record) => record?.v || []).filter((item) => !vm.hidden.has(Number(item.ou)));
    const displayedGrades = Object.fromEntries(Object.entries(vm.cachedGrades).map(([ou, rows]) => [ou, rows.map((row) => String(row.id))]));
    lastVisit = { at, deadlineIds: [...new Set([...oldDeadlines, ...[...vm.deadlines, ...saved].map(Core.calendarId)])], gradeIds: {
      ...baseline?.gradeIds, ...Object.fromEntries(gradeRecords.flat()), ...displayedGrades,
    } };
    await Data.Prefs.set('lastVisit', lastVisit);
  }

  function leaveHome() {
    if (homeShownAt !== null && Date.now() - homeShownAt >= 5000 && !dismissed) saveVisit();
    homeShownAt = null;
    dismissed = false;
  }

  function assessmentStrip(vm) {
    const items = vm.next.map((item) => {
      const course = vm.byId[item.ou], announcement = item.sourceNewsId != null;
      const href = announcement ? `#/course/${course.id}/news/${encodeURIComponent(item.sourceNewsId)}` : Kit.safeHref(item.href);
      return `<a class="due hov" href="${esc(href === '#' ? '#/course/' + course.id + '/due' : href)}" ${!announcement && href !== '#' ? 'target="_blank" rel="noopener"' : ''}>
        <span class="w cap">${esc(item.when)}</span><span><span class="tt" title="${esc(item.title)}">${esc(item.title)}</span><span class="mt">
        <span class="dot" style="background:${course.color}" aria-hidden="true"></span>${esc(course.name)}${announcement ? ' · From an announcement' : ''}</span></span>
        <span class="sub">${announcement ? 'Read ' + Kit.icon('go') : 'Open ' + Kit.outGlyph}</span>${!announcement && href !== '#' ? Kit.blankNote : ''}</a>`;
    }).join('');
    const dates = vm.suggested ? `<p class="note">${vm.suggested} ${vm.suggested === 1 ? 'date' : 'dates'} found in announcements · <a href="#/calendar">Review on Calendar ${Kit.icon('go', 13)}</a></p>` : '';
    return `<section class="panel assessment-strip" aria-labelledby="assessments"><div class="ph"><h2 id="assessments">Next assessment</h2></div>
      ${items || (vm.duePending ? Kit.skelRows(3, 56) : `<p class="empty">${vm.deadlines ? 'Nothing dated yet.' : "Deadlines aren’t loaded."}</p>`)}${dates}</section>`;
  }

  // ---------- render ----------
  function focusHeading() {
    const target = main.querySelector('h1') || main;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  function preserveFocus(region, update, fallback = focusHeading) {
    const before = document.activeElement;
    const inside = before !== region && region.contains(before);
    const { a, id, k, i } = before.dataset;
    const href = before.getAttribute('href');
    const selection = before.selectionStart == null ? null : [before.selectionStart, before.selectionEnd, before.selectionDirection];
    const r = update();
    if (!inside || before.isConnected || document.activeElement !== document.body) return r;
    const candidates = region.querySelectorAll('[data-a], [id], a[href], [data-sem], [tabindex]');
    const match = [...candidates].find((node) => {
      if (before.id) return node.id === before.id;
      if (a) return node.dataset.a === a && node.dataset.id === id && node.dataset.k === k &&
        (id || k || node.dataset.i === i) && node.tagName === before.tagName && node.getAttribute('name') === before.getAttribute('name') &&
        (!before.matches('input[type=radio]') || node.value === before.value);
      return href && href === node.getAttribute('href');
    });
    if (match && !match.disabled && match.getClientRects().length) {
      match.focus({ preventScroll: true });
      if (selection && match.selectionStart != null) match.setSelectionRange(...selection);
    } else fallback(before);
    return r;
  }

  const announce = (message) => { live.textContent = message; };
  function paintSync() {
    if (!S.syncing) return;
    const { done, total } = S.syncing;
    const text = total ? `${done} of ${total}` : 'Syncing…';
    const footer = side.querySelector('[data-sync-text]');
    if (footer) footer.textContent = total ? 'Syncing ' + text : text;
    const progressPanel = main.querySelector('[data-sync-panel]');
    if (progressPanel) {
      progressPanel.querySelector('[data-sync-count]').textContent = text;
      Kit.updateProgress(progressPanel.querySelector('.bar'), done, total);
    }
  }

  const markSeen = (pref, ids) => Data.Prefs.update(pref, [], (seen) => [...new Set([...seen, ...ids])]);
  const markFeedbackSeen = (key) => markSeen('seenFeedback', [key]);

  function focusPanel(id) {
    const title = document.getElementById(id);
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }

  /** Swap in new markup only when it differs from what this region already shows. Returns true if it painted. */
  const painted = new Map();
  function paint(region, markup) {
    if (painted.get(region) === markup) return false;
    region.innerHTML = markup;
    painted.set(region, markup);
    return true;
  }
  const ctx = { get route() { return S.route; }, navigate, refresh: () => later(), preserveFocus, announce, markFeedbackSeen, seedNews, refreshView };
  /** The page must never be left blank or stuck on placeholders. The next successful render replaces this. */
  function showFailure(error) {
    console.error('Lightspace could not draw this page:', error?.name, error?.message);
    painted.clear();
    CourseView.state.key = null;
    main.className = 'home';
    main.innerHTML = `<div class="page"><h1 class="h">This page didn’t load</h1><section class="panel start"><p class="sub">Something in the course data tripped Lightspace up. Nothing in Brightspace has changed.</p>
      <div class="row-gap"><a class="btn pri" href="/d2l/home?lightspace">Reload Lightspace</a><a class="btn" href="/d2l/home">Open Brightspace ${Kit.outGlyph}</a>
      <a class="btn ghost" href="${SettingsView.REPO}/issues" target="_blank" rel="noopener noreferrer">Report a problem ${Kit.outGlyph}</a></div></section></div>`;
  }
  async function render() {
    try { await draw(); } catch (error) { showFailure(error); }
  }
  async function draw() {
    const vm = S.vm; if (!vm) return;
    const route = S.route, revision = ++renderRevision;
    preserveFocus(side, () => paint(side, sidebar(vm)), (before) =>
      side.querySelector(before.closest('.sem') ? '[data-a=sem]' : '[aria-current=page]')?.focus());
    if (S.route.view === 'course') {
      if (main.className !== 'course') { main.className = 'course'; main.innerHTML = ''; painted.delete(main); CourseView.state.key = null; }
      await CourseView.render(main, vm, ctx);
      if (route === S.route) document.title = [{ news: 'Announcements', due: 'Due', grades: 'Grades' }[route.tab], (vm.allById[route.ou] || {}).name || 'Course', 'Lightspace'].filter(Boolean).join(' · ');
    } else if (S.route.view === 'home') {
      homeShownAt ??= Date.now();
      main.className = 'home'; document.title = 'Lightspace';
      if (preserveFocus(main, () => paint(main, home(vm)))) {
        const fill = (box, html, text) => { if (html) Kit.sanitizeInto(box, html); else box.textContent = text; };
        for (const box of main.querySelectorAll('[data-feedback-body]')) {
          const { feedbackHtml, feedbackText } = vm.feedback[Number(box.dataset.feedbackBody)];
          fill(box, feedbackHtml, feedbackText);
        }
        for (const box of main.querySelectorAll('[data-news-body]')) {
          const { html, text } = vm.allNews.find((n) => String(n.id) === box.dataset.newsBody);
          fill(box, html, text);
        }
      }
    } else {
      const page = pages[S.route.view];
      main.className = S.route.view === 'calendar' ? 'calendar-page' : 'home';
      preserveFocus(main, () => paint(main, page.render(vm, { syncing: S.syncing, synced: S.fullSync, error: S.error, shortcuts: S.shortcuts })));
      document.title = `${page.title} · Lightspace`;
    }
    if (revision !== renderRevision || route !== S.route) return;
    paintSync();
    if (headingRoute === route) { headingRoute = null; focusHeading(); }
  }

  let latestView = null;
  /** Rebuild and draw. Resolves once the newest rebuild is on screen, even if a later one overtook this call. */
  async function refreshView() {
    let run = latestView = rebuild();
    await run;
    while (run !== latestView) await (run = latestView);
  }
  async function rebuild() {
    const revision = ++viewRevision;
    try {
      const vm = await buildVM(S.route, S.semKey);
      if (revision !== viewRevision) return;
      S.vm = vm;
      if (!vm.noCoursesSaved) S.semKey = vm.sem.key;
      S.error = null;
    } catch (e) {
      if (revision !== viewRevision) return;
      if (!S.vm) { showFailure(e); return; }
      S.error = "Couldn’t update this page. You’re seeing the last copy.";
    }
    await render();
  }
  /**
   * Redraw soon. Updates that arrive together share one redraw, and a busy sync still redraws a few times a second.
   * Lets a rebuild that is under way finish first: on a slow machine, a stream of updates could otherwise restart it for ever.
   */
  function later() { timer ??= setTimeout(async () => { await latestView; timer = null; refreshView(); }, S.syncing ? 250 : 80); }

  async function onRoute() {
    const prev = S.route, next = parseRoute(); S.route = next; S.semOpen = false;
    const searchWasOpen = Search.opened;
    if (searchWasOpen) Search.close(false);
    if (prev.tab === 'news' && (S.route.tab !== 'news' || prev.ou !== S.route.ou || prev.sel !== S.route.sel)) AnnouncementAttachments.leave();
    if (prev.view === 'home' && S.route.view !== 'home') leaveHome();
    const newVisit = prev.view !== S.route.view || prev.ou !== S.route.ou || prev.tab !== S.route.tab;
    if (newVisit || searchWasOpen || headingRoute === prev) headingRoute = next;
    if (newVisit) Data.beginVisit();
    if (prev.view !== S.route.view) { CoursesView.leave(); SettingsView.leave(); }
    if (prev.view === 'course' && S.route.view !== 'course') CourseView.leave();
    const needVM = S.route.view === 'course' && S.vm && !S.vm.byId[S.route.ou];
    if (needVM || !S.vm || newVisit) await refreshView(); else await render();
    if (S.route === next && (next.view !== prev.view || next.ou !== prev.ou)) { main.scrollTop = 0; window.scrollTo(0, 0); }
  }

  async function sync(force, all = false, clear = false) {
    if (S.syncing || (!force && Data.policy === 'manual')) return;
    S.syncing = { done: 0, total: 0 }; await render(); announce('Syncing courses.');
    const start = performance.now();
    let failure = null;
    try {
      if (clear) await Data.clearSyncData();
      if (force) await Promise.all([Data.courses({ force }), Data.me({ force }).catch(() => null)]);
      await refreshView();
      const lists = all ? S.vm.sems : [S.vm.sem];
      const count = lists.reduce((n, sem) => n + sem.courses.length, 0);
      let done = 0;
      const total = count + lists.length;
      S.syncing = { done, total };
      paintSync();
      const onProgress = (progress) => { if (progress.error) failure = "Couldn’t refresh some courses. You’re seeing the saved copy."; S.syncing = { done: ++done, total }; paintSync(); };
      const options = { force, onProgress };
      const grade = S.route.view === 'course' && force ? Data.grades(S.route.ou, { force }).catch(() => null) : null;
      await Promise.all([...lists.map((sem) => Data.syncSemester(sem, options)), grade]);
      if (!failure) S.fullSync = { at: Date.now(), count, seconds: Math.round((performance.now() - start) / 1000) };
    } catch { failure = "Couldn’t refresh. You’re seeing the saved copy."; }
    finally {
      clearTimeout(timer); timer = null;
      S.syncing = null;
      await refreshView();
      if (failure) { S.error = failure; await render(); }
      announce(failure || `Synced ${S.fullSync.count} ${S.fullSync.count === 1 ? 'course' : 'courses'}.`);
    }
  }

  function closeSemester(focus = false) {
    S.semOpen = false;
    painted.delete(side);
    side.querySelector('#semester-options')?.remove();
    const button = side.querySelector('[data-a=sem]');
    button?.setAttribute('aria-expanded', 'false');
    button?.removeAttribute('aria-controls');
    if (focus) button?.focus();
  }

  function semesterKeys(e) {
    if (!S.semOpen || !e.target.closest('.sem')) return false;
    if (e.key === 'Escape') { e.preventDefault(); closeSemester(true); return true; }
    const offset = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!offset) return false;
    const items = [...side.querySelectorAll('[data-a=pick]')];
    const index = items.indexOf(e.target);
    e.preventDefault();
    items[index === -1 ? 0 : (index + offset + items.length) % items.length]?.focus();
    return true;
  }

  async function onClick(e) {
    painted.clear(); // controls change the page directly, so the next render must redraw
    if (await CourseView.onClick(e)) return;
    CoursesView.closeOutside(e.target, main);
    const el = e.target.closest('[data-a]'); if (!el) return;
    const a = el.dataset.a;
    if (a.startsWith('manage-') && ['courses', 'settings'].includes(S.route.view)) {
      if (el.matches('input,select')) return;
      await CoursesView.onClick(el, S.vm, main, refreshView, render);
      return;
    }
    if (a.startsWith('settings-') && S.route.view === 'settings') {
      await SettingsView.onClick(el, main, { render, refreshView, sync, announce, reset: () => {
        S.semKey = null; S.open.clear(); S.shortcuts = true; S.allNews = false; lastVisit = null; dismissed = false; CalendarView.reset(); CourseView.leave();
      } });
      return;
    }
    if (S.route.view === 'calendar' && a.startsWith('cal-')) {
      await CalendarView.onClick(el, S.vm, (reload = true) => reload ? refreshView() : render(), announce);
      return;
    }
    if (a === 'sem') {
      if (S.semOpen) closeSemester(true);
      else {
        S.semOpen = true;
        preserveFocus(side, () => paint(side, sidebar(S.vm)));
        side.querySelector('[data-a=pick][aria-current]')?.focus();
      }
    }
    else if (a === 'search') Search.open(el, S.vm, S.route, navigate);
    else if (a === 'pick') {
      Data.beginVisit();
      S.semKey = el.dataset.k; closeSemester(true); S.open.clear();
      if (S.route.view === 'course') location.hash = '#/'; else await refreshView();
      sync(false);
    }
    else if (a === 'refresh') sync(true);
    else if (a === 'visit-dismiss') {
      dismissed = true;
      await saveVisit();
      await render();
    } else if (a === 'visit-jump') {
      e.preventDefault();
      const title = document.getElementById(el.dataset.k);
      if (title) { title.tabIndex = -1; title.focus(); title.scrollIntoView({ block: 'start' }); }
    }
    else if (a === 'feedback') {
      const item = S.vm.feedback[Number(el.dataset.i)];
      if (!item) return;
      const key = 'feedback:' + item.key;
      if (S.open.has(key)) S.open.delete(key);
      else {
        S.open.add(key);
        await markFeedbackSeen(item.key);
        await refreshView();
        return;
      }
      await render();
    }
    else if (a === 'news') {
      const id = Number(el.dataset.id), k = 'n' + id;
      S.open.has(k) ? S.open.delete(k) : S.open.add(k);
      if (!S.vm.seen.has(id)) await markSeen('seenNews', [id]);
      await refreshView();
    } else if (a === 'newsAll') {
      S.allNews = !S.allNews; await render();
    } else if (a === 'newsSeen') {
      await markSeen('seenNews', S.vm.allNews.map((n) => n.id)); await refreshView();
      focusPanel('ann'); announce('All announcements marked as seen.');
    } else if (a === 'filesSeen') {
      const shown = {};
      for (const c of S.vm.visible) { const t = (await Data.Cache.getRec('toc:' + c.id))?.v; if (t) shown[c.id] = Core.fileIndex(Core.flatten(t, 'file')); }
      await Data.Prefs.update('seenFiles', {}, (saved) => ({ ...saved, ...shown })); await refreshView();
      focusPanel('nf'); announce('All files marked as seen.');
    }
  }

  /** A tab left open keeps up with the date, and catches up when you come back to it. Only the last two cases ask Brightspace for anything. */
  function watchClock() {
    let hiddenAt = Date.now();
    const catchUp = () => {
      if (!S.vm || S.syncing) return;
      if (S.signedOut) { Data.courses({ force: true }).catch(() => {}); return; } // one request shows whether you’ve signed in again
      if (Date.now() - hiddenAt > 5 * 60e3) Data.beginVisit();
      refreshView();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else catchUp(); });
    window.addEventListener('online', () => { if (S.error && Data.policy !== 'manual') sync(true); });
    setInterval(() => {
      if (document.hidden || !S.vm || S.syncing) return;
      if (S.vm.today !== Core.dayKey(new Date())) { refreshView(); return; }
      const text = side.querySelector('[data-sync-text]');
      if (text && S.vm.syncedAt) text.textContent = `Synced ${Kit.ago(S.vm.syncedAt)}`;
    }, 60e3);
  }

  async function mount(el) {
    SettingsView.applyHint(); // before the first paint, so dark mode never flashes white
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el.innerHTML = `<a class="btn pri skip-link" href="#lightspace-main">Skip to content</a><div class="sr-only" data-live role="status" aria-live="polite"></div><div class="app"><nav class="side" aria-label="Lightspace"></nav><main id="lightspace-main" class="home" tabindex="-1"><div class="page" aria-busy="true"><div class="skel" style="height:60px;width:280px"></div><div class="skel" style="height:232px"></div></div></main></div>`;
    side = el.querySelector('.side'); main = el.querySelector('main');
    await SettingsView.loadAppearance();
    live = el.querySelector('[data-live]');
    el.querySelector('.skip-link').addEventListener('click', (e) => {
      e.preventDefault(); focusHeading(); document.activeElement.scrollIntoView({ block: 'nearest' });
    });
    Search.mount(el);
    el.addEventListener('pointerdown', (e) => {
      if (S.semOpen && !e.target.closest('.sem')) closeSemester(!!document.activeElement.closest('.sem'));
    });
    side.addEventListener('focusout', (e) => {
      if (S.semOpen && e.target.closest('.sem') && e.relatedTarget && !e.relatedTarget.closest('.sem')) closeSemester();
    });
    el.addEventListener('click', onClick);
    el.addEventListener('input', (e) => {
      painted.clear();
      if (S.route.view === 'courses') CoursesView.onInput(e, S.vm, main, announce);
      if (S.route.view === 'course') CourseView.onInput(e);
      if (S.route.view === 'settings') SettingsView.onInput(e.target);
    });
    el.addEventListener('toggle', (e) => CoursesView.onToggle(e.target), true);
    el.addEventListener('change', async (e) => {
      if (S.route.view !== 'settings') return;
      if (e.target.dataset.a?.startsWith('manage-')) {
        await CoursesView.onClick(e.target, S.vm, main, refreshView, render);
      } else if (e.target.dataset.a === 'settings-shortcuts') {
        S.shortcuts = e.target.checked;
        chordUntil = 0;
        await Data.Prefs.set('singleKeyShortcuts', S.shortcuts);
      } else await SettingsView.onChange(e.target, refreshView);
    });
    el.addEventListener('submit', (e) => SettingsView.onSubmit(e, refreshView, announce));
    document.addEventListener('keydown', (e) => {
      if (Search.opened) { Search.onKey(e); return; }
      if (S.route.view === 'settings' && SettingsView.onKey(e, main, render)) return;
      if (CoursesView.onKey(e, main, render)) return;
      if (semesterKeys(e)) return;
      if (S.route.view === 'calendar' && CalendarView.onKey(e, (focus) => render().then(focus), announce)) return;
      const typing = e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');
      const key = e.key.toLowerCase();
      if (!e.isComposing && !e.altKey && !e.shiftKey && ((key === 'k' && (e.ctrlKey || e.metaKey)) ||
        (S.shortcuts && key === '/' && !typing && !e.ctrlKey && !e.metaKey && S.route.view !== 'course'))) {
        e.preventDefault(); chordUntil = 0; Search.open(document.activeElement, S.vm, S.route, navigate); return;
      }
      if (S.shortcuts && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !e.isComposing && !e.repeat) {
        if (chordUntil > Date.now() && (key === 'h' || key === 'c')) {
          chordUntil = 0; e.preventDefault(); navigate(key === 'h' ? '#/' : '#/calendar'); return;
        }
        chordUntil = key === 'g' ? Date.now() + 1000 : 0;
      } else chordUntil = 0;
      if (S.route.view === 'course' && (!typing || key === 'escape') && (key !== '/' || S.shortcuts && !e.ctrlKey && !e.metaKey && !e.altKey)) CourseView.onKey(e);
    });
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('pagehide', () => { if (S.route.view === 'home') leaveHome(); });
    window.addEventListener('lightspace:update', async ({ detail }) => {
      if (detail.otherTab && detail.key === 'pref:darkMode') await SettingsView.loadAppearance();
      if (detail.otherTab || !detail.key.startsWith('pref:')) later();
    });
    window.addEventListener('lightspace:error', later);
    window.addEventListener('lightspace:signedout', () => { S.signedOut = true; render(); });
    window.addEventListener('lightspace:signedin', () => { S.signedOut = false; later(); });
    Data.watchTabs();
    watchClock();
    S.route = parseRoute();
    lastVisit = await Data.Prefs.get('lastVisit', null);
    S.shortcuts = await Data.Prefs.get('singleKeyShortcuts', true);
    Data.setPolicy(await Data.Prefs.get('syncFrequency', 'stale'));
    await refreshView();
    if (S.vm && !S.vm.noCoursesSaved && Data.policy !== 'manual') {
      const cached = await Promise.all(S.vm.sem.courses.map((c) => Data.Cache.getRec('quizzes:' + c.id)));
      if (S.vm.loading || cached.some((record) => !record)) sync(false);
    }
  }

  return { mount };
})();

