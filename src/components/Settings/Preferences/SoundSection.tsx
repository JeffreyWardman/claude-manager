import { invoke } from "@tauri-apps/api/core";
import { isSystemSound, soundsForPlatform } from "../../../sounds";
import { StorageKeys, writeBool, writeString } from "../../../storage";
import { pathBasename } from "../../../utils";
import { ChipButton } from "../../ChipButton";
import { SECTION_HEADER_STYLE } from "./sharedStyles";

interface Props {
	platform: string;
	notifSound: boolean;
	setNotifSound: (v: boolean) => void;
	notifSoundPath: string;
	setNotifSoundPath: (v: string) => void;
}

export function SoundSection({
	platform,
	notifSound,
	setNotifSound,
	notifSoundPath,
	setNotifSoundPath,
}: Props) {
	const sounds = soundsForPlatform(platform);
	const isCustom = notifSoundPath && !isSystemSound(notifSoundPath);
	return (
		<>
			<div style={SECTION_HEADER_STYLE}>COMPLETION SOUND</div>
			<label
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					cursor: "pointer",
					fontSize: 12,
					color: "var(--text-secondary)",
				}}
			>
				<input
					type="checkbox"
					checked={notifSound}
					onChange={(e) => {
						const val = e.target.checked;
						setNotifSound(val);
						writeBool(StorageKeys.notifSoundEnabled, val);
					}}
					style={{ accentColor: "var(--accent)" }}
				/>
				Play sound when a session completes
			</label>
			{notifSound && (
				<div
					style={{
						marginTop: 8,
						marginLeft: 24,
						display: "flex",
						flexDirection: "column",
						gap: 6,
					}}
				>
					<div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
						{sounds.map(([name, path]) => {
							const isSelected = notifSoundPath === path;
							return (
								<ChipButton
									key={name}
									active={isSelected}
									onClick={() => {
										setNotifSoundPath(path);
										writeString(StorageKeys.notifSoundPath, path);
										invoke("play_sound", { path });
									}}
								>
									{name}
								</ChipButton>
							);
						})}
					</div>
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<button
							type="button"
							onClick={async () => {
								const { open } = await import("@tauri-apps/plugin-dialog");
								const path = await open({
									title: "Select notification sound",
									filters: [
										{
											name: "Audio",
											extensions: ["mp3", "wav", "ogg", "m4a", "aac", "aiff"],
										},
									],
								});
								if (typeof path === "string") {
									setNotifSoundPath(path);
									writeString(StorageKeys.notifSoundPath, path);
									import("@tauri-apps/api/core").then(({ convertFileSrc }) => {
										new Audio(convertFileSrc(path)).play().catch(() => {});
									});
								}
							}}
							style={{
								background: "var(--bg-main)",
								border: "1px solid var(--border)",
								borderRadius: 4,
								color: "var(--text-secondary)",
								fontSize: 10,
								padding: "2px 6px",
								minHeight: 24,
								cursor: "pointer",
								fontFamily: "inherit",
							}}
						>
							Custom file...
						</button>
						{isCustom && (
							<span
								style={{
									fontSize: 10,
									color: "var(--text-muted)",
									overflow: "hidden",
									textOverflow: "ellipsis",
									whiteSpace: "nowrap",
									flex: 1,
								}}
							>
								{pathBasename(notifSoundPath)}
							</span>
						)}
					</div>
				</div>
			)}
		</>
	);
}
