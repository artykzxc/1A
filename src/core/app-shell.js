import {routeDirection} from './motion-policy.js';
// Stable application routes. Screens are mounted once; switching never reloads data.
export const ROUTES=Object.freeze({schedule:'Расписание',tasks:'Задания',subjects:'Дисциплины',settings:'Настройки'});
export function routeFromHash(hash=''){
    const key=String(hash).replace(/^#/,'');
    return Object.hasOwn(ROUTES,key)?key:'schedule';
}
export function createAppShell({win=window,doc=document}={}){
    const screens=[...doc.querySelectorAll('#app-main > [data-screen]')];
    const buttons=[...doc.querySelectorAll('.app-nav [data-route]')];
    const title=doc.getElementById('app-title');
    const offsets=new Map();
    let route=null;
    // A single scroll surface. No browser auto-restoration competing with screen offsets.
    try{win.history.scrollRestoration='manual';}catch{}
    function paint(next,{focus=false,restore=true}={}){
        if(route===next)return false;
        const previous=route;
        if(previous)offsets.set(previous,win.scrollY);
        route=next;
        for(const screen of screens){
            const selected=screen.dataset.screen===route;
            if(selected){
                screen.dataset.motionDirection=routeDirection(previous,route,Object.keys(ROUTES));
                screen.dataset.restoredScroll=String(restore&&(offsets.get(route)??0)>0);
            }
            screen.hidden=!selected;
        }
        for(const button of buttons){if(button.dataset.route===route)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');}
        doc.documentElement.dataset.screen=route;
        title.textContent=ROUTES[route];
        doc.dispatchEvent(new CustomEvent('1a:screenchange',{detail:{route,previous}}));
        if(focus)title.focus({preventScroll:true});
        win.scrollTo({top:restore?offsets.get(route)??0:0,behavior:'instant'});
        return true;
    }
    function go(next,{focus=true}={}){
        if(!Object.hasOwn(ROUTES,next)||next===route)return false;
        win.history.pushState(null,'','#'+next);
        return paint(next,{focus});
    }
    const fromHistory=()=>paint(routeFromHash(win.location.hash),{focus:!doc.querySelector('dialog[open]')});
    for(const button of buttons)button.addEventListener('click',()=>{
        if(button.dataset.route===route){
            win.scrollTo({top:0,behavior:'instant'});
            return;
        }
        go(button.dataset.route,{focus:false});
    });
    win.addEventListener('popstate',fromHistory);
    win.addEventListener('hashchange',fromHistory);
    paint(routeFromHash(win.location.hash),{restore:false});
    return {get route(){return route;},go,resetScroll:screen=>offsets.delete(screen)};
}
