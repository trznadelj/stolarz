import test from 'node:test';
import assert from 'node:assert/strict';
import { cacheAvailable, configureEnv, backendForAdapter, wasmThreads, isCompleteJsonObject, resolveModelKey, modelInfo, maxNewTokensFor, modelCacheKey, readModelCached, writeModelCached, getModels, setModel, getState, MODELS, MODEL } from '../../public/js/llm-browser.js';

test('cacheAvailable: Cache API tylko gdy istnieje caches.open', () => {
  assert.equal(cacheAvailable({}), false);
  assert.equal(cacheAvailable({ caches: null }), false);
  assert.equal(cacheAvailable({ caches: {} }), false);
  assert.equal(cacheAvailable({ caches: { open() {} } }), true);
});

test('configureEnv: useBrowserCache włączane tylko gdy Cache API dostępne', () => {
  const env = {};
  assert.equal(configureEnv(env, false), false);
  assert.equal(env.useBrowserCache, false);
  assert.equal(env.allowRemoteModels, true);
  assert.equal(env.allowLocalModels, false);
  assert.equal(configureEnv(env, true), true);
  assert.equal(env.useBrowserCache, true);
  assert.equal(configureEnv(null, true), false);
});

test('backendForAdapter: WebGPU q4f16 z shader-f16, WebGPU q4 bez f16 (Firefox), WASM q8 bez adaptera', () => {
  const adapter = (hasF16) => ({ features: { has: (f) => f === 'shader-f16' ? hasF16 : false } });
  assert.deepEqual(backendForAdapter(adapter(true)), { device: 'webgpu', dtype: 'q4f16' });
  assert.deepEqual(backendForAdapter(adapter(false)), { device: 'webgpu', dtype: 'q4' });
  assert.deepEqual(backendForAdapter({}), { device: 'webgpu', dtype: 'q4' });
  assert.deepEqual(backendForAdapter(null), { device: 'wasm', dtype: 'q8' });
  assert.equal(MODEL.dtypeWebGPUFallback, 'q4');
});

test('wasmThreads: tylko przy crossOriginIsolated, max 4', () => {
  assert.equal(wasmThreads({ crossOriginIsolated: false, hardwareConcurrency: 8 }), 1);
  assert.equal(wasmThreads({ crossOriginIsolated: true, hardwareConcurrency: 8 }), 4);
  assert.equal(wasmThreads({ crossOriginIsolated: true, hardwareConcurrency: 2 }), 2);
  assert.equal(wasmThreads({ crossOriginIsolated: true, hardwareConcurrency: 0 }), 1);
});

test('isCompleteJsonObject: wykrywa pierwszy kompletny obiekt JSON', () => {
  assert.equal(isCompleteJsonObject('{"intent":"move"'), false);
  assert.equal(isCompleteJsonObject('{"intent":"move"}'), true);
  assert.equal(isCompleteJsonObject('prefix {"intent":"answer","text":"a } b"} suffix'), true);
  assert.equal(isCompleteJsonObject('no json'), false);
});

test('resolveModelKey: WebGPU domyślnie 1.7B, WASM domyślnie 0.6B, zapamiętany wybór respektowany', () => {
  assert.equal(resolveModelKey(null, 'webgpu'), 'qwen3-1.7b');
  assert.equal(resolveModelKey(null, 'wasm'), 'qwen3-0.6b');
  assert.equal(resolveModelKey('qwen3-0.6b', 'webgpu'), 'qwen3-0.6b');
  assert.equal(resolveModelKey('qwen3-1.7b', 'wasm'), 'qwen3-0.6b');
  assert.equal(resolveModelKey('qwen3-1.7b', 'webgpu'), 'qwen3-1.7b');
  assert.equal(MODELS['qwen3-1.7b'].id, 'onnx-community/Qwen3-1.7B-ONNX');
  assert.equal(MODELS['qwen3-1.7b'].allowWasm, false);
});

test('modelInfo: rozmiary q4f16/q4/WASM i device/dtype', () => {
  const a = modelInfo('qwen3-1.7b', { device: 'webgpu', dtype: 'q4f16' });
  assert.equal(a.family, 'Qwen3-1.7B');
  assert.equal(a.sizeMb, 1360);
  const b = modelInfo('qwen3-1.7b', { device: 'webgpu', dtype: 'q4' });
  assert.equal(b.sizeMb, 2048);
  const c = modelInfo('qwen3-0.6b', { device: 'wasm', dtype: 'q8' });
  assert.equal(c.family, 'Qwen3-0.6B');
  assert.equal(c.sizeMb, 589);
  assert.equal(modelInfo('qwen3-0.6b', { device: 'webgpu', dtype: 'q4f16' }).sizeMb, 543);
});

test('maxNewTokensFor: 1.7B WebGPU 256, 0.6B WebGPU 128, WASM 96', () => {
  assert.equal(maxNewTokensFor('qwen3-1.7b', 'webgpu', true), 256);
  assert.equal(maxNewTokensFor('qwen3-0.6b', 'webgpu', true), 128);
  assert.equal(maxNewTokensFor('qwen3-0.6b', 'wasm', true), 96);
  assert.equal(maxNewTokensFor('qwen3-1.7b', 'wasm', true), 96);
});

test('cache per model: markery localStorage nie kłamią między modelami', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  assert.notEqual(modelCacheKey('qwen3-0.6b'), modelCacheKey('qwen3-1.7b'));
  writeModelCached('qwen3-1.7b', true, storage);
  assert.equal(readModelCached('qwen3-1.7b', true, storage), true);
  assert.equal(readModelCached('qwen3-0.6b', true, storage), false);
  assert.equal(readModelCached('qwen3-1.7b', false, storage), false);
  writeModelCached('qwen3-0.6b', true, storage);
  assert.equal(readModelCached('qwen3-0.6b', true, storage), true);
  writeModelCached('qwen3-1.7b', false, storage);
  assert.equal(readModelCached('qwen3-1.7b', true, storage), false);
});

test('setModel: wybór modelu, reset gotowości i komunikat switched', () => {
  assert.equal(getModels().length, 2);
  assert.equal(getModels().map((m) => m.key).join(','), 'qwen3-0.6b,qwen3-1.7b');
  assert.equal(setModel('nie-ma-takiego'), null);
  assert.equal(setModel('qwen3-1.7b'), 'qwen3-1.7b');
  let st = getState();
  assert.equal(st.modelKey, 'qwen3-1.7b');
  assert.equal(st.model.family, 'Qwen3-1.7B');
  assert.equal(st.switched, true);
  assert.equal(st.ready, false);
  assert.equal(setModel('qwen3-0.6b'), 'qwen3-0.6b');
  st = getState();
  assert.equal(st.modelKey, 'qwen3-0.6b');
  assert.equal(st.model.family, 'Qwen3-0.6B');
});
