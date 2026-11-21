import {Transform} from 'stream';

// runs up to `limit` calls of fn at once, results come out in the order they finish.
// null results get dropped since pushing null would end the stream, and an error from fn
// destroys the stream
export function parallel(fn, limit = 10, settings = {objectMode: true}) {
	let inFlight = 0;
	let waiting: () => void = null;
	let onEnd: () => void = null;

	return new Transform({
		objectMode: settings.objectMode,
		transform(chunk, encoding, next) {
			inFlight++;

			if (inFlight < limit) {
				next();
			} else {
				// at capacity, accept the next chunk once any call finishes
				waiting = next;
			}

			Promise.resolve()
				.then(() => fn(chunk, encoding))
				.then(
					(res) => {
						// if fn failed somewhere else, the stream is already gone
						if (!this.destroyed) {
							if (res !== null && res !== undefined) {
								this.push(res);
							}

							inFlight--;

							if (waiting) {
								const release = waiting;

								waiting = null;
								release();
							}

							if (!inFlight && onEnd) {
								const end = onEnd;

								onEnd = null;
								end();
							}
						}
					},
					(ex) => {
						this.destroy(ex);
					},
				);
		},
		flush: function (callback) {
			if (!inFlight) {
				callback();
			} else {
				onEnd = callback;
			}
		},
	});
}
