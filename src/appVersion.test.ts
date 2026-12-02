import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from './appVersion';

describe('version de l app', () => {
  it('est identique dans package.json, le client et Android', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const gradle = readFileSync('android/app/build.gradle', 'utf8');
    expect(APP_VERSION).toBe('1.5.0');
    expect(pkg.version).toBe(APP_VERSION);
    expect(gradle).toContain(`versionName "${APP_VERSION}"`);
  });
});
