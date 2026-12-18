import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, jest, spyOn, test } from 'bun:test';
import { Window } from 'happy-dom';
import { OpenCode } from '@opencode/client';

import type { ProjectFileSearchHit } from '@/lib/opencode/client';
import type { FileMentionHandle } from './FileMentionAutocomplete';

let FileMentionAutocomplete: typeof import('./FileMentionAutocomplete')['FileMentionAutocomplete'];
let I18nProvider: typeof import('@/lib/i18n')['I18nProvider'];
let SyncProvider: typeof import('@/sync/sync-context')['SyncProvider'];
let RuntimeAPIContext: typeof import('@/contexts/runtimeAPIContext')['RuntimeAPIContext'];
let apis: React.ContextType<typeof RuntimeAPIContext>;
let dom: Window;
let root: Root;
let host: HTMLDivElement;
let restore: Array<() => void>;
let searches: Array<{ query: string; type: string; toggled: boolean; signal?: AbortSignal; resolve: (hits: ProjectFileSearchHit[]) => void }>;
let picked: string[];
let fetchMock: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
const globals = new Map<string, PropertyDescriptor | undefined>();
const directory = '/mention-test';
const sdk = OpenCode.make({ baseUrl: 'http://mention.test', fetch: () => new Promise<Response>(() => undefined) });
const DEBOUNCE_MS = 180;

beforeEach(async () => {
  dom = new Window({ url: 'http://localhost' });
  const values = {
    window: dom, document: dom.document, navigator: dom.navigator,
    localStorage: dom.localStorage, sessionStorage: dom.sessionStorage,
    Node: dom.Node, Element: dom.Element, HTMLElement: dom.HTMLElement,
    HTMLInputElement: dom.HTMLInputElement, HTMLButtonElement: dom.HTMLButtonElement,
    SVGElement: dom.SVGElement, Document: dom.Document, ShadowRoot: dom.ShadowRoot,
    Event: dom.Event, MouseEvent: dom.MouseEvent, PointerEvent: dom.PointerEvent,
    KeyboardEvent: dom.KeyboardEvent, CustomEvent: dom.CustomEvent,
    MutationObserver: dom.MutationObserver, ResizeObserver: dom.ResizeObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
    cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom), IS_REACT_ACT_ENVIRONMENT: true,
  };
  for (const [name, value] of Object.entries(values)) {
    globals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  // Keep unrelated bootstrap requests pending.
  fetchMock = spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => undefined));
  ({ I18nProvider } = await import('@/lib/i18n'));
  ({ SyncProvider } = await import('@/sync/sync-context'));
  ({ RuntimeAPIContext } = await import('@/contexts/runtimeAPIContext'));
  ({ FileMentionAutocomplete } = await import('./FileMentionAutocomplete'));
  const { createWebAPIs } = await import('../../../../web/src/api/index');
  apis = createWebAPIs();
  const { useFileSearchStore } = await import('@/stores/useFileSearchStore');
  const { useConfigStore } = await import('@/stores/useConfigStore');
  const { useDirectoryStore } = await import('@/stores/useDirectoryStore');
  const { useUIStore } = await import('@/stores/useUIStore');
  const { useGuestsStore } = await import('@/lib/guests/store');
  const priorGuests = useGuestsStore.getState();
  const priorSearch = useFileSearchStore.getState();
  const priorConfig = useConfigStore.getState();
  const priorDirectory = useDirectoryStore.getState();
  const priorUI = useUIStore.getState();
  restore = [
    () => fetchMock.mockRestore(),
    () => useFileSearchStore.setState(priorSearch),
    () => useConfigStore.setState(priorConfig),
    () => useDirectoryStore.setState(priorDirectory),
    () => useUIStore.setState(priorUI),
    () => useGuestsStore.setState(priorGuests, true),
  ];
  searches = [];
  picked = [];
  useDirectoryStore.setState({ currentDirectory: directory });
  useUIStore.setState({ isMobile: false });
  useConfigStore.setState({ agents: [] });
  useFileSearchStore.setState({
    invalidateDirectory: () => undefined,
    searchFiles: (_directory, query, _limit, options) => new Promise<ProjectFileSearchHit[]>((resolve) => {
      searches.push({ query, type: options?.type ?? 'file', toggled: options?.includeHidden !== undefined, signal: options?.signal, resolve });
    }),
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  const { createRoot } = await import('react-dom/client');
  root = createRoot(host);
  jest.useFakeTimers();
  dom.setTimeout = globalThis.setTimeout;
  dom.clearTimeout = globalThis.clearTimeout;
});

afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
  restore.forEach((undo) => undo());
  host.remove();
  await dom.happyDOM.close();
  for (const [name, descriptor] of globals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
  globals.clear();
});

