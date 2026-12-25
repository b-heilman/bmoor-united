import {readFile} from 'node:fs/promises';
import type {
	IncomingMessage,
	RequestListener,
	ServerResponse,
} from 'node:http';
import {extname, join, normalize, sep} from 'node:path';

import {ContextualError, create} from '@bmoor/error';

import type {Studio} from './studio.ts';

type PageHandler = (req: IncomingMessage, res: ServerResponse) => void;

const MAX_BODY = 20 * 1024 * 1024;

const contentTypes = {
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml',
};

// eslint-disable-next-line  @typescript-eslint/no-explicit-any
async function readBody(req: IncomingMessage): Promise<any> {
	const chunks: Buffer[] = [];
	let size = 0;

	for await (const chunk of req) {
		size += chunk.length;

		if (size > MAX_BODY) {
			throw create('body is too large', {
				code: 'STUDIO_BODY_SIZE',
				status: 413,
			});
		}

		chunks.push(chunk);
	}

	try {
		return JSON.parse(Buffer.concat(chunks).toString('utf8'));
		// eslint-disable-next-line
	} catch (ex) {
		throw create('body is not json', {
			code: 'STUDIO_BODY_JSON',
			status: 400,
		});
	}
}

function send(res: ServerResponse, status: number, body: unknown) {
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	});
	res.end(JSON.stringify(body === undefined ? null : body));
}

function sendError(res: ServerResponse, ex: Error | ContextualError) {
	if (ex instanceof ContextualError && ex.contexts.length) {
		const {code, status, context} = ex.contexts[0];

		send(res, status || 400, {
			message: ex.message,
			code,
			context: context || {},
		});
	} else {
		console.error(ex);

		send(res, 500, {
			message: ex.message,
			code: 'STUDIO_UNEXPECTED',
			context: {},
		});
	}
}

// there's no login, so any other website open in the browser has to be kept out.  A page
// can't fake these headers, and json from another origin needs a preflight I never answer
function checkCaller(req: IncomingMessage) {
	const host = (req.headers.host || '').replace(/:\d+$/, '');
	const origin = req.headers.origin;
	const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(host);
	const isSame =
		!origin || origin.replace(/^https?:\/\//, '') === req.headers.host;
	const isWrite = req.method !== 'GET';
	const isJson = (req.headers['content-type'] || '').startsWith(
		'application/json',
	);

	if (!isLocal || !isSame || (isWrite && !isJson)) {
		throw create('request is not from the studio', {
			code: 'STUDIO_CALLER',
			status: 403,
		});
	}
}

async function route(
	studio: Studio,
	req: IncomingMessage,
	parts: string[],
): Promise<unknown> {
	const [kind, ref] = parts;
	const action = req.method + ' ' + kind;

	if (action === 'GET state') {
		return studio.getState();
	} else if (action === 'POST graphql') {
		const {query, variables} = await readBody(req);

		return studio.runGraphql(query, variables);
	} else if (ref) {
		if (action === 'PUT models') {
			await studio.saveModel(ref, await readBody(req));

			return studio.getState();
		} else if (action === 'DELETE models') {
			await studio.removeModel(ref);

			return studio.getState();
		} else if (action === 'GET records') {
			return studio.getRecords(ref);
		} else if (action === 'POST records') {
			return studio.createRecord(ref, await readBody(req));
		} else if (action === 'PUT records') {
			const body = await readBody(req);

			return studio.replaceRecord(ref, body.ref, body.record);
		} else if (action === 'DELETE records') {
			return studio.removeRecord(ref, await readBody(req));
		} else if (action === 'GET graphs') {
			return studio.getGraph(ref);
		} else if (action === 'PUT graphs') {
			await studio.saveGraph(ref, await readBody(req));

			return studio.getState();
		} else if (action === 'DELETE graphs') {
			await studio.removeGraph(ref);

			return studio.getState();
		}
	}

	throw create('unknown route', {
		code: 'STUDIO_ROUTE',
		status: 404,
	});
}

// the built page
export function servePage(folder: string): PageHandler {
	return async function (req, res) {
		try {
			const {pathname} = new URL(req.url, 'http://localhost');
			const path = normalize(join(folder, decodeURIComponent(pathname)));

			let target = join(folder, 'index.html');
			if (path.startsWith(folder + sep) && extname(path)) {
				target = path;
			}

			const content = await readFile(target);

			res.writeHead(200, {
				'content-type':
					contentTypes[extname(target)] || 'application/octet-stream',
			});
			res.end(content);
			// eslint-disable-next-line
		} catch (ex) {
			res.writeHead(404, {
				'content-type': 'text/plain',
			});
			res.end('not found');
		}
	};
}

export function buildListener(
	studio: Studio,
	page: PageHandler,
): RequestListener {
	return async function (req, res) {
		if (req.url.startsWith('/api/')) {
			try {
				checkCaller(req);

				const {pathname} = new URL(req.url, 'http://localhost');
				const parts = pathname.split('/').slice(2).map(decodeURIComponent);

				send(res, 200, await route(studio, req, parts));
			} catch (ex) {
				sendError(res, <Error>ex);
			}
		} else {
			page(req, res);
		}
	};
}
