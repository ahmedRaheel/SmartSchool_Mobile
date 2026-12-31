import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { theme } from '../theme/theme';
import type { Actor } from './workspace';
import { Conversation, Message, NotificationPage, conversationPath, messageBody, notificationPath,
  parseConversations, parseMessages, parseNotifications, parseUnread } from './communication';

export type LiveRequest = (path:string, signal:AbortSignal, method?:'GET'|'POST'|'PATCH', body?:unknown) => Promise<unknown>;
type Props = { actor:Actor; apiBase:string; accessToken:string; request:LiveRequest };
const formatTime = (value:string) => {const date=new Date(value);return Number.isNaN(date.getTime())?'':date.toLocaleString();};

export function LiveCommunication({actor,apiBase,accessToken,request}:Props) {
  const [tab,setTab]=useState<'inbox'|'messages'>('inbox');
  const [page,setPage]=useState(1);
  const [notifications,setNotifications]=useState<NotificationPage|null>(null);
  const [unread,setUnread]=useState<number|null>(null);
  const [conversations,setConversations]=useState<Conversation[]|null>(null);
  const [selected,setSelected]=useState<string|null>(null);
  const [messages,setMessages]=useState<Message[]|null>(null);
  const [draft,setDraft]=useState('');
  const [error,setError]=useState('');
  const [actionError,setActionError]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(false);
  const [foreground,setForeground]=useState(AppState.currentState==='active');
  const [online,setOnline]=useState(false);
  const locked=useRef(false);
  const requestRef=useRef<AbortController|null>(null);
  const actionRef=useRef<AbortController|null>(null);
  const refresh=useCallback(async()=>{
    if(requestRef.current || !foreground) return;
    const controller=new AbortController();requestRef.current=controller;setLoading(true);
    try {
      if(tab==='inbox'){
        const [list,badge]=await Promise.all([request(notificationPath(actor,'',page),controller.signal),request(notificationPath(actor,'/unread-count'),controller.signal)]);
        if(!controller.signal.aborted){setNotifications(parseNotifications(list,actor));setUnread(parseUnread(badge,actor));}
      }else{
        const list=parseConversations(await request('/communication/chat/conversations',controller.signal),actor);
        if(controller.signal.aborted)return;
        setConversations(list);
        if(selected){
          if(!list.some(c=>c.id===selected)){setSelected(null);setMessages(null);throw new Error('Conversation is no longer available.');}
          const result=parseMessages(await request(conversationPath(selected,'messages'),controller.signal),actor,selected);
          if(!controller.signal.aborted)setMessages(result);
        }
      }
      if(!controller.signal.aborted)setError('');
    }catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:'Communication is unavailable.');}}
    finally{if(requestRef.current===controller){requestRef.current=null;setLoading(false);}}
  },[actor,request,tab,page,selected,foreground]);

  useEffect(()=>{const sub=AppState.addEventListener('change',s=>setForeground(s==='active'));return()=>sub.remove();},[]);
  useEffect(()=>{
    void refresh();
    const interval=setInterval(()=>void refresh(),15000);
    return()=>{clearInterval(interval);requestRef.current?.abort();requestRef.current=null;};
  },[refresh]);
  useEffect(()=>()=>actionRef.current?.abort(),[]);
  useEffect(()=>{
    if(!foreground)return;
    const root=apiBase.replace(/\/api\/?$/,'');
    const hub=new HubConnectionBuilder().withUrl(root+(tab==='inbox'?'/hubs/notifications':'/hubs/chat'),{accessTokenFactory:()=>accessToken})
      .withAutomaticReconnect([0,2000,5000,10000,30000]).configureLogging(LogLevel.None).build();
    let disposed=false;
    const joined=async()=>{
      if(disposed)return;
      try{if(tab==='messages'&&selected)await hub.invoke('JoinConversation',selected);if(!disposed){setOnline(true);void refresh();}}
      catch{if(!disposed)setOnline(false);}
    };
    hub.on(tab==='inbox'?'NotificationReceived':'MessageReceived',()=>void refresh());
    hub.onreconnecting(()=>{if(!disposed)setOnline(false);});
    hub.onreconnected(()=>void joined());
    hub.onclose(()=>{if(!disposed)setOnline(false);});
    void hub.start().then(joined).catch(()=>{if(!disposed)setOnline(false);});
    return()=>{disposed=true;setOnline(false);void hub.stop();};
  },[apiBase,accessToken,tab,selected,foreground,refresh]);

  async function action(path:string,method:'POST'|'PATCH',body?:unknown,after?:()=>void,uncertain=false){
    if(locked.current)return;
    locked.current=true;setBusy(true);setActionError('');
    const controller=new AbortController();actionRef.current=controller;
    try{await request(path,controller.signal,method,body);if(!controller.signal.aborted){after?.();await refresh();}}
    catch(e){if(!controller.signal.aborted)setActionError(uncertain?'Message delivery could not be confirmed. Refresh the conversation before sending again.':e instanceof Error?e.message:'Action failed.');}
    finally{locked.current=false;if(!controller.signal.aborted)setBusy(false);}
  }
  const conversation=conversations?.find(c=>c.id===selected);
  return <View style={styles.section}>
    <View style={styles.row}><Text style={styles.heading}>Communication</Text><Text style={styles.muted}>{online?'Live connected':foreground?'Refreshes every 15s':'Paused'}</Text></View>
    <View style={styles.row}>
      <Pressable disabled={busy} style={[styles.tab,tab==='inbox'&&styles.active]} onPress={()=>{setTab('inbox');setError('');setActionError('');}}><Text style={styles.label}>Notifications {unread===null?'':('('+unread+')')}</Text></Pressable>
      <Pressable disabled={busy} style={[styles.tab,tab==='messages'&&styles.active]} onPress={()=>{setTab('messages');setError('');setActionError('');}}><Text style={styles.label}>Messages</Text></Pressable>
    </View>
    <View style={styles.row}><Pressable disabled={loading||busy} onPress={()=>void refresh()}><Text style={styles.link}>Refresh</Text></Pressable>{loading&&<ActivityIndicator color={theme.colors.primary}/>}</View>
    {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!!actionError&&<Text accessibilityRole="alert" style={styles.error}>{actionError}</Text>}
    {tab==='inbox'?<>
      <Pressable disabled={busy||unread===null||unread===0} onPress={()=>void action(notificationPath(actor,'/read-all'),'PATCH')}><Text style={styles.link}>Mark all read</Text></Pressable>
      {notifications?.items.length===0&&!error&&<Text style={styles.muted}>No notifications.</Text>}
      {notifications?.items.map(n=><View key={n.id} style={[styles.card,!n.isRead&&styles.unread]}><Text style={styles.title}>{n.title}</Text><Text style={styles.copy}>{n.message}</Text><Text style={styles.muted}>{formatTime(n.occurredAt)}</Text>{!n.isRead&&<Pressable disabled={busy} onPress={()=>void action(notificationPath(actor,'/'+n.id+'/read'),'PATCH')}><Text style={styles.link}>Mark as read</Text></Pressable>}</View>)}
      {notifications&&<View style={styles.row}><Pressable disabled={page<=1||busy||loading} onPress={()=>{setNotifications(null);setPage(p=>p-1);}}><Text style={styles.link}>Previous</Text></Pressable><Text style={styles.muted}>Page {page}</Text><Pressable disabled={page*25>=notifications.totalCount||busy||loading} onPress={()=>{setNotifications(null);setPage(p=>p+1);}}><Text style={styles.link}>Next</Text></Pressable></View>}
    </>:<>
      {!selected?<>{conversations?.length===0&&!error&&<Text style={styles.muted}>No conversations yet. Start one in the school web portal.</Text>}{conversations?.map(c=><Pressable key={c.id} style={styles.card} disabled={busy} onPress={()=>{setSelected(c.id);setMessages(null);setDraft('');setActionError('');}}><Text style={styles.title}>{c.title}{c.unreadCount?' ('+c.unreadCount+' unread)':''}</Text><Text style={styles.copy} numberOfLines={2}>{c.lastMessage||'No messages yet'}</Text></Pressable>)}</>:<>
        <Pressable disabled={busy} onPress={()=>{setSelected(null);setMessages(null);setDraft('');setActionError('');}}><Text style={styles.link}>All conversations</Text></Pressable>
        <Text style={styles.title}>{conversation?.title??'Conversation'}</Text>
        {conversation&&conversation.unreadCount>0&&<Pressable disabled={busy||!messages} onPress={()=>void action(conversationPath(selected,'read'),'POST')}><Text style={styles.link}>Mark conversation read</Text></Pressable>}
        {messages?.length===0&&!error&&<Text style={styles.muted}>No messages yet.</Text>}
        {messages?.map(m=><View key={m.id} style={[styles.card,m.mine&&styles.mine]}><Text style={styles.title}>{m.mine?'You':m.sender}</Text><Text style={styles.copy}>{m.message}</Text><Text style={styles.muted}>{formatTime(m.sentAt)}</Text></View>)}
        {conversation?.isClosed?<Text style={styles.muted}>This conversation is closed.</Text>:conversation&&messages!==null&&!error&&<>
          <TextInput accessibilityLabel="Message" value={draft} onChangeText={setDraft} maxLength={5000} multiline placeholder="Write a message" editable={!busy} style={styles.input}/>
          <Pressable disabled={busy||!draft.trim()} style={[styles.send,(busy||!draft.trim())&&styles.disabled]} onPress={()=>void action(conversationPath(selected,'messages'),'POST',messageBody(draft),()=>setDraft(''),true)}><Text style={styles.sendText}>{busy?'Sending…':'Send message'}</Text></Pressable>
        </>}
      </>}
    </>}
  </View>;
}
const styles=StyleSheet.create({
 section:{gap:12},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},heading:{fontSize:19,fontWeight:'800',color:theme.colors.text},
 muted:{fontSize:12,color:theme.colors.muted},tab:{flex:1,padding:12,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.line},active:{borderColor:theme.colors.primary,backgroundColor:theme.colors.primarySoft},
 label:{fontSize:14,fontWeight:'700',color:theme.colors.text},link:{color:theme.colors.primary,fontWeight:'700',paddingVertical:8},error:{color:theme.colors.danger,fontSize:14},
 card:{gap:6,padding:14,borderRadius:12,backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.line},unread:{borderColor:theme.colors.primary},mine:{backgroundColor:theme.colors.primarySoft,marginLeft:18},
 title:{fontWeight:'700',fontSize:15,color:theme.colors.text},copy:{fontSize:14,lineHeight:21,color:theme.colors.text},input:{padding:14,borderRadius:12,borderWidth:1,borderColor:theme.colors.line,backgroundColor:theme.colors.surface,minHeight:72,color:theme.colors.text},send:{backgroundColor:theme.colors.primary,padding:14,borderRadius:12,alignItems:'center'},sendText:{fontSize:15,fontWeight:'700',color:'#fff'},disabled:{opacity:.5}
});
