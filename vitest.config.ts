import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			// sveltekit-superforms' server entry side-effect-imports
			// '$app/server', a virtual module only a SvelteKit app provides.
			// In a real app it resolves natively; tests stub it so the real
			// superValidate runs in plain Node.
			'$app/server': fileURLToPath(new URL('./test/stubs/app-server.ts', import.meta.url))
		}
	},
	test: {
		include: ['test/**/*.test.ts'],
		server: {
			deps: {
				// Inline superforms so the '$app/server' alias above applies
				// (externalized deps resolve through Node and skip aliases).
				inline: ['sveltekit-superforms']
			}
		}
	}
});
