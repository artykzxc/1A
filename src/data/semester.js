import * as third from './semesters/semester-03.js';
import { calendar } from './academic-calendar.js';
export const semesters = Object.freeze({'2026-2027-03':Object.freeze({id:'2026-2027-03',number:3,year:'2026–2027',half:1,updated:'01.12.2026',calendar,data:third})});
export const activeSemester = semesters['2026-2027-03'];
// Keep existing third-semester records in place; new terms get separate keys.
export function semesterKey(key,id=activeSemester.id){return id==='2026-2027-03'?key:`${key}:${id}`;}
