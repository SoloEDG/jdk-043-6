// 仅供 scripts/verify-trials.ts 在 Node 下直接运行时解析路径别名与无扩展名相对导入。
// 应用本身由 Vite 打包，不经过此 loader。
import { resolve as resolvePath, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const srcRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), '..', 'src');

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const target = resolvePath(srcRoot, specifier.slice(2)) + '.ts';
    return { url: pathToFileURL(target).href, shortCircuit: true };
  }
  if (specifier.startsWith('.') && context.parentURL) {
    const base = dirname(fileURLToPath(context.parentURL));
    const direct = resolvePath(base, specifier);
    const found = [`${direct}.ts`, resolvePath(direct, 'index.ts')].find((path) => existsSync(path));
    if (found) return { url: pathToFileURL(found).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
