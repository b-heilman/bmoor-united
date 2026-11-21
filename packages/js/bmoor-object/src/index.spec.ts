import {expect} from 'chai';

import {
	DynamicObject,
	del,
	equals,
	explode,
	get,
	implode,
	makeGetter,
	makeSetter,
	merge,
	parsePath,
	set,
} from './index.ts';

describe('@bmoor/object', function () {
	describe('parsePath', function () {
		it('should parse an array correctly', function () {
			expect(parsePath(['1', '2', '3'])).to.deep.equal(['1', '2', '3']);
		});

		it('should parse dot notation correctly', function () {
			expect(parsePath('1.2.3')).to.deep.equal(['1', '2', '3']);
		});

		it('should parse brackets correctly', function () {
			expect(parsePath('[1][2][3]')).to.deep.equal(['1', '2', '3']);
		});

		it('should parse brackets with quotes correctly', function () {
			expect(parsePath('[\'1\']["2"][3]')).to.deep.equal(['1', '2', '3']);
		});

		it('should parse mixed correctly', function () {
			expect(parsePath('foo["bar"].ok[hello]')).to.deep.equal([
				'foo',
				'bar',
				'ok',
				'hello',
			]);
		});
	});

	describe('set', function () {
		it('should be working working', function () {
			const t = <DynamicObject<number>>{};

			set<number>(t, 'eins', 1);
			set<number>(t, 'zwei.drei', 3);

			expect(t.eins).to.equal(1);
			expect((<DynamicObject<number>>t.zwei).drei).to.equal(3);
		});

		it('should not allow __proto__', function () {
			const t = <DynamicObject<boolean>>{};

			set<boolean>(t, '__proto__.polluted', true);

			expect(t.polluted).to.not.equal(true);
		});

		it('should not allow __proto__ when in array', function () {
			const t = <DynamicObject<number | string>>{};

			set(t, ['__proto__', 'polluted'], 'polluted');

			expect(t.polluted).to.not.equal('polluted');
		});
	});

	describe('makeSetter', function () {
		it('should actually work', function () {
			const t = <DynamicObject<number | string>>{};
			const f1 = makeSetter('eins');
			const f2 = makeSetter('zwei.drei');

			f1(t, 1);
			f2(t, 3);

			expect(t.eins).to.equal(1);
			expect((<DynamicObject<number>>t.zwei).drei).to.equal(3);
		});

		it('should fail with __proto__', function () {
			let failed = false;

			try {
				makeSetter('__proto__.polluted');
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});
	});

	describe('get', function () {
		it('should be working', function () {
			const t = {
				eins: 1,
				zwei: {
					drei: 3,
				},
			};

			expect(get(t, 'eins')).to.equal(1);
			expect(get(t, 'zwei.drei')).to.equal(3);
		});

		it('should be working with empty strings', function () {
			const t = {
				eins: 1,
				zwei: {
					drei: 3,
				},
			};

			expect(get(t, '')).to.equal(null);
		});

		it('should not allow __proto__', function () {
			const t = get({}, '__proto__');

			expect(t).to.equal(null);
		});
	});

	describe('makeGetter', function () {
		it('should be working', function () {
			const t = {
				eins: 1,
				zwei: {
					drei: 3,
				},
			};
			const f1 = makeGetter<number>('eins');
			const f2 = makeGetter<number>('zwei.drei');

			expect(f1(t)).to.equal(1);
			expect(f2(t)).to.equal(3);
		});

		it('should fail with __proto__', function () {
			let failed = false;

			try {
				makeGetter('__proto__.polluted');
				// eslint-disable-next-line
			} catch (ex) {
				failed = true;
			}

			expect(failed).to.equal(true);
		});

		it('should work with empty strings', function () {
			const f1 = makeGetter<number>('');

			expect(f1).to.equal(null);
		});
	});

	describe('set + get', function () {
		it('should allow setting a variable and getting it back', function () {
			const t = <DynamicObject<number>>{};

			set<number>(t, 'zwei.drei', 3);

			expect(get<number>(t, 'zwei.drei')).to.equal(3);
		});
	});

	describe('makeSetter + makeGetter', function () {
		it('should allow setting a variable and getting it back', function () {
			const setter = makeSetter<number>('zwei.drei');
			const getter = makeGetter<number>('zwei.drei');

			const t = <DynamicObject<number>>{};

			setter(t, 3);

			expect(getter(t)).to.equal(3);
		});
	});

	describe('del', function () {
		it('should work', function () {
			const t = {
				eins: 1,
				zwei: {
					drei: 3,
				},
			};

			expect(del(t, 'eins')).to.equal(1);
			expect(del(t, 'zwei.drei')).to.equal(3);
			expect(t.eins).to.not.exist; // eslint-disable-line
			expect(t.zwei).to.exist; // eslint-disable-line
			expect(t.zwei.drei).to.not.exist; // eslint-disable-line
		});
	});

	describe('explode', function () {
		it('should operate explode correctly', function () {
			const t = {
				'eins.zwei': 12,
				'eins.drei': 13,
				fier: 4,
			};

			expect(explode<number>(t)).to.deep.equal({
				eins: {
					zwei: 12,
					drei: 13,
				},
				fier: 4,
			});
		});
	});

	describe('implode', function () {
		it('should operate correctly', function () {
			const t = {
				time: {
					start: 99,
					stop: 100,
				},
				id: 'woot',
				foo: {
					bar: {
						hello: 'world',
					},
				},
			};

			expect(implode<string | number>(t)).to.deep.equal({
				'time.start': 99,
				'time.stop': 100,
				id: 'woot',
				'foo.bar.hello': 'world',
			});
		});

		it('should operate implode correctly - with an ignore', function () {
			const t = {
				time: {
					start: 99,
					stop: 100,
				},
				id: 'woot',
				foo: {
					bar: {
						hello: 'world',
					},
				},
			};

			expect(
				implode<string | number>(t, {
					ignore: {
						time: {
							start: true,
						},
						id: true,
						foo: true,
					},
				}),
			).to.deep.equal({
				'time.stop': 100,
			});
		});

		it('should operate implode correctly - with skipInstanceOf', function () {
			class Junk {
				value: number;

				constructor() {
					this.value = 1;
				}
			}

			class Another {
				value: number;

				constructor() {
					this.value = 2;
				}
			}

			class Ok {
				value: number;

				constructor() {
					this.value = 3;
				}
			}

			const junk = new Junk();
			const another = new Another();
			const ok = new Ok();
			const t = {
				hello: 'world',
				foo: {
					bar: 'ok',
					eins: junk,
				},
				zwei: another,
				drei: ok,
			};

			expect(
				implode<string | number | Another | Junk>(t, {
					skipInstanceOf: [Another, Junk],
				}),
			).to.deep.equal({
				hello: 'world',
				'foo.bar': 'ok',
				'foo.eins': junk,
				zwei: another,
				'drei.value': 3,
			});
		});
	});

	describe('merge', function () {
		it('should replace null correctly', function () {
			const res = merge(
				{
					foo: null,
					bar: {a: 'ok'},
					hello: {
						world: 1,
						other: 'thing',
					},
				},
				{
					foo: 'bar',
					bar: null,
					hello: {
						world: null,
						foo: 'bar',
					},
				},
			);

			expect(res).to.deep.equal({
				foo: 'bar',
				bar: null,
				hello: {
					world: null,
					other: 'thing',
					foo: 'bar',
				},
			});
		});
	});
	describe('get - unsafe paths', function () {
		it('should not throw on null or primitives in the path', function () {
			expect(
				get(
					{
						a: null,
					},
					'a.b',
				),
			).to.equal(null);

			expect(
				get(
					{
						a: 5,
					},
					'a.b',
				),
			).to.equal(null);
		});
	});

	describe('del - values', function () {
		it('should return falsy values it removes', function () {
			const obj = {
				a: {
					b: 0,
					c: null,
				},
			};

			expect(del(obj, 'a.b')).to.equal(0);
			expect(del(obj, 'a.c')).to.equal(null);
			expect(obj).to.deep.equal({
				a: {},
			});
		});

		it('should not throw on primitives in the path', function () {
			const res = del(
				{
					a: 5,
				},
				'a.b',
			);

			expect(res).to.equal(null);
		});
	});

	describe('set - unsafe keys', function () {
		it('should refuse an unsafe final key', function () {
			const obj = {};

			const res = set(obj, '__proto__', {
				evil: true,
			});

			expect(res).to.equal(null);
			expect(Object.getPrototypeOf(obj)).to.equal(Object.prototype);
		});
	});

	describe('merge - safety', function () {
		it('should not pollute the prototype', function () {
			merge({}, JSON.parse('{"__proto__": {"polluted": true}}'));

			// eslint-disable-next-line  @typescript-eslint/no-explicit-any
			expect((<any>{}).polluted).to.equal(undefined);
		});

		it('should skip undefined sources', function () {
			const res = merge(
				{
					a: 1,
				},
				undefined,
			);

			expect(res).to.deep.equal({
				a: 1,
			});
		});

		it('should replace arrays with a copy', function () {
			const list = [1, 2];
			const res = merge(
				{
					a: {
						list: [9],
					},
				},
				{
					a: {
						list,
					},
				},
			);

			expect(res).to.deep.equal({
				a: {
					list: [1, 2],
				},
			});
			expect(res.a['list'] === list).to.equal(false);
		});
	});

	describe('equals', function () {
		it('should ignore key order', function () {
			const res = equals(
				{
					a: 1,
					b: 2,
				},
				{
					b: 2,
					a: 1,
				},
			);

			expect(res).to.equal(true);
		});

		it('should fail on different keys', function () {
			const res = equals(
				{
					a: 1,
					b: 2,
				},
				{
					a: 1,
					c: 2,
				},
			);

			expect(res).to.equal(false);
		});

		it('should handle null when deep', function () {
			expect(
				equals(
					{
						a: null,
					},
					{
						a: {},
					},
					true,
				),
			).to.equal(false);

			expect(
				equals(
					{
						a: {
							b: 1,
						},
					},
					{
						a: {
							b: 1,
						},
					},
					true,
				),
			).to.equal(true);
		});
	});
});
