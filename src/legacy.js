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
import { slideCards, titleFx, popPressed } from './engines/motion.js';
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
        document.querySelector('.top .sub').textContent = `${activeSemester.half} полугодие ${activeSemester.year} · 2 смена`;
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
        let initialRenderDone = false;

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
                        r: [item.r]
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
            for(const card of document.querySelectorAll('#list [data-workspace-subject]')){
                const badge=card.querySelector('.aw-badge');
                const records=personal.list(card.dataset.workspaceSubject,{includePhotos:false}).homework;
                const counts=homeworkSummary(records);
                const dueCount=records.filter(x=>!x.done&&x.dueLesson&&lessonTargetId(x.dueLesson)===card.dataset.deadlineTarget).length;
                const dueBadge=card.querySelector('.aw-due-badge');dueBadge.hidden=!dueCount;dueBadge.textContent=`К этой паре: ${dueCount} ДЗ`;
                badge.hidden=!counts.open; badge.textContent=counts.overdue?`ДЗ: ${counts.open} · просрочено ${counts.overdue}`:`ДЗ: ${counts.open}`;badge.dataset.overdue=String(counts.overdue>0);
            }
        }
        const workspace=createWorkspace({store:personal,ready:personalReady,getSubject:subjectInfo,getUpcoming:subject=>upcomingLessons({subject,group:g,limit:Infinity,maxDays:4,blocks:(gr,d)=>blocks(gr,d,'all',''),calendar:activeSemester.calendar,isCancelled:(gr,date,item)=>lessonNotes[lessonDateKey(gr,date,item)]?.status==='cancelled'}),onChange:paintHomeworkBadges,sound:name=>sfx(name)});
        const dashboard=createAcademicDashboard({store:personal,ready:personalReady,subjects:S,openSubject:(code,source,id)=>workspace.open(code,source,id),sound:name=>sfx(name)});
        const personalPanelOpen=()=>workspace.isOpen||dashboard.isOpen;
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
            if (currentDay !== getTodayIndex()) {
                const end = dateOfDay(currentDay); end.setHours(item.e,50,0,0); return { state: end <= new Date() ? "past" : "", leftMins: 0, waitMins: 0 };
            }
            const cur = new Date();
            const minsNow = cur.getHours() * 60 + cur.getMinutes();
            const startMins = item.b * 60;
            const endMins = item.e * 60 + 50;

            if (minsNow >= startMins && minsNow < endMins) {
                if (cur.getMinutes() >= 50) return {state:"upcoming",leftMins:0,waitMins:60-cur.getMinutes()};
                return { state: "live", leftMins: Math.max(0, endMins - minsNow), waitMins: 0 };
            }
            if (minsNow >= endMins) {
                return { state: "past", leftMins: 0, waitMins: 0 };
            }
            return { state: "upcoming", leftMins: 0, waitMins: Math.max(0, startMins - minsNow) };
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
                summaryEl.textContent = `Далее в ${nextBlock.item.b}:00 · ${formatWait(nextBlock.info.waitMins)}${donePart}`;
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

        function render() {
            const statsMode = kindFilter === "stats";
            document.getElementById("subject-stats").hidden = !statsMode;
            document.getElementById("list").hidden = statsMode;
            document.querySelector(".day-head").hidden = statsMode;
            document.getElementById("search-input").hidden = statsMode;
            document.getElementById("days").hidden = statsMode;
            if (statsMode) paintSubjectStats();
            const activeToday = getTodayIndex();
            const shouldAnimateCards = !initialRenderDone;

            document.querySelectorAll("#seg button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(+btn.dataset.g === g));
            });

            document.querySelectorAll("#filters button").forEach((btn) => {
                btn.setAttribute("aria-pressed", String(btn.dataset.k === kindFilter));
            });

            updateDayButtons(activeToday);

            const dtEl = document.getElementById("dt");
            if (dtEl) {
                const dd = dateOfDay(day);
                const dayTag = day === activeToday
                    ? '<span class="dt-tag">сегодня</span>'
                    : (day === activeToday + 1 ? '<span class="dt-tag is-tomorrow">завтра</span>' : "");
                dtEl.innerHTML = `${DN[day]}<span class="dt-date">${dd.getDate()} ${MONTHS[dd.getMonth()]}</span>${dayTag}`;
            }

            if (statsMode) { initialRenderDone = true; return; }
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
                initialRenderDone = true;
                return;
            }

            let nextMarked = false;
            let html = "";
            list.forEach((item, idx) => {
                if (idx > 0 && kindFilter === "all" && !query.trim()) {
                    const gapHours = item.b - list[idx - 1].e - 1;
                    if (gapHours > 0) {
                        html += `<div class="gap">окно, ${gapHours} ч</div>`;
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
                        badgeHtml += `<span class="tag-live">Идёт · ещё ${leftMins} мин</span>`;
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

                const animStyle = shouldAnimateCards
                    ? ` style="animation-delay:${Math.min(idx * 25, 180)}ms"`
                    : ' style="animation:none"';

                html += `
                    <div class="card ${item.k}${extraClass}" data-card-key="${escapeHtml(key)}" data-workspace-subject="${item.s}" data-deadline-target="${escapeHtml(lessonTargetId(lessonTarget(dateOfDay(day),g,item)))}" role="button" tabindex="0" aria-label="${escapeHtml(S[item.s])} · ${item.b}:00–${item.e}:50 · открыть дисциплину"${animStyle}>
                        <div class="t"><span class="lesson-start">${item.b}:00</span><small>до ${item.e}:50</small></div>
                        <div>
                            <div class="n">${S[item.s]}</div>
                            <div class="meta">
                                <span class="b">${K[item.k]}</span>
                                ${badgeHtml}
                                <span class="r${getRoomClass(item.r)}">ауд. ${item.r.join(", ")}</span>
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
                <button type="button" class="share-btn" id="share-btn">📋 Поделиться днём</button>
                <div class="foot-hint">Стрелки ← / → переключают день · 1–6 выбор дня · T сегодня · / поиск</div>
                <div class="foot-hint touch-only">Свайп ← / → меняет день · тап по дате возвращает на сегодня</div>
                <footer class="app-footer">
                    <span id="footer-done">Пройдено за день: ${attendedCount} из ${list.length}</span>
                    <span>Обновлено: ${activeSemester.updated}</span>
                </footer>
            `;
            container.innerHTML = html;
            paintHomeworkBadges();
            initialRenderDone = true;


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
            if (personalPanelOpen() || event.defaultPrevented) return;
            const tag = document.activeElement ? document.activeElement.tagName : "";
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
                return;
            }
            if (kindFilter === "stats") return;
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
            updateAudioGain, quietAudio, getCtx } = audio;

        const soundBtn = document.getElementById("sound-btn");
        const SND_LABELS = { on: "🔊", soft: "🔉", off: "🔇" };
        const SND_NAMES = { on: "Звук включён", soft: "Звук тише", off: "Звук выключен" };

        function paintSound() {
            soundBtn.textContent = SND_LABELS[audio.soundMode];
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
        document.addEventListener("pointerdown", () => {
            if (!quietAudio()) getCtx();
        }, { passive: true });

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
            if (el && !el.disabled && event.isPrimary && event.button === 0) ripple(event.clientX, event.clientY);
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
                if (!motionOff() && !document.documentElement.hasAttribute("data-lite")) titleFx();
            } else if (el.closest("#days")) {
                const nd = +el.dataset.d;
                sfx("day", nd);
                if (nd !== day) slideCards("day", nd < day ? "prev" : "next");
                popPressed("#days");
            } else if (el.closest("#seg")) {
                sfx("group");
                if (+el.dataset.g !== g) slideCards("group");
                popPressed("#seg");
            } else if (el.closest("#filters")) {
                sfx("filter");
                if (el.dataset.k !== kindFilter) slideCards("filter");
                popPressed("#filters");
            }
        }, true);

        /* Стрелки ← / →: слушаем раньше основного обработчика, чтобы знать прежний день */
        document.addEventListener("keydown", (event) => {
            if (personalPanelOpen() || event.defaultPrevented) return;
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

            document.addEventListener("touchstart", (e) => {
                if (personalPanelOpen() || kindFilter === "stats" || e.touches.length !== 1) return;
                if (e.target.closest && e.target.closest("textarea, input, select, button, summary, #student-tools, #subject-stats")) return;
                sx = e.touches[0].clientX;
                sy = e.touches[0].clientY;
                tracking = true;
                locked = false;
                dx = 0;
            }, { passive: true });

            document.addEventListener("touchmove", (e) => {
                if (!tracking || e.touches.length !== 1) return;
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
                    listEl.style.transform = `translateX(${dx * 0.35}px)`;
                    listEl.style.opacity = String(Math.max(0.55, 1 - Math.abs(dx) / 500));
                }
            }, { passive: true });

            function endSwipe() {
                if (!tracking) return;
                tracking = false;
                const moved = dx;
                const wasLocked = locked;
                locked = false;
                dx = 0;
                listEl.style.transition = "transform .25s cubic-bezier(.22,1,.36,1), opacity .25s";
                listEl.style.transform = "";
                listEl.style.opacity = "";
                setTimeout(() => { listEl.style.transition = ""; }, 270);
                if (wasLocked && Math.abs(moved) > 70) {
                    const nd = moved < 0 ? (day < 6 ? day + 1 : 1) : (day > 1 ? day - 1 : 6);
                    const btn = document.querySelector('#days button[data-d="' + nd + '"]');
                    if (btn) btn.click();
                }
            }

            document.addEventListener("touchend", endSwipe, { passive: true });
            document.addEventListener("touchcancel", () => { tracking = false; locked = false; dx = 0; listEl.style.transform = ""; listEl.style.opacity = ""; }, { passive: true });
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

        function dayText() {
            const dd = dateOfDay(day);
            const lines = [`Расписание ПИ · ${DN[day]}, ${dd.getDate()} ${MONTHS[dd.getMonth()]} · ПИоч-${g}-25`];
            const full = blocks(g, day, "all", "");
            if (!full.length) lines.push("Пар нет");
            full.forEach((it) => {
                const note = lessonNotes[makeLessonKey(g, day, it)];
                const cancelled = note && note.status === "cancelled";
                lines.push(`${it.b}:00–${it.e}:50 · ${S[it.s]} (${K[it.k]}) · ауд. ${it.r.join(", ")} · ${T[it.t]}${cancelled ? " · ПАРЫ НЕТ" : ""}`);

            });
            return lines.join("\n");
        }

        document.addEventListener("click", async (event) => {
            const b = event.target.closest ? event.target.closest("#share-btn") : null;
            if (!b) return;
            const text = dayText();
            try {
                if (navigator.share) {
                    await navigator.share({ text });
                    return;
                }
            } catch (err) {
                if (err && err.name === "AbortError") return;
            }
            try {
                await navigator.clipboard.writeText(text);
                toast("Расписание дня скопировано");
            } catch (_) {
                const ta = document.createElement("textarea");
                ta.value = text;
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                let ok = false;
                try {
                    ok = document.execCommand("copy");
                } catch (_e) {}
                ta.remove();
                toast(ok ? "Расписание дня скопировано" : "Не удалось скопировать");
            }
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
            if (personalPanelOpen() || kindFilter === "stats") return;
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
            if (t === 0 || t === day) {
                focusCurrent();
                return;
            }
            const btn = document.querySelector('#days button[data-d="' + t + '"]');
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
            if (personalPanelOpen() || event.defaultPrevented) return;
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
                searchEl.focus();
            }
        });

        const searchEl = document.getElementById("search-input");
        let lastKeyTick = 0;
        searchEl.addEventListener("focus", () => sfx("focus"));
        searchEl.addEventListener("input", () => {
            const now = Date.now();
            if (now - lastKeyTick > 70) {
                lastKeyTick = now;
                sfx("key");
            }
        });

        render();
        setTimeout(focusCurrent, 500);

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

 function scheduleState(now,gr){
  const upcoming=[];let today=[];
  for(let offset=0;offset<=7;offset++){
   const date=new Date(now);date.setDate(date.getDate()+offset);const d=date.getDay();if(!d)continue;
   const items=blocks(gr,d,'all','').filter(it=>lessonNotes[lessonDateKey(gr,date,it)]?.status!=='cancelled').map(it=>{const start=new Date(date),end=new Date(date);start.setHours(it.b,0,0,0);end.setHours(it.e,50,0,0);return {it,start,end,offset}});
   if(offset===0)today=items;upcoming.push(...items.filter(x=>x.end>now));
  }
  const found=upcoming[0]||null, done=today.filter(x=>x.end<=now).length;
  const internalBreak=!!found&&found.start<=now&&now.getMinutes()>=50&&now.getHours()<found.it.e;
  if(internalBreak){found.start=new Date(now);found.start.setHours(now.getHours()+1,0,0,0);}
  const live=!!found&&found.start<=now;
  const mode=!found?'empty':live?'live':found.offset>0?(now.getDay()===0?'weekend':'finished'):(done||internalBreak)?'break':'before';
  return {found,today,done,live,mode};
 }
 const smartEls=Object.fromEntries(['label','time','name','sub','progress','detail'].map(k=>[k,$('smart-'+k)]));
 const put=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 const clock=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
 function smart(){if(document.hidden)return;const now=new Date();const {found,today,done,live,mode}=scheduleState(now,g);
  const contextEvent = observeContext({group:g,date:now.toDateString(),time:now.getTime(),mode,done,total:today.length,lesson:found ? `${found.end.getTime()}|${found.it.s}` : null});
  if (contextEvent) feedback(contextEvent, $('smart-panel'));
  if($('smart-panel').dataset.state!==mode)$('smart-panel').dataset.state=mode;
  if(!found){put(smartEls.label,'Нет ближайших занятий');put(smartEls.time,'—');put(smartEls.name,'');put(smartEls.sub,'');put(smartEls.detail,'');smartEls.progress.style.width='0%';return;}
  const seconds=Math.max(0,Math.ceil(((live?found.end:found.start)-now)/1000));const pad=n=>String(n).padStart(2,'0');
  const labels={live:'До окончания занятия',break:'Перерыв · до следующего занятия',before:'До начала учебного дня',finished:today.length?'Учебный день завершён · далее':'Следующий учебный день',weekend:'Выходной · до следующего занятия'};
  put(smartEls.label,labels[mode]);put(smartEls.time,pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60));
  put(smartEls.name,S[found.it.s]);put(smartEls.sub,found.start.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'})+' · '+clock(found.start)+'–'+clock(found.end)+' · ауд. '+found.it.r.join(', '));
  put(smartEls.detail,today.length?`Сегодня: ${done} из ${today.length} блоков завершено · до ${clock(today[today.length-1].end)}`:'Сегодня нет активных занятий');
  const progress=live?100*(now-found.start)/(found.end-found.start):today.length?100*done/today.length:0;const width=Math.max(0,Math.min(100,progress)).toFixed(2)+'%';if(smartEls.progress.style.width!==width)smartEls.progress.style.width=width;
 }
 document.querySelectorAll('#seg button').forEach(b=>b.addEventListener('click',()=>{smart()}));
 $('premium-export').addEventListener('click',async ()=>{await personalReady;const data={version:4,semester:activeSemester.id,createdAt:new Date().toISOString(),settings:{fxQuality:quality(),accents:exportAccents(),group:String(g),theme:themeMode,sound:audio.soundMode,volume:audio.audioVolume,haptics:audio.hapticsEnabled,lite:$('premium-lite').checked,compact:$('premium-compact').checked},notes:lessonNotes,attendance:attendedLessons,personal:personal.snapshot()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='pi-schedule-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)});
 $('premium-import').addEventListener('click',()=>$('premium-file').click());
 $('premium-file').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>24000000)throw Error();const v=JSON.parse(await f.text());const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);if(!record(v)||![1,2,3,4].includes(v.version)||!record(v.notes)||!record(v.attendance)||(v.version>=2&&!record(v.settings)))throw Error();const notes={},att={};const valid=k=>/^\d{4}-\d{1,2}-\d{1,2}\|[12]-[1-6]-\d{1,2}-[A-Z]+$/.test(k);for(const [k,n] of Object.entries(v.notes)){if(valid(k)&&n&&typeof n==='object')notes[k]={hw:typeof n.hw==='string'?n.hw.slice(0,10000):'',status:n.status==='cancelled'?'cancelled':'normal'}}for(const [k,a] of Object.entries(v.attendance)){if(valid(k)&&a===true)att[k]=true}if((v.semester??'2026-2027-03')!==activeSemester.id){toast('Резервная копия другого семестра');return;}if(v.version>=3)personal.validateBackup(v.personal);if(!confirm('Объединить данные из резервной копии с текущими?'))return;await personalReady;if(v.version>=3)await personal.importBackup(v.personal);await personal.migrateLegacy(notes);lessonNotes={...lessonNotes,...notes};attendedLessons={...attendedLessons,...att};saveNotes();saveAttended();if(v.version>=2){const p=v.settings;setQuality(p.fxQuality);restoreAccents(p.accents);if(['1','2'].includes(p.group)){g=Number(p.group);write('pi-group',p.group);}if(typeof p.theme==='string'){applyTheme(p.theme);write('pi-theme',themeMode);}if(SND_MODES.includes(p.sound)){audio.soundMode=p.sound;write(SND_KEY,audio.soundMode);paintSound();}if(typeof p.volume==='number'&&Number.isFinite(p.volume)&&p.volume>=0&&p.volume<=100){audio.audioVolume=p.volume;volumeInput.value=audio.audioVolume;volumeLabel.textContent=audio.audioVolume+'%';write('pi-audio-volume',String(audio.audioVolume));}if(typeof p.haptics==='boolean'){audio.hapticsEnabled=p.haptics;hapticInput.checked=p.haptics;write('pi-haptics',p.haptics?'1':'0');}for(const k of ['lite','compact'])if(typeof p[k]==='boolean'){$('premium-'+k).checked=p[k];document.documentElement.toggleAttribute('data-'+k,p[k]);write('pi-'+k,p[k]?'1':'0');}$('premium-theme').value=themeMode;stopAudio();updateAudioGain();}render();resetContext();smart();feedback('restore', $('premium-import'));document.dispatchEvent(new Event('student-settings-restored'));toast(storage.persistent&&!['memory','recovery'].includes(personal.status)?'Данные импортированы':'Данные импортированы. Проверьте хранилище и сделайте экспорт')}catch(_){toast('Не удалось прочитать резервную копию')}finally{e.target.value=''}});
 let cardStateSignature = "", statsMinute = "", timerId = 0;
 function tick(){
  clearTimeout(timerId); if(document.hidden)return;
  smart();
  const now=new Date();
  dashboard.refreshMinute(now);
  const minute = String(Math.floor(now.getTime()/60000));
  if(kindFilter==='stats' && statsMinute!==minute){statsMinute=minute;paintSubjectStats();}
  const sig=[weekId(),g,day,now.getFullYear(),now.getMonth(),now.getDate(),now.getHours(),now.getMinutes()].join("|");
  if(!personalPanelOpen() && sig!==cardStateSignature && openLessonKey===null && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)) {cardStateSignature=sig;render();}
  timerId=setTimeout(tick,Math.max(50,1000-Date.now()%1000));
 }
 tick();document.addEventListener('visibilitychange',()=>{clearTimeout(timerId);if(!document.hidden)tick();});
 window.addEventListener('pageshow',tick);

})();


