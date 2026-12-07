import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNumber, GRADLE, packageVersion, withGradleVersion, withXcodeVersion, XCODE } from './app-version';

describe("the apps' version numbers", () => {
  it('come from the version, and go up with it', () => {
    expect(buildNumber('0.8.0')).toBe(800);
    expect(buildNumber('1.2.3')).toBe(10203);
    const order = ['0.8.0', '0.8.1', '0.9.0', '0.99.99', '1.0.0', '1.0.1', '2.0.0'].map(buildNumber);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(() => buildNumber('0.100.0')).toThrow();
    expect(() => buildNumber('1.0')).toThrow();
  });

  // If this fails, run `npx tsx scripts/app-version.ts` (npm run build:app does) and commit what it changes.
  it("are package.json's in the Android and iOS projects", () => {
    const version = packageVersion();
    const gradle = readFileSync(GRADLE, 'utf8');
    const xcode = readFileSync(XCODE, 'utf8');
    expect(gradle).toBe(withGradleVersion(gradle, version));
    expect(xcode).toBe(withXcodeVersion(xcode, version));
    expect(gradle).toContain(`versionCode ${buildNumber(version)}`);
    expect(xcode.match(/MARKETING_VERSION = [^;]+;/g)).toEqual([`MARKETING_VERSION = ${version};`, `MARKETING_VERSION = ${version};`]);
  });
});
