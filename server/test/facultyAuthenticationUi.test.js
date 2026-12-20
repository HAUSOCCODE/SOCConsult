import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../client/package.json', import.meta.url));
const React = require('react'), { transform } = require('esbuild');
const { uiErrorMessages } = await import('../../client/src/utils/safeUiErrors.js');
const nodes = tree => !tree || typeof tree !== 'object' ? [] : Array.isArray(tree) ? tree.flatMap(nodes) : [tree, ...nodes(tree.props?.children)];
async function load(path, name, imports) {
  let index = 0; const state = [], effects = [];
  const hooks = { useState(initial) { const i = index++; if (!(i in state)) state[i] = initial; return [state[i], value => state[i] = value]; }, useRef(initial) { const i = index++; return state[i] ??= { current: initial }; }, useEffect(fn) { effects.push(fn); }, createContext: () => ({ Provider: 'provider' }), useContext: () => ({}) };
  const raw = await readFile(new URL(`../../client/src/${path}`, import.meta.url), 'utf8');
  const body = raw.replace(/^import[\s\S]*?from\s+["'][^"']+["'];?/gm, '').replaceAll('export default function', 'function').replaceAll('export function', 'function').replaceAll('export const', 'const');
  const code = (await transform(body, { loader: 'jsx' })).code;
  const deps = { ...hooks, uiErrorMessages, ...imports };
  const Component = new Function('React', ...Object.keys(deps), `${code}; return ${name};`)(React, ...Object.values(deps));
  return { render(props) { index = 0; effects.length = 0; return Component(props); }, effects };
}
test('Faculty form preserves exact password, prevents same-tick submits, and waits for session hydration', async () => {
  let loading = true, calls = 0, finish; const navigations = [];
  const h = await load('components/auth/AuthPageContent.jsx', 'AuthPageContent', { useParams: () => ({}), useLocation: () => ({ state: null }), useNavigate: () => value => navigations.push(value), useAuth: () => ({ loading, login: async (role, credentials) => { calls++; assert.equal(role, 'faculty'); assert.equal(credentials.password, ' initial '); await new Promise(resolve => finish = resolve); return { role: 'faculty' }; } }), Link: 'link', Navigate: 'navigate', Brand: 'brand', ArrowLeft: 'icon', Eye: 'icon', EyeOff: 'icon' });
  const render = () => h.render({ role: 'faculty' });
  let tree = render(); const inputs = nodes(tree).filter(n => n.type === 'input');
  inputs[0].props.onChange({ target: { value: 'OFFICIAL@HAU.EDU.PH' } }); tree = render();
  nodes(tree).filter(n => n.type === 'input')[1].props.onChange({ target: { value: ' initial ' } });
  const submit = () => nodes(render()).find(n => n.type === 'form').props.onSubmit({ preventDefault() {} });
  await submit(); assert.equal(calls, 0); loading = false;
  const first = submit(); await submit(); assert.equal(calls, 1); finish(); await first; assert.deepEqual(navigations, ['/faculty/dashboard']);
});

