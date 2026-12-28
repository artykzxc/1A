import {initPreferenceSummaries} from './ui/preferences.js';
import {backupTerms} from './ui/backup-terms.js';
import {initDirectory} from './ui/directory.js';
import {icon} from './ui/icons.js';
import {createAppShell} from './core/app-shell.js';
import {backupVersion,MAX_BACKUP_BYTES,parseBackup,summarizePersonal,backupFilename,formatBackupBytes} from './core/backup.js';
import {createScheduleShare} from './sharing/schedule-share.js';
import {scheduleSnapshot,sessionSnapshot} from './core/schedule-sharing.js';
import {winter} from './data/winter-session.js';
import {installTerm,planSummary} from './ui/curriculum.js';
import {slotCount,teachingMinutes} from './core/academic-day.js';
import {startLabel} from './core/session-events.js';
import {createWinterView} from './ui/winter.js';
import {createSmartWidgets} from './widgets/smart-widgets.js';
import {blockRoomLabel} from './core/chronos.js';
import {createAcademicContext} from './core/academic-context.js';
import {createSmartPanel} from './ui/smart-panel.js';
import {createAcademicDashboard} from './dashboard/academic-dashboard.js';
import {lessonTargetId,lessonTarget,localDate,lessonTime,endLabel} from './core/lesson-deadlines.js';
import { createWorkspace, homeworkSummary } from "./workspace/workspace.js";
import { initSoundStudio } from "./engines/sound-studio.js";
import {setAcademicEnvironment} from './engines/atmosphere.js';
import { lightTarget } from './engines/lighting.js';
import { createFeedback } from './engines/feedback.js';
import { observeContext, contextualFeedback, resetContext } from './engines/contextual.js';
import { motionOff, quality, setQuality, curTheme, onMotionChange, lowFX, focusActive } from './engines/performance.js';
import { ripple } from './engines/effects.js';
import { initMotion, slideCards, playCards, recordMotion, moveContent } from './engines/motion.js';
import { initDaySwipe } from './ui/day-swipe.js';
import { THEMES, normalizeTheme, paintTheme, initAccentStudio, exportAccents, restoreAccents } from "./engines/theme.js";
import { createAudioEngine } from "./engines/audio.js";
import { storage } from "./core/storage.js";
import { createBrowserPersonalStore } from "./core/storage/engine.js";
import { activeSemester, semesterKey, groupLabel, hasSchedule, hasPackage } from "./data/semester.js";
import { S, T, K, DN, DS, E, academic } from "./data/schedule.js";

