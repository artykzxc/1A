import {icon} from '../ui/icons.js';
import { storage } from "../core/storage.js";
export const THEMES = Object.freeze(["almighty", "requiem", "transcendence"]);
const THEME_LABELS = {almighty:"Eclipse",transcendence:"Transcendence",requiem:"Requiem"};
export const THEME_COLORS = Object.freeze({almighty:"#08111f",transcendence:"#130d1f",requiem:"#f5f1e8"});
export const DEFAULT_ACCENTS = Object.freeze({almighty:"#8ab4ff",transcendence:"#d9a8ff",requiem:"#2f6148"});
const THEME_SURFACES = Object.freeze({almighty:"#152238",transcendence:"#21172f",requiem:"#fffcf5"});
const LEGACY_THEMES = Object.freeze({cyberpunk:"almighty",aurora:"transcendence",zenith:"requiem",amoled:"requiem"});
export function normalizeTheme(mode) {return THEMES.includes(mode) ? mode : Object.hasOwn(LEGACY_THEMES,mode) ? LEGACY_THEMES[mode] : "almighty";}
const ACCENT_LABELS = Object.freeze({default:"Стандарт",indigo:"Индиго",violet:"Фиолетовый",cyan:"Циан",emerald:"Изумруд",rose:"Розовый",amber:"Янтарь",blue:"Синий",teal:"Бирюза",ruby:"Рубин",orange:"Оранжевый",orchid:"Орхидея",lime:"Лайм"});
const accents = {indigo:["#a5b4fc","#4338ca"],violet:["#c4b5fd","#6d28d9"],cyan:["#67e8f9","#075f78"],emerald:["#6ee7b7","#00633e"],rose:["#fda4af","#be123c"],amber:["#fcd34d","#92400e"],blue:["#93c5fd","#1d4ed8"],teal:["#5eead4","#00635f"],ruby:["#fda4af","#9f1239"],orange:["#fdba74","#9a3412"],orchid:["#f0abfc","#a21caf"],lime:["#bef264","#3f6212"]};
export function luminance(hex) {
 const rgb=hex.replace(/^#/, "").match(/.{2}/g).map(x=>parseInt(x,16)/255);
 return rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
}
export function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function contrastInk(hex){return contrastRatio(hex,"#ffffff")>=contrastRatio(hex,"#000000")?"#ffffff":"#000000";}
function migrateAccent(t){const key="pi-accent-"+t;const old=Object.keys(LEGACY_THEMES).find(k=>LEGACY_THEMES[k]===t);const value=storage.getItem(key) ?? storage.getItem("pi-accent-"+old);if(value!==null && storage.getItem(key)===null)storage.setItem(key,value);return value;}
export function exportAccents(){return Object.fromEntries(THEMES.map(t=>{const k=migrateAccent(t);return [t,Object.prototype.hasOwnProperty.call(accents,k)?k:"default"];}));}
export function restoreAccents(values){if(!values||typeof values!=="object"||Array.isArray(values))return;for(const t of THEMES){const k=values[t] ?? values[Object.keys(LEGACY_THEMES).find(k=>LEGACY_THEMES[k]===t)];if(k==="default"||Object.prototype.hasOwnProperty.call(accents,k))storage.setItem("pi-accent-"+t,k);}applyAccent(normalizeTheme(document.documentElement.dataset.theme));}
function applyAccent(theme) {
 const root=document.documentElement, key=migrateAccent(theme);
 const valid=Object.prototype.hasOwnProperty.call(accents,key); const light=theme==="requiem";
 for(const prop of ["--acc","--accink","--accent-text"]) root.style.removeProperty(prop);
 if(valid){root.style.setProperty("--acc",accents[key][light?1:0]);const chosen=accents[key][light?1:0];root.style.setProperty("--accink",contrastInk(chosen));if ([THEME_COLORS[theme],THEME_SURFACES[theme]].every(surface=>contrastRatio(chosen,surface)>=4.5)) root.style.setProperty("--accent-text",chosen);}
 const select=document.getElementById("accent-select");if(select)select.value=valid?key:"default";
 const status=document.getElementById("accent-current");if(status)status.textContent=ACCENT_LABELS[valid?key:"default"]+" · "+THEME_LABELS[theme];
 for(const button of document.querySelectorAll(".accent-choice")){
  const k=button.dataset.accent;
  button.setAttribute("aria-pressed",String(k===(valid?key:"default")));
  button.style.setProperty("--swatch",k==="default"?DEFAULT_ACCENTS[theme]:accents[k][light?1:0]);
 }
}
function initThemeGallery(select) {
 const gallery=document.createElement("section");gallery.className="theme-gallery";gallery.setAttribute("aria-label","Галерея тем");
 const heading=document.createElement("h3");heading.textContent="Оформление";gallery.append(heading);
 const grid=document.createElement("div");grid.className="theme-gallery-grid";
 const descriptions={almighty:"Кобальт · лагуна · янтарь",requiem:"Фарфор · хвоя · терракота",transcendence:"Сирень · лёд · персик"};
 for(const mode of THEMES){
  const button=document.createElement("button");button.type="button";button.className="theme-choice";button.dataset.themeChoice=mode;
  const art=document.createElement("span");art.className="theme-art";art.setAttribute("aria-hidden","true");
  const mini=document.createElement("span");mini.className="theme-mini";
  const landscape=document.querySelector('#smart-panel .smart-sky').cloneNode(true);
  landscape.setAttribute('class','theme-landscape');
  landscape.setAttribute('preserveAspectRatio','xMidYMid slice');
  const motif={almighty:'sky-orbit',requiem:'sky-wave',transcendence:'sky-prism'}[mode];
  for(const g of [...landscape.children]){
   if(!g.classList.contains(motif)&&!g.classList.contains('sky-winter'))g.remove();
  }
  mini.append(landscape);
  for(const [kind,label] of [["lecture","Лекция"],["seminar","Семинар"],["session","Занятие"]]){
   const row=document.createElement("span");row.className="theme-mini-lesson";row.dataset.previewKind=kind;row.textContent=label;mini.append(row);
  }
  art.append(mini);
  const name=document.createElement("strong");name.textContent=THEME_LABELS[mode];
  const desc=document.createElement("small");desc.textContent=descriptions[mode];
  const state=document.createElement("span");state.className="theme-choice-state";state.setAttribute("aria-hidden","true");
  const info=document.createElement("span");info.className="theme-choice-info";
  const palette=document.createElement("span");palette.className="theme-mini-palette";palette.setAttribute("aria-hidden","true");
  for(let i=0;i<3;i++)palette.append(document.createElement("span"));
  info.append(name,desc,palette,state);button.append(art,info);grid.append(button);
  button.addEventListener("click",()=>{if(select.value===mode)return;select.value=mode;select.dispatchEvent(new Event("change"));});
 }
 gallery.append(grid);const label=select.closest("label");label.before(gallery);label.hidden=true;
 syncThemeGallery(normalizeTheme(document.documentElement.dataset.theme));
}
function syncThemeGallery(mode){
 for(const button of document.querySelectorAll(".theme-choice")){
  const active=button.dataset.themeChoice===mode;button.setAttribute("aria-pressed",String(active));button.querySelector(".theme-choice-state").textContent=active?"Активна":"Выбрать";
 }
}
export function initAccentStudio(){
 const themeSelect=document.getElementById("premium-theme");
 if(!themeSelect || document.getElementById("accent-select"))return;
 initThemeGallery(themeSelect);
 const panel=document.createElement("div");panel.className="accent-studio";
 const heading=document.createElement("strong");heading.textContent="Цвет акцента";panel.append(heading);
 const caption=document.createElement("p");caption.className="theme-studio-caption";caption.textContent="Акцент интерфейса сохраняется отдельно для каждой темы.";panel.append(caption);
 const current=document.createElement("p");current.id="accent-current";current.className="accent-current";current.setAttribute("aria-live","polite");panel.append(current);
 const select=document.createElement("select");select.id="accent-select";select.hidden=true;
 const grid=document.createElement("div");grid.className="accent-grid";grid.setAttribute("role","group");grid.setAttribute("aria-label","Акцентный цвет");
 const labels=ACCENT_LABELS;
 for(const key of Object.keys(labels)){
  const option=document.createElement("option");option.value=key;option.textContent=labels[key];select.append(option);
  const button=document.createElement("button");button.type="button";button.className="accent-choice";button.dataset.accent=key;
  const swatch=document.createElement("span");swatch.className="accent-swatch";swatch.setAttribute("aria-hidden","true");button.append(swatch,document.createTextNode(labels[key]));grid.append(button);
  button.addEventListener("click",()=>{if(select.value===key)return;select.value=key;select.dispatchEvent(new Event("change"));});
 }
 const preview=document.createElement("div");preview.className="accent-live-preview";preview.setAttribute("aria-label","Предпросмотр цветов интерфейса");
 const previewTitle=document.createElement("strong");previewTitle.textContent="Предпросмотр";preview.append(previewTitle);
 const sample=document.createElement("span");sample.className="accent-preview";sample.textContent="Активная кнопка";preview.append(sample);
 const track=document.createElement("span");track.className="accent-preview-track";track.setAttribute("aria-hidden","true");track.append(document.createElement("span"));preview.append(track);
 const semantic=document.createElement("div");semantic.className="accent-semantic-preview";
 for(const [kind,label] of [["lecture","Лекция"],["seminar","Семинар"],["session","Занятие"]]){const chip=document.createElement("span");chip.dataset.previewKind=kind;chip.textContent=label;semantic.append(chip);}
 preview.append(semantic);
 const reset=document.createElement("button");reset.type="button";reset.className="accent-reset";reset.textContent="Восстановить стандартный цвет";reset.addEventListener("click",()=>{if(select.value==="default")return;select.value="default";select.dispatchEvent(new Event("change"));});panel.append(preview,select,grid,reset);themeSelect.closest("label").after(panel);
 select.addEventListener("change",()=>{const theme=normalizeTheme(document.documentElement.dataset.theme);storage.setItem("pi-accent-"+theme,select.value);applyAccent(theme);});
 applyAccent(normalizeTheme(document.documentElement.dataset.theme));
}
export function clearThemeVeil(){
    const veil=document.getElementById('theme-veil');
    if(!veil)return;
    for(const animation of veil.getAnimations?.()??[])animation.cancel();
    veil.remove();
}
        export function paintTheme(mode) {
            const previous = document.documentElement.getAttribute("data-theme");
            const validMode = normalizeTheme(mode);
            applyAccent(validMode);
            const selector = document.getElementById("premium-theme");
            if (selector) selector.value = validMode;
            syncThemeGallery(validMode);
            document.documentElement.setAttribute("data-theme", validMode);
            const btn = document.getElementById("theme-btn");
            if (btn) {
                btn.replaceChildren(icon('theme'));
                btn.title = 'Сменить тему · ' + THEME_LABELS[validMode];
                btn.setAttribute('aria-label',btn.title);
            }
            const metaTheme = document.querySelector('meta[name="theme-color"]');
            if (metaTheme) {
                metaTheme.setAttribute("content", THEME_COLORS[validMode]);
            }
            if (previous && previous !== validMode && document.body && document.body.animate && !document.hidden &&
                document.documentElement.matches('[data-immersion=immersive][data-presence=ambient]') &&
                !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
                clearThemeVeil();
                const veil = document.createElement("div"); veil.id = "theme-veil"; veil.setAttribute("aria-hidden", "true"); document.body.appendChild(veil);
                const frames = validMode === "almighty" ? [{opacity:.12,transform:"scaleX(.4)"},{opacity:0,transform:"scaleX(1.2)"}] : validMode === "requiem" ? [{opacity:.08},{opacity:0}] : [{opacity:.16,transform:"scale(.8)"},{opacity:0,transform:"scale(1.4)"}];
                const a = veil.animate(frames, {duration:validMode === "transcendence" ? 480 : validMode === "almighty" ? 380 : 240,easing:"ease-out"});
                a.onfinish = a.oncancel = () => veil.remove();
            }
            return validMode;
}
