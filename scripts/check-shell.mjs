import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROUTES,routeFromHash} from '../src/core/app-shell.js';
assert.equal(routeFromHash(''),'schedule');
for(const key of Object.keys(ROUTES))assert.equal(routeFromHash('#'+key),key);
for(const bad of ['#nope','#__proto__','#constructor','#tasks/other'])assert.equal(routeFromHash(bad),'schedule');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const key of Object.keys(ROUTES)){
 assert.equal([...html.matchAll(new RegExp(`id="screen-${key}"`,'g'))].length,1);
 assert.equal([...html.matchAll(new RegExp(`data-route="${key}"`,'g'))].length,1);
}
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
for(const id of ['list','smart-panel','academic-dashboard-page','smart-widgets','student-tools','subject-stats','premium-theme','backup-center','widget-settings-host'])assert.ok(ids.includes(id));
console.log('Application Shell: routes, fallback, unique screen targets and preserved integration IDs OK');
