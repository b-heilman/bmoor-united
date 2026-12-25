import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

export default defineConfig(({command}) => ({
	plugins: [react()],
	build: {
		outDir: 'dist/ui',
	},
	resolve: {
		// in dev the viz packages come from their src, so changes show up right away
		conditions:
			command === 'serve'
				? ['bmoor-source', 'module', 'browser', 'development']
				: ['module', 'browser', 'production'],
	},
}));
