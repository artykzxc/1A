import {icon} from './ui/icons.js';
import {createAppShell} from './core/app-shell.js';
import {MAX_BACKUP_BYTES,parseBackup,summarizePersonal,backupFilename,formatBackupBytes} from './core/backup.js';
import {createScheduleShare} from './sharing/schedule-share.js';
import {scheduleSnapshot} from './core/schedule-sharing.js';
import {createSmartWidgets} from './widgets/smart-widgets.js';
import {chronosContext, formatCountdown, createTimelineCache, blockCardState, blockRoomLabel} from './core/chronos.js';
import {createAcademicDashboard} from './dashboard/academic-dashboard.js';
import {upcomingLessons, lessonTarget, lessonTargetId} from './core/lesson-deadlines.js';
import { createWorkspace, homeworkSummary } from "./workspace/workspace.js";
import { initSoundStudio } from "./engines/sound-studio.js";
import './engines/atmosphere.js';
import { lightTarget } from './engines/lighting.js';
import { createFeedback } from './engines/feedback.js';
import { observeContext, contextualFeedback, resetContext } from './engines/contextual.js';
import { motionOff, quality, setQuality } from './engines/performance.js';
import { ripple } from './engines/effects.js';
import { slideCards, playCards, cancelCardMotion } from './engines/motion.js';
import { THEMES, normalizeTheme, paintTheme, initAccentStudio, exportAccents, restoreAccents } from "./engines/theme.js";
import { createAudioEngine } from "./engines/audio.js";
import { storage } from "./core/storage.js";
import { createBrowserPersonalStore } from "./core/personal.js";
import { activeSemester, semesterKey } from "./data/semester.js";
import { S, T, K, DN, DS, E, academic } from "./data/schedule.js";

