import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createCloseFlow } from '../../src/main/app/close-flow.js';

function createFlow(finish = async () => {}) {
  const steps = [];
  const flow = createCloseFlow({
    askPage: () => steps.push('ask'), finish: async () => { steps.push('finish'); await finish(); }, end: () => steps.push('end'),
  });
  return { flow, steps };
}
const settle = () => new Promise((resolve) => { setImmediate(resolve); });

describe('closing the window', () => {
  test('without unsaved work it finishes first and then lets the window go', async () => {
    const { flow, steps } = createFlow();
    assert.equal(flow.requested(), false);
    assert.equal(flow.requested(), false, 'a second click changes nothing');
    await settle();
    assert.deepEqual(steps, ['finish', 'end']);
    assert.equal(flow.requested(), true);
  });

  test('with unsaved work it asks the page and waits', async () => {
    const { flow, steps } = createFlow();
    flow.setUnsaved(true);
    assert.equal(flow.requested(), false);
    await settle();
    assert.deepEqual(steps, ['ask']);
    flow.allowClose();
    await settle();
    assert.deepEqual(steps, ['ask', 'finish', 'end']);
  });

  test('a page cannot close the program without being asked', async () => {
    const { flow, steps } = createFlow();
    flow.allowClose();
    await settle();
    assert.deepEqual(steps, []);
  });

  test('the window still goes when the last step fails', async () => {
    const { flow, steps } = createFlow(async () => { throw new Error('disk'); });
    await assert.rejects(flow.close());
    assert.deepEqual(steps, ['finish', 'end']);
  });
});
