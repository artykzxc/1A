// Personal Storage 1.0 — independent of the schedule and theme engines.
import {validatePhotos} from './photos.js';
import {validateDocuments} from './documents.js';
export const PERSONAL_VERSION = 5;
const MAX_BYTES = 24_000_000;
const TYPES = ['homework', 'notes', 'materials'];
const copy = value => JSON.parse(JSON.stringify(value));
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = message => { throw new Error(message); };
export function materialUrl(value = '') {
    if (typeof value !== 'string' || value.length > 2048) fail('Некорректная ссылка');
    if (!value.trim()) return '';
    let url; try { url = new URL(value.trim()); } catch { fail('Введите полную ссылку HTTPS или HTTP'); }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !url.hostname) fail('Разрешены только обычные HTTP(S) ссылки без логина и пароля');
    return url.href;
}
const validDate = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
};
const validTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const compare = (a, b) => a.updatedAt.localeCompare(b.updatedAt) || Number(a.deleted) - Number(b.deleted) || JSON.stringify(a).localeCompare(JSON.stringify(b));
const text = (value, max, required = false) => {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('Некорректный текст');
    return value.trim();
};

export function createPersonalStore({ semester, subjects, primary, mirror, withLock = task => task(), now = () => new Date(), id = () => globalThis.crypto.randomUUID?.() ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('') }) {
    const known = new Set(subjects);
    const empty = () => ({ version: PERSONAL_VERSION, semester, homework: [], notes: [], materials: [] });
    let data = empty(), state = 'loading', queue = Promise.resolve(), blocked = false;
    const listeners = new Set();
    const emit = () => { for (const fn of listeners) { try { fn(state); } catch (error) { console.error(error); } } };
    const setState = value => { state = value; emit(); };
    // Source is always a single teaching slot. The independent due reference may
    // span the entire merged lesson. Neither depends on today's timetable.
    function reference(t,raw,source=false) {
        if (!record(t) || t.subject !== raw.subject || !validDate(t.date) || ![1,2].includes(t.group) ||
            !['л','с','я'].includes(t.kind) || !Number.isInteger(t.start) || !Number.isInteger(t.end) ||
            t.start < 0 || t.end > 23 || t.end < t.start || raw.deleted ||
            (source ? t.start !== t.end : t.date !== raw.dueDate)) fail('Некорректная привязка к занятию');
        return {date:t.date,group:t.group,subject:t.subject,start:t.start,end:t.end,kind:t.kind};
    }
    const validateItem = (type, raw) => {
        if (!record(raw) || typeof raw.id !== 'string' || !raw.id || raw.id.length > 256 || !known.has(raw.subject) || !validTime(raw.createdAt) || !validTime(raw.updatedAt) || raw.updatedAt < raw.createdAt || typeof raw.deleted !== 'boolean') fail('Некорректная персональная запись');
        const photos = raw.deleted ? [] : validatePhotos(raw.photos);
        const documents = raw.deleted ? [] : validateDocuments(raw.documents);
        const common = { id: raw.id, subject: raw.subject, createdAt: raw.createdAt, updatedAt: raw.updatedAt, deleted: raw.deleted, ...(photos.length ? {photos} : {}), ...(documents.length ? {documents} : {}) };
        if (raw.sourceLesson != null) common.sourceLesson = reference(raw.sourceLesson,raw,true);
        if (type === 'homework') {
            if (raw.dueDate !== null && !validDate(raw.dueDate)) fail('Некорректный срок');
            if (typeof raw.done !== 'boolean') fail('Некорректный статус');
            const result = { ...common, title: text(raw.title, 10000, !raw.deleted && !photos.length && !documents.length), dueDate: raw.dueDate, done: raw.done };
            // Optional additive field: older documents with date-only deadlines remain valid.
            if (raw.dueLesson != null) result.dueLesson = reference(raw.dueLesson,raw);
            return result;
        }
        if (type === 'materials') {
            const title = text(raw.title, 200, !raw.deleted);
            const body = text(raw.body, 10000);
            const url = materialUrl(raw.url);
            if (!raw.deleted && !body && !url && !photos.length && !documents.length) fail('Добавьте описание, ссылку, фото или документ');
            return { ...common, title, body, url };
        }
        return { ...common, body: text(raw.body, 10000, !raw.deleted && !photos.length && !documents.length) };
    };
    function validate(raw) {
        if (!record(raw) || ![1, 2, 3, 4, PERSONAL_VERSION].includes(raw.version) || raw.semester !== semester) fail('Неподдерживаемый формат персональных данных');
        const result = empty();
        for (const type of TYPES) {
            if (type === 'materials' && raw.version < 3 && raw[type] === undefined) continue;
            if (!Array.isArray(raw[type])) fail('Некорректный список');
            const ids = new Set();
            result[type] = raw[type].map(item => {
                // v1–4 have no provenance. Never infer it from createdAt or dueLesson.
                const value = validateItem(type, raw.version < 5 && record(item) ? {...item,sourceLesson:null} : item);
                if (ids.has(value.id)) fail('Повторяющийся идентификатор');
                ids.add(value.id);
                return value;
            }).sort((a, b) => a.id.localeCompare(b.id));
        }
        if (new TextEncoder().encode(JSON.stringify(result)).length > MAX_BYTES) fail('Хранилище записей заполнено (24 МБ). Экспортируйте данные и удалите ненужные вложения.');
        return result;
    }
    function merge(left, right) {
        const next = empty();
        for (const type of TYPES) {
            const map = new Map(left[type].map(item => [item.id, item]));
            for (const item of right[type]) {
                const old = map.get(item.id);
                if (!old || compare(item, old) > 0) map.set(item.id, item);
            }
            next[type] = [...map.values()];
        }
        return validate(next);
    }
    async function read(adapter) {
        if (!adapter) return { available: false };
        try {
            const raw = await adapter.read();
            if (raw == null) return { available: true };
            try { return { available: true, data: validate(raw) }; }
            catch { return { available: true, corrupt: true }; }
        } catch { return { available: false }; }
    }
    async function write(adapter, value) {
        if (!adapter) return false;
        try { await adapter.write(copy(value)); return true; } catch { return false; }
    }
    async function persist(next) {
        // Mirror first: a successful localStorage write survives an interrupted IDB commit.
        const mirrorable = !mirror?.textOnly || !TYPES.some(type => next[type].some(x=>x.photos?.length || x.documents?.length));
        const mirrored = mirrorable && await write(mirror, next);
        const saved = await write(primary, next);
        if (!saved && !mirrored && [data,next].some(doc=>TYPES.some(type=>doc[type].some(item=>item.photos?.length || item.documents?.length)) || doc.materials.length)) {
            setState('memory');
            fail('Не удалось сохранить материалы или фото / документы на устройстве. Предыдущие данные не изменены. Освободите место или сделайте экспорт.');
        }
        data = next;
        setState(saved && mirrored ? 'saved' : saved ? 'indexeddb' : mirrored ? 'localstorage' : 'memory');
    }
    const ready = Promise.resolve().then(() => withLock(async () => {
        const [a, b] = await Promise.all([read(primary), read(mirror)]);
        if (a.corrupt || b.corrupt) {
            // Never silently overwrite a damaged or newer-format document.
            blocked = true;
            data = a.data ?? b.data ?? empty();
            setState('recovery');
            return;
        }
        if (a.data && b.data) {
            data = merge(a.data, b.data);
            if (JSON.stringify(a.data) !== JSON.stringify(b.data)) {
                // The last text-only mirror can predate a successful IDB media write.
                if (mirror.textOnly && JSON.stringify(a.data)===JSON.stringify(data)) { setState('indexeddb');return; }
                await persist(data); return;
            }
        } else data = a.data ?? b.data ?? empty();
        setState(a.data && b.data ? 'saved' : a.data ? 'indexeddb' : b.data ? 'localstorage' : a.available || b.available ? 'empty' : 'memory');
    })).catch(() => { blocked = true; setState('recovery'); });
    // Refresh while holding the same cross-tab lock as writes. Keep local memory
    // records and tombstones; never overwrite a damaged or newer-format document.
    async function refreshLatest() {
        if (blocked) return;
        const [a,b] = await Promise.all([read(primary),read(mirror)]);
        if (a.corrupt || b.corrupt) { blocked = true; setState('recovery'); return; }
        let next = data;
        for (const result of [a,b]) if (result.data) next = merge(next,result.data);
        if (JSON.stringify(next) !== JSON.stringify(data)) { data = next; emit(); }
    }
    function enqueue(task) {
        const result = queue.then(async () => { await ready; return withLock(task); });
        queue = result.catch(() => {});
        return result;
    }
    function transact(change) {
        return enqueue(async () => {
            await refreshLatest();
            if (blocked) fail('Хранилище требует восстановления. Исходные данные не перезаписаны.');
            const next = copy(data);
            const result = change(next);
            const checked = validate(next);
            if (JSON.stringify(checked) !== JSON.stringify(data)) await persist(checked);
            return copy(result ?? null);
        });
    }
    function timestamp(old) {
        return new Date(Math.max(+now(), old ? Date.parse(old.updatedAt) + 1 : 0)).toISOString();
    }
    function upsert(type, subject, fields, itemId) {
        return transact(next => {
            if (!known.has(subject)) fail('Неизвестная дисциплина');
            const previous = itemId ? next[type].find(x => x.id === itemId && !x.deleted && x.subject === subject) : null;
            if (itemId && !previous) fail('Запись не найдена');
            const updatedAt = timestamp(previous);
            const candidate = validateItem(type, {
                ...(type === 'homework' ? { title: '', dueDate: null, done: false } : type === 'materials' ? { title: '', body: '', url: '' } : { body: '' }),
                ...previous, ...fields, id: previous?.id ?? id(), subject,
                createdAt: previous?.createdAt ?? updatedAt, updatedAt, deleted: false,
            });
            if (previous) next[type] = next[type].map(x => x.id === previous.id ? candidate : x);
            else next[type].push(candidate);
            return candidate;
        });
    }
    function remove(type, subject, itemId) {
        return transact(next => {
            const item = next[type].find(x => x.id === itemId && x.subject === subject && !x.deleted);
            if (!item) fail('Запись не найдена');
            item.deleted = true;
            delete item.photos;
            delete item.documents;
            delete item.sourceLesson;
            item.updatedAt = timestamp(item);
            if (type === 'homework') { item.title = ''; item.dueDate = null; item.done = false; delete item.dueLesson; }
            else { item.body = ''; if(type === 'materials') { item.title = ''; item.url = ''; } }
        });
    }
    function addLegacy(next, notes) {
        const seen = new Set(next.homework.map(x => x.id));
        for (const [key, value] of Object.entries(notes ?? {})) {
            const match = /^(?:\d{4}-\d{1,2}-\d{1,2}\|)?[12]-[1-6]-\d{1,2}-([A-Z]+)$/.exec(key);
            if (!match || !known.has(match[1]) || typeof value?.hw !== 'string' || !value.hw.trim()) continue;
            const legacyId = 'legacy:' + key;
            if (seen.has(legacyId)) continue;
            const createdAt = timestamp();
            next.homework.push({ id: legacyId, subject: match[1], title: value.hw.trim().slice(0, 10000), dueDate: null, done: false, createdAt, updatedAt: createdAt, deleted: false });
            seen.add(legacyId);
        }
    }
    return {
        ready,
        refresh() { return enqueue(refreshLatest); },
        get status() { return state; },
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        snapshot() { return copy(data); },
        list(subject, {includePhotos = true, includePhotoCount = false} = {}) {
            return Object.fromEntries(TYPES.map(type => [type, copy(data[type].filter(x => !x.deleted && (!subject || x.subject === subject)).map(item => { if(includePhotos)return item; const {photos,documents,...rest}=item;return includePhotoCount?{...rest,photoCount:photos?.length??0,documentCount:documents?.length??0}:rest; }))]));
        },
        saveHomework(subject, fields, itemId) {
            const patch = Object.fromEntries(['title', 'dueDate', 'dueLesson', 'sourceLesson', 'done', 'photos', 'documents'].filter(key => Object.prototype.hasOwnProperty.call(fields, key)).map(key => [key, fields[key]]));
            if (Object.hasOwn(patch,'dueDate') && !Object.hasOwn(patch,'dueLesson')) patch.dueLesson = null;
            return upsert('homework', subject, patch, itemId);
        },
        saveNote(subject, body, itemId, photos, documents, sourceLesson) { return upsert('notes', subject, { body, ...(sourceLesson === undefined ? {} : {sourceLesson}), ...(photos === undefined ? {} : {photos}), ...(documents === undefined ? {} : {documents}) }, itemId); },
        saveMaterial(subject, fields, itemId) { const patch = Object.fromEntries(['title','body','url','photos','documents','sourceLesson'].filter(key => Object.hasOwn(fields,key)).map(key => [key,fields[key]])); return upsert('materials',subject,patch,itemId); },
        removeMaterial(subject, itemId) { return remove('materials',subject,itemId); },
        removeHomework(subject, itemId) { return remove('homework', subject, itemId); },
        removeNote(subject, itemId) { return remove('notes', subject, itemId); },
        validateBackup: validate,
        importBackup(raw) { const incoming = validate(raw); return transact(next => Object.assign(next, merge(next, incoming))); },
        // Validate a prospective merge, including legacy records, without writing.
        previewRestore(raw, notes) {
            const next = raw ? merge(data, validate(raw)) : copy(data);
            addLegacy(next, notes);
            return validate(next);
        },
        restoreBackup(raw, notes) {
            const incoming = raw ? validate(raw) : null;
            return transact(next => { if (incoming) Object.assign(next, merge(next, incoming)); addLegacy(next, notes); });
        },
        // Legacy homework is imported once per source key. Tombstones prevent resurrection.
        migrateLegacy(notes) { return transact(next => addLegacy(next, notes)); },
    };
}

