import assert from 'node:assert/strict';
import {localDate,homeworkSummary} from '../src/workspace/workspace.js';
assert.equal(localDate(new Date(2026,11,18,23,59)), '2026-12-18');
assert.deepEqual(homeworkSummary([], '2026-12-18'), {open:0,done:0,overdue:0});
assert.deepEqual(homeworkSummary([{done:false,dueDate:'2026-12-17'},{done:false,dueDate:'2026-12-18'},{done:false,dueDate:null},{done:true,dueDate:'2026-12-17'}], '2026-12-18'),{open:3,done:1,overdue:1});
console.log('Workspace: local calendar, active/completed counts and overdue deadlines OK');
