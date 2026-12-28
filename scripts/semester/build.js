import {resolve} from 'node:path';

// No glob imports. A build receives exactly one reviewed package. Draft
// templates, other releases and test fixtures never enter the SW manifest.
export function academicBuild(state){
    const path=resolve('src/data/active.json');
    const pkg=state.package;
    return {
        name:'1a-academic-package',enforce:'pre',
        load(id){
            if(id===path)return JSON.stringify(state);
        },
        transformIndexHtml(html){
            if(!pkg)return html;
            const term=pkg.number+' семестр · '+pkg.year;
            return html.replace('пар и зимней сессии','пар и сессии')
                .replace(/<noscript>[\s\S]*?<\/noscript>/, '<noscript><p>1A · '+term+'. Для работы с расписанием включите JavaScript.</p></noscript>')
                .replace(/(<div class="group-heading">)[\s\S]*?(<\/div>)/,'$1'+term+'$2')
                .replace(/(<div class="seg" id="seg"[^>]*>)[\s\S]*?(<\/div>)/,'$1$2')
                .replace(/(<details class="ws-source">)[\s\S]*?(<\/details>)/,
                    '$1<summary><span>Сессия · время Бишкека</span></summary><p>Указано время начала. Продолжительность событий не задана.</p>$2')
                .replaceAll('Зимняя сессия','Сессия').replace('Январь 2027','Дни сессии')
                .replace('Плановая нагрузка типовой недели, без учёта отмен. Один учебный слот — 50 минут.',
                    'Нагрузка выбранной недели по времени из расписания.');
        }
    };
}