// Resolve IDB writes only on transaction completion, not request success.
export function createBrowserPersonalStore({ semester, subjects }) {
    const key = '1a:personal:' + semester;
    let database;
    function open() {
        if (database) return Promise.resolve(database);
        return new Promise((resolve, reject) => {
            const request = globalThis.indexedDB.open('1a-personal', 1);
            let expired = false;
            const timer = setTimeout(() => { expired = true; reject(new Error('IDB timeout')); }, 3000);
            request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('documents')) request.result.createObjectStore('documents'); };
            request.onerror = () => { clearTimeout(timer); reject(request.error); };
            request.onsuccess = () => {
                clearTimeout(timer);
                if (expired) { request.result.close(); return; }
                database = request.result;
                database.onversionchange = () => { database.close(); database = undefined; };
                resolve(database);
            };
        });
    }
    async function transaction(mode, operation) {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('documents', mode);
            const timer = setTimeout(() => { try { tx.abort(); } catch {} reject(new Error('IDB transaction timeout')); }, 3000);
            const req = operation(tx.objectStore('documents'));
            tx.oncomplete = () => { clearTimeout(timer); resolve(req.result); };
            tx.onabort = tx.onerror = () => { clearTimeout(timer); reject(tx.error ?? new Error('IDB transaction failed')); };
        });
    }
    const primary = { read: () => transaction('readonly', store => store.get(key)), write: value => transaction('readwrite', store => store.put(value, key)) };
    const mirror = { textOnly:true, read: () => { const raw = globalThis.localStorage.getItem(key); if (raw === null) return null; try { return JSON.parse(raw); } catch { return { invalid: true }; } }, write: value => globalThis.localStorage.setItem(key, JSON.stringify(value)) };
    const locks = globalThis.navigator?.locks;
    const withLock = locks?.request ? task => locks.request(key, task) : task => task();
    return createPersonalStore({ semester, subjects, primary, mirror, withLock });
}
