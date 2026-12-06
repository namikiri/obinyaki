import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { compileTemplate } from '../scripts/templates.js';

test('compiled templates preserve loops, conditions and escaping boundaries', () => {
  const render = runInNewContext(compileTemplate('{{#each rows}}{{#if show}}{{title}}:{{{icon}}}{{/if}}{{/each}}'), {
    escape: (text) => String(text).replaceAll('<', '&lt;'),
  });
  assert.equal(render({ rows: [{ show: true, title: '<tag>{{title}}', icon: '<svg/>' }, { show: false }] }), '&lt;tag>{{title}}:<svg/>');
});
test('compiler rejects incomplete or mismatched blocks', () => {
  assert.throws(() => compileTemplate('{{#each rows}}oops'));
  assert.throws(() => compileTemplate('{{#if show}}{{/each}}'));
});