// Storage adapter: keep the current session usable even when file:// storage is blocked.



        const groupKey=semesterKey('pi-group');
        const groupIds=Object.keys(activeSemester.groups);
        const periodKey=semesterKey('pi-schedule-period');
        let inWinter=storage.getItem(periodKey)===winter.id;
        const periodValue=()=>inWinter?winter.id:'regular';
        const session=()=>inWinter?winter.forGroup(g):null;
        const semesterInfo = document.getElementById('semester-info');
        function paintSemesterInfo(){
            const source=hasPackage?
                [activeSemester.number+' семестр',activeSemester.year,inWinter?winter.title:'',
                 activeSemester.status==='confirmed'?'данные от '+activeSemester.updated:'предварительные данные'].filter(Boolean).join(' · '):
                inWinter?'Зимняя сессия · МУКР · график на стр. 4–5':`${activeSemester.number} семестр · ${activeSemester.year} · данные от ${activeSemester.updated}`;
            semesterInfo.textContent=source+(navigator.onLine?'':' · Без сети: сохранённая версия');
        }
        paintSemesterInfo();
        window.addEventListener('online',paintSemesterInfo);
        window.addEventListener('offline',paintSemesterInfo);
        initMotion({onMotionChange,curTheme,motionOff,lowFX});
        const navigation = createAppShell();
        // In the shortest phone viewport, share the first row with the group
        // switch. Keep the original controls and their selection/focus.
        const smallPhone=matchMedia('(max-width: 500px) and (max-height: 665px)');
        const groups=document.getElementById('seg'),groupLine=groups.parentNode;
        let previewMonday='';
        if(hasPackage)installTerm(groups,navigation,value=>{
            previewMonday=value;day=getTodayIndex()||1;
            slideCards('day');render();
        });
        const groupSelect=groups.querySelector('select');
        const quickSettings=document.querySelector('.top-btns');
        function positionGroups(){
            if(!hasSchedule)return;
            const compact=smallPhone.matches&&navigation.route==='schedule';
            if(compact===groupLine.hidden)return;
            const focus=groups.contains(document.activeElement)?document.activeElement:null;
            groupLine.hidden=compact;
            if(compact)quickSettings.before(groups);
            else groupLine.append(groups);
            focus?.focus({preventScroll:true});
        }
        if(smallPhone.addEventListener)smallPhone.addEventListener('change',positionGroups);
        else smallPhone.addListener(positionGroups);
        document.addEventListener('1a:screenchange',positionGroups);
        positionGroups();
        let g = Number(groupIds[0])||null;

        let subjectStatsSignature = '';
        function paintSubjectStats(){
            if(inWinter||!hasSchedule)return;
            const out=document.getElementById('ss-rows'); if(!out)return;
            const now=new Date(), counts=new Map(); let total=0,done=0,cancelled=0,remaining=0;
            for(let d=1;d<=6;d++){
                const view=context.view(dateOfDay(d),now);
                for(const {item:it,cancelled:off} of view.cards){
                    const a=counts.get(it.s)||{n:0,l:0,s:0,y:0,done:0,cancelled:0,remaining:0};
                    const n=slotCount(it);
                    a.n+=n;total+=n;
                    if(it.k==='л')a.l+=n;else if(it.k==='с')a.s+=n;else a.y+=n;
                    if(off){a.cancelled+=n;cancelled+=n;}
                    else {a.remaining+=teachingMinutes(it);remaining+=teachingMinutes(it);}
                    counts.set(it.s,a);
                }
                for(const slot of view.slots)if(slot.end<=now){
                    const a=counts.get(slot.item.s),mins=(slot.end-slot.start)/60000;
                    a.done++;done++;a.remaining-=mins;remaining-=mins;
                }
            }
            const signature=JSON.stringify([g,weekId(),[...counts]]);if(signature===subjectStatsSignature)return;
            subjectStatsSignature=signature;
            const sorted=[...counts].sort((a,b)=>S[a[0]].localeCompare(S[b[0]],'ru'));
            const duration=n=>`${Math.floor(n/60)} ч ${n%60} мин`;
            const make=(tag,cls,txt)=>{const x=document.createElement(tag);x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
            const progress=(n,max)=>{const track=make('div','ss-track ss-progress'),fill=make('span','');const pct=max?Math.round(100*n/max):0;fill.style.width=pct+'%';track.setAttribute('role','progressbar');track.setAttribute('aria-label','Завершение по расписанию');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(pct));track.append(fill);return track;};
            document.getElementById('ss-total').textContent=`${groupLabel(g)} · ${sorted.length} дисциплин`;
            const fragment=document.createDocumentFragment(), summary=make('div','ss-week');
            const range=dateOfDay(1).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+' — '+dateOfDay(6).toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
            const metrics=make("div","ss-metrics");for(const [value,label] of [[total-cancelled,"Активных"],[done,"Завершено"],[total-cancelled-done,"Осталось"]]){const tile=make("div","ss-metric");tile.append(make("strong","",String(value)),make("small","",label));metrics.append(tile);}
            summary.append(make('strong','',`Прогресс недели · ${range}`),metrics,make('div','ss-note',`Завершено ${done} из ${total-cancelled} · Осталось ${total-cancelled-done} · Отменено ${cancelled}`),progress(done,total-cancelled),make('div','ss-count',`${total-cancelled?Math.round(100*done/(total-cancelled)):0}% · Осталось ${duration(remaining)}`));fragment.append(summary);
            for(const [key,a] of sorted){const active=a.n-a.cancelled,left=active-a.done;const row=make('div','ss-row'),top=make('div','ss-top');row.dataset.complete=String(active>0&&left===0);top.append(make('span','ss-name',S[key]),make('span','ss-count',`${a.done}/${active} сл.`));row.append(top,make('div','ss-note',`Завершено: ${a.done} · Осталось: ${left}${a.cancelled?' · Отменено: '+a.cancelled:''}`),progress(a.done,active),make('div','ss-count',active?`${Math.round(100*a.done/active)}% · ${left? 'Осталось '+duration(a.remaining):'Неделя завершена ✓'}`:'Все слоты отменены'));fragment.append(row);}
            out.replaceChildren(fragment);
        }

        let kindFilter = "all";
        let query = "";

        /* 0 = воскресенье: пар нет, «сегодня» и «сейчас» не подсвечиваем */
        function getTodayIndex() {
            const now=new Date(),index=now.getDay();
            return index&&localDate(dateOfDay(index))===localDate(now)?index:0;
        }

        const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

        /* Понедельник «учебной» недели: в воскресенье уже показываем следующую неделю */
        function weekMonday() {
            if(previewMonday)return new Date(previewMonday+'T00:00:00');
            if(activeSemester.calendar.weekOne&&localDate()<activeSemester.calendar.start)
                return new Date(activeSemester.calendar.weekOne+'T00:00:00');
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            const dow = d.getDay();
            d.setDate(d.getDate() + (dow === 0 ? 1 : 1 - dow));
            return d;
        }

        function dateOfDay(i) {
            const d = weekMonday();
            d.setDate(d.getDate() + i - 1);
            return d;
        }

        function weekId() {
            const m = weekMonday();
            return `${m.getFullYear()}-${m.getMonth() + 1}-${m.getDate()}`;
        }

        /* Поддержка старых ключей. Историю храним под исходными датами. */
        function migrateKeys(obj, keepLegacy) {
            const out = {};
            const cur = weekId();
            Object.keys(obj).forEach((k) => {
                if (k.indexOf("|") === -1) {
                    if (keepLegacy) out[cur + "|" + k] = obj[k];
                    return;
                }
                const p = k.split("|")[0].split("-").map(Number);
                const dt = new Date(p[0], p[1] - 1, p[2]);
                if (!isNaN(dt.getTime()) ) out[k] = obj[k];
            });
            return out;
        }

        const today = getTodayIndex();
        let day = today === 0 ? 1 : today;

        let themeMode = "almighty";
        let lessonNotes = {};
        let attendedLessons = {};

        function loadNotes() {
            try {
                const raw = storage.getItem(semesterKey("pi-lesson-notes"));
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === "object") {
                        lessonNotes = migrateKeys(parsed, true);
                    }
                }
            } catch (_) {}
        }

        function saveNotes() {
            try {
                storage.setItem(semesterKey("pi-lesson-notes"), JSON.stringify(lessonNotes));
            } catch (_) {}
        }

        function loadAttended() {
            try {
                const raw = storage.getItem(semesterKey("pi-attended-lessons"));
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === "object") {
                        attendedLessons = migrateKeys(parsed, false);
                    }
                }
            } catch (_) {}
        }

        function saveAttended() {
            try {
                storage.setItem(semesterKey("pi-attended-lessons"), JSON.stringify(attendedLessons));
            } catch (_) {}
        }

        function applyTheme(mode) { themeMode = paintTheme(mode); }

        try {
            const savedGroup = storage.getItem(groupKey);
            if (groupIds.includes(savedGroup)) {
                g = +savedGroup;
            }
            const savedTheme = storage.getItem("pi-theme");
            if (savedTheme) {
                themeMode = normalizeTheme(savedTheme);
                if (savedTheme !== themeMode) storage.setItem("pi-theme", themeMode);
            }
        } catch (_) {}

        if(!winter.forGroup(g))inWinter=false;
        paintSemesterInfo();
        loadNotes();
        loadAttended();
        const personal = createBrowserPersonalStore({
            semester:activeSemester.id,subjects:Object.keys(S),legacyNotes:lessonNotes
        });
        const personalReady=personal.ready;
        // Bring the in-memory view up to date when returning from another tab.
        const refreshPersonal = () => { if (!document.hidden) personal.refresh().catch(error => console.warn('1A: personal refresh failed',error)); };
        window.addEventListener('focus',refreshPersonal);
        document.addEventListener('visibilitychange',refreshPersonal);
        applyTheme(themeMode);

        const context=createAcademicContext({
            // Old backups can supply homework, never timetable exceptions.
            rows:E,calendar:activeSemester.calendar,group:()=>g,session
        });

        function subjectInfo(code) {
            if (!Object.hasOwn(S,code)) return null;
            const pair=session()?.pair(code),entry=activeSemester.curriculum?.[code];
            const common={name:S[code],entry,knowledge:academic[code]};
            if(pair){
                const examiner=pair.exam?.examiner||pair.consultation?.examiner;
                return {...common,teachers:examiner?'Экзаменатор · '+examiner:entry?planSummary(entry):'',pair};
            }
            const lessons=[];let slots=0;const teachers=new Set();
            for(let d=1;d<=6;d++)for(const item of context.blocks(g,d,dateOfDay(d)))if(item.s===code){
                slots+=slotCount(item);
                if(T[item.t])teachers.add(T[item.t]);
                lessons.push({day:DN[d],time:lessonTime(lessonTarget(dateOfDay(d),g,item)),kind:K[item.k],rooms:item.r.join(', ')});
            }
            return {...common,teachers:[...teachers].join(' · ')||(entry?planSummary(entry):''),slots,lessons};
        }
        function paintHomeworkBadges(){
            if(navigation.route!=='schedule')return;
            const bySubject=new Map();
            for(const card of document.querySelectorAll('#list [data-deadline-target]')){
                const badge=card.querySelector('.aw-badge');
                const subject=card.dataset.workspaceSubject;
                if(!bySubject.has(subject)){const records=personal.list(subject,{includePhotos:false,only:"homework"}).homework;bySubject.set(subject,{records,counts:homeworkSummary(records)});}
                const {records,counts}=bySubject.get(subject);
                const dueCount=records.filter(x=>!x.done&&x.dueLesson&&lessonTargetId(x.dueLesson)===card.dataset.deadlineTarget).length;
                const dueBadge=card.querySelector('.aw-due-badge');dueBadge.hidden=!dueCount;dueBadge.textContent=(inWinter?'К началу':'К этой паре')+': '+dueCount+' ДЗ';
                badge.hidden=!counts.open; badge.textContent=counts.overdue?`ДЗ: ${counts.open} · просрочено ${counts.overdue}`:`ДЗ: ${counts.open}`;badge.dataset.overdue=String(counts.overdue>0);
            }
        }
        const audio = createAudioEngine(storage);
        const hidden=()=>document.hidden;
        const recordFeedback=createFeedback({visual:recordMotion,audio:audio.sfx,haptic:audio.buzz,hidden});
        const feedback=createFeedback({visual:contextualFeedback,light:lightTarget,audio:audio.contextualAudio,haptic:audio.buzz,hidden});
        const workspace=createWorkspace({
            store:personal,ready:personalReady,semester:activeSemester.id,subjects:S,getSubject:subjectInfo,
            getUpcoming:code=>context.subject(code).upcoming,getCapture:()=>context.capture(),
            previousLesson:context.previousLesson,getPair:ref=>winter.forGroup(ref.group)?.pair(ref.subject),
            onChange:paintHomeworkBadges,sound:recordFeedback
        });
        const dashboard=createAcademicDashboard({store:personal,photoGrid:workspace.photoGrid,ready:personalReady,subjects:S,
            navigate:route=>{navigation.resetScroll(route);navigation.go(route);},openSubject:workspace.open,sound:recordFeedback});
        const widgets=createSmartWidgets({host:document.getElementById('smart-widgets'),settingsHost:document.getElementById('widget-settings-host'),storage,store:personal,ready:personalReady,
            openComposer:(source,tab,photo)=>workspace.capture(source,tab,photo,source.closest('.task-create-bar')?dashboard.plannedDate:null)});
        const scheduleShare=createScheduleShare({sessionTitle:hasPackage?winter.title:null,getSnapshot:period=>inWinter?
            sessionSnapshot(session(),period==='session'?null:winterView.date,themeMode):
            scheduleSnapshot({group:g,groups:activeSemester.groups,dates:period==='week'?Array.from({length:6},(_,i)=>dateOfDay(i+1)):[dateOfDay(day)],blocks:context.blocks,subjects:S,teachers:T,calendar:activeSemester.calendar,isCancelled:context.isCancelled,updated:activeSemester.updated,theme:themeMode})});
        const personalPanelOpen=()=>workspace.isOpen||dashboard.isOpen||scheduleShare.isOpen;
        function openWorkspace(trigger){
            const lesson=trigger.dataset.lesson?JSON.parse(trigger.dataset.lesson):null;
            workspace.open(trigger.dataset.workspaceSubject,trigger,null,{lesson,tab:trigger.dataset.openTab});
        }
        document.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-workspace-subject]');if(trigger)openWorkspace(trigger);});
        document.addEventListener('keydown',event=>{const trigger=event.target.closest?.('#list [data-workspace-subject]');if(trigger&&['Enter',' '].includes(event.key)){event.preventDefault();openWorkspace(trigger);}});

        function formatWait(mins) {
            if (mins < 60) {
                return `через ${mins} мин`;
            }
            const h = Math.floor(mins / 60);
            const m = mins % 60;
            return m ? `через ${h} ч ${m} мин` : `через ${h} ч`;
        }

        function escapeHtml(str) {
            return String(str || "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");
        }

        function getRoomClass(rooms) {
            const joined = rooms.join(" ").toLowerCase();
            if (joined.includes("кк")) return " loc-kk";
            if (joined.includes("блз")) return " loc-blz";
            if (joined.includes("бик")) return " loc-bik";
            if (joined.includes("шпиль")) return " loc-spire";
            return "";
        }

        function updateSummary(view) {
            const summary=document.getElementById('summary');
            const live=view.cards.find(c=>c.state==='live');
            const next=view.cards.find(c=>c.state==='upcoming');
            summary.className='day-summary'+(live?' is-live':next?' is-next':'');
            summary.textContent=live?`До конца блока · ${live.leftMins} мин`:
                next?`Далее в ${next.nextHour}:${String(next.nextMinute??0).padStart(2,'0')} · ${formatWait(next.waitMins)}`:
                view.total?`Пройдено блоков · ${view.done}/${view.total}`:'';
        }

        function updateDayButtons(activeToday) {
            const daysEl = document.getElementById("days");
            if (!daysEl) return;

            if (!daysEl.children.length) {
                for (let i = 1; i <= 6; i++) {
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.dataset.d = String(i);
                    btn.textContent = DS[i];
                    btn.addEventListener("click", () => {
                        if(i!==day){
                            slideCards("day",i<day?"prev":"next");
                            recordFeedback('day');
                        }
                        day = i;
                        render();
                    });
                    daysEl.appendChild(btn);
                }
            }

            daysEl.querySelectorAll("button").forEach((btn) => {
                const idx = +btn.dataset.d;
                const date = dateOfDay(idx);
                const iso=localDate(date);
                if(btn.dataset.date!==iso){
                    btn.dataset.date=iso;
                    btn.innerHTML = `${DS[idx]}<small>${date.getDate()}</small>`;
                }
                btn.setAttribute("aria-pressed", String(idx === day));
                btn.classList.toggle("today", idx === activeToday);
                btn.setAttribute("aria-label", `${DN[idx]}, ${date.getDate()} ${MONTHS[date.getMonth()]}${idx === activeToday ? ", сегодня" : ""}`);
                if (idx === activeToday) btn.setAttribute("aria-current", "date");
                else btn.removeAttribute("aria-current");
            });
        }

        const dayControls = document.getElementById('day-controls');
        const filterToggle = document.getElementById('schedule-filter');
        filterToggle.append(icon('search'), icon('filters'));
        function showFilters(open) {
            const opening=open&&dayControls.hidden;
            dayControls.hidden = !open;
            if(opening)moveContent(dayControls);
            filterToggle.setAttribute('aria-expanded',String(open));
        }
        filterToggle.addEventListener('click',()=>showFilters(dayControls.hidden));
        const locationIcon=icon('room').outerHTML,chevron=icon('next').outerHTML;
        const lessonIcons={'л':icon('exam').outerHTML,'с':icon('materials').outerHTML,'я':icon('notes').outerHTML};
        function render() {
            if(!hasSchedule){dashboard.viewDate(localDate());return;}
            if(groupSelect)groupSelect.value=String(g);
            const activeToday = getTodayIndex();

            document.querySelectorAll("#seg button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(+btn.dataset.g === g));
            });
            if(inWinter){
                winterView.paint();
                dashboard.viewDate(winterView.whole?'':winterView.date);
                paintHomeworkBadges();playCards();
                return;
            }

            document.querySelectorAll("#filters button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(btn.dataset.k === kindFilter));
            });

            updateDayButtons(activeToday);
            dashboard.viewDate(localDate(dateOfDay(day)));
            const away=!!previewMonday||day!==(activeToday||1);
            document.getElementById('smart-panel').classList.toggle('is-compact',away);
            filterToggle.classList.toggle('filtered',kindFilter !== 'all' || !!query.trim());

            const dtEl = document.getElementById("dt");
            if (dtEl) {
                const dd = dateOfDay(day);
                const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
                const dayTag = day === activeToday
                    ? '<span class="dt-tag">сегодня</span>'
                    : (localDate(dd)===localDate(tomorrow) ? '<span class="dt-tag is-tomorrow">завтра</span>' : "");
                dtEl.innerHTML = `${DN[day]}<span class="dt-date">${dd.getDate()} ${MONTHS[dd.getMonth()]}</span>${dayTag}`;
                if(away)dtEl.append(icon('today'));
                const action=previewMonday?'Вернуться к календарю':away?(activeToday?'Вернуться на сегодня':'Вернуться к понедельнику'):'Показать ближайшую пару';
                dtEl.setAttribute('aria-label',DN[day]+', '+dd.getDate()+' '+MONTHS[dd.getMonth()]+' · '+action);
                dtEl.title=action;
            }

            const view=context.view(dateOfDay(day));
            const search=query.trim().toLowerCase();
            const list=view.cards.filter(({item})=>
                (kindFilter==='all'||item.k===kindFilter)&&
                (!search||[S[item.s],T[item.t],K[item.k],...item.r].some(value=>value?.toLowerCase().includes(search))));
            updateSummary(view);

            const container = document.getElementById("list");
            if (!list.length) {
                const hasFilters = kindFilter !== "all" || query.trim() !== "";
                container.innerHTML = hasFilters
                    ? '<div class="empty"><span>По фильтру или поиску пар нет</span><button type="button" class="reset-btn" id="reset-filters-btn">Сбросить фильтр и поиск</button></div>'
                    : '<div class="empty"><span>Пар в этот день нет</span></div>';
                if(!hasFilters&&hasPackage){
                    const period=activeSemester.calendar.periods.find(p=>['holiday','vacation'].includes(p.type)&&p.start<=view.date&&view.date<=p.end);
                    if(period)container.querySelector('.empty span').textContent=period.name||(period.type==='holiday'?'Нерабочий день':'Каникулы');
                }
                container.querySelector('.empty').prepend(icon(hasFilters?'search':'free'));

                const resetBtn = document.getElementById("reset-filters-btn");
                if (resetBtn) {
                    resetBtn.addEventListener("click", () => {
                        kindFilter = "all";
                        query = "";
                        const searchInput = document.getElementById("search-input");
                        if (searchInput) searchInput.value = "";
                        render();
                    });
                }
                playCards();
                return;
            }

            let nextMarked = false;
            let html = "";
            list.forEach(({item,key,target,gap,cancelled:isCancelled,state,leftMins,waitMins,progress}) => {
                if (gap && kindFilter === "all" && !query.trim()) {
                    const hours=Math.floor(gap.duration/60),mins=gap.duration%60;
                    html += `<div class="gap">окно, ${hours?hours+' ч ':''}${mins?mins+' мин':''}</div>`;
                }
                const isDone=state==='past';
                let extraClass = isDone ? " is-attended" : "";
                let badgeHtml = "";
                let progressHtml = "";

                if (isCancelled) {
                    extraClass += " is-cancelled";
                    badgeHtml += '<span class="tag-cancel">Пары нет</span>';
                }

                if (!isCancelled) {
                    if (state === "live") {
                        extraClass += " is-live";
                        badgeHtml += `<span class="tag-live">${slotCount(item)>1?"Блок":"Идёт"} · ещё ${leftMins} мин</span>`;
                        const pct = Math.round(progress);
                        progressHtml = `<div class="prog" role="progressbar" aria-label="Прогресс занятия" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`;
                    } else if (state === "past") {
                        extraClass += " is-past";
                    } else if (state === "upcoming" && !nextMarked) {
                        nextMarked = true;
                        badgeHtml += `<span class="tag-next">Дальше · ${formatWait(waitMins)}</span>`;
                    }
                }

                const rooms=blockRoomLabel(item)||'уточнить';
                const ref=lessonTarget(dateOfDay(day),g,item);
                const teacher=T[item.t]||'Преподаватель уточняется';
                const label=`${S[item.s]} · ${K[item.k]} · ${lessonTime(ref)} · ауд. ${rooms} · ${teacher} · открыть дисциплину`;
                html += `
                    <div class="card ${item.k}${extraClass}" data-card-key="${escapeHtml(key)}" data-return-key="lesson:${escapeHtml(target)}" data-lesson="${escapeHtml(JSON.stringify(ref))}" data-workspace-subject="${item.s}" data-deadline-target="${escapeHtml(target)}" role="button" tabindex="0" aria-label="${escapeHtml(label)}">
                        <div class="t"><span class="lesson-start">${item.lessonId?startLabel(ref):item.b+":00"}</span><small>до ${endLabel(ref)}</small>${progressHtml}</div>
                        <div>
                            <div class="meta">
                                <span class="b">${lessonIcons[item.k]??''}${K[item.k]}</span>
                                ${badgeHtml}
                                ${isDone ? '<span class="auto-done">Завершено</span>' : ""}
                            </div>
                            <div class="n">${escapeHtml(S[item.s])}${chevron}</div>
                            <span class="r${getRoomClass(item.r)}">${locationIcon}${item.r.length===1?'ауд. ':''}${escapeHtml(rooms)}</span>
                            <div class="aw-card-hint">
                                <span class="tc">${escapeHtml(teacher)}</span>
                                <span class="aw-due-badge" hidden></span><span class="aw-badge" hidden></span>
                            </div>
                        </div>
                    </div>
                `;
            });

            html += `
                <button type="button" class="share-btn" id="share-btn" data-return-key="export-day">Поделиться расписанием</button>
                <div class="foot-hint">Стрелки ← / → переключают день · 1–6 выбор дня · T сегодня · / поиск</div>
                <div class="foot-hint touch-only">Свайп ← / → меняет день · тап по дате возвращает на сегодня</div>
                <footer class="app-footer">
                    <span id="footer-done">Пройдено за день: ${view.done} из ${view.total}</span>
                    ${activeSemester.updated?`<span>Обновлено: ${activeSemester.updated}</span>`:""}
                </footer>
            `;
            const focused=container.contains(document.activeElement)?document.activeElement?.dataset.returnKey:null;
            container.innerHTML = html;
            if(focused)[...container.querySelectorAll('[data-return-key]')].find(el=>el.dataset.returnKey===focused)?.focus({preventScroll:true});
            paintHomeworkBadges();
            playCards();


        }

        function selectGroup(id,trigger){
            if(!groupIds.includes(id)||g===+id)return;
            g=+id;
            resetContext();slideCards('group');feedback('group',trigger);
            try{storage.setItem(groupKey,id);}catch{}
            if(hasPackage)applyPeriod();
            render();
        }
        for(const btn of groups.querySelectorAll('button'))btn.onclick=()=>selectGroup(btn.dataset.g,btn);
        if(groupSelect)groupSelect.onchange=()=>selectGroup(groupSelect.value,groupSelect);

        document.querySelectorAll("#filters button").forEach((btn) => {
            btn.addEventListener("click", () => {
                if(kindFilter!==btn.dataset.k){slideCards('filter');recordFeedback('filter');}
                kindFilter = btn.dataset.k;
                render();
            });
        });

        document.getElementById("search-input").addEventListener("input", (event) => {
            query = event.target.value;
            render();
        });

        document.getElementById("theme-btn").addEventListener("click", () => {
            const nextIndex = (THEMES.indexOf(themeMode) + 1) % THEMES.length;
            const nextTheme = THEMES[nextIndex];
            applyTheme(nextTheme);
            audio.stopPreview();sfx("theme");
            try { storage.setItem("pi-theme", nextTheme); } catch (_) {}

        });

        document.addEventListener('keydown',event=>{
            if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
            if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
            const step=event.key==='ArrowLeft'?-1:1;
            const group=event.target.closest?.('#days,#seg,#filters,#winter-dates,.aw-tabs,.ad-filters,.studio-categories');
            if(group&&event.target.matches('button')){
                const buttons=[...group.querySelectorAll('button:enabled:not([hidden])')];
                const next=buttons[buttons.indexOf(event.target)+step];
                if(next){
                    event.preventDefault();
                    next.focus({preventScroll:true});
                    next.click();
                }
                return;
            }
            if(navigation.route!=='schedule'||personalPanelOpen()||event.target.closest?.('button,summary,input,textarea,select,[contenteditable]'))return;
            event.preventDefault();
            advanceDay(step);
        });

        const {SND_KEY,SND_MODES,sfx} = audio;
        const winterView=createWinterView({winter,session,context,render,sound:recordFeedback});
        const studio=document.getElementById("sound-studio");
        initSoundStudio(audio,studio,storage);
        const searchEl = document.getElementById("search-input");

        // Unlock on deliberate gestures, never on a scroll, text input or mute.
        const unlockFromGesture = event => {
            if (!event.isTrusted||!event.target.closest?.('button,summary,[role=button]')||
                event.target.closest('#sound-btn,#sound-studio'))return;
            if (event.type==='keydown'&&(event.isComposing||event.repeat||!['Enter',' '].includes(event.key)))return;
            audio.unlockAudio();
        };
        document.addEventListener("click",unlockFromGesture,{capture:true,passive:true});
        document.addEventListener("keydown",unlockFromGesture,{capture:true,passive:true});
        document.addEventListener("1a:screenchange", event => {if(event.detail.previous)sfx("route");});
        document.addEventListener("toggle", event => {
            if (event.target.matches("details.utility-details") && event.target !== studio.closest('details')) sfx(event.target.open ? "open" : "close");
        }, true);
        // Do not emit a wave when a touch merely starts a vertical scroll.
        document.addEventListener('click',event=>{
            if(!event.detail||!event.target.closest?.('[data-sound-preview],[data-take],#sound-btn,.accent-choice'))return;
            ripple(event.clientX,event.clientY);
        },true);

        function advanceDay(step){
            if(!hasSchedule)return false;
            if(inWinter)return winterView.advance(step);
            day=(day-1+step+6)%6+1;
            slideCards("day",step<0?"prev":"next");
            recordFeedback('day');
            render();
            return true;
        }
        initDaySwipe(document.getElementById('list'),
            ()=>hasSchedule&&navigation.route==='schedule'&&!personalPanelOpen()&&!(inWinter&&winterView.whole),advanceDay);

        // Keep the bottom shortcut, and make both day and full-period export
        // reachable without scrolling through the timetable.
        for(const toolbar of document.querySelectorAll('.day-head,.ws-toolbar')){
            const share=document.createElement('button');
            share.className='calendar-share';share.type='button';
            share.title='Поделиться графиком';
            share.setAttribute('aria-label',share.title);
            share.append(icon('share'));toolbar.append(share);
        }
        document.addEventListener("click", (event) => {
            const b = event.target.closest?.("#share-btn,.calendar-share");
            if (b) scheduleShare.open(b,inWinter,inWinter&&winterView.whole);
        });

        let stampDay = new Date().toDateString();
        function syncDay(now){
            if(inWinter)winterView.sync(now);
            if(now.toDateString()===stampDay)return;
            stampDay=now.toDateString();
            day=getTodayIndex()||1;
        }

        /* ===== Механика v5: двойной тап, «на сегодня», автопрокрутка, клавиши ===== */
        function focusCurrent() {
            if (navigation.route !== "schedule" || personalPanelOpen()) return;
            if (day !== getTodayIndex()) return;
            const nextTag = document.querySelector("#list .tag-next");
            const card = document.querySelector("#list .card.is-live") || (nextTag ? nextTag.closest(".card") : null);
            if (!card) return;
            const r = card.getBoundingClientRect();
            if (r.top > window.innerHeight * 0.55 || r.bottom < 0) {
                card.scrollIntoView({ behavior: motionOff() ? "auto" : "smooth", block: "center" });
            }
        }

        function goToday() {
            if(previewMonday){
                previewMonday='';document.getElementById('term-week').value='';
                day=getTodayIndex()||1;render();return;
            }
            const t = getTodayIndex();
            if ((t || 1) === day) {
                focusCurrent();
                return;
            }
            const btn = document.querySelector('#days button[data-d="' + (t || 1) + '"]');
            if (btn) btn.click();
            focusCurrent();
        }

        const dtHead = document.getElementById("dt");
        if (dtHead) {
            dtHead.setAttribute("role", "button");
            dtHead.tabIndex = 0;
            dtHead.addEventListener("keydown", e => {if(e.key === "Enter" || e.key === " "){e.preventDefault();goToday();}});
            dtHead.addEventListener("click", goToday);
        }

        document.addEventListener("keydown", (event) => {
            if (navigation.route !== "schedule" || personalPanelOpen() || event.defaultPrevented || event.target.closest?.("#app-shell .app-nav, button, summary")) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            const k = event.key;
            if(inWinter){
                if(['t','T','е','Е'].includes(k))winterView.toToday();
                return;
            }
            if (k >= "1" && k <= "6") {
                const btn = document.querySelector('#days button[data-d="' + k + '"]');
                if (btn) btn.click();
            } else if (k === "t" || k === "T" || k === "е" || k === "Е") {
                goToday();
            } else if (k === "/") {
                event.preventDefault();
                showFilters(true);
                searchEl.focus();
            }
        });



        const periodButtons=[...document.querySelectorAll('#period button')];
        const sessionButton=periodButtons.find(b=>b.dataset.period==='winter');
        if(hasPackage)sessionButton.textContent=winter.title.length<=17?winter.title:'Сессия';
        for(const b of periodButtons)b.prepend(icon(b===sessionButton?hasPackage?'exam':'winter':'calendar'));
        function periodTitle(){
            if(navigation.route==='schedule')document.getElementById('app-title').textContent=inWinter?(hasPackage?sessionButton.textContent:'Зимняя сессия'):'Расписание';
        }
        function applyPeriod(){
            sessionButton.disabled=!winter.forGroup(g);
            if(sessionButton.disabled)inWinter=false;
            else if(hasPackage)inWinter=storage.getItem(periodKey)===winter.id;
            document.documentElement.dataset.period=inWinter?'winter':'regular';
            for(const b of periodButtons)b.setAttribute('aria-pressed',String((b.dataset.period==='winter')===inWinter));
            document.getElementById('winter-controls').hidden=!inWinter;
            document.getElementById('period-note').textContent=hasPackage?
                (inWinter?winterView.range+' · время Бишкека':
                    activeSemester.number+' семестр · '+(sessionButton.disabled?'графика сессии пока нет':activeSemester.year)):
                inWinter?
                '11–23 января 2027 · время Бишкека':
                `${activeSemester.half} полугодие ${activeSemester.year} · 2 смена`;
            document.getElementById('smart-panel').classList.remove('is-compact');
            winterView.sync(new Date(),true);
            showFilters(false);resetContext();paintSemesterInfo();periodTitle();
            navigation.resetScroll('schedule');
            widgets.period(inWinter);
        }
        for(const button of periodButtons)button.onclick=()=>{
            const next=button.dataset.period==='winter';
            if(next===inWinter)return;
            inWinter=next;storage.setItem(periodKey,periodValue());
            applyPeriod();render();setAcademicEnvironment(context.live(new Date()));recordFeedback('filter');
        };
        document.addEventListener('1a:screenchange',periodTitle);
        applyPeriod();
        render();

