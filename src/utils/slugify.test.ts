/**
 * Run with: npm run test:links   (Node's built-in runner, no extra dependencies)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getPublicPath, getPublicProjectUrl, getPublishedModelSlugs } from './slugify.ts';

test('old project links keep their two-part form', () => {
  assert.equal(getPublicPath('client', 'chair-number-1'), '/client/chair-number-1');
  assert.equal(getPublicProjectUrl('client', 'chair-number-1'), 'https://3d.supermajor.com/client/chair-number-1');
});

test('model links add the model as the third part', () => {
  assert.equal(getPublicPath('client', 'chair-number-1', 'armchair'), '/client/chair-number-1/armchair');
  assert.equal(
    getPublicProjectUrl('client', 'chair-number-1', 'armchair'),
    'https://3d.supermajor.com/client/chair-number-1/armchair'
  );
});

test('snapshots without stored slugs get the names their files were stored under', () => {
  const slugs = getPublishedModelSlugs([
    { id: 'm1', name: 'Chair' },
    { id: 'm2', name: 'Chair' },
    { id: 'm3', name: 'Lounge Chair (v2)' },
  ]);
  assert.deepEqual(slugs, { m1: 'chair', m2: 'chair-2', m3: 'lounge-chair-v2' });
});

test('a stored slug survives a rename', () => {
  const slugs = getPublishedModelSlugs([{ id: 'm1', name: 'Renamed Chair', slug: 'chair' }]);
  assert.equal(slugs.m1, 'chair');
});

test('a new model cannot take a stored slug, wherever it sits in the list', () => {
  const slugs = getPublishedModelSlugs([
    { id: 'new', name: 'Chair' },
    { id: 'old', name: 'Old name', slug: 'chair' },
  ]);
  assert.deepEqual(slugs, { new: 'chair-2', old: 'chair' });
});

test('two models carrying the same stored slug are told apart', () => {
  const slugs = getPublishedModelSlugs([
    { id: 'a', name: 'Chair', slug: 'chair' },
    { id: 'b', name: 'Chair copy', slug: 'chair' },
  ]);
  assert.equal(slugs.a, 'chair');
  assert.equal(slugs.b, 'chair-copy');
});
