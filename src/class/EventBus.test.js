import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import EventBus from './EventBus.js';

function assertEvent(call, data, target, event, action) {
	assert.strictEqual(call.arguments[0], data);
	assert.strictEqual(call.arguments[1], target);
	assert.strictEqual(call.arguments[2], event);
	assert.strictEqual(call.arguments[3], action);
}

describe('EventBus', () => {
	let eventBus;
	let objA, objB;

	beforeEach(t => {
		t.mock.timers.enable({ apis: [ 'setTimeout' ] });
		eventBus = new EventBus();
		objA = {};
		objB = {};
	});

	describe('event names inherited from Object.prototype', () => {

		for (const name of [ 'constructor', 'toString', '__proto__' ]) {
			it(`registers and removes handlers for "${name}"`, t => {
				const callback = t.mock.fn();
				eventBus.on(name, callback);
				eventBus.emit(name);
				t.mock.timers.runAll();

				assert.strictEqual(callback.mock.callCount(), 1);
				assertEvent(callback.mock.calls[0], undefined, null, name, null);

				eventBus.off(name, callback);
				eventBus.emit(name);
				t.mock.timers.runAll();
				assert.strictEqual(callback.mock.callCount(), 1);
			});
		}

		it('emits constructor.change without registered listeners', () => {
			assert.doesNotThrow(() => eventBus.emit('constructor.change'));
		});

	});

	describe('on', () => {

		it('calls handler on simple object event', t => {
			const timeout = t.mock.method(globalThis, 'setTimeout');
			const callback = t.mock.fn();
			eventBus.on(objA, 'foo', callback);
			eventBus.emit(objA, 'foo', "Foo");

			assert.strictEqual(callback.mock.callCount(), 0);

			t.mock.timers.runAll();

			assert.strictEqual(timeout.mock.callCount(), 1);
			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Foo", objA, 'foo', null);
		});

		it('calls handler on namespaced object event', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, 'bar', callback, 'foo');
			eventBus.emit(objA, 'bar', "Bar", 'foo');

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Bar", objA, 'foo.bar', null);
		});

		it('calls handler on "foo.bar" object event when listening to "foo"', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, 'foo', callback);
			eventBus.emit(objA, 'foo.bar', "Bar");

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Bar", objA, 'foo.bar', 'bar');
		});

		it('calls handler on simple non-object event', t => {
			const timeout = t.mock.method(globalThis, 'setTimeout');
			const callback = t.mock.fn();
			eventBus.on('foo', callback);
			eventBus.emit('foo', "Foo");

			assert.strictEqual(callback.mock.callCount(), 0);

			t.mock.timers.runAll();

			assert.strictEqual(timeout.mock.callCount(), 1);
			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Foo", null, 'foo', null);
		});

		it('subscribes to all objects when target is not provided', t => {
			const callback = t.mock.fn();
			eventBus.on('bar', callback, 'foo');
			eventBus.emit(objA, 'bar', "ABar", 'foo');
			eventBus.emit(objB, 'bar', "BBar", 'foo');

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 2);
			assertEvent(callback.mock.calls[0], "ABar", objA, 'foo.bar', null);
			assertEvent(callback.mock.calls[1], "BBar", objB, 'foo.bar', null);
		});

		it('subscribes to all object events when event is null', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, null, callback);
			eventBus.emit(objA, 'foo.bar', "Bar");
			eventBus.emit(objB, 'foo', "Foo");

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Bar", objA, 'foo.bar', 'foo.bar');
		});

		it('subscribes to all events when target is not provided, and event is null', t => {
			const callback = t.mock.fn();
			eventBus.on(null, callback);
			eventBus.emit(objA, 'foo.bar', "Bar");
			eventBus.emit(objB, 'foo', "Foo");

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 2);
			assertEvent(callback.mock.calls[0], "Bar", objA, 'foo.bar', 'foo.bar');
			assertEvent(callback.mock.calls[1], "Foo", objB, 'foo', 'foo');
		});

	});

	describe('off', () => {

		it('removes the specified handler with an explicit null target', t => {
			const callback = t.mock.fn();
			const other = t.mock.fn();
			eventBus.on(null, 'foo', callback);
			eventBus.on(null, 'foo', other);
			eventBus.off(null, 'foo', callback);
			eventBus.emit('foo');

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
			assert.strictEqual(other.mock.callCount(), 1);
		});

		it('preserves the namespace and strict mode with an explicit null target', t => {
			const callback = t.mock.fn();
			eventBus.on(null, 'bar', callback, 'foo');
			eventBus.on(objA, 'bar', callback, 'foo');
			eventBus.off(null, 'bar', callback, 'foo', true);
			eventBus.emit(objA, 'foo.bar');
			eventBus.emit(objB, 'foo.bar');

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], undefined, objA, 'foo.bar', null);
		});

		it('removes a namespaced wildcard with an omitted target and handler', t => {
			const callback = t.mock.fn();
			eventBus.on(null, callback, 'foo');
			eventBus.off(null, null, 'foo');
			eventBus.emit('foo.bar');

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
		});

		it('removes all handlers for the event when the handler is omitted', t => {
			const callback = t.mock.fn();
			const targeted = t.mock.fn();
			eventBus.on('foo bar', callback);
			eventBus.on(objA, 'foo', targeted);
			eventBus.off('foo');
			eventBus.emit(objA, 'foo');
			eventBus.emit(objA, 'bar');

			t.mock.timers.runAll();
			assert.strictEqual(targeted.mock.callCount(), 0);
			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], undefined, objA, 'bar', null);
		});

		it('only removes handlers for the specified target when the handler is omitted', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, 'foo', callback);
			eventBus.on(objB, 'foo', callback);
			eventBus.off(objA, 'foo');
			eventBus.emit(objA, 'foo');
			eventBus.emit(objB, 'foo');

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], undefined, objB, 'foo', null);
		});

		it('does not call handler on removed object event', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, 'foo', callback);
			eventBus.off(objA, 'foo', callback);
			eventBus.emit(objA, 'foo', "Foo");

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
		});

		it('does not call handler on removed object event when target is not provided', t => {
			const callback = t.mock.fn();
			eventBus.on('foo', callback);
			eventBus.off('foo', callback);
			eventBus.emit(objA, 'foo', "Foo");

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
		});

		it('does not call handler on removed object event when event is null', t => {
			const callback = t.mock.fn();
			eventBus.on(objA, null, callback);
			eventBus.off(objA, null, callback);
			eventBus.emit(objA, 'foo', "Foo");

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
		});

		it('does not call handler on removed object event when target is not provided, and event is null', t => {
			const callback = t.mock.fn();
			eventBus.on(null, callback);
			eventBus.off(null, callback);
			eventBus.emit(objA, 'foo', "Foo");
			eventBus.emit(objB, 'bar', "Bar");
			eventBus.emit('baz', "Baz");

			t.mock.timers.runAll();
			assert.strictEqual(callback.mock.callCount(), 0);
		});

		it('calls multiple handlers on namespaced object event', t => {
			const callback1 = t.mock.fn();
			const callback2 = t.mock.fn();
			eventBus.on(objA, 'bar', callback1, 'foo');
			eventBus.on(objA, 'bar', callback2, 'foo');
			eventBus.emit(objA, 'bar', "Bar", 'foo');

			t.mock.timers.runAll();

			assert.strictEqual(callback1.mock.callCount(), 1);
			assertEvent(callback1.mock.calls[0], "Bar", objA, 'foo.bar', null);

			assert.strictEqual(callback2.mock.callCount(), 1);
			assertEvent(callback2.mock.calls[0], "Bar", objA, 'foo.bar', null);
		});

	});

	describe('emit', () => {

		it('calls handlers triggered during other handler sequentially', t => {
			let callsDuringFirstHandler;
			const secondCallback = t.mock.fn();
			const callback = t.mock.fn(() => {
				eventBus.emit(objA, 'bar', "Bar");
				callsDuringFirstHandler = secondCallback.mock.callCount();
			});

			eventBus.on(objA, 'foo', callback);
			eventBus.on(objA, 'bar', secondCallback);
			eventBus.emit(objA, 'foo', "Foo");

			t.mock.timers.runAll();

			assert.strictEqual(callback.mock.callCount(), 1);
			assert.strictEqual(callsDuringFirstHandler, 0);
			assert.strictEqual(secondCallback.mock.callCount(), 1);
			assertEvent(callback.mock.calls[0], "Foo", objA, 'foo', null);
			assertEvent(secondCallback.mock.calls[0], "Bar", objA, 'bar', null);
		});

	});

});
