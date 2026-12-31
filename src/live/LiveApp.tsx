import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AuthRequest, exchangeCodeAsync, Prompt, ResponseType } from 'expo-auth-session';
import { StatusBar } from 'expo-status-bar';
import { theme } from '../theme/theme';
import { Actor, extractMetrics, getWorkspace, httpsBase, Metric, parseActor, unwrapResult } from './workspace';

import { LiveCommunication, LiveRequest } from './LiveCommunication';
import { canCommunicate } from './communication';

const identity = httpsBase(process.env.EXPO_PUBLIC_IDENTITY_BASE_URL);
const api = httpsBase(process.env.EXPO_PUBLIC_API_BASE_URL);
const clientId = 'smartschool-mobile';
const redirectUri = 'smartschool://oauth/callback';
type Session = { actor: Actor; accessToken: string; expiresAt: number };
class SessionExpired extends Error {}
async function getLive(path: string, token: string, signal: AbortSignal, method: 'GET'|'POST'|'PATCH' = 'GET', body?: unknown): Promise<unknown> {
  if (!api || !path.startsWith('/') || path.startsWith('//')) throw new Error('School service has not been configured.');
  const response = await fetch(api + path, {
    method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(body === undefined ? {} : {'Content-Type':'application/json'}) },
    ...(body === undefined ? {} : {body:JSON.stringify(body)}),
    signal, redirect: 'error', cache: 'no-store'
  });
  if (response.status === 401) throw new SessionExpired('Your session has expired.');
  if (response.status === 403) throw new Error('Your account does not have access to this workspace.');
  if (response.status === 400 || response.status === 409) throw new Error('The school service rejected this action. Review the current record.');
  if (response.status === 404) throw new Error('Ask your school administrator to link your account.');
  if (!response.ok) throw new Error('The school service is temporarily unavailable.');
  if (response.status === 204) return null;
  const value = await response.json();
  if (value && value.isSuccess === true && !('value' in value)) return null;
  return unwrapResult(value);
}

