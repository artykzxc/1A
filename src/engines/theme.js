import { storage } from "../core/storage.js";
export const THEMES = Object.freeze(["cyberpunk", "aurora", "zenith"]);
const THEME_LABELS = {cyberpunk:"Cyberpunk",aurora:"Aurora",zenith:"Zenith"};
const THEME_COLORS = {cyberpunk:"#070a12",aurora:"#080e1c",zenith:"#f1f5f9"};
export function normalizeTheme(mode) {return mode === "amoled" ? "zenith" : THEMES.includes(mode) ? mode : "aurora";}
const accents = {indigo:["#a5b4fc","#4338ca"],violet:["#c4b5fd","#6d28d9"],cyan:["#67e8f9","#0e7490"],emerald:["#6ee7b7","#047857"],rose:["#fda4af","#be123c"],amber:["#fcd34d","#92400e"],blue:["#93c5fd","#1d4ed8"],teal:["#5eead4","#0f766e"],ruby:["#fda4af","#9f1239"],orange:["#fdba74","#9a3412"],orchid:["#f0abfc","#a21caf"],lime:["#bef264","#3f6212"]};
export function exportAccents(){return Object.fromEntries(THEMES.map(t=>{const k=storage.getItem("pi-accent-"+t);return [t,Object.prototype.hasOwnProperty.call(accents,k)?k:"default"];}));}
export function restoreAccents(values){if(!values||typeof values!=="object"||Array.isArray(values))return;for(const t of THEMES){const k=values[t];if(k==="default"||Object.prototype.hasOwnProperty.call(accents,k))storage.setItem("pi-accent-"+t,k);}applyAccent(normalizeTheme(document.documentElement.dataset.theme));}
function applyAccent(theme) {
 const root=document.documentElement, key=storage.getItem("pi-accent-"+theme);
 const valid=Object.prototype.hasOwnProperty.call(accents,key); const light=theme==="zenith";
 for(const prop of ["--acc","--accink"]) root.style.removeProperty(prop);
 if(valid){root.style.setProperty("--acc",accents[key][light?1:0]);root.style.setProperty("--accink",light?"#ffffff":"#0f172a");}
 const select=document.getElementById("accent-select");if(select)select.value=valid?key:"default";
 for(const button of document.querySelectorAll(".accent-choice")){
  const k=button.dataset.accent;
  button.setAttribute("aria-pressed",String(k===(valid?key:"default")));
  button.style.setProperty("--swatch",k==="default"?({cyberpunk:"#00e5ff",aurora:"#2dd4bf",zenith:"#4f46e5"}[theme]):accents[k][light?1:0]);
 }
}
export function initAccentStudio(){
 const themeSelect=document.getElementById("premium-theme");
 if(!themeSelect || document.getElementById("accent-select"))return;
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
                const frames = validMode === "cyberpunk" ? [{opacity:.12,transform:"scaleX(.4)"},{opacity:0,transform:"scaleX(1.2)"}] : validMode === "zenith" ? [{opacity:.08},{opacity:0}] : [{opacity:.16,transform:"scale(.8)"},{opacity:0,transform:"scale(1.4)"}];
                const a = veil.animate(frames, {duration:validMode === "aurora" ? 420 : 240,easing:"ease-out"});
                a.onfinish = a.oncancel = () => veil.remove();
            }
            return validMode;
}