// Storage adapter: keep the current session usable even when file:// storage is blocked.



        const semesterInfo = document.getElementById('semester-info');
        function paintSemesterInfo(){
            semesterInfo.textContent = `${activeSemester.number} семестр · ${activeSemester.year} · данные от ${activeSemester.updated}${navigator.onLine ? '' : ' · Без сети: сохранённая версия'}`;
        }
        paintSemesterInfo();
        window.addEventListener('online',paintSemesterInfo);
        window.addEventListener('offline',paintSemesterInfo);
        document.querySelector('.app-settings .sub').textContent = `${activeSemester.half} полугодие ${activeSemester.year} · 2 смена`;
        const navigation = createAppShell();
        let g = 1;

        let subjectStatsSignature = '';
        function paintSubjectStats(){
            const out=document.getElementById('ss-rows'); if(!out)return;
            const now=new Date(), counts=new Map(); let total=0,done=0,cancelled=0;
            for(let d=1;d<=6;d++) for(const it of blocks(g,d,'all','')){
                const a=counts.get(it.s)||{n:0,l:0,s:0,y:0,done:0,cancelled:0};
                const off=lessonNotes[makeLessonKey(g,d,it)]?.status==='cancelled';
                for(let h=it.b;h<=it.e;h++){
                    a.n++;total++;if(it.k==='л')a.l++;else if(it.k==='с')a.s++;else a.y++;
                    const end=dateOfDay(d);end.setHours(h,50,0,0);
                    if(off){a.cancelled++;cancelled++;}else if(now>=end){a.done++;done++;}
                } counts.set(it.s,a);
            }
            const signature=JSON.stringify([g,weekId(),[...counts]]);if(signature===subjectStatsSignature)return;
            subjectStatsSignature=signature;
            const sorted=[...counts].sort((a,b)=>S[a[0]].localeCompare(S[b[0]],'ru'));
            const duration=n=>`${Math.floor(n*50/60)} ч ${n*50%60} мин`;
            const make=(tag,cls,txt)=>{const x=document.createElement(tag);x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
            const progress=(n,max)=>{const track=make('div','ss-track ss-progress'),fill=make('span','');const pct=max?Math.round(100*n/max):0;fill.style.width=pct+'%';track.setAttribute('role','progressbar');track.setAttribute('aria-label','Завершение по расписанию');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(pct));track.append(fill);return track;};
            document.getElementById('ss-total').textContent=`ПИоч-${g}-25 · ${sorted.length} дисциплин`;
            const fragment=document.createDocumentFragment(), summary=make('div','ss-week');
            const range=dateOfDay(1).toLocaleDateString('ru-RU',{day:'numeric',month:'short'})+' — '+dateOfDay(6).toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
            const metrics=make("div","ss-metrics");for(const [value,label] of [[total-cancelled,"Активных"],[done,"Завершено"],[total-cancelled-done,"Осталось"]]){const tile=make("div","ss-metric");tile.append(make("strong","",String(value)),make("small","",label));metrics.append(tile);}
            summary.append(make('strong','',`Прогресс недели · ${range}`),metrics,make('div','ss-note',`Завершено ${done} из ${total-cancelled} · Осталось ${total-cancelled-done} · Отменено ${cancelled}`),progress(done,total-cancelled),make('div','ss-count',`${total-cancelled?Math.round(100*done/(total-cancelled)):0}% · Осталось ${duration(total-cancelled-done)}`));fragment.append(summary);
            for(const [key,a] of sorted){const active=a.n-a.cancelled,left=active-a.done;const row=make('div','ss-row'),top=make('div','ss-top');row.dataset.complete=String(active>0&&left===0);top.append(make('span','ss-name',S[key]),make('span','ss-count',`${a.done}/${active} сл.`));row.append(top,make('div','ss-note',`Завершено: ${a.done} · Осталось: ${left}${a.cancelled?' · Отменено: '+a.cancelled:''}`),progress(a.done,active),make('div','ss-count',active?`${Math.round(100*a.done/active)}% · ${left? 'Осталось '+duration(left):'Неделя завершена ✓'}`:'Все слоты отменены'));fragment.append(row);}
            out.replaceChildren(fragment);
        }

        let kindFilter = "all";
        let query = "";
        let openLessonKey = null;

        /* 0 = воскресенье: пар нет, «сегодня» и «сейчас» не подсвечиваем */
        function getTodayIndex() {
            return new Date().getDay();
        }

        const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

        /* Понедельник «учебной» недели: в воскресенье уже показываем следующую неделю */
        function weekMonday() {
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

        /* Отметки и ДЗ теперь привязаны к неделе; старые записи (3-4 недели) чистим */
        function migrateKeys(obj, keepLegacy) {
            const out = {};
            const cur = weekId();
            const limit = weekMonday();
            limit.setDate(limit.getDate() - 28);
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

        function lessonDateKey(gr,date,it){const m=new Date(date);m.setDate(m.getDate()-(m.getDay()+6)%7);return `${m.getFullYear()}-${m.getMonth()+1}-${m.getDate()}|${gr}-${date.getDay()}-${it.b}-${it.s}`;}

        function makeLessonKey(gr, d, item) {
            return `${weekId()}|${gr}-${d}-${item.b}-${item.s}`;
        }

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
            const savedGroup = storage.getItem("pi-group");
            if (savedGroup === "1" || savedGroup === "2") {
                g = +savedGroup;
            }
            const savedTheme = storage.getItem("pi-theme");
            if (savedTheme) {
                themeMode = normalizeTheme(savedTheme);
                if (savedTheme !== themeMode) storage.setItem("pi-theme", themeMode);
            }
        } catch (_) {}

        loadNotes();
        loadAttended();
        const personal = createBrowserPersonalStore({ semester: activeSemester.id, subjects: Object.keys(S) });
        const personalReady = personal.ready.then(async () => {
            if (personal.status === 'recovery') return;
            try {
                const raw = storage.getItem(semesterKey("pi-lesson-notes"));
                if (raw) await personal.migrateLegacy(JSON.parse(raw));
            } catch (error) { console.warn('1A: legacy homework migration failed', error); }
        });
        // Bring the in-memory view up to date when returning from another tab.
        const refreshPersonal = () => { if (!document.hidden) personal.refresh().catch(error => console.warn('1A: personal refresh failed',error)); };
        window.addEventListener('focus',refreshPersonal);
        document.addEventListener('visibilitychange',refreshPersonal);
        applyTheme(themeMode);

        const weeklyBlockCache = new Map();
        function blocks(gr, d, filter, searchText) {
            const cacheKey = filter === "all" && !searchText.trim() ? `${gr}:${d}` : null;
            if (cacheKey && weeklyBlockCache.has(cacheKey)) return weeklyBlockCache.get(cacheKey);
            const q = searchText.trim().toLowerCase();
            const filtered = E
                .filter((item) => {
                    const matchDayAndGroup = item.d === d && (item.g === 0 || item.g === gr);
                    const matchKind = filter === "all" || item.k === filter;
                    if (!matchDayAndGroup || !matchKind) {
                        return false;
                    }
                    if (!q) {
                        return true;
                    }
                    const subj = (S[item.s] || "").toLowerCase();
                    const teacher = (T[item.t] || "").toLowerCase();
                    const room = (item.r || "").toLowerCase();
                    const kindName = (K[item.k] || "").toLowerCase();
                    return subj.includes(q) || teacher.includes(q) || room.includes(q) || kindName.includes(q);
                })
                .sort((a, b) => a.h - b.h);

            const out = [];
            for (const item of filtered) {
                const last = out[out.length - 1];
                if (last && last.s === item.s && last.k === item.k && last.t === item.t && last.e + 1 === item.h) {
                    last.e = item.h;
                    last.roomsByHour[item.h] = item.r;
                    if (!last.r.includes(item.r)) {
                        last.r.push(item.r);
                    }
                } else {
                    out.push({
                        s: item.s,
                        k: item.k,
                        t: item.t,
                        b: item.h,
                        e: item.h,
                        r: [item.r],
                        roomsByHour: {[item.h]:item.r}
                    });
                }
            }
            if (cacheKey) weeklyBlockCache.set(cacheKey, out);
            return out;
        }

        function subjectInfo(code) {
            if (!Object.hasOwn(S,code)) return null;
            const lessons=[]; let slots=0; const teachers=new Set();
            for(let d=1;d<=6;d++) for(const item of blocks(g,d,'all','')) if(item.s===code){
                slots+=item.e-item.b+1; teachers.add(T[item.t]);
                lessons.push({day:DN[d],time:`${item.b}:00–${item.e}:50`,kind:K[item.k],rooms:item.r.join(', ')});
            }
            return {name:S[code],teachers:[...teachers].join(' · '),slots,lessons,knowledge:academic[code]};
        }
        function paintHomeworkBadges(){
            if(navigation.route!=='schedule')return;
            const bySubject=new Map();
            for(const card of document.querySelectorAll('#list [data-workspace-subject]')){
                const badge=card.querySelector('.aw-badge');
                const subject=card.dataset.workspaceSubject;
                if(!bySubject.has(subject)){const records=personal.list(subject,{includePhotos:false}).homework;bySubject.set(subject,{records,counts:homeworkSummary(records)});}
                const {records,counts}=bySubject.get(subject);
                const dueCount=records.filter(x=>!x.done&&x.dueLesson&&lessonTargetId(x.dueLesson)===card.dataset.deadlineTarget).length;
                const dueBadge=card.querySelector('.aw-due-badge');dueBadge.hidden=!dueCount;dueBadge.textContent=`К этой паре: ${dueCount} ДЗ`;
                badge.hidden=!counts.open; badge.textContent=counts.overdue?`ДЗ: ${counts.open} · просрочено ${counts.overdue}`:`ДЗ: ${counts.open}`;badge.dataset.overdue=String(counts.overdue>0);
            }
        }
        const workspace=createWorkspace({store:personal,ready:personalReady,getSubject:subjectInfo,getUpcoming:subject=>upcomingLessons({subject,group:g,limit:Infinity,maxDays:4,blocks:(gr,d)=>blocks(gr,d,'all',''),calendar:activeSemester.calendar,isCancelled:(gr,date,item)=>lessonNotes[lessonDateKey(gr,date,item)]?.status==='cancelled'}),onChange:paintHomeworkBadges,sound:name=>sfx(name)});
        const dashboard=createAcademicDashboard({store:personal,ready:personalReady,subjects:S,navigate:route=>navigation.go(route),openSubject:(code,source,id)=>workspace.open(code,source,id),sound:name=>sfx(name)});
        const widgets=createSmartWidgets({host:document.getElementById('smart-widgets'),settingsHost:document.getElementById('widget-settings-host'),storage,store:personal,ready:personalReady,subjects:S,getGroupSubjects:()=>Object.keys(S).filter(code=>subjectInfo(code).slots>0),openComposer:(code,source,tab,photo)=>workspace.open(code,source,null,{tab,compose:true,photo}),sound:name=>sfx(name)});
        const scheduleShare=createScheduleShare({getSnapshot:period=>scheduleSnapshot({group:g,dates:period==='week'?Array.from({length:6},(_,i)=>dateOfDay(i+1)):[dateOfDay(day)],blocks:(gr,d)=>blocks(gr,d,'all',''),subjects:S,teachers:T,calendar:activeSemester.calendar,isCancelled:(gr,date,it)=>lessonNotes[lessonDateKey(gr,date,it)]?.status==='cancelled',updated:activeSemester.updated,theme:themeMode})});
        const personalPanelOpen=()=>workspace.isOpen||dashboard.isOpen||widgets.isOpen||scheduleShare.isOpen;
        document.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-workspace-subject]');if(trigger)workspace.open(trigger.dataset.workspaceSubject,trigger);});
        document.addEventListener('keydown',event=>{const trigger=event.target.closest?.('#list [data-workspace-subject]');if(trigger&&['Enter',' '].includes(event.key)){event.preventDefault();workspace.open(trigger.dataset.workspaceSubject,trigger);}});

        function formatWait(mins) {
            if (mins < 60) {
                return `через ${mins} мин`;
            }
            const h = Math.floor(mins / 60);
            const m = mins % 60;
            return m ? `через ${h} ч ${m} мин` : `через ${h} ч`;
        }

        function getCardState(item, currentDay) {
            return blockCardState(item,dateOfDay(currentDay));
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

        function updateSummaryOnly(list) {
            const summaryEl = document.getElementById("summary");
            const footerDoneEl = document.getElementById("footer-done");
            if (!summaryEl) return;

            let liveBlock = null;
            let nextBlock = null;
            let attendedCount = 0;

            for (const item of list) {
                const key = makeLessonKey(g, day, item);
                if (lessonNotes[key]?.status !== "cancelled" && getCardState(item, day).state === "past") {
                    attendedCount++;
                }
                const isCancelled = lessonNotes[key]?.status === "cancelled";
                if (isCancelled) continue;
                const st = getCardState(item, day);
                if (st.state === "live" && !liveBlock) {
                    liveBlock = { item, info: st };
                } else if (st.state === "upcoming" && !nextBlock) {
                    nextBlock = { item, info: st };
                }
            }

            const donePart = attendedCount ? ` · пройдено ${attendedCount}/${list.length}` : "";
            summaryEl.className = "day-summary";
            if (liveBlock) {
                summaryEl.classList.add("is-live");
                summaryEl.textContent = `Сейчас · осталось ${liveBlock.info.leftMins} мин${donePart}`;
            } else if (nextBlock) {
                summaryEl.classList.add("is-next");
                summaryEl.textContent = `Далее в ${nextBlock.info.nextHour}:00 · ${formatWait(nextBlock.info.waitMins)}${donePart}`;
            } else if (list.length && day === getTodayIndex() && list.every((it) => getCardState(it, day).state === "past")) {
                const tmr = day < 6 ? blocks(g, day + 1, "all", "") : [];
                summaryEl.textContent = tmr.length
                    ? `Пары закончились · завтра с ${tmr[0].b}:00${donePart}`
                    : `Пары закончились${donePart}`;
            } else {
                summaryEl.textContent = list.length ? `Блоков: ${list.length}${donePart}` : "";
            }

            if (footerDoneEl) {
                footerDoneEl.textContent = `Пройдено за день: ${attendedCount} из ${list.length}`;
            }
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
                        day = i;
                        openLessonKey = null;
                        render();
                    });
                    daysEl.appendChild(btn);
                }
            }

            daysEl.querySelectorAll("button").forEach((btn) => {
                const idx = +btn.dataset.d;
                btn.innerHTML = `${DS[idx]}<small>${dateOfDay(idx).getDate()}</small>`;
                btn.setAttribute("aria-pressed", String(idx === day));
                btn.classList.toggle("today", idx === activeToday);
                const date = dateOfDay(idx);
                btn.setAttribute("aria-label", `${DN[idx]}, ${date.getDate()} ${MONTHS[date.getMonth()]}${idx === activeToday ? ", сегодня" : ""}`);
                if (idx === activeToday) btn.setAttribute("aria-current", "date");
                else btn.removeAttribute("aria-current");
            });
        }

        const dayControls = document.getElementById('day-controls');
        const filterToggle = document.getElementById('schedule-filter');
        filterToggle.append(icon('search'), icon('filters'));
        function showFilters(open) {
            dayControls.hidden = !open;
            filterToggle.setAttribute('aria-expanded',String(open));
        }
        filterToggle.addEventListener('click',()=>showFilters(dayControls.hidden));
        document.querySelectorAll('.utility-details > summary[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));

        function render() {
            const activeToday = getTodayIndex();

            document.querySelectorAll("#seg button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(+btn.dataset.g === g));
            });

            document.querySelectorAll("#filters button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(btn.dataset.k === kindFilter));
            });

            updateDayButtons(activeToday);
            document.getElementById('smart-panel').classList.toggle('is-compact',day !== (activeToday || 1));
            filterToggle.classList.toggle('filtered',kindFilter !== 'all' || !!query.trim());

            const dtEl = document.getElementById("dt");
            if (dtEl) {
                const dd = dateOfDay(day);
                const dayTag = day === activeToday
                    ? '<span class="dt-tag">сегодня</span>'
                    : (day === activeToday + 1 ? '<span class="dt-tag is-tomorrow">завтра</span>' : "");
                dtEl.innerHTML = `${DN[day]}<span class="dt-date">${dd.getDate()} ${MONTHS[dd.getMonth()]}</span>${dayTag}`;
            }

            const list = blocks(g, day, kindFilter, query);
            updateSummaryOnly(list);

            const container = document.getElementById("list");
            if (!list.length) {
                const hasFilters = kindFilter !== "all" || query.trim() !== "";
                container.innerHTML = hasFilters
                    ? '<div class="empty"><span>По фильтру или поиску пар нет</span><button type="button" class="reset-btn" id="reset-filters-btn">Сбросить фильтр и поиск</button></div>'
                    : '<div class="empty"><span>Пар в этот день нет</span></div>';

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
            list.forEach((item, idx) => {
                if (idx > 0 && kindFilter === "all" && !query.trim()) {
                    const gapMinutes = (item.b - list[idx - 1].e) * 60 - 50;
                    if (gapMinutes >= 20) {
                        const hours=Math.floor(gapMinutes/60),mins=gapMinutes%60;
                        html += `<div class="gap">окно, ${hours?hours+' ч ':''}${mins?mins+' мин':''}</div>`;
                    }
                }

                const key = makeLessonKey(g, day, item);
                const isDone = lessonNotes[key]?.status !== "cancelled" && getCardState(item, day).state === "past";
                const noteData = lessonNotes[key] || { status: "ok", hw: "" };
                const isCancelled = noteData.status === "cancelled";
                const hasNoteData = isCancelled || Boolean(noteData.hw && noteData.hw.trim());

                const { state, leftMins, waitMins } = getCardState(item, day);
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
                        badgeHtml += `<span class="tag-live">${item.e>item.b?"Блок":"Идёт"} · ещё ${leftMins} мин</span>`;
                        const totalMins = (item.e - item.b) * 60 + 50;
                        const pct = Math.min(100, Math.max(0, Math.round((totalMins - leftMins) / totalMins * 100)));
                        progressHtml = `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`;
                    } else if (state === "past") {
                        extraClass += " is-past";
                    } else if (state === "upcoming" && !nextMarked) {
                        nextMarked = true;
                        badgeHtml += `<span class="tag-next">Дальше · ${formatWait(waitMins)}</span>`;
                    }
                }

                html += `
                    <div class="card ${item.k}${extraClass}" data-card-key="${escapeHtml(key)}" data-workspace-subject="${item.s}" data-deadline-target="${escapeHtml(lessonTargetId(lessonTarget(dateOfDay(day),g,item)))}" role="button" tabindex="0" aria-label="${escapeHtml(S[item.s])} · ${item.b}:00–${item.e}:50 · открыть дисциплину">
                        <div class="t"><span class="lesson-start">${item.b}:00</span><small>до ${item.e}:50</small></div>
                        <div>
                            <div class="n">${S[item.s]}</div>
                            <div class="meta">
                                <span class="b">${K[item.k]}</span>
                                ${badgeHtml}
                                <span class="r${getRoomClass(item.r)}">ауд. ${escapeHtml(blockRoomLabel(item))}</span>
                                <span class="tc">${T[item.t]}</span>
                                ${isDone ? '<span class="auto-done">✓ Прошёл</span>' : ""}
                            </div>
                            ${progressHtml}
                            <div class="aw-card-hint"><span class="aw-due-badge" hidden></span><span class="aw-badge" hidden></span><span class="aw-open-label">Дисциплина</span><span class="aw-arrow" aria-hidden="true">›</span></div>
                        </div>
                    </div>
                `;
            });

            let attendedCount = 0;
            for (const item of list) {
                if (lessonNotes[makeLessonKey(g, day, item)]?.status !== "cancelled" && getCardState(item, day).state === "past") attendedCount++;
            }

            html += `
                <button type="button" class="share-btn" id="share-btn">Поделиться расписанием</button>
                <div class="foot-hint">Стрелки ← / → переключают день · 1–6 выбор дня · T сегодня · / поиск</div>
                <div class="foot-hint touch-only">Свайп ← / → меняет день · тап по дате возвращает на сегодня</div>
                <footer class="app-footer">
                    <span id="footer-done">Пройдено за день: ${attendedCount} из ${list.length}</span>
                    <span>Обновлено: ${activeSemester.updated}</span>
                </footer>
            `;
            container.innerHTML = html;
            paintHomeworkBadges();
            playCards();


        }

        document.querySelectorAll("#seg button").forEach((btn) => {
            btn.addEventListener("click", () => {
                const changed = g !== +btn.dataset.g;
                g = +btn.dataset.g;
                if (changed) { resetContext(); feedback('group', btn); }
                openLessonKey = null;
                try {
                    storage.setItem("pi-group", String(g));
                } catch (_) {}
                render();
            });
        });

        document.querySelectorAll("#filters button").forEach((btn) => {
            btn.addEventListener("click", () => {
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
            try { storage.setItem("pi-theme", nextTheme); } catch (_) {}

        });

        document.addEventListener("keydown", (event) => {
            if (navigation.route !== "schedule" || personalPanelOpen() || event.defaultPrevented || event.target.closest?.("#app-shell .app-nav, button, summary")) return;
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
                return;
            }
            if (event.key === "ArrowLeft") {
                day = day > 1 ? day - 1 : 6;
                openLessonKey = null;
                render();
            } else if (event.key === "ArrowRight") {
                day = day < 6 ? day + 1 : 1;
                openLessonKey = null;
                render();
            }
        });



        const audio = createAudioEngine(storage);
        const feedback = createFeedback({visual: contextualFeedback, light: lightTarget, audio: audio.contextualAudio, haptic: audio.buzz, hidden: () => document.hidden});
        const { SND_KEY, SND_MODES, sfx, buzz, stopAudio,
            updateAudioGain, unlockAudio } = audio;

        const soundBtn = document.getElementById("sound-btn");

        const SND_NAMES = { on: "Звук включён", soft: "Звук тише", off: "Звук выключен" };

        function paintSound() {
            soundBtn.replaceChildren(icon(audio.soundMode));
            soundBtn.setAttribute("aria-label", SND_NAMES[audio.soundMode]);
            soundBtn.title = SND_NAMES[audio.soundMode];
            document.getElementById("studio-mode").value = audio.soundMode;
            soundBtn.setAttribute("aria-pressed", String(audio.soundMode !== "off"));
        }
        paintSound();

        soundBtn.addEventListener("click", () => {
            audio.soundMode = SND_MODES[(SND_MODES.indexOf(audio.soundMode) + 1) % SND_MODES.length];
            try {
                storage.setItem(SND_KEY, audio.soundMode);
            } catch (_) {}
            paintSound();
            stopAudio(); updateAudioGain();
            if (audio.soundMode === "on") sfx("on");
            else if (audio.soundMode === "soft") sfx("soft");
        });

        /* Разблокировка звука при первом касании (правило браузеров) */
        // Capture before route handlers; click follows touch activation on mobile browsers.
        const unlockFromGesture = event => {
            if (event.isTrusted) unlockAudio();
        };
        document.addEventListener("click", unlockFromGesture, { capture: true, passive: true });
        document.addEventListener("keydown", unlockFromGesture, { capture: true, passive: true });

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) { stopAudio(); try { navigator.vibrate?.(0); } catch (_) {} }
            updateAudioGain();
        });
        const volumeInput = document.getElementById("premium-volume");
        const volumeLabel = document.getElementById("premium-volume-label");
        const hapticInput = document.getElementById("premium-haptics");
        volumeInput.value = audio.audioVolume; volumeLabel.textContent = audio.audioVolume + "%";
        hapticInput.checked = audio.hapticsEnabled;
        volumeInput.addEventListener("input", () => {
            audio.audioVolume = Number(volumeInput.value); volumeLabel.textContent = audio.audioVolume + "%";
            if (!audio.audioVolume) stopAudio(); updateAudioGain();
            try { storage.setItem("pi-audio-volume", String(audio.audioVolume)); } catch (_) {}
        });
        volumeInput.addEventListener("change", () => sfx("soft"));
        hapticInput.addEventListener("change", () => {
            audio.hapticsEnabled = hapticInput.checked;
            try { storage.setItem("pi-haptics", audio.hapticsEnabled ? "1" : "0"); } catch (_) {}
            if (audio.hapticsEnabled) buzz(10); else { try { navigator.vibrate?.(0); } catch (_) {} }
        });
        if (typeof navigator.vibrate !== "function") { hapticInput.disabled = true; document.getElementById("premium-haptic-note").textContent = "Вибрация недоступна в этом браузере"; }
        const studio = document.getElementById("sound-studio");
        initSoundStudio(audio, studio, () => { storage.setItem(SND_KEY, audio.soundMode); paintSound(); });
        const searchEl = document.getElementById("search-input");
        const contextSound = document.getElementById("studio-context");
        contextSound.checked = audio.contextualEnabled;
        contextSound.addEventListener("change", () => {audio.contextualEnabled=contextSound.checked;storage.setItem("pi-context-audio",contextSound.checked?"1":"0");});
        document.addEventListener("1a:screenchange", event => {if(event.detail.previous)sfx("route");});
        document.addEventListener("change", event => {
            if (event.target.id === "accent-select") sfx("accent");
        });
        // Accent Studio dispatches a non-bubbling change; use its actual buttons.
        document.addEventListener("click", event => {
            if (event.target.closest(".accent-choice, .accent-reset")) sfx("accent");
        });
        document.addEventListener("toggle", event => {
            if (event.target.matches("details.utility-details") && event.target !== studio) sfx(event.target.open ? "open" : "close");
        }, true);
        /* Рябь от касания */
        document.addEventListener("pointerdown", (event) => {
            if (motionOff()) return;
            const el = event.target.closest ? event.target.closest("button") : null;
            if (el && !el.disabled && event.isPrimary && event.button === 0 && !el.closest(".app-nav, #days, #seg, #filters")) ripple(event.clientX, event.clientY);
        }, { passive: true });

        /* Звуки и эффекты на клики (делегирование: карточки перерисовываются) */
        document.addEventListener("click", (event) => {
            const el = event.target.closest ? event.target.closest("button") : null;
            if (!el || el.id === "sound-btn") return;
            const rc = el.getBoundingClientRect();
            const cx = rc.left + rc.width / 2;
            const cy = rc.top + rc.height / 2;

            if (el.id === "theme-btn") {
                queueMicrotask(() => sfx("theme"));
            } else if (el.closest("#days")) {
                const nd = +el.dataset.d;
                sfx("day", nd);
                if (nd !== day) slideCards("day", nd < day ? "prev" : "next");
            } else if (el.closest("#seg")) {
                sfx("group");
                if (+el.dataset.g !== g) slideCards("group");
            } else if (el.closest("#filters")) {
                sfx("filter");
                if (el.dataset.k !== kindFilter) slideCards("filter");
            }
        }, true);

        /* Стрелки ← / →: слушаем раньше основного обработчика, чтобы знать прежний день */
        document.addEventListener("keydown", (event) => {
            if (navigation.route !== "schedule" || personalPanelOpen() || event.defaultPrevented || event.target.closest?.("#app-shell .app-nav, button, summary")) return;
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            if (event.key === "ArrowLeft") {
                sfx("day", day > 1 ? day - 1 : 6);
                slideCards("day", "prev");
            } else if (event.key === "ArrowRight") {
                sfx("day", day < 6 ? day + 1 : 1);
                slideCards("day", "next");
            }
        }, true);

        /* Свайп влево / вправо по экрану меняет день (лента следует за пальцем) */
        (function initSwipe() {
            const listEl = document.getElementById("list");
            let sx = 0;
            let sy = 0;
            let dx = 0;
            let tracking = false;
            let locked = false;
            let swipeTimer = 0;
            const resetSwipe = () => {clearTimeout(swipeTimer);tracking=false;locked=false;dx=0;listEl.style.transition="";listEl.style.transform="";listEl.style.opacity="";};
            document.addEventListener("1a:screenchange", resetSwipe);
            document.addEventListener("visibilitychange", () => {if(document.hidden)resetSwipe();});

            document.addEventListener("touchstart", (e) => {
                if (navigation.route !== "schedule" || personalPanelOpen() || e.touches.length !== 1) return;
                if (e.target.closest && e.target.closest("textarea, input, select, button, summary, #student-tools, #subject-stats")) return;
                cancelCardMotion();clearTimeout(swipeTimer);listEl.style.transition="none";listEl.style.transform="";listEl.style.opacity="";
                sx = e.touches[0].clientX;
                sy = e.touches[0].clientY;
                tracking = true;
                locked = false;
                dx = 0;
            }, { passive: true });

            document.addEventListener("touchmove", (e) => {
                if (!tracking || e.touches.length !== 1) return;
                if(navigation.route!=="schedule"||personalPanelOpen()){endSwipe(false);return;}
                const mx = e.touches[0].clientX - sx;
                const my = e.touches[0].clientY - sy;
                if (!locked) {
                    if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) {
                        tracking = false;
                        return;
                    }
                    if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.2) locked = true;
                    else return;
                }
                dx = mx;
                if (!motionOff()) {
                    listEl.style.transform = `translateX(${Math.max(-32,Math.min(32,dx * 0.18))}px)`;
                }
            }, { passive: true });

            function endSwipe(allowNavigation=true) {
                if (!tracking) return;
                tracking = false;
                const moved = dx;
                const wasLocked = locked;
                locked = false;
                dx = 0;
                clearTimeout(swipeTimer);
                const navigate=allowNavigation && navigation.route==="schedule" && !personalPanelOpen() && wasLocked && Math.abs(moved)>70;
                // A committed swipe hands off directly to the new list animation.
                // A cancelled swipe only returns the existing list to its origin.
                listEl.style.transition=navigate||motionOff()?"none":"transform .18s cubic-bezier(.22,.61,.36,1)";
                listEl.style.transform="";
                listEl.style.opacity="";
                swipeTimer=setTimeout(()=>{listEl.style.transition="";},200);
                if(navigate){
                    const nd=moved<0?(day<6?day+1:1):(day>1?day-1:6);
                    document.querySelector('#days button[data-d="'+nd+'"]')?.click();
                }
            }

            document.addEventListener("touchend", () => endSwipe(), { passive: true });
            document.addEventListener("touchcancel", resetSwipe, { passive: true });
        })();

        /* ===== Мелочи: тост, «поделиться днём», обновление при возврате в приложение ===== */
        function toast(msg) {
            const t = document.createElement("div");
            t.className = "toast";
            t.setAttribute("role", "status");
            t.textContent = msg;
            document.body.appendChild(t);
            const anim = t.animate && !motionOff();
            if (anim) {
                t.animate(
                    [{ opacity: 0, transform: "translate(-50%, 14px)" }, { opacity: 1, transform: "translate(-50%, 0)" }],
                    { duration: 240, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" }
                );
            }
            setTimeout(() => {
                if (anim) {
                    t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" }).onfinish = () => t.remove();
                } else {
                    t.remove();
                }
            }, 1900);
        }

        document.addEventListener("click", (event) => {
            const b = event.target.closest?.("#share-btn");
            if (b) scheduleShare.open(b);
        });

        let stampDay = new Date().toDateString();
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState !== "visible" || personalPanelOpen()) return;
            const ds = new Date().toDateString();
            if (ds !== stampDay) {
                stampDay = ds;
                const t = getTodayIndex();
                day = t === 0 ? 1 : t;
                openLessonKey = null;
            }
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag !== "TEXTAREA" && tag !== "SELECT" && openLessonKey === null) render();
        });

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
            const t = getTodayIndex();
            if ((t || 1) === day) {
                focusCurrent();
                return;
            }
            const btn = document.querySelector('#days button[data-d="' + (t || 1) + '"]');
            if (btn) btn.click();
            setTimeout(focusCurrent, 350);
        }

        const dtHead = document.getElementById("dt");
        if (dtHead) {
            dtHead.setAttribute("role", "button");
            dtHead.tabIndex = 0;
            dtHead.addEventListener("keydown", e => {if(e.key === "Enter" || e.key === " "){e.preventDefault();goToday();}});
            dtHead.setAttribute("title", "Вернуться на сегодня");
            dtHead.addEventListener("click", goToday);
        }

        document.addEventListener("keydown", (event) => {
            if (navigation.route !== "schedule" || personalPanelOpen() || event.defaultPrevented || event.target.closest?.("#app-shell .app-nav, button, summary")) return;
            if (event.ctrlKey || event.metaKey || event.altKey) return;
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            const k = event.key;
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



        render();

/* Premium foundation: independent enhancement layer */
(() => {
 const $ = id => document.getElementById(id);
 $('storage-status').textContent=storage.persistent?'Хранилище доступно. Экспортируйте данные перед заменой файла.':'Хранилище недоступно: данные сохраняются только в текущем сеансе.';
 const personalStatus = $('personal-storage-status');
 const paintPersonalStatus = () => {
  const messages = {loading:'Персональные данные: загрузка…', empty:'Персональное хранилище готово.', saved:'Персональные данные: сохранены в двух локальных хранилищах.', indexeddb:'Персональные данные: IndexedDB.', localstorage:'Персональные данные: резервное хранилище localStorage.', memory:'Персональные данные: только текущий сеанс. Сделайте экспорт.', recovery:'Персональные данные: требуется восстановление. Исходные записи не перезаписаны.'};
  personalStatus.textContent = messages[personal.status];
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
 $('premium-theme').value=themeMode;
 $('premium-theme').addEventListener('change',e=>{applyTheme(e.target.value);write('pi-theme',themeMode);sfx('theme')});
 $('theme-btn').addEventListener('click',()=>{$('premium-theme').value=themeMode});

 const smartEls=Object.fromEntries(['label','time','name','sub','room','following-room','progress','detail','kind','state','day-count','day-progress','following','following-name','following-time','open','remaining','track'].map(k=>[k,$('smart-'+k)]));
 const put=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 const clock=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
 const timeline=createTimelineCache({blocks:(gr,d)=>blocks(gr,d,'all',''),calendar:activeSemester.calendar,isCancelled:(gr,date,it)=>lessonNotes[lessonDateKey(gr,date,it)]?.status==='cancelled'});
 const smartContext=now=>chronosContext({now,group:g,calendar:activeSemester.calendar,getTimeline:timeline.get});
 const slotLabel=slot=>slot.start.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'})+' · '+clock(slot.start)+'–'+clock(slot.end);
 const states={live:'Сейчас',break:'Перемена',before:'Скоро начало',finished:'День завершён',weekend:'Выходной',rest:'Свободный день',empty:'Нет занятий'};
 const labels={live:'до конца часа',break:'до начала',before:'до начала',finished:'до следующего дня',weekend:'до начала',rest:'до начала',empty:'Нет ближайших занятий'};
 function setProgress(track,fill,value){const v=String(Math.round(value));if(track.getAttribute('aria-valuenow')!==v)track.setAttribute('aria-valuenow',v);const width=value.toFixed(2)+'%';if(fill.style.width!==width)fill.style.width=width;}
 function smart(){if(document.hidden)return;const now=new Date(),ctx=smartContext(now),{focus,current,next,mode,done,total}=ctx;
  const event=observeContext({group:g,date:now.toDateString(),time:now.getTime(),mode,done,total,lesson:current?.id??null});
  if(event)feedback(event,$('smart-panel'));
  if(navigation.route==='tasks'){widgets.refresh(ctx,now);return;}
  if(navigation.route!=='schedule')return;
  const panel=$('smart-panel');if(panel.dataset.state!==mode)panel.dataset.state=mode;
  put(smartEls.state,states[mode]);put(smartEls.label,focus?labels[mode]:'Нет ближайших занятий');put(smartEls.time,formatCountdown(ctx.seconds));
  smartEls.track.hidden=!current;
  setProgress(smartEls.track,smartEls.progress,ctx.slotProgress);
  if(focus){
   const item=focus.item;panel.dataset.kind=item.k;
   put(smartEls.kind,K[item.k]);put(smartEls.name,S[item.s]);
   const slot=slotLabel(focus);
   put(smartEls.sub,slot);
   put(smartEls.room,'ауд. '+focus.room);
   const label=S[item.s]+' · '+slot+' · ауд. '+focus.room+' · открыть дисциплину';
   if(smartEls.open.getAttribute('aria-label')!==label)smartEls.open.setAttribute('aria-label',label);
   smartEls.open.hidden=false;smartEls.open.dataset.workspaceSubject=item.s;
  }else{delete panel.dataset.kind;put(smartEls.name,'');put(smartEls.sub,'');put(smartEls.kind,'');smartEls.open.hidden=true;delete smartEls.open.dataset.workspaceSubject;}
  const showFollowing=!!current&&!!next;smartEls.following.hidden=!showFollowing;
  if(showFollowing){
   const continuation = current.item===next.item;
   const when = next.date===ctx.date ? clock(next.start) : slotLabel(next);
   put(smartEls['following-time'],'Далее · '+when);
   const kind = {'л':'лекции','с':'семинара','я':'занятия'}[next.item.k];
   put(smartEls['following-name'],continuation?'Продолжение '+kind:S[next.item.s]+' · '+K[next.item.k]);
   put(smartEls['following-room'],continuation && current.room!==next.room ? current.room+' → '+next.room : 'ауд. '+next.room);
  }
  smartEls['day-count'].closest('.smart-day').hidden=!total;
  put(smartEls['day-count'],`${done}/${total}`);put(smartEls.detail,total?'Учебные слоты сегодня':'Сегодня нет активных занятий');
  const minutes=ctx.remainingMinutes;put(smartEls.remaining,minutes?`Осталось ${Math.floor(minutes/60)?Math.floor(minutes/60)+' ч ':''}${minutes%60} мин занятий`:'Нет оставшихся занятий');
  setProgress($('smart-day-track'),smartEls['day-progress'],ctx.dayProgress);
 }
 document.querySelectorAll('#seg button').forEach(b=>b.addEventListener('click',()=>{smart()}));
 const bc={preview:$('bc-preview'),file:$('bc-file'),counts:$('bc-counts'),warning:$('bc-warning'),settings:$('bc-settings'),error:$('bc-error'),result:$('bc-result'),restore:$('bc-restore'),cancel:$('bc-cancel'),input:$('premium-file'),choose:$('premium-import'),export:$('premium-export')};
 let pendingBackup=null,backupBusy=false;
 function paintBackup(){
  if(personal.status==='loading'||navigation.route!=='settings'||document.hidden)return;
  const summary=summarizePersonal(personal.snapshot());
  for(const k of ['homework','notes','materials','photos','documents'])$('bc-'+k).textContent=String(summary[k]);
  $('bc-bytes').textContent=formatBackupBytes(summary.bytes);
  const stamp=read('pi-backup-request');
  $('bc-last').textContent=stamp&&Number.isFinite(Date.parse(stamp))?'Последний запрос экспорта: '+new Date(stamp).toLocaleString('ru-RU'):'Экспорт ещё не запрашивался на этом устройстве.';
 }
 function setBackupBusy(value){backupBusy=value;for(const button of [bc.export,bc.choose,bc.restore,bc.cancel,bc.settings])button.disabled=value;}
 function clearBackup(){pendingBackup=null;bc.preview.hidden=true;bc.settings.checked=false;bc.input.value='';}
 function backupError(error){bc.error.textContent=error?.message||'Не удалось обработать резервную копию';}
 personal.subscribe(paintBackup);personalReady.then(paintBackup);
 bc.export.addEventListener('click',async ()=>{
  if(backupBusy)return;setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{await personalReady;await personal.refresh();
   if(personal.status==='recovery'&&!confirm('Хранилище требует восстановления. Экспорт содержит только доступные записи. Продолжить?'))return;
   const date=new Date(),data={version:6,semester:activeSemester.id,createdAt:date.toISOString(),settings:{fxQuality:quality(),accents:exportAccents(),group:String(g),theme:themeMode,sound:audio.soundMode,contextSound:audio.contextualEnabled,volume:audio.audioVolume,haptics:audio.hapticsEnabled,lite:$('premium-lite').checked,compact:$('premium-compact').checked},notes:lessonNotes,attendance:attendedLessons,personal:personal.snapshot()};
   const blob=new Blob([JSON.stringify(data)],{type:'application/json'});if(blob.size>MAX_BACKUP_BYTES)throw Error('Копия превышает допустимый размер импорта');
   const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=backupFilename(date);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   write('pi-backup-request',date.toISOString());paintBackup();bc.result.textContent='Запрошено скачивание ('+formatBackupBytes(blob.size)+'). Проверьте файл в загрузках и храните его отдельно.';
  }catch(error){backupError(error);}finally{setBackupBusy(false);}
 });
 bc.choose.addEventListener('click',()=>{if(!backupBusy){bc.input.value='';bc.input.click();}});
 bc.cancel.addEventListener('click',()=>{clearBackup();bc.error.textContent='';bc.choose.focus();});
 bc.input.addEventListener('change',async ()=>{
  const f=bc.input.files[0];if(!f||backupBusy)return;clearBackup();setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{if(f.size>MAX_BACKUP_BYTES)throw Error('Файл резервной копии слишком большой');await personalReady;await personal.refresh();
   if(personal.status==='recovery')throw Error('Хранилище требует восстановления. Исходные данные не перезаписаны; сначала экспортируйте доступные записи.');
   const v=parseBackup(await f.text(),{semester:activeSemester.id,validatePersonal:personal.validateBackup});
   const merged=personal.previewRestore(v.personal,v.notes),total=summarizePersonal(merged),incoming=v.summary;
   bc.file.textContent=f.name+' · '+formatBackupBytes(f.size)+' · v'+v.version+(v.createdAt?' · '+new Date(v.createdAt).toLocaleString('ru-RU'):'');
   bc.counts.textContent=`В копии: ДЗ ${incoming.homework}, заметок ${incoming.notes}, материалов ${incoming.materials}, фото ${incoming.photos}, документов ${incoming.documents}. После объединения: ДЗ ${total.homework}, заметок ${total.notes}, материалов ${total.materials}.`;
   bc.warning.textContent=(v.version<3?'Старая копия: задания из расписания будут перенесены в персональные записи. ':'')+(v.ignored?`Пропущено некорректных старых записей: ${v.ignored}. `:'')+(v.settings?'Настройки можно восстановить отдельно.':'В этой копии нет настроек.');
   bc.settings.closest('label').hidden=!v.settings;pendingBackup=v;bc.preview.hidden=false;
  }catch(error){backupError(error);}finally{setBackupBusy(false);bc.input.value='';if(pendingBackup)bc.restore.focus({preventScroll:true});}
 });
 bc.restore.addEventListener('click',async ()=>{
  if(!pendingBackup||backupBusy)return;const v=pendingBackup,restoreSettings=bc.settings.checked;setBackupBusy(true);bc.error.textContent='';bc.result.textContent='';
  try{await personalReady;personal.previewRestore(v.personal,v.notes);await personal.restoreBackup(v.personal,v.notes);
   lessonNotes={...lessonNotes,...v.notes};attendedLessons={...attendedLessons,...v.attendance};saveNotes();saveAttended();timeline.invalidate();
   if(restoreSettings&&v.settings){const p=v.settings;setQuality(p.fxQuality);restoreAccents(p.accents);if(['1','2'].includes(p.group)){g=Number(p.group);write('pi-group',p.group);}if(typeof p.theme==='string'){applyTheme(p.theme);write('pi-theme',themeMode);}if(SND_MODES.includes(p.sound)){audio.soundMode=p.sound;write(SND_KEY,audio.soundMode);paintSound();}if(typeof p.contextSound==='boolean'){audio.contextualEnabled=p.contextSound;contextSound.checked=p.contextSound;write('pi-context-audio',p.contextSound?'1':'0');}if(typeof p.volume==='number'&&Number.isFinite(p.volume)&&p.volume>=0&&p.volume<=100){audio.audioVolume=p.volume;volumeInput.value=audio.audioVolume;volumeLabel.textContent=audio.audioVolume+'%';write('pi-audio-volume',String(audio.audioVolume));}if(typeof p.haptics==='boolean'){audio.hapticsEnabled=p.haptics;hapticInput.checked=p.haptics;write('pi-haptics',p.haptics?'1':'0');}for(const k of ['lite','compact'])if(typeof p[k]==='boolean'){$('premium-'+k).checked=p[k];document.documentElement.toggleAttribute('data-'+k,p[k]);write('pi-'+k,p[k]?'1':'0');}$('premium-theme').value=themeMode;stopAudio();updateAudioGain();}
   render();resetContext();smart();feedback('restore',bc.choose);document.dispatchEvent(new Event('student-settings-restored'));clearBackup();paintBackup();
   bc.result.textContent=storage.persistent&&!['memory','recovery'].includes(personal.status)?'Данные объединены.':'Данные объединены, но часть изменений может быть доступна только в текущем сеансе. Сделайте экспорт.';
   bc.choose.focus({preventScroll:true});
  }catch(error){backupError(error);}finally{setBackupBusy(false);}
 });
 let cardStateSignature = "", statsMinute = "", timerId = 0, suspended=false;
 function refreshSchedule(now){
  if(navigation.route!=='schedule')return;
  const sig=[weekId(),g,day,Math.floor(now.getTime()/60000)].join("|");
  if(!personalPanelOpen() && sig!==cardStateSignature && openLessonKey===null && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){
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
  smart();refreshVisible(new Date());
  timerId=setTimeout(tick,Math.max(50,1000-Date.now()%1000));
 }
 document.addEventListener('1a:screenchange',event=>{
  if(event.detail.route==='subjects')paintSubjectStats();
  if(event.detail.route==='settings')paintBackup();
  if(event.detail.route==='schedule')paintHomeworkBadges();
  if(!document.hidden&&!suspended)tick();
 });
 document.addEventListener('student-settings-restored',()=>{if(navigation.route==='subjects')paintSubjectStats();});
 tick();document.addEventListener('visibilitychange',()=>{stopTick();if(!document.hidden&&!suspended){paintBackup();tick();}});
 window.addEventListener('pagehide',()=>{suspended=true;stopTick();});
 window.addEventListener('pageshow',()=>{suspended=false;paintBackup();tick();});

})();


// Student Tools — schedule-derived metrics and general educational reference.
(() => {
 const el=id=>document.getElementById(id);
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const academicLabels = ["Что изучает", "Цель дисциплины", "Основные понятия", "Применение в IT и на практике"];
 const uniq=a=>[...new Set(a)];
 const groupBy=(rows,key)=>{const m=new Map();for(const r of rows){const k=r[key];if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return [...m.entries()];};
 function paint(){
 const rows=E.filter(r=>r.g===0||r.g===g), total=rows.length;
 el('st-group').textContent=`ПИоч-${g}-25 · типовая учебная неделя`;
 const metrics=el('st-metrics');metrics.replaceChildren();
 for(const [v,l] of [[total,'слотов'],[`${Math.floor(total*50/60)} ч ${total*50%60} м`,'учебного времени'],[uniq(rows.map(r=>r.s)).length,'дисциплин']]){const n=node('div','st-metric');n.append(node('strong','',String(v)),node('small','',l));metrics.append(n);}
 const days=el('st-days');days.replaceChildren();const counts=DN.slice(1).map((_,i)=>rows.filter(r=>r.d===i+1).length), max=Math.max(1,...counts);
 counts.forEach((count,i)=>{const n=node('div','st-row');n.append(node('strong','',DN[i+1]),node('div','st-meta',`${count} слотов · ${count*50} мин`));const bar=node('div','st-bar'),fill=node('span');fill.style.width=`${100*count/max}%`;bar.append(fill);n.append(bar);days.append(n);});
 directory(rows);
 }
 function directory(rows=E.filter(r=>r.g===0||r.g===g)){const mode=el('st-mode').value,q=el('st-search').value.trim().toLocaleLowerCase('ru'),out=el('st-directory');out.replaceChildren();const key=mode==='subjects'?'s':mode==='teachers'?'t':'r';
 const entries=groupBy(rows,key).map(([k,a])=>{const name=key==='s'?S[k]:key==='t'?T[k]:k;const subjects=uniq(a.map(r=>S[r.s])).join(' · '),teachers=uniq(a.map(r=>T[r.t])).join(' · '),rooms=uniq(a.map(r=>r.r)).join(', ');const when=uniq(a.map(r=>DS[r.d])).join(', ');return {code:key==='s'?k:null,name,load:key==='s'?{n:a.length,pct:rows.length?100*a.length/rows.length:0,l:a.filter(r=>r.k==='л').length,s:a.filter(r=>r.k==='с').length,y:a.filter(r=>r.k==='я').length}:null,knowledge:key==='s'?academic[k]:null,meta:key==='s'?`${teachers} · ауд. ${rooms}`:key==='t'?subjects:`${subjects} · ${teachers}`,detail:`${a.length} слотов в неделю · ${when}`};}).sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));
 for(const item of entries){if(q&&!`${item.name} ${item.meta} ${item.detail} ${(item.knowledge||[]).join(" ")}`.toLocaleLowerCase('ru').includes(q))continue;const n=node('div','st-row');
 if(item.code){
    const open=node('button','aw-directory-link',item.name);
    open.type='button';
    open.dataset.workspaceSubject=item.code;
    open.append(icon('next'));
    n.append(open);
 }else n.append(node('strong','',item.name));
 n.append(node('div','st-meta',item.meta),node('div','st-meta',item.detail));
 if(item.code){
    const links=node('div','st-links');
    for(const [tab,label] of [['notes','Заметки'],['materials','Материалы']]){
        const link=node('button','',label);
        link.type='button';
        link.prepend(icon(tab));
        link.addEventListener('click',()=>workspace.open(item.code,link,null,{tab}));
        links.append(link);
    }
    n.append(links);
 }
 if(item.knowledge){const panel=node('details','st-academic'), summary=node('summary','','О дисциплине'), body=node('div','st-academic-body');if(item.load){const a=item.load,section=node('section','st-load');section.append(node('h4','','Учебная нагрузка'),node('p','',`${a.n} сл. · ${Math.floor(a.n*50/60)} ч ${a.n*50%60} мин · ${a.pct.toFixed(1).replace('.',',')}% недельной нагрузки`),node('p','',`Лекции: ${a.l} · Семинары: ${a.s} · Занятия: ${a.y}`));const bar=node('div','st-bar'),fill=node('span');fill.style.width=a.pct+'%';bar.append(fill);section.append(bar,node('small','st-meta','Типовая неделя, без учёта отмен.'));body.append(section);}item.knowledge.forEach((value,i)=>{const section=node('section','');section.append(node('h4','',academicLabels[i]),node('p','',value));body.append(section);});body.append(node('small','st-meta','Общеобразовательная справка, не официальная программа курса.'));panel.append(summary,body);n.append(panel);}out.append(n);}if(!out.childElementCount)out.append(node('p','st-empty','Ничего не найдено'));
 }
 document.addEventListener('student-settings-restored',paint);el('st-mode').addEventListener('change',()=>directory());el('st-search').addEventListener('input',()=>directory());document.querySelectorAll('#seg button').forEach(b=>b.addEventListener('click',paint));
 paint();
})();
