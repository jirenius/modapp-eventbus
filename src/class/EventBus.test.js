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
