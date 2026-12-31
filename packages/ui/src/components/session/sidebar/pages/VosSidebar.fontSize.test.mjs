import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const marker = 'packages/ui/src/components/session/sidebar/pages/VosSidebar.tsx';
/**
 * 自定位仓库根，避免把层数写死在相对路径里。
 * 必须走 fileURLToPath：URL.pathname 在 Windows 上是 "/D:/a/..." 这种非法路径，
 * 拼出来的候选目录永远不存在，CI 的 Windows 作业会直接失败。
 */
const findRoot = () => {
  const segments = marker.split('/');
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, ...segments))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`cannot locate the repository root from ${marker}`);
};
const root = findRoot();
const read = (relative) => readFile(join(root, relative), 'utf8');

// 侧栏里 VOS 主机这一项与同级项并排显示，字号必须落在同一档，否则它比旁边的入口明显偏大。
test('the VOS host row uses the same type step as the sibling sidebar entries', async () => {
  const row = (await read(marker)).match(/const row = \{[\s\S]*?\} as const;/)?.[0] ?? '';
  assert.match(row, /fontSize:'var\(--text-ui-label\)'/);

  const design = await read('packages/ui/src/styles/design-system.css');
  const rootBlock = design.match(/@layer base\s*\{\s*:root\s*\{([\s\S]*?)\n  \}/)?.[1] ?? '';
  assert.match(rootBlock, /--text-ui-label:\s*0\.84375rem/);

  const typography = await read('packages/ui/src/styles/typography.css');
  // 同级项用 typography-ui-label 类，它解析到的就是这个变量。
  assert.match(
    typography,
    /\.typography-ui-label\s*\{[^}]*font-size:\s*var\(--text-ui-label\)/,
  );

  const pageRow = await read('packages/ui/src/components/session/sidebar/pages/SidebarPageRow.tsx');
  assert.match(pageRow, /typography-ui-label/);
});