/* Premium foundation: independent enhancement layer */
(() => {
 const $ = id => document.getElementById(id);
 $('storage-status').hidden=storage.persistent;
 $('storage-status').textContent='Настройки доступны только в текущем сеансе.';
 const personalStatus = $('personal-storage-status');
 const paintPersonalStatus = () => {
  const messages = {loading:'Персональные данные: загрузка…', empty:'Персональное хранилище готово.', saved:'Персональные данные: сохранены в двух локальных хранилищах.', indexeddb:'Персональные данные: IndexedDB.', localstorage:'Персональные данные: резервное хранилище localStorage.', memory:'Персональные данные: только текущий сеанс. Сделайте экспорт.', recovery:'Персональные данные: требуется восстановление. Исходные записи не перезаписаны.'};
  personalStatus.textContent = personal.problem || messages[personal.status];
  personalStatus.hidden=personal.status==='indexeddb';
 };
 personal.subscribe(paintPersonalStatus);paintPersonalStatus();
 const read = key => {try{return storage.getItem(key)}catch(_){return null}};
 const write = (key,val) => {try{storage.setItem(key,val);return true}catch(_){return false}};
 for(const [id,attr] of [['premium-lite','lite'],['premium-compact','compact']]) {
  const el=$(id); el.checked=read('pi-'+attr)==='1';
  const apply=()=>document.documentElement.toggleAttribute('data-'+attr,el.checked); apply();
  el.addEventListener('change',()=>{apply();write('pi-'+attr,el.checked?'1':'0')});
 }
 initAccentStudio();
 $('accent-select').addEventListener('change',()=>sfx('accent'));
 $('premium-theme').value=themeMode;
 $('premium-theme').addEventListener('change',e=>{applyTheme(e.target.value);write('pi-theme',themeMode);audio.stopPreview();sfx('theme')});
 $('theme-btn').addEventListener('click',()=>{$('premium-theme').value=themeMode});

 const panel=createSmartPanel({subjects:S,kinds:K,workspace,personal,ready:personalReady});
 function smart(now=new Date()){
  if(document.hidden)return;
  const ctx=context.live(now);
  setAcademicEnvironment(ctx);
  const event=observeContext({...ctx,time:+now,lesson:ctx.current?.id??null});
  if(navigation.route==='tasks')widgets.refresh(ctx);
  if(navigation.route==='schedule')panel.paint(ctx);
  if(event&&!personalPanelOpen()&&!focusActive())feedback(event,panel.target(ctx));
 }
 groups.addEventListener(groupSelect?'change':'click',()=>smart());
 const bc={preview:$('bc-preview'),file:$('bc-file'),counts:$('bc-counts'),warning:$('bc-warning'),settings:$('bc-settings'),error:$('bc-error'),result:$('bc-result'),restore:$('bc-restore'),cancel:$('bc-cancel'),input:$('premium-file'),choose:$('premium-import'),export:$('premium-export')};
 const showBackupSize=initPreferenceSummaries();
 let pendingBackup=null,backupBusy=false;
 const targets=backupTerms(personal,()=>({notes:lessonNotes,attendance:attendedLessons}),()=>{
  clearBackup();bc.error.textContent='';bc.result.textContent='';paintBackup();
 });
 function paintBackup(){
  if(personal.status==='loading'||navigation.route!=='settings'||document.hidden)return;
  const summary=personal.summary();
  const blocked=personal.status==='recovery';
  for(const el of document.querySelectorAll('#backup-center .bc-volume,#backup-center .bc-files,#backup-center .bc-metrics'))el.hidden=blocked;
  for(const k of ['homework','notes','materials','drafts'])$('bc-'+k).textContent=String(summary[k]);
  for(const k of ['photos','documents','bytes'])$('bc-'+k+'-size').textContent=formatBackupBytes(summary[k]);
  for(const k of ['photos','documents'])$('bc-'+k).textContent=summary[k+'Count'];
  showBackupSize($('bc-bytes-size').textContent,blocked);
  $('bc-usage').value=summary.bytes;
  $('bc-files').textContent='Файлов без повторов · '+summary.files;
  $('bc-state').textContent=personal.status==='indexeddb'?'База готова':'Запись заблокирована';
  $('bc-state').classList.toggle('bc-warning',personal.status!=='indexeddb');
  if(navigator.storage?.persisted)navigator.storage.persisted().then(value=>{
    $('bc-persistent').textContent=value?'Постоянное хранение разрешено':'Браузер может освободить место';
  }).catch(()=>{});
  const stamp=read(targets.requestKey());
  $('bc-last').textContent=stamp&&Number.isFinite(Date.parse(stamp))?'Последний запрос экспорта: '+new Date(stamp).toLocaleString('ru-RU'):'Экспорт ещё не запрашивался на этом устройстве.';
 }
 function setBackupBusy(value){backupBusy=value;for(const button of [bc.export,bc.choose,bc.restore,bc.cancel,bc.settings,targets.select])button.disabled=value;}
 function clearBackup(){pendingBackup=null;bc.preview.hidden=true;bc.settings.checked=false;bc.input.value='';}
 function backupError(error){bc.error.textContent=error?.message||'Не удалось обработать резервную копию';}
 personal.subscribe(paintBackup);personalReady.then(paintBackup);
 bc.export.addEventListener('click',async ()=>{
  if(backupBusy)return;setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{
   const target=await targets.target();
   await target.store.refresh();
   if(target.store.status==='recovery'&&!confirm('Хранилище требует восстановления. Экспорт содержит только доступные записи. Продолжить?'))return;
   const date=new Date(),snapshot=await target.store.snapshot();
   const settings=target.active?{period:periodValue(),fxQuality:quality(),accents:exportAccents(),group:String(g),theme:themeMode,sound:audio.soundMode,contextSound:audio.contextualEnabled,volume:audio.audioVolume,haptics:audio.hapticsEnabled,lite:$('premium-lite').checked,compact:$('premium-compact').checked}:{};
   const data={version:backupVersion(snapshot),semester:target.semester,createdAt:date.toISOString(),settings,
       notes:target.notes,attendance:target.attendance,personal:snapshot};
   const blob=new Blob([JSON.stringify(data)],{type:'application/json'});if(blob.size>MAX_BACKUP_BYTES)throw Error('Копия превышает допустимый размер импорта');
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=backupFilename(date,targets.select.isConnected?target.semester:'');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   write(targets.requestKey(),date.toISOString());paintBackup();bc.result.textContent='Запрошено скачивание ('+formatBackupBytes(blob.size)+'). Проверьте файл в загрузках и храните его отдельно.';
  }catch(error){backupError(error);}finally{setBackupBusy(false);}
 });
 bc.choose.addEventListener('click',()=>{if(!backupBusy){bc.input.value='';bc.input.click();}});
 bc.cancel.addEventListener('click',()=>{clearBackup();bc.error.textContent='';bc.choose.focus();});
 bc.input.addEventListener('change',async ()=>{
  const f=bc.input.files[0];if(!f||backupBusy)return;clearBackup();setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{if(f.size>MAX_BACKUP_BYTES)throw Error('Файл резервной копии слишком большой');
   const text=await f.text();
   const target=await targets.target();
   if(target.store.status==='recovery')throw Error('Хранилище требует восстановления. Исходные данные не перезаписаны; сначала экспортируйте доступные записи.');
   const v=parseBackup(text,{semester:target.semester,validatePersonal:target.store.validateBackup});
   if(!target.active||!Object.keys(v.settings??{}).length)v.settings=null;
   v.plan=await target.store.previewRestore(v.personal,v.notes,v.fileManifest,v.relationManifest);
   delete v.personal;
   const total=summarizePersonal(v.plan.merged),incoming=v.summary;
   bc.file.textContent=(targets.select.isConnected?v.semester+' · ':'')+f.name+' · '+formatBackupBytes(f.size)+' · v'+v.version+(v.createdAt?' · '+new Date(v.createdAt).toLocaleString('ru-RU'):'');
   bc.counts.textContent=`В копии: ДЗ ${incoming.homework}, заметок ${incoming.notes}, материалов ${incoming.materials}, фото ${incoming.photos}, документов ${incoming.documents}. После объединения: ДЗ ${total.homework}, заметок ${total.notes}, материалов ${total.materials}.`;
   const {total:links,unavailable}=v.plan.links;
   if(links)bc.counts.textContent+=' Связей между записями — '+links+'.';
   if(unavailable)bc.counts.textContent+=' Из них ссылаются на удалённые записи — '+unavailable+'.';
   const impact=v.plan.removed?'Будут удалены записи по более свежим меткам в копии. Количество — '+v.plan.removed+'. ':
    v.plan.changes.length?'Изменений в библиотеке — '+v.plan.changes.length+'. ':'Библиотека останется без изменений. ';
   bc.warning.textContent=impact+(v.plan.lost?'Будут сняты связи — '+v.plan.lost+'. ':'')+(v.version<3?'Старая копия: задания из расписания будут перенесены в персональные записи. ':'')+(v.ignored?`Пропущено некорректных старых записей: ${v.ignored}. `:'')+(v.settings?'':'В этой копии нет настроек.');
   if(Object.values(v.notes).some(n=>n.status==='cancelled'))bc.warning.textContent+=' Отметки отмены из старой копии не меняют расписание.';
   delete v.plan.merged;
   bc.settings.closest('label').hidden=!v.settings;pendingBackup=v;bc.preview.hidden=false;
  }catch(error){backupError(error);}finally{setBackupBusy(false);bc.input.value='';if(pendingBackup)bc.restore.focus({preventScroll:true});}
 });
 bc.restore.addEventListener('click',async ()=>{
  if(!pendingBackup||backupBusy)return;const v=pendingBackup,restoreSettings=bc.settings.checked;setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{
   if(targets.id()!==v.semester)throw Error('Семестр изменился. Выберите копию заново.');
   const target=await targets.target();
   await target.store.restoreBackup(v.plan);
   if(!target.active){
    target.mergeLegacy(v);clearBackup();paintBackup();feedback('restore',bc.choose);
    bc.result.textContent='Данные объединены · '+v.semester+'. Текущий семестр не изменён.';
    bc.choose.focus({preventScroll:true});return;
   }
   lessonNotes={...lessonNotes,...v.notes};attendedLessons={...attendedLessons,...v.attendance};saveNotes();saveAttended();
   if(restoreSettings&&v.settings){const p=v.settings;if(groupIds.includes(p.group)){g=Number(p.group);write(groupKey,p.group);}if([winter.id,"regular"].includes(p.period)){inWinter=p.period===winter.id;write(periodKey,p.period);}applyPeriod();setQuality(p.fxQuality);restoreAccents(p.accents);if(typeof p.theme==='string'){applyTheme(p.theme);write('pi-theme',themeMode);}if(SND_MODES.includes(p.sound)){audio.soundMode=p.sound;write(SND_KEY,audio.soundMode);}if(typeof p.contextSound==='boolean'){audio.contextualEnabled=p.contextSound;write('pi-context-audio',p.contextSound?'1':'0');}if(typeof p.volume==='number'&&Number.isFinite(p.volume)&&p.volume>=0&&p.volume<=100){audio.audioVolume=p.volume;write('pi-audio-volume',String(audio.audioVolume));}if(typeof p.haptics==='boolean'){audio.hapticsEnabled=p.haptics;write('pi-haptics',p.haptics?'1':'0');}for(const k of ['lite','compact'])if(typeof p[k]==='boolean'){$('premium-'+k).checked=p[k];document.documentElement.toggleAttribute('data-'+k,p[k]);write('pi-'+k,p[k]?'1':'0');}$('premium-theme').value=themeMode;audio.stopAudio();audio.updateAudioGain();}
   render();resetContext();smart();feedback('restore',bc.choose);document.dispatchEvent(new Event('student-settings-restored'));clearBackup();paintBackup();
   bc.result.textContent=storage.persistent&&!['memory','recovery'].includes(personal.status)?'Данные объединены.':'Данные объединены, но часть изменений может быть доступна только в текущем сеансе. Сделайте экспорт.';
   bc.choose.focus({preventScroll:true});
  }catch(error){backupError(error);}finally{setBackupBusy(false);}
 });
 let cardStateSignature = "", statsMinute = "", timerId = 0, suspended=false;
 function refreshSchedule(now){
  if(navigation.route!=='schedule')return;
  const sig=[periodValue(),weekId(),g,day,Math.floor(now.getTime()/60000)].join("|");
  if(!personalPanelOpen() && sig!==cardStateSignature && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){
   cardStateSignature=sig;render();
  }
 }
 function refreshVisible(now){
  dashboard.refreshMinute(now);
  const minute = String(Math.floor(now.getTime()/60000));
  if(navigation.route==='subjects' && statsMinute!==minute){statsMinute=minute;paintSubjectStats();}
  refreshSchedule(now);
 }
 function stopTick(){clearTimeout(timerId);timerId=0;}
 function tick(){
  stopTick();if(document.hidden||suspended)return;
  const now=new Date();syncDay(now);smart(now);refreshVisible(now);
  timerId=setTimeout(tick,Math.max(50,1000-Date.now()%1000));
 }
 document.addEventListener('1a:screenchange',event=>{
  if(event.detail.route==='subjects')paintSubjectStats();
  if(event.detail.route==='settings')paintBackup();
  if(event.detail.route==='schedule'){
    if(inWinter)winterView.paint();
    paintHomeworkBadges();
  }
  if(!document.hidden&&!suspended)tick();
 });
 document.addEventListener('student-settings-restored',()=>{if(navigation.route==='subjects')paintSubjectStats();});
 tick();document.addEventListener('visibilitychange',()=>{stopTick();if(!document.hidden&&!suspended){paintBackup();tick();}});
 window.addEventListener('pagehide',()=>{suspended=true;stopTick();});
 window.addEventListener('pageshow',()=>{suspended=false;paintBackup();tick();});

})();


initDirectory({store:personal,workspace,group:()=>g,session,dateOfDay});