export function LiveApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [metrics, setMetrics] = useState<Metric[] | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const currentRequest = useRef<AbortController | null>(null);
  const signingIn = useRef(false);
  // Tokens are intentionally memory-only; no access or refresh token is put into AsyncStorage.
  const workspace = session ? getWorkspace(session.actor) : null;

  const signOut = useCallback((message = '') => {
    currentRequest.current?.abort();
    setSession(null);
    setMetrics(null);
    setError(message);
    setRefreshing(false);
  }, []);

  const communicationRequest = useCallback<LiveRequest>(async (path, signal, method, body) => {
    if (!session || Date.now() >= session.expiresAt) {signOut('Session expired. Please sign in again.'); throw new SessionExpired();}
    try {return await getLive(path, session.accessToken, signal, method, body);}
    catch (e) {if (e instanceof SessionExpired && !signal.aborted) signOut('Session expired. Please sign in again.'); throw e;}
  }, [session, signOut]);

  async function signIn() {
    if (signingIn.current || !identity || !api || Platform.OS === 'web') return;
    signingIn.current = true;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    currentRequest.current = controller;
    try {
      const discovery = { authorizationEndpoint: identity + '/connect/authorize', tokenEndpoint: identity + '/connect/token' };
      const request = new AuthRequest({
        clientId, redirectUri, responseType: ResponseType.Code, usePKCE: true,
        prompt: Prompt.Login, scopes: ['openid','profile','email','smartschool.api']
      });
      const result = await request.promptAsync(discovery);
      if (result.type !== 'success') {
        if (result.type === 'error') setError('School sign-in could not be completed.');
        return;
      }
      if (!request.codeVerifier || !result.params.code || result.params.state !== request.state) throw new Error('Invalid sign-in response.');
      const token = await exchangeCodeAsync({
        clientId, redirectUri, code: result.params.code,
        extraParams: { code_verifier: request.codeVerifier }
      }, discovery);
      if (!token.accessToken || !token.expiresIn || token.expiresIn <= 0) throw new Error('Invalid access token response.');
      const expiresAt = Date.now() + token.expiresIn * 1000;
      const actor = parseActor(await getLive('/profiles/me', token.accessToken, controller.signal));
      if (!controller.signal.aborted) setSession({actor, accessToken: token.accessToken, expiresAt});
    } catch {
      if (!controller.signal.aborted) setError('Unable to sign in. Check your connection or contact your school administrator.');
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  }

  async function loadDashboard(current: Session) {
    const selected = getWorkspace(current.actor);
    if (!selected) return;
    if (Date.now() >= current.expiresAt) { signOut('Session expired. Please sign in again.'); return; }
    currentRequest.current?.abort();
    const controller = new AbortController();
    currentRequest.current = controller;
    setRefreshing(true);
    setError('');
    setMetrics(null);
    try {
      const result = await getLive(selected.path, current.accessToken, controller.signal);
      if (!controller.signal.aborted && Date.now() < current.expiresAt) setMetrics(extractMetrics(selected,result));
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof SessionExpired) signOut('Session expired. Please sign in again.');
      else setError(failure instanceof Error ? failure.message : 'Unable to load the dashboard.');
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!session) return;
    void loadDashboard(session);
    const expiry = setTimeout(() => signOut('Session expired. Please sign in again.'), Math.max(0, session.expiresAt-Date.now()));
    return () => { clearTimeout(expiry); currentRequest.current?.abort(); };
  }, [session]);
  useEffect(() => () => currentRequest.current?.abort(), []);

  const name = session?.actor.displayName || [session?.actor.firstName,session?.actor.lastName].filter(Boolean).join(' ') || 'SmartSchool member';
  return <SafeAreaView style={styles.safe}><StatusBar style="dark"/><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.brand}><View style={styles.logo}><Text style={styles.logoText}>F</Text></View><View><Text style={styles.brandTitle}>SmartSchool</Text><Text style={styles.muted}>Fervidex System</Text></View></View>
    {!session ? <View style={styles.card}>
      <Text style={styles.title}>Welcome to SmartSchool</Text>
      <Text style={styles.copy}>Sign in with your school account in the secure identity browser.</Text>
      {Platform.OS === 'web' ? <Text style={styles.copy}>Live sign-in is available in the installed Android or iOS build. Use the school web portal in a browser.</Text> :
       (!identity || !api) ? <Text style={styles.copy}>The school identity and API addresses must be configured before signing in.</Text> :
       <Pressable accessibilityRole="button" disabled={busy} style={[styles.primary,busy && styles.disabled]} onPress={() => void signIn()}><Text style={styles.primaryText}>{busy?'Signing in…':'Sign in with school account'}</Text></Pressable>}
    </View> : <>
      <View style={styles.card}><Text style={styles.muted}>Your account</Text><Text style={styles.title}>{name}</Text>
      <Text style={styles.copy}>{session.actor.roles.join(' · ')}</Text>
      <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => signOut()}><Text style={styles.secondaryText}>Sign out</Text></Pressable></View>
      {session.actor.mustChangePassword ? <View style={styles.card}><Text style={styles.title}>Password update required</Text><Text style={styles.copy}>Update your password through the school identity portal before accessing school records.</Text></View> :
       !workspace ? <View style={styles.card}><Text style={styles.title}>Workspace unavailable</Text><Text style={styles.copy}>This account does not have a supported school dashboard or is not linked to the relevant school record. Contact your administrator.</Text></View> : <>
       <View style={styles.row}><Text style={styles.heading}>{workspace.title}</Text><Pressable accessibilityRole="button" disabled={refreshing} onPress={() => void loadDashboard(session)}><Text style={styles.secondaryText}>{refreshing?'Refreshing…':'Refresh'}</Text></Pressable></View>
       {refreshing && <ActivityIndicator color={theme.colors.primary}/>}
       {metrics && <View style={styles.grid}>{metrics.map(metric => <View key={metric.label} style={styles.metric}><Text style={styles.muted}>{metric.label}</Text><Text style={styles.metricValue}>{metric.value === null ? '—' : metric.value.toLocaleString()}</Text></View>)}</View>}
       </>}
      {api && canCommunicate(session.actor) && <LiveCommunication key={session.actor.userId+":"+session.actor.tenantId} actor={session.actor} accessToken={session.accessToken} apiBase={api} request={communicationRequest}/> }
    </>}
    {!!error && <View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{error}</Text></View>}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:theme.colors.background},content:{padding:22,gap:16},
  brand:{flexDirection:'row',alignItems:'center',gap:12,marginVertical:12},
  logo:{width:48,height:48,borderRadius:12,backgroundColor:theme.colors.primary,alignItems:'center',justifyContent:'center'},
  logoText:{color:'#fff',fontSize:30,fontWeight:'900'},brandTitle:{fontSize:23,fontWeight:'800',color:theme.colors.text},
  muted:{color:theme.colors.muted,fontSize:13},card:{padding:20,backgroundColor:theme.colors.surface,borderRadius:16,borderColor:theme.colors.line,borderWidth:1,gap:10},
  title:{fontSize:24,color:theme.colors.text,fontWeight:'800'},copy:{fontSize:15,lineHeight:22,color:theme.colors.muted},
  primary:{backgroundColor:theme.colors.primary,borderRadius:11,alignItems:'center',padding:14,marginTop:10},
  primaryText:{fontSize:15,fontWeight:'700',color:'#fff'},disabled:{opacity:0.5},secondary:{alignSelf:'flex-start',paddingVertical:8},
  secondaryText:{fontWeight:'700',color:theme.colors.primary,fontSize:14},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  heading:{fontWeight:'800',fontSize:19,color:theme.colors.text,flex:1},grid:{flexDirection:'row',flexWrap:'wrap',gap:10},
  metric:{flexBasis:'48%',flexGrow:1,padding:16,backgroundColor:theme.colors.surface,borderRadius:14,borderWidth:1,borderColor:theme.colors.line,gap:10},
  metricValue:{fontSize:27,fontWeight:'800',color:theme.colors.text},error:{color:theme.colors.danger,fontSize:14,lineHeight:20}
});
