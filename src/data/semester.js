import * as third from './semesters/semester-03.js';
import {calendar} from './academic-calendar.js';
import state from './active.json' with {type:'json'};
import {compileSemester} from './academic-package.js';

const original=Object.freeze({id:'2026-2027-03',number:3,year:'2026–2027',course:2,half:1,updated:'01.12.2026',
    institution:'МУКР',program:'ПИ',groups:{1:'ПИоч-1-25',2:'ПИоч-2-25'},calendar,data:third});
export const preview=!!state.preview;
export const catalogs=state.catalog??{};
export const activeSemester=state.package?compileSemester(state.package):original;
// A previous revision may have added a subject before rollback. Its public
// label is sufficient to address the records even when it has no more rows.
if(state.package)activeSemester.data.S={...catalogs[activeSemester.id],...activeSemester.data.S};
export const semesters=Object.freeze({[original.id]:original,[activeSemester.id]:activeSemester});
export const groupLabel=id=>activeSemester.groups[id]??'Группа уточняется';
export const hasSchedule=activeSemester.data.E.length>0;
export const hasPackage=!!state.package;
export function semesterKey(key,id=activeSemester.id){return id===original.id?key:`${key}:${id}`;}
