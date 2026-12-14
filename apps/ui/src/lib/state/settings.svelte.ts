import { convertFileSrc } from '@tauri-apps/api/core';
import { DEFAULT_AMBIENT_PAGES, DEFAULT_PAGES } from '#lib/layout/defaults.ts';
import type { Page } from '#lib/layout/types.ts';
import type { ShortcutAction, ShortcutChanges } from '#lib/shortcuts/actions.ts';
import { type BackgroundFrame, DEFAULT_FRAME } from '#lib/theme/background.ts';
import { DEFAULT_THEME } from '#lib/theme/presets.ts';
import type { ThemeSettings } from '#lib/theme/types.ts';
import { WINDOWS } from '#lib/platform.ts';
import type { ListingSort } from '#lib/widgets/marketplace/listing.ts';
import { allRead, persisted } from './persisted.svelte';

export interface DisplaySettings {
	/** `null` uses the first monitor that is not the main screen. */
	monitor: string | null;
}

export type PageDirection = 'horizontal' | 'vertical';

export type PageTransition = 'slide' | 'fade';

export type BackgroundType = 'color' | 'image' | 'video' | 'transparent';

export type AmbientAppearance = 'plain' | 'glass';

export type WidgetMaterial = 'frosted' | 'glass';

export type AmbientShape = 'notch' | 'pill';

export type AmbientGlassTone = 'auto' | 'dark' | 'light';

export interface Profile {
	/** Also the name of its data folder, so use only letters, digits and dashes. */
	id: string;
	name: string;
}

export const theme = persisted<ThemeSettings>('theme', DEFAULT_THEME);
/** A key of its own, so a change of blur does not send the image to all windows again. */
export const backgroundImage = persisted<string | null>('backgroundImage', null);
export const backgroundImageFrame = persisted<BackgroundFrame>(
	'backgroundImageFrame',
	DEFAULT_FRAME
);
export const backgroundVideo = persisted<string | null>('backgroundVideo', null);
export const backgroundVideoFrame = persisted<BackgroundFrame>(
	'backgroundVideoFrame',
	DEFAULT_FRAME
);
// Settings from before the type have none. Then the image shows if there is one.
const savedBackgroundType = persisted<BackgroundType | null>('backgroundType', null);
export const backgroundType = {
	get current(): BackgroundType {
		return savedBackgroundType.current ?? (backgroundImage.current ? 'image' : 'color');
	},
	set current(type: BackgroundType) {
		savedBackgroundType.current = type;
	}
};
export function backgroundMedia() {
	const type = backgroundType.current;
	if (type === 'image' && backgroundImage.current) {
		return { src: backgroundImage.current, video: false, frame: backgroundImageFrame };
	}
	if (type === 'video' && backgroundVideo.current) {
		return {
			src: convertFileSrc(backgroundVideo.current),
			video: true,
			frame: backgroundVideoFrame
		};
	}
}
export const backgroundBlur = persisted<number>('backgroundBlur', 0.15);
export const widgetOpacity = persisted<number>('widgetOpacity', 0.5);
export const widgetBlur = persisted<number>('widgetBlur', 0.7);
export const widgetMaterial = persisted<WidgetMaterial>('widgetMaterial', 'frosted');
export const liquidCards = () => WINDOWS && widgetMaterial.current === 'glass';
export const edgeSeeThrough = () => backgroundType.current === 'transparent' || liquidCards();

/** Milliseconds between two reads of the screen behind liquid glass. */
export interface GlassInterval {
	active: number;
	idle: number;
}

const GLASS_INTERVAL: GlassInterval = { active: 33, idle: 80 };

export const edgeGlassInterval = persisted<GlassInterval>('edgeGlassInterval', GLASS_INTERVAL);
export const pages = persisted<Page[]>('pages', DEFAULT_PAGES);
export const pageDirection = persisted<PageDirection>('pageDirection', 'horizontal');
export const pageTransition = persisted<PageTransition>('pageTransition', 'slide');
export const display = persisted<DisplaySettings>('display', { monitor: null });
export const freezeOnFullscreen = persisted<boolean>('freezeOnFullscreen', true);
export const returnMouseAfterTouch = persisted<boolean>('returnMouseAfterTouch', true);
export const profiles = persisted<Profile[]>('profiles', []);

export const shortcuts = persisted<ShortcutChanges>('shortcuts', {});
export const shortcutsFailed = persisted<ShortcutAction[]>('shortcutsFailed', []);

export const browseSort = persisted<ListingSort>('browseSort', 'downloads');
/** Only `switchMarketplace` changes it, so the host can restart the widgets in evry window. */
export const marketplaceOn = persisted<boolean>('marketplace', false);

/** Only `switchAmbient` changes it, because the host opens the window and reads it at launch. */
export const ambientOn = persisted<boolean>('ambient', false);
export const ambientPages = persisted<Page[]>('ambientPages', DEFAULT_AMBIENT_PAGES);
export const ambientPageDirection = persisted<PageDirection>('ambientPageDirection', 'horizontal');
export const ambientPageTransition = persisted<PageTransition>('ambientPageTransition', 'slide');
export const ambientAutoTurn = persisted<boolean>('ambientAutoTurn', false);
export const ambientAutoTurnSeconds = persisted<number>('ambientAutoTurnSeconds', 10);
export const ambientAppearance = persisted<AmbientAppearance>('ambientAppearance', 'glass');
export const ambientShape = persisted<AmbientShape>('ambientShape', 'notch');
export const ambientGlassTone = persisted<AmbientGlassTone>('ambientGlassTone', 'auto');

export const ambientGlassInterval = persisted<GlassInterval>(
	'ambientGlassInterval',
	GLASS_INTERVAL
);
export const ambientHideOnFullscreen = persisted<boolean>('ambientHideOnFullscreen', true);
export const ambientIntroduced = persisted<boolean>('ambientIntroduced', false);
export const communityIntroduced = persisted<boolean>('communityIntroduced', false);

// Keep this after the last `persisted()` of the file, so that it waits for all of them.
export const settingsReady = allRead();
