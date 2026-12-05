import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeHref } from '../src/lib/safeUrl.js';

// XSS hardening: only http(s) links become clickable (Apply button, club links).

test('web links are kept', () => {
    assert.equal(safeHref('https://forms.gle/abc123'), 'https://forms.gle/abc123');
    assert.equal(safeHref('http://example.org/join'), 'http://example.org/join');
    assert.equal(safeHref('https://www.instagram.com/ucla'), 'https://www.instagram.com/ucla');
});

test('the scheme is checked without caring about letter case', () => {
    assert.equal(safeHref('HTTPS://Example.org/Path'), 'https://example.org/Path');
});

test('script and data links are rejected', () => {
    for (const url of [
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
    ]) {
        assert.equal(safeHref(url), null, url);
    }
});

test('script links hidden behind spaces, tabs or newlines are rejected', () => {
    for (const url of [
        '  javascript:alert(1)',
        '\tjavascript:alert(1)',
        'java\tscript:alert(1)',
        'java\nscript:alert(1)',
    ]) {
        assert.equal(safeHref(url), null, JSON.stringify(url));
    }
});

test('protocol-relative and relative links are rejected', () => {
    for (const url of ['//evil.com', '//evil.com/login', '/clubs', 'evil.com']) {
        assert.equal(safeHref(url), null, url);
    }
});

test('other schemes, empty values and non-strings are rejected', () => {
    for (const url of ['mailto:club@ucla.edu', 'ftp://example.org/f', '', '   ', null, undefined, 42, {}]) {
        assert.equal(safeHref(url), null, String(url));
    }
});
