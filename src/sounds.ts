/**
 * Built-in notification sound presets per platform. The first element of each
 * tuple is the display label; the second is the absolute path passed to the
 * backend's `play_sound` command.
 */
export const NOTIFICATION_SOUNDS: Record<string, [string, string][]> = {
	linux: [
		["Bell", "/usr/share/sounds/freedesktop/stereo/bell.oga"],
		["Complete", "/usr/share/sounds/freedesktop/stereo/complete.oga"],
		["Dialog Info", "/usr/share/sounds/freedesktop/stereo/dialog-information.oga"],
		["Message", "/usr/share/sounds/freedesktop/stereo/message.oga"],
		["Service Login", "/usr/share/sounds/freedesktop/stereo/service-login.oga"],
	],
	windows: [
		["Balloon", "C:\\Windows\\Media\\Windows Balloon.wav"],
		["Chimes", "C:\\Windows\\Media\\chimes.wav"],
		["Chord", "C:\\Windows\\Media\\chord.wav"],
		["Ding", "C:\\Windows\\Media\\Windows Ding.wav"],
		["Foreground", "C:\\Windows\\Media\\Windows Foreground.wav"],
		["Notify", "C:\\Windows\\Media\\Windows Notify.wav"],
		["Notify Calendar", "C:\\Windows\\Media\\Windows Notify Calendar.wav"],
		["Notify Email", "C:\\Windows\\Media\\Windows Notify Email.wav"],
		["Print Complete", "C:\\Windows\\Media\\Windows Print complete.wav"],
		["Tada", "C:\\Windows\\Media\\tada.wav"],
	],
	macos: [
		["Basso", "/System/Library/Sounds/Basso.aiff"],
		["Blow", "/System/Library/Sounds/Blow.aiff"],
		["Bottle", "/System/Library/Sounds/Bottle.aiff"],
		["Frog", "/System/Library/Sounds/Frog.aiff"],
		["Funk", "/System/Library/Sounds/Funk.aiff"],
		["Glass", "/System/Library/Sounds/Glass.aiff"],
		["Hero", "/System/Library/Sounds/Hero.aiff"],
		["Morse", "/System/Library/Sounds/Morse.aiff"],
		["Ping", "/System/Library/Sounds/Ping.aiff"],
		["Pop", "/System/Library/Sounds/Pop.aiff"],
		["Purr", "/System/Library/Sounds/Purr.aiff"],
		["Sosumi", "/System/Library/Sounds/Sosumi.aiff"],
		["Submarine", "/System/Library/Sounds/Submarine.aiff"],
		["Tink", "/System/Library/Sounds/Tink.aiff"],
	],
};

/** Prefixes that identify a path as one of the built-in system sounds above. */
const SYSTEM_SOUND_PREFIXES = ["/System/", "/usr/share/sounds/", "C:\\Windows\\Media\\"];

/**
 * True when `path` is one of the platform-built-in sound presets. False for
 * user-picked custom files (which the Settings UI labels accordingly).
 */
export function isSystemSound(path: string): boolean {
	return SYSTEM_SOUND_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/** Returns the built-in sound list for the given platform, falling back to macOS. */
export function soundsForPlatform(platform: string): [string, string][] {
	return NOTIFICATION_SOUNDS[platform] ?? NOTIFICATION_SOUNDS.macos;
}
