import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateApplication } from '../src/utils/application.js';

// MH9 acceptance criteria, checked against the validation rules.

test('accepting with a valid link is saved', () => {
    const { value, error } = validateApplication({
        application_status: 'accepting',
        application_url: '  https://forms.gle/abc123  ',
    });
    assert.equal(error, undefined);
    assert.equal(value.application_status, 'accepting');
    assert.equal(value.application_url, 'https://forms.gle/abc123');
});

test('accepting with no link is rejected', () => {
    const { error } = validateApplication({ application_status: 'accepting' });
    assert.match(error, /application link/);
});

test('accepting with an invalid link is rejected', () => {
    for (const url of ['not a url', 'ftp://x.com/form', 'https://localhost']) {
        const { error } = validateApplication({ application_status: 'accepting', application_url: url });
        assert.ok(error, `expected an error for ${url}`);
    }
});

test('closing keeps the link so it can be reopened later', () => {
    const { value } = validateApplication({
        application_status: 'not_accepting',
        application_url: 'https://forms.gle/abc123',
        status_reason: 'Deadline passed, see you in spring!',
    });
    assert.equal(value.application_url, 'https://forms.gle/abc123');
    assert.equal(value.status_reason, 'Deadline passed, see you in spring!');
});

test('closing with no link is allowed', () => {
    const { value, error } = validateApplication({ application_status: 'not_accepting' });
    assert.equal(error, undefined);
    assert.equal(value.application_url, null);
    assert.equal(value.status_reason, null);
});

test('explanation over 100 characters is rejected', () => {
    const { error } = validateApplication({
        application_status: 'not_accepting',
        status_reason: 'x'.repeat(101),
    });
    assert.match(error, /100 characters/);
});

test('explanation is cleared when applications open', () => {
    const { value } = validateApplication({
        application_status: 'accepting',
        application_url: 'https://forms.gle/abc123',
        status_reason: 'old text',
    });
    assert.equal(value.status_reason, null);
});

test('unknown status or missing body is rejected', () => {
    assert.ok(validateApplication({ application_status: 'open' }).error);
    assert.ok(validateApplication(undefined).error);
});