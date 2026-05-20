import { describe, expect, test } from "vitest";
import { isSystemSound, NOTIFICATION_SOUNDS, soundsForPlatform } from "./sounds";

describe("NOTIFICATION_SOUNDS", () => {
	test("provides preset lists for macos, linux, windows", () => {
		expect(NOTIFICATION_SOUNDS.macos.length).toBeGreaterThan(0);
		expect(NOTIFICATION_SOUNDS.linux.length).toBeGreaterThan(0);
		expect(NOTIFICATION_SOUNDS.windows.length).toBeGreaterThan(0);
	});

	test("each entry is a [label, path] tuple", () => {
		for (const list of Object.values(NOTIFICATION_SOUNDS)) {
			for (const [label, path] of list) {
				expect(typeof label).toBe("string");
				expect(label.length).toBeGreaterThan(0);
				expect(typeof path).toBe("string");
				expect(path.length).toBeGreaterThan(0);
			}
		}
	});
});

describe("isSystemSound", () => {
	test("returns true for macOS preset", () => {
		expect(isSystemSound("/System/Library/Sounds/Glass.aiff")).toBe(true);
	});
	test("returns true for Linux preset", () => {
		expect(isSystemSound("/usr/share/sounds/freedesktop/stereo/bell.oga")).toBe(true);
	});
	test("returns true for Windows preset", () => {
		expect(isSystemSound("C:\\Windows\\Media\\chimes.wav")).toBe(true);
	});
	test("returns false for a user-picked custom file", () => {
		expect(isSystemSound("/Users/me/Downloads/my-bell.wav")).toBe(false);
	});
	test("returns false for an empty string", () => {
		expect(isSystemSound("")).toBe(false);
	});
});

describe("soundsForPlatform", () => {
	test("returns the macOS list for macos", () => {
		expect(soundsForPlatform("macos")).toBe(NOTIFICATION_SOUNDS.macos);
	});
	test("returns the linux list for linux", () => {
		expect(soundsForPlatform("linux")).toBe(NOTIFICATION_SOUNDS.linux);
	});
	test("returns the windows list for windows", () => {
		expect(soundsForPlatform("windows")).toBe(NOTIFICATION_SOUNDS.windows);
	});
	test("falls back to macOS for unknown platform", () => {
		expect(soundsForPlatform("plan9")).toBe(NOTIFICATION_SOUNDS.macos);
	});
});
