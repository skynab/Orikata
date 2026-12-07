/**
 * Writes package.json's version into the Android and iOS projects, which each want it twice: the version people see
 * (0.8.0), and a whole number that must be higher for every build uploaded to a store (Android's versionCode, iOS's
 * build number). The number comes from the version, 1.2.3 → 10203, so it goes up whenever the version does: to upload
 * again with nothing else changed, bump the patch. Run by `npm run build:app` and by the update-version skill;
 * app-version.test.ts checks the projects match. See docs/mobile-apps-plan.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..');
export const GRADLE = join(root, 'android/app/build.gradle');
export const XCODE = join(root, 'ios/App/App.xcodeproj/project.pbxproj');

/** The stores' build number for a version: MAJOR × 10000 + MINOR × 100 + PATCH. */
export function buildNumber(version: string): number {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!parts) throw new Error(`Version ${version} isn't MAJOR.MINOR.PATCH`);
  const [major, minor, patch] = parts.slice(1).map(Number);
  // Past 99, 0.100.0 would come out lower than 0.99.9.
  if (minor > 99 || patch > 99) throw new Error(`Version ${version}: the build number needs MINOR and PATCH under 100`);
  return major * 10000 + minor * 100 + patch;
}

export function packageVersion(): string {
  return (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version;
}

/** The Android project's build.gradle with this version. */
export function withGradleVersion(gradle: string, version: string): string {
  return gradle.replace(/versionCode \d+/, `versionCode ${buildNumber(version)}`).replace(/versionName "[^"]*"/, `versionName "${version}"`);
}

/** The Xcode project with this version, in both its Debug and Release settings. */
export function withXcodeVersion(project: string, version: string): string {
  return project
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${buildNumber(version)};`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = packageVersion();
  writeFileSync(GRADLE, withGradleVersion(readFileSync(GRADLE, 'utf8'), version));
  writeFileSync(XCODE, withXcodeVersion(readFileSync(XCODE, 'utf8'), version));
  console.log(`Android and iOS apps at version ${version}, build ${buildNumber(version)}`);
}