test('Student form renders neutral credential failures, preserves operational messages and prevents duplicate submissions', async () => {
  let status = 401, finish, calls = 0;
  const h = await load('components/auth/AuthPageContent.jsx', 'AuthPageContent', {
    useParams: () => ({}), useLocation: () => ({ state: null }), useNavigate: () => () => assert.fail('Failed login must not navigate'),
    useAuth: () => ({ loading: false, login: async (_role, credentials) => {
      calls++; assert.equal(credentials.password, ' exact password ');
      await new Promise(resolve => finish = resolve);
      throw Object.assign(new Error(status === 401 ? 'Account not found: PRIVATE' : 'Please try again later.'), { status });
    } }), Link: 'link', Navigate: 'navigate', Brand: 'brand', ArrowLeft: 'icon', Eye: 'icon', EyeOff: 'icon',
  });
  const render = () => h.render({ role: 'student' });
  nodes(render()).filter(n => n.type === 'input')[1].props.onChange({ target: { value: ' exact password ' } });
  const submit = () => nodes(render()).find(n => n.type === 'form').props.onSubmit({ preventDefault() {} });
  const first = submit(); await submit(); assert.equal(calls, 1); finish(); await first;
  assert.match(JSON.stringify(render()), /Invalid email or password/);
  assert.doesNotMatch(JSON.stringify(render()), /Account not found|PRIVATE/);
  for (status of [429, 503]) {
    const pending = submit(); finish(); await pending;
    assert.match(JSON.stringify(render()), /Please try again later/);
  }
});
test('every role learns once why its session ended', async () => {
  const storage = new Map(); globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  try {
    for (const role of ['student', 'faculty', 'dean']) for (const [reason, title] of [['session', 'Session Expired'], ['inactive', 'Account Inactive'], [null, null]]) {
      if (reason) storage.set('socconsult_session_ended', reason);
      const h = await load('components/auth/AuthPageContent.jsx', 'AuthPageContent', { useParams: () => ({}), useLocation: () => ({ state: null }), useNavigate: () => () => {}, useAuth: () => ({ loading: false }), Link: 'link', Navigate: 'navigate', Brand: 'brand', ArrowLeft: 'icon', Eye: 'icon', EyeOff: 'icon' });
      h.render({ role }); h.effects.forEach(effect => effect());
      const text = JSON.stringify(h.render({ role }));
      assert.equal(/Forgot your password\?.*Contact the Dean's office\./.test(text), role !== 'dean');
      if (title) { assert.ok(text.includes(title) && text.includes(uiErrorMessages[reason]), `${role} ${reason}`); assert.equal(storage.size, 0); }
      else assert.doesNotMatch(text, /Session Expired|Account Inactive/);
    }
  } finally { delete globalThis.sessionStorage; }
});
test('a failed session check only signs out when the server refuses the account', async () => {
  const storage = new Map(); globalThis.sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }; globalThis.localStorage = { removeItem() {} };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const user = { id: 'dean-id', role: 'dean' }; let failure;
  const api = async () => { if (failure) throw Object.assign(new Error('failed'), failure); return { user }; };
  const check = async h => { h.render({}); h.effects[0](); await new Promise(resolve => setImmediate(resolve)); return h.render({}).props.value; };
  try {
    for (failure of [{}, { status: 500 }, { status: 503 }, { status: 429 }]) {
      storage.set('consultio_token', 'session');
      const h = await load('context/AuthContext.jsx', 'AuthProvider', { api });
      let value = await check(h);
      assert.equal(storage.get('consultio_token'), 'session', 'a temporary problem keeps the session');
      assert.equal(value.sessionUnchecked, true); assert.equal(value.loading, false); assert.equal(value.user, null);
      failure = undefined; value.retrySession(); value = await check(h);
      assert.deepEqual(value.user, user); assert.equal(value.sessionUnchecked, false);
    }
    failure = { status: 403 };
    const value = await check(await load('context/AuthContext.jsx', 'AuthProvider', { api }));
    assert.equal(storage.has('consultio_token'), false); assert.equal(storage.get('socconsult_session_ended'), 'inactive'); assert.equal(value.sessionUnchecked, false);
  } finally { delete globalThis.sessionStorage; delete globalThis.localStorage; delete globalThis.window; }
});
test('a page that could not check the session offers a retry instead of the login page', async () => {
  let auth = { user: null, loading: false, sessionUnchecked: true, retrySession() {} };
  const route = await load('components/ProtectedRoute.jsx', 'ProtectedRoute', { useAuth: () => auth, useLocation: () => ({ pathname: '/student/calendar', search: '', hash: '' }), Navigate: 'navigate', Outlet: 'outlet', ErrorState: 'error-state' });
  let tree = nodes(route.render({ role: 'student' }));
  assert.equal(tree.find(n => n.type === 'error-state').props.onRetry, auth.retrySession); assert.ok(!tree.some(n => n.type === 'navigate'));
  auth = { user: null, loading: false, sessionUnchecked: false }; tree = nodes(route.render({ role: 'student' }));
  assert.equal(tree.find(n => n.type === 'navigate').props.to, '/student/login');
});
test('Faculty recommendation persists across hydration and clears after password change and logout', async () => {
  const storage = new Map(); globalThis.sessionStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }; globalThis.localStorage = { removeItem() {} };
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const user = { id: 'faculty-id', role: 'faculty' }; let loginCalls = 0;
  const api = async path => path === '/auth/login/faculty' ? (loginCalls++, { user, token: 'session', recommendPasswordChange: true }) : { user };
  try {
    const h = await load('context/AuthContext.jsx', 'AuthProvider', { api });
    await h.render({}).props.value.login('faculty', {});
    assert.equal(h.render({}).props.value.recommendPasswordChange, true);
    const refreshed = await load('context/AuthContext.jsx', 'AuthProvider', { api }); refreshed.render({}); refreshed.effects[0](); await new Promise(resolve => setImmediate(resolve));
    assert.equal(refreshed.render({}).props.value.recommendPasswordChange, true); assert.equal(loginCalls, 1);
    refreshed.render({}).props.value.clearPasswordRecommendation(); assert.equal(refreshed.render({}).props.value.recommendPasswordChange, false);
    await refreshed.render({}).props.value.login('faculty', {}); await refreshed.render({}).props.value.logout(); assert.equal(storage.size, 0); assert.equal(refreshed.render({}).props.value.user, null);
    const layout = await load('layouts/FacultyLayout.jsx', 'FacultyLayout', { useAuth: () => ({ user, recommendPasswordChange: true }), useLocation: () => ({}), Link: 'link', Navigate: 'navigate', RoleLayout: 'layout', legacyFacultyDestination() {}, Bell: 0, CalendarClock: 0, CalendarDays: 0, ClipboardList: 0, History: 0, LayoutDashboard: 0, UserRound: 0, FileBarChart: 0 });
    const tree = layout.render(); assert.equal(nodes(tree).find(n => n.type === 'link').props.to, '/faculty/account'); assert.ok(nodes(tree).some(n => n.type === 'layout'));
  } finally { delete globalThis.sessionStorage; delete globalThis.localStorage; delete globalThis.window; }
});
