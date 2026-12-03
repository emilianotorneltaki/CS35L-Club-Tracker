import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyState, splitLinks } from '../src/lib/clubPageState.js';

// MH5 / MH9: what students see in the Apply area.
test('accepting with a link shows an enabled Apply button', () => {
    const state = applyState({ application_status: 'accepting', application_url: 'https://forms.gle/a' });
    assert.deepEqual(state, { kind: 'open', url: 'https://forms.gle/a' });
});

test('no link shows "Applications are not open yet"', () => {
    assert.equal(applyState({ application_status: 'not_accepting', application_url: null }).kind, 'none');
});

test('closed with a link shows a disabled button and the explanation', () => {
    const state = applyState({
        application_status: 'not_accepting',
        application_url: 'https://forms.gle/a',
        status_reason: 'Deadline passed',
    });
    assert.deepEqual(state, { kind: 'closed', reason: 'Deadline passed' });
});

test('closed with no explanation shows only the disabled button', () => {
    const state = applyState({ application_status: 'not_accepting', application_url: 'https://forms.gle/a' });
    assert.deepEqual(state, { kind: 'closed', reason: null });
});

// SH4: website vs social media links.
test('splits the website from social media links', () => {
    const links = [
        { id: 1, type: 'instagram', url: 'https://instagram.com/c' },
        { id: 2, type: 'website', url: 'https://club.org' },
        { id: 3, type: 'discord', url: 'https://discord.gg/x' },
    ];
    const { website, socials } = splitLinks(links);
    assert.equal(website.url, 'https://club.org');
    assert.deepEqual(socials.map((l) => l.type), ['instagram', 'discord']);
});

test('a club with no links has no website and no socials', () => {
    assert.deepEqual(splitLinks(), { website: null, socials: [] });
});