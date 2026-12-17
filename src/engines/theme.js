import { storage } from "../core/storage.js";
export const THEMES = Object.freeze(["almighty", "requiem", "transcendence"]);
const THEME_LABELS = {almighty:"Eclipse",transcendence:"Transcendence",requiem:"Requiem"};
export const THEME_COLORS = Object.freeze({almighty:"#080f24",transcendence:"#10091e",requiem:"#c9eaff"});
export const DEFAULT_ACCENTS = Object.freeze({almighty:"#246bfe",transcendence:"#8654d9",requiem:"#38bdf8"});
const THEME_SURFACES = Object.freeze({almighty:"#111e38",transcendence:"#20132f",requiem:"#f5fbff"});
const LEGACY_THEMES = Object.freeze({cyberpunk:"almighty",aurora:"transcendence",zenith:"requiem",amoled:"requiem"});
export function normalizeTheme(mode) {return THEMES.includes(mode) ? mode : Object.hasOwn(LEGACY_THEMES,mode) ? LEGACY_THEMES[mode] : "almighty";}
const accents = {indigo:["#a5b4fc","#4338ca"],violet:["#c4b5fd","#6d28d9"],cyan:["#67e8f9","#0e7490"],emerald:["#6ee7b7","#047857"],rose:["#fda4af","#be123c"],amber:["#fcd34d","#92400e"],blue:["#93c5fd","#1d4ed8"],teal:["#5eead4","#0f766e"],ruby:["#fda4af","#9f1239"],orange:["#fdba74","#9a3412"],orchid:["#f0abfc","#a21caf"],lime:["#bef264","#3f6212"]};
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
 for(const button of document.querySelectorAll(".accent-choice")){
  const k=button.dataset.accent;
  button.setAttribute("aria-pressed",String(k===(valid?key:"default")));
  button.style.setProperty("--swatch",k==="default"?DEFAULT_ACCENTS[theme]:accents[k][light?1:0]);
 }
}
function initThemeGallery(select) {
 const gallery=document.createElement("section");gallery.className="theme-gallery";gallery.setAttribute("aria-label","Галерея тем");
 const heading=document.createElement("h3");heading.textContent="Коллекция тем";gallery.append(heading);
 const grid=document.createElement("div");grid.className="theme-gallery-grid";
 const descriptions={almighty:"Электрический синий · оранжевый",requiem:"Небесный · белый · розовый",transcendence:"Фиолетовый · изумруд · золото"};
 for(const mode of THEMES){
  const button=document.createElement("button");button.type="button";button.className="theme-choice";button.dataset.themeChoice=mode;
  const art=document.createElement("span");art.className="theme-art";art.setAttribute("aria-hidden","true");
  const name=document.createElement("strong");name.textContent=THEME_LABELS[mode];
  const desc=document.createElement("small");desc.textContent=descriptions[mode];
  const state=document.createElement("span");state.className="theme-choice-state";state.setAttribute("aria-hidden","true");
  button.append(art,name,desc,state);grid.append(button);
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
 const heading=document.createElement("strong");heading.textContent="Акцентный цвет";panel.append(heading);
 const select=document.createElement("select");select.id="accent-select";select.hidden=true;
 const grid=document.createElement("div");grid.className="accent-grid";grid.setAttribute("role","group");grid.setAttribute("aria-label","Акцентный цвет");
 const labels={default:"Стандарт",indigo:"Индиго",violet:"Фиолетовый",cyan:"Циан",emerald:"Изумруд",rose:"Розовый",amber:"Янтарь",blue:"Синий",teal:"Бирюза",ruby:"Рубин",orange:"Оранжевый",orchid:"Орхидея",lime:"Лайм"};
 for(const key of Object.keys(labels)){
  const option=document.createElement("option");option.value=key;option.textContent=labels[key];select.append(option);
  const button=document.createElement("button");button.type="button";button.className="accent-choice";button.dataset.accent=key;
  const swatch=document.createElement("span");swatch.className="accent-swatch";swatch.setAttribute("aria-hidden","true");button.append(swatch,document.createTextNode(labels[key]));grid.append(button);
  button.addEventListener("click",()=>{select.value=key;select.dispatchEvent(new Event("change"));});
 }
 const preview=document.createElement("div");preview.className="accent-preview";preview.textContent="Предпросмотр акцента";const reset=document.createElement("button");reset.type="button";reset.className="accent-reset";reset.textContent="Восстановить стандартный цвет";reset.addEventListener("click",()=>{select.value="default";select.dispatchEvent(new Event("change"));});panel.append(select,grid,preview,reset);themeSelect.closest("label").after(panel);
 select.addEventListener("change",()=>{const theme=normalizeTheme(document.documentElement.dataset.theme);storage.setItem("pi-accent-"+theme,select.value);applyAccent(theme);});
 applyAccent(normalizeTheme(document.documentElement.dataset.theme));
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
                btn.textContent = THEME_LABELS[validMode];
            }
            const metaTheme = document.querySelector('meta[name="theme-color"]');
            if (metaTheme) {
                metaTheme.setAttribute("content", THEME_COLORS[validMode]);
            }
            if (previous && previous !== validMode && document.body && document.body.animate && !document.hidden && !document.documentElement.hasAttribute("data-lite") && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
                const old = document.getElementById("theme-veil"); if (old) old.remove();
                const veil = document.createElement("div"); veil.id = "theme-veil"; veil.setAttribute("aria-hidden", "true"); document.body.appendChild(veil);
                const frames = validMode === "almighty" ? [{opacity:.12,transform:"scaleX(.4)"},{opacity:0,transform:"scaleX(1.2)"}] : validMode === "requiem" ? [{opacity:.08},{opacity:0}] : [{opacity:.16,transform:"scale(.8)"},{opacity:0,transform:"scale(1.4)"}];
                const a = veil.animate(frames, {duration:validMode === "transcendence" ? 480 : validMode === "almighty" ? 380 : 240,easing:"ease-out"});
                a.onfinish = a.oncancel = () => veil.remove();
            }
            return validMode;
}
