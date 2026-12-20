'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const csv=require('../../backend/functions/review-lab/csv');
test('批量签发模板保留逗号、引号与中文，导出防表格公式执行',()=>{assert.deepEqual(csv.parse('\uFEFF备注,科目,有效期,名额\r\n"编号,""示例""",内科学,2027-01-01,3\r\n'),[['备注','科目','有效期','名额'],['编号,"示例"','内科学','2027-01-01','3']]);assert.ok(csv.encode([[' =1+1']]).includes("' =1+1"));assert.throws(()=>csv.parse('a,"b'))});
