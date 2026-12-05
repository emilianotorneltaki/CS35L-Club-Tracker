import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateLink } from '../src/utils/links.js';
import { validateApplication } from '../src/utils/application.js';

// XSS hardening: links shown on club pages (club links and the Apply button)
// must be web links. Anything that could run a script is rejected.

const DANGEROUS = [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '   javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '//evil.com',
    '//evil.com/login',
];

test('club links reject script, data and protocol-relative links', () => {
    for (const url of DANGEROUS) {
        const { error } = validateLink('website', url);
        assert.ok(error, `expected an error for ${JSON.stringify(url)}`);
    }
});

test('application links reject script, data and protocol-relative links', () => {
    for (const url of DANGEROUS) {
        const { error } = validateApplication({ application_status: 'accepting', application_url: url });
        assert.ok(error, `expected an error for ${JSON.stringify(url)}`);
    }
});

test('saved links always start with http:// or https:// (matching the database checks)', () => {
    for (const url of ['HTTPS://Example.org/join', '  https://forms.gle/abc  ', 'http://club.org']) {
        const { url: saved, error } = validateLink('website', url);
        assert.equal(error, undefined, url);
        assert.match(saved, /^https?:\/\//);
    }
});