const handle = React.createRef<FileMentionHandle>();

let mentioned: string[] = [];

const type = (searchQuery: string, onSkillSelect?: (name: string, service?: string) => void) => act(async () => root.render(
  <SyncProvider sdk={sdk} directory="">
    <I18nProvider>
      <RuntimeAPIContext.Provider value={apis}>
        <FileMentionAutocomplete
          ref={handle}
          searchQuery={searchQuery}
          onClose={() => undefined}
          onSkillSelect={onSkillSelect}
          onFileSelect={(file) => picked.push(file.relativePath ?? file.path)}
          onExtensionMentionSelect={(mention) => mentioned.push(mention.id)}
        />
      </RuntimeAPIContext.Provider>
    </I18nProvider>
  </SyncProvider>,
));

const settleDebounce = () => act(async () => {
  jest.advanceTimersByTime(DEBOUNCE_MS);
});

const hit = (relativePath: string): ProjectFileSearchHit => ({
  name: relativePath.split('/').pop() ?? relativePath,
  path: `${directory}/${relativePath}`,
  relativePath,
});

/** Answers the file and folder searches sent for `query`. */
const answer = (query: string, files: string[]) => act(async () => {
  const sent = searches.filter((search) => search.query === query);
  expect(sent.map((search) => search.type).sort()).toEqual(['directory', 'file', 'file']);
  for (const search of sent) search.resolve(search.type === 'file' ? files.map(hit) : []);
});

/** Answers only OpenCode's index for `query`; the toggles' file search stays open. */
const answerIndexed = (query: string, files: string[]) => act(async () => {
  for (const search of searches) {
    if (search.query !== query) continue;
    if (search.type === 'directory') search.resolve([]);
    else if (!search.toggled) search.resolve(files.map(hit));
  }
});

/** Answers the toggles' file search for `query`. */
const answerToggled = (query: string, files: string[]) => act(async () => {
  searches.find((search) => search.query === query && search.type === 'file' && search.toggled)?.resolve(files.map(hit));
});

const press = (key: string) => act(async () => handle.current?.handleKeyDown(key));

// A file row names its path in its label; the text holds it twice, once for measuring.
const pathOf = (row: Element | null) => row?.querySelector('[aria-label]')?.getAttribute('aria-label') ?? null;
const rows = () => Array.from(host.querySelectorAll('.cursor-pointer')).map(pathOf);
const selectedRow = () => pathOf(host.querySelector('.bg-interactive-selection'));
const spinner = () => host.querySelector('[data-spinner]');
const empty = () => host.textContent?.includes('No matches found') ?? false;
const busy = () => host.querySelector('[data-mention-list]')?.getAttribute('aria-busy') === 'true';

test('the first query shows one loading row, and says nothing matched only once its search answers', async () => {
  await type('zz');
  expect(spinner()).not.toBeNull();
  expect(empty()).toBe(false);

  await settleDebounce();
  expect(spinner()).not.toBeNull();
  expect(empty()).toBe(false);

  await answer('zz', []);
  expect(spinner()).toBeNull();
  expect(empty()).toBe(true);
});

test('rows of the last answer stay while the next query searches, then give way to its answer', async () => {
  await type('ap');
  await settleDebounce();
  await answer('ap', ['src/app.ts', 'src/map.ts']);
  expect(rows()).toEqual(['src/app.ts', 'src/map.ts']);
  expect(busy()).toBe(false);

  // Typed on: the rows hold, marked busy, through the debounce and the search.
  await type('app');
  expect(rows()).toEqual(['src/app.ts', 'src/map.ts']);
  expect(busy()).toBe(true);
  expect(spinner()).toBeNull();
  await settleDebounce();
  expect(rows()).toEqual(['src/app.ts', 'src/map.ts']);
  expect(busy()).toBe(true);

  await answer('app', ['src/app.ts', 'src/apple.ts']);
  expect(rows()).toEqual(['src/app.ts', 'src/apple.ts']);
  expect(busy()).toBe(false);

  // An answer of nothing replaces the rows with "no matches", never a spinner first.
  await type('appz');
  expect(rows()).toEqual(['src/app.ts', 'src/apple.ts']);
  await settleDebounce();
  expect(spinner()).toBeNull();
  await answer('appz', []);
  expect(rows()).toEqual([]);
  expect(empty()).toBe(true);
});

test('files from the index show while the search behind the toggles still runs, and its rows join later', async () => {
  await type('ap');
  await settleDebounce();
  await answerIndexed('ap', ['src/app.ts']);
  expect(rows()).toEqual(['src/app.ts']);
  expect(busy()).toBe(false);

  await answerToggled('ap', ['src/app.ts', '.config/app.json']);
  expect(rows()).toEqual(['src/app.ts', '.config/app.json']);
});

test('an empty index answer keeps searching until the search behind the toggles answers', async () => {
  await type('ap');
  await settleDebounce();
  await answerIndexed('ap', []);
  expect(spinner()).not.toBeNull();
  expect(empty()).toBe(false);

  await answerToggled('ap', ['.config/app.json']);
  expect(rows()).toEqual(['.config/app.json']);
});

test('rows that join later keep the selection on the row the keyboard moved to', async () => {
  await type('ap');
  await settleDebounce();
  await answerIndexed('ap', ['src/app.ts', 'src/map.ts']);
  await press('ArrowDown');
  expect(selectedRow()).toBe('src/map.ts');

  // The joining row ranks above the selected one, which moves down with it.
  await answerToggled('ap', ['src/app.ts', 'src/map.ts', 'ap.json']);
  expect(rows()).toEqual(['ap.json', 'src/app.ts', 'src/map.ts']);
  expect(selectedRow()).toBe('src/map.ts');
  await press('Enter');
  expect(picked).toEqual(['src/map.ts']);
});

test('rows that join later keep the selection on the row the mouse is on', async () => {
  await type('ap');
  await settleDebounce();
  await answerIndexed('ap', ['src/app.ts', 'src/map.ts']);
  await act(async () => {
    host.querySelectorAll('.cursor-pointer')[1]?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
  });
  expect(selectedRow()).toBe('src/map.ts');

  await answerToggled('ap', ['src/app.ts', 'src/map.ts', 'ap.json']);
  expect(selectedRow()).toBe('src/map.ts');
});

test('an arrow press before the first answer does not keep later rows out', async () => {
  await type('ap');
  await settleDebounce();
  await answer('ap', ['src/ap.ts']);
  await type('app');
  await press('ArrowDown');
  await settleDebounce();

  await answerIndexed('app', ['src/app.ts']);
  await answerToggled('app', ['src/app.ts', '.config/app.json']);
  expect(rows()).toEqual(['src/app.ts', '.config/app.json']);
  expect(selectedRow()).toBe('src/app.ts');
});

test('an answer to an older query never shows as the newer one\'s', async () => {
  await type('ab');
  await settleDebounce();
  await type('abc');
  await settleDebounce();
  await answer('ab', ['src/ab.ts']);
  expect(rows()).toEqual([]);
  expect(spinner()).not.toBeNull();

  await answer('abc', ['src/abc.ts']);
  expect(rows()).toEqual(['src/abc.ts']);
});

test('a new letter stops the previous query\'s walk, and closing the list stops the last one', async () => {
  await type('ab');
  await settleDebounce();
  const walkOf = (query: string) => searches.find((search) => search.query === query && search.toggled && search.type === 'file')?.signal;
  expect(walkOf('ab')?.aborted).toBe(false);

  await type('abc');
  await settleDebounce();
  expect(walkOf('ab')?.aborted).toBe(true);
  expect(walkOf('abc')?.aborted).toBe(false);

  await act(async () => root.render(<div />));
  expect(walkOf('abc')?.aborted).toBe(true);
});

test('the keyboard keeps its row while results update, and Enter picks the row it shows', async () => {
  await type('ap');
  await settleDebounce();
  await answer('ap', ['src/app.ts', 'src/map.ts']);
  await press('ArrowDown');
  expect(selectedRow()).toBe('src/map.ts');

  await type('app');
  await settleDebounce();
  expect(selectedRow()).toBe('src/map.ts');
  await press('Enter');
  expect(picked).toEqual(['src/map.ts']);

  // A new answer starts at its best match.
  await answer('app', ['src/app.ts', 'src/apple.ts']);
  expect(selectedRow()).toBe('src/app.ts');
  await press('ArrowDown');
  await press('Enter');
  expect(picked).toEqual(['src/map.ts', 'src/apple.ts']);
});

test('an extension\'s rows leave a list held for a pending search once its folders stop covering the composer\'s directory', async () => {
  mentioned = [];
  const { useGuestsStore } = await import('@/lib/guests/store');
  const tracker = (folders: string[]) => ({
    id: 'tracker', name: 'Tracker', icon: 'apps', capabilities: { requested: [], granted: [] }, mentions: { label: 'Issues' }, folders,
  });
  useGuestsStore.setState({ guests: [tracker([directory])] });
  fetchMock.mockImplementation((input) => (String(input).includes('/api/guests/mentions/search')
    ? Promise.resolve(new Response(JSON.stringify({ groups: [{ guestId: 'tracker', label: 'Issues', items: [{ id: 'ISSUE-1', title: 'Fix the app' }] }] }), { headers: { 'Content-Type': 'application/json' } }))
    : new Promise<Response>(() => undefined)));
  const shownIssue = () => host.textContent?.includes('Fix the app') ?? false;

  await type('ap');
  await settleDebounce();
  await answer('ap', ['src/app.ts']);
  expect(shownIssue()).toBe(true);

  // A new letter holds the rows while it searches; the folder list changes meanwhile.
  await type('app');
  expect(busy()).toBe(true);
  await act(async () => useGuestsStore.setState({ guests: [tracker(['/elsewhere'])] }));
  expect(busy()).toBe(true);
  expect(shownIssue()).toBe(false);
  await press('ArrowDown');
  await press('ArrowDown');
  await press('Enter');
  expect(mentioned).toEqual([]);
  expect(picked).toEqual(['src/app.ts']);
});

test('VOS skill mentions keep their selection while file search settles', async () => {
  const selected: Array<[string, string | undefined]> = [];
  const onSkillSelect = (name: string, service?: string) => { selected.push([name, service]); };
  await type('HybRAG', onSkillSelect);
  expect(host.textContent).not.toContain('HybRAG');

  window.__OPENCHAMBER_VOS_BASE__ = '/app/com.ictrek.openchamber/';
  await type('知识库', onSkillSelect);
  expect(host.textContent).toContain('HybRAG');
  await act(async () => handle.current?.handleKeyDown('Enter'));

  await type('V-Office', onSkillSelect);
  const office = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'V-Office');
  expect(office).toBeDefined();
  await act(async () => office?.click());

  await type('报销', onSkillSelect);
  expect(host.textContent).toContain('Expense reimbursement');
  await act(async () => handle.current?.handleKeyDown('Tab'));
  expect(selected).toEqual([
    ['hybrag', undefined],
    ['vos-platform', 'V-Office'],
    ['reimbursement', undefined],
  ]);
});

test('desktop @ selects a local skill or an app for the chosen host in the current composer', async () => {
  Object.assign(window, {
    __OPENCHAMBER_ELECTRON__: {runtime:'electron'},
    __OPENCHAMBER_LOCAL_ORIGIN__: 'http://localhost',
    __OPENCHAMBER_API_BASE_URL__: 'http://localhost',
  });
  const { useSkillsStore } = await import('@/stores/useSkillsStore');
  const before = useSkillsStore.getState();
  restore.push(() => useSkillsStore.setState(before, true));
  const skills = ['reimbursement','vivi-hybrag-abcdef123456','vivi-hybrag-123456abcdef','vivi-vos-host-123456abcdef','vivi-vos-host-abcdef123456'].map((name,index)=>({
    name,id:name,path:name,scope:'user' as const,source:'opencode' as const,
    description:index > 2 ? 'Lab · user'+index+' · VOS诊断与修复 Host diagnostics · VOS host' : index ? 'Host '+index+' · 知识库 HybRAG · VOS com.ictrek.hybrag' : '报销',
  }));
  useSkillsStore.setState({skillsByDirectory:{[directory]:skills},loadSkills:async()=>true});
  const selected:string[]=[];
  const pick = (name:string) => { selected.push(name); };
  for (const machine of ['35','192']) {
    for (const app of ['meeting','office','ssh','gitea','asr','comfyui','photo']) {
      const name = 'vivi-'+app+'-'+machine.padStart(12,'0');
      skills.push({name,id:name,path:name,scope:'user',source:'opencode',description:machine+' · admin · '+app+' · 192.168.1.'+machine+' · VOS app'});
    }
  }
  await type('', pick);
  expect(host.textContent).toContain('192 · admin · photo');
  await type('192',pick);
  expect(host.textContent).not.toContain('35 · admin');
  expect(host.textContent).toContain('192 · admin · ssh');
  await type('35',pick);
  expect(host.textContent).toContain('35 · admin · office');
  expect(host.textContent).not.toContain('192 · admin');
  await type('知识库',pick);
  const second = Array.from(host.querySelectorAll('button')).find(row=>row.textContent?.includes('Host 2'));
  expect(second).toBeDefined();
  await act(async()=>second?.click());
  await type('报销',pick);
  await act(async()=>handle.current?.handleKeyDown('Tab'));
  await type('VOS诊断', pick);
  const targetHost = Array.from(host.querySelectorAll('button')).find(row=>row.textContent?.includes('user4'));
  expect(targetHost).toBeDefined();
  await act(async()=>targetHost?.click());
  expect(selected).toEqual(['vivi-hybrag-123456abcdef','reimbursement','vivi-vos-host-abcdef123456']);
});
