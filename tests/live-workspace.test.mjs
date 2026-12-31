import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkspace, parseActor, extractMetrics, httpsBase, unwrapResult } from '../src/live/workspace.ts';
const id='00000000-0000-4000-8000-000000000001';
const base={userId:id,tenantId:id,studentId:id,employeeId:id,driverId:id};
test('actor workspace only uses the authenticated role and corresponding server-provided identifier',()=>{
  const cases={Student:'/dashboard/student/'+id,Teacher:'/dashboard/teacher/'+id,Driver:'/dashboard/driver/'+id,Parent:'/dashboard/parent/me',Examiner:'/dashboard/examiner',Admin:'/dashboard/admin'};
  for(const [role,path] of Object.entries(cases)) assert.equal(getWorkspace({...base,roles:[role]})?.path,path);
});
test('unlinked, restricted and unsupported actors cannot fall back to a demo or broader workspace',()=>{
  assert.equal(getWorkspace({...base,roles:['Student'],studentId:null}),null);
  assert.equal(getWorkspace({...base,roles:['Admin'],tenantId:null}),null);
  assert.equal(getWorkspace({...base,roles:['Parent'],mustChangePassword:true}),null);
  assert.equal(getWorkspace({...base,roles:['Admin'],isImpersonated:true}),null);
  assert.equal(getWorkspace({...base,roles:['Accountant']}),null);
});
test('malformed actor and failed result envelope are denied',()=>{
  assert.throws(()=>parseActor({userId:'untrusted',roles:['Admin']}));
  assert.throws(()=>parseActor({...base,roles:[]}));
  assert.throws(()=>unwrapResult({isSuccess:false,error:{message:'private'}}));
  assert.deepEqual(unwrapResult({isSuccess:true,value:{records:[]}}),{records:[]});
});
test('missing metrics are unavailable, never invented or treated as zero',()=>{
  const selected=getWorkspace({...base,roles:['Admin']});
  const metrics=extractMetrics(selected,{students:0,ActiveStudents:4,employees:null});
  assert.equal(metrics[0].value,0);
  assert.equal(metrics[1].value,4);
  assert.equal(metrics[2].value,null);
  assert.equal(metrics[3].value,null);
});
test('guardian dashboard counts only data actually returned by the scoped response',()=>{
  const selected=getWorkspace({...base,roles:['Parent']});
  const metrics=extractMetrics(selected,{children:[{},{}],assignments:[],results:[{}]});
  assert.deepEqual(metrics.map(metric=>metric.value),[2,0,1,null]);
});
test('only HTTPS bases without embedded credentials, query or fragments are accepted',()=>{
  for(const url of ['http://school.test','https://u:p@school.test','https://school.test?x=1','https://school.test#x','invalid',undefined]) assert.equal(httpsBase(url),null);
  assert.equal(httpsBase('https://school.test/api/'),'https://school.test/api');
});
