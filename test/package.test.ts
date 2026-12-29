import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// The other suites import ../src, so a broken build or `exports` map would
// pass them all. This one builds a fresh copy of the package and loads it by
// name in plain Node, as an app does. The copy sits under node_modules so its
// dependencies resolve and git ignores it; the repo's own dist is not touched.

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
	main: string;
	types: string;
	exports: Record<string, string | { default: string; types: string }>;
};
let dir: string;

beforeAll(() => {
	const cache = join(root, 'node_modules/.cache');
	mkdirSync(cache, { recursive: true });
	dir = mkdtempSync(join(cache, 'guard-package-'));
	cpSync(join(root, 'package.json'), join(dir, 'package.json'));
	const tsc = join(root, 'node_modules/typescript/bin/tsc');
	execFileSync(process.execPath, [tsc, '-p', join(root, 'tsconfig.json'), '--outDir', join(dir, 'dist')]);
}, 60_000);

afterAll(() => {
	if (dir) rmSync(dir, { recursive: true, force: true });
});

const run = (code: string) =>
	JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: dir, encoding: 'utf8' }));

describe('built package', () => {
	it('every path package.json points to is built', () => {
		const paths = [pkg.main, pkg.types, ...Object.values(pkg.exports).flatMap((e) => (typeof e === 'string' ? e : [e.default, e.types]))];
		expect(paths.filter((path) => !existsSync(join(dir, path)))).toEqual([]);
	});

	it('root, ./schemas and ./http load by name in plain Node and work together', () => {
		expect(
			run(`
				import { DEFAULT_GUARD_OPTIONS } from '@dawn-studio/guard';
				import { emailSchema } from '@dawn-studio/guard/schemas';
				import { guardBody } from '@dawn-studio/guard/http';
				const request = new Request('https://dawn.test', { method: 'POST', body: '"nope"' });
				const { response } = await guardBody(request, emailSchema, DEFAULT_GUARD_OPTIONS);
				console.log(JSON.stringify({ status: response.status, body: await response.json() }));
			`)
		).toEqual({
			status: 400,
			body: {
				ok: false,
				error: {
					code: 'validation_failed',
					issues: [{ path: '', message: 'Enter a valid email address.', messageKey: 'guard.email.invalid' }]
				}
			}
		});
	});

	it('the root and ./http entries never load the engine or superforms', () => {
		const seen = new Set<string>();
		const external = new Set<string>();
		const visit = (file: string) => {
			if (seen.has(file)) return;
			seen.add(file);
			for (const [, from] of readFileSync(join(dir, 'dist', file), 'utf8').matchAll(/^(?:import|export|\}).*?['"]([^'"]+)['"];?$/gm)) {
				if (from!.startsWith('./')) visit(from!.slice(2));
				else external.add(from!);
			}
		};
		visit('index.js');
		visit('http.js');
		expect([...seen].sort()).toEqual(['defaults.js', 'http.js', 'index.js', 'messages.js']);
		expect([...external]).toEqual([]);
	});
});
