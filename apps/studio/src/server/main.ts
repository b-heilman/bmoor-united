import {createServer} from 'node:http';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

import {buildListener, servePage} from './http.ts';
import {Studio} from './studio.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const {values} = parseArgs({
	options: {
		data: {
			type: 'string',
			default: join(root, 'data'),
		},
		port: {
			type: 'string',
			default: '4600',
		},
		dev: {
			type: 'boolean',
			default: false,
		},
	},
});

const studio = new Studio(resolve(values.data));
await studio.load();

let page = servePage(join(root, 'dist/ui'));
if (values.dev) {
	// not needed to run the built one
	const {createServer: createVite} = await import('vite');
	const vite = await createVite({
		root,
		server: {
			middlewareMode: true,
		},
	});

	page = vite.middlewares;
}

// only for this computer, there's no login
createServer(buildListener(studio, page)).listen(
	Number(values.port),
	'127.0.0.1',
	() => {
		console.log(`studio: http://localhost:${values.port}`);
		console.log(`data: ${resolve(values.data)}`);
	},
);