// Student Tools — schedule-derived metrics and general educational reference.
(() => {
 const el=id=>document.getElementById(id), root=el('student-tools');
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const academicLabels = ["Что изучает", "Цель дисциплины", "Основные понятия", "Применение в IT и на практике"];
 const uniq=a=>[...new Set(a)];
 const groupBy=(rows,key)=>{const m=new Map();for(const r of rows){const k=r[key];if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return [...m.entries()];};
 function paint(){if(!root.open)return;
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
 for(const item of entries){if(q&&!`${item.name} ${item.meta} ${item.detail} ${(item.knowledge||[]).join(" ")}`.toLocaleLowerCase('ru').includes(q))continue;const n=node('div','st-row');n.append(node('strong','',item.name),node('div','st-meta',item.meta),node('div','st-meta',item.detail));if(item.code){const open=node('button','aw-directory-link','Открыть дисциплину');open.type='button';open.dataset.workspaceSubject=item.code;n.append(open);}if(item.knowledge){const panel=node('details','st-academic'), summary=node('summary','','О дисциплине'), body=node('div','st-academic-body');if(item.load){const a=item.load,section=node('section','st-load');section.append(node('h4','','Учебная нагрузка'),node('p','',`${a.n} сл. · ${Math.floor(a.n*50/60)} ч ${a.n*50%60} мин · ${a.pct.toFixed(1).replace('.',',')}% недельной нагрузки`),node('p','',`Лекции: ${a.l} · Семинары: ${a.s} · Занятия: ${a.y}`));const bar=node('div','st-bar'),fill=node('span');fill.style.width=a.pct+'%';bar.append(fill);section.append(bar,node('small','st-meta','Типовая неделя, без учёта отмен.'));body.append(section);}item.knowledge.forEach((value,i)=>{const section=node('section','');section.append(node('h4','',academicLabels[i]),node('p','',value));body.append(section);});body.append(node('small','st-meta','Общеобразовательная справка, не официальная программа курса.'));panel.append(summary,body);n.append(panel);}out.append(n);}if(!out.childElementCount)out.append(node('p','st-empty','Ничего не найдено'));
 }
 document.addEventListener('student-settings-restored',paint);root.addEventListener('toggle',paint);el('st-mode').addEventListener('change',()=>directory());el('st-search').addEventListener('input',()=>directory());document.querySelectorAll('#seg button').forEach(b=>b.addEventListener('click',paint));
})();
