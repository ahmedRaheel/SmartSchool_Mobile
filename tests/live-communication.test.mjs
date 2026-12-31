import test from 'node:test';
import assert from 'node:assert/strict';
import { canCommunicate, notificationPath, conversationPath, parseNotifications, parseUnread, parseConversations, parseMessages, messageBody } from '../src/live/communication.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor={tenantId:id(1),userId:id(2),roles:['Parent']};
const note={id:id(3),tenantId:id(1),recipientUserId:id(2),title:'School notice',message:'Test',isRead:false};
const conv={conversationId:id(4),tenantId:id(1),title:'Parent teacher',isClosed:false,unreadCount:1};
const msg={messageId:id(5),conversationId:id(4),tenantId:id(1),senderUserId:id(2),message:'Hello'};
test('personal communication requires verified account scope',()=>{
 assert.equal(canCommunicate(actor),true);
 for(const other of [{...actor,tenantId:null},{...actor,isImpersonated:true},{...actor,mustChangePassword:true}]) assert.equal(canCommunicate(other),false);
 assert.equal(notificationPath(actor,'',2),'/communication/notification?tenantId='+id(1)+'&recipientUserId='+id(2)+'&page=2&pageSize=25');
 assert.throws(()=>notificationPath(actor,'/../../other'));
 assert.throws(()=>conversationPath('not-an-id','messages'));
});
test('notification list and badge reject wrong tenant and recipient rather than showing private records',()=>{
 assert.equal(parseNotifications({items:[note],totalCount:1},actor).items.length,1);
 assert.throws(()=>parseNotifications({items:[{...note,recipientUserId:id(9)}],totalCount:1},actor));
 assert.throws(()=>parseNotifications({items:[{...note,tenantId:id(9)}],totalCount:1},actor));
 assert.equal(parseUnread({tenantId:id(1),recipientUserId:id(2),unreadCount:0},actor),0);
 assert.throws(()=>parseUnread({tenantId:id(1),recipientUserId:id(9),unreadCount:1},actor));
});
test('chat records and message bodies are scope checked and bounded',()=>{
 assert.equal(parseConversations([conv],actor)[0].id,id(4));
 assert.throws(()=>parseConversations([{...conv,tenantId:id(9)}],actor));
 assert.equal(parseMessages([msg],actor,id(4))[0].mine,true);
 assert.throws(()=>parseMessages([msg],actor,id(9)));
 assert.deepEqual(messageBody(' hello '),{message:'hello'});
 assert.throws(()=>messageBody('  '));
 assert.throws(()=>messageBody('x'.repeat(5001)));
});
