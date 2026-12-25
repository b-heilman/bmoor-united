import {spawn} from 'node:child_process';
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
		open: {
			type: 'boolean',
			default: false,
		},
	},
	// so --no-open works
	allowNegative: true,
});

function openBrowser(url: string) {
	let command = 'xdg-open';
	let args = [url];

	if (process.platform === 'darwin') {
		command = 'open';
	} else if (process.platform === 'win32') {
		command = 'cmd';
		args = ['/c', 'start', url];
	}

	// the url is already printed, so no browser isn't worth stopping for
	spawn(command, args, {stdio: 'ignore'}).on('error', () => {
		console.log('could not open a browser');
	});
}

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
		const url = `http://localhost:${values.port}`;

		console.log(`studio: ${url}`);
		console.log(`data: ${resolve(values.data)}`);

		if (values.open) {
			openBrowser(url);
		}
	},
);
