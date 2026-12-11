import { convertFileSrc } from '@tauri-apps/api/core';
import { DEFAULT_AMBIENT_PAGES, DEFAULT_PAGES } from '#lib/layout/defaults.ts';
import type { Page } from '#lib/layout/types.ts';
import type { ShortcutAction, ShortcutChanges } from '#lib/shortcuts/actions.ts';
import { type BackgroundFrame, DEFAULT_FRAME } from '#lib/theme/background.ts';
import { DEFAULT_THEME } from '#lib/theme/presets.ts';
import type { ThemeSettings } from '#lib/theme/types.ts';
import type { ListingSort } from '#lib/widgets/marketplace/listing.ts';
import { allRead, persisted } from './persisted.svelte';

export interface DisplaySettings {
	/**
	 * The name of the monitor for the Edge window. With `null`, the Edge uses the first monitor
	 * that is not the main screen.
	 */
	monitor: string | null;
}

/** The direction of the Edge pages, for the layout and for a swipe. */
export type PageDirection = 'horizontal' | 'vertical';

/**
 * How the Edge goes from one page to the next. `slide` moves the pages along the swipe axis.
 * `fade` blends one page into the other in place.
 */
export type PageTransition = 'slide' | 'fade';

/**
 * What shows behind the Edge pages. `transparent` shows the desktop through the Edge window, for
 * an animated wallpaper such as Wallpaper Engine. Only Windows has it.
 */
export type BackgroundType = 'color' | 'image' | 'video' | 'transparent';

/**
 * What Ambient is made of. `plain` is solid black. `glass` is liquid glass: it blurs, bends and
 * tints what is behind Ambient (see `lib/glass/`).
 */
export type AmbientAppearance = 'plain' | 'glass';

/**
 * The shape of Ambient. `notch` hangs from the top edge of the screen, joined to it by two inward
 * curves. `pill` floats a little below the top edge, round at both ends when closed.
 */
export type AmbientShape = 'notch' | 'pill';

/**
 * The tone of liquid glass. `auto` is smoky with light text over a dark backdrop, and milky with
 * dark text over a bright one. `dark` and `light` keep one tone whatever is behind.
 */
export type AmbientGlassTone = 'auto' | 'dark' | 'light';

/**
 * A browser profile for widget web views, with its own sign-ins and cookies. The list does not
 * include the Default profile, wich is the browser data of the app.
 */
export interface Profile {
	/** Also the name of its data folder, so use only letters, digits and dashes. */
	id: string;
	name: string;
}

export const theme = persisted<ThemeSettings>('theme', DEFAULT_THEME);
/**
 * The image behind the Edge pages as a data URL (see `readBackground`), or `null`. It has its own
 * key, so a change of blur does not send the image to all windows again.
 */
export const backgroundImage = persisted<string | null>('backgroundImage', null);
/** The fit, position and zoom of the background image. */
export const backgroundImageFrame = persisted<BackgroundFrame>(
	'backgroundImageFrame',
	DEFAULT_FRAME
);
/** The path of the background video file, or `null`. The Edge plays the file from its place. */
export const backgroundVideo = persisted<string | null>('backgroundVideo', null);
/** The fit, position and zoom of the background video. */
export const backgroundVideoFrame = persisted<BackgroundFrame>(
	'backgroundVideoFrame',
	DEFAULT_FRAME
);
// Settings from before the type have none. Then the image shows if there is one.
const savedBackgroundType = persisted<BackgroundType | null>('backgroundType', null);
/** What shows behind the Edge pages. An image or video type without a file shows the color. */
export const backgroundType = {
	get current(): BackgroundType {
		return savedBackgroundType.current ?? (backgroundImage.current ? 'image' : 'color');
	},
	set current(type: BackgroundType) {
		savedBackgroundType.current = type;
	}
};
/** The image or video behind the Edge pages with its frame setting, or `undefined` for none. */
export function backgroundMedia() {
	const type = backgroundType.current;
	if (type === 'image' && backgroundImage.current) {
		return { src: backgroundImage.current, video: false, frame: backgroundImageFrame };
	}
	if (type === 'video' && backgroundVideo.current) {
		// The file picker lets the asset protocol serve the file (see lib.rs for a restart).
		return {
			src: convertFileSrc(backgroundVideo.current),
			video: true,
			frame: backgroundVideoFrame
		};
	}
}
/** The blur of the background image or video, from 0 (sharp) to 1. */
export const backgroundBlur = persisted<number>('backgroundBlur', 0.15);
/** The opacity of the widget cards on the Edge, from 0 to 1 (opaque). */
export const widgetOpacity = persisted<number>('widgetOpacity', 0.5);
/** The blur of what shows through the widget cards on the Edge, from 0 (sharp) to 1. */
export const widgetBlur = persisted<number>('widgetBlur', 0.7);
export const pages = persisted<Page[]>('pages', DEFAULT_PAGES);
export const pageDirection = persisted<PageDirection>('pageDirection', 'horizontal');
export const pageTransition = persisted<PageTransition>('pageTransition', 'slide');
export const display = persisted<DisplaySettings>('display', { monitor: null });
/** If true, the widgets on the Edge pause while another app is full screen. */
export const freezeOnFullscreen = persisted<boolean>('freezeOnFullscreen', true);
/** If true, the mouse pointer goes back where it was after a touch on the Edge (Windows, X11). */
export const returnMouseAfterTouch = persisted<boolean>('returnMouseAfterTouch', true);
export const profiles = persisted<Profile[]>('profiles', []);

/** The shortcuts that the user changed or turned off. The other shortcuts keep the the default. */
export const shortcuts = persisted<ShortcutChanges>('shortcuts', {});
/**
 * The shortcuts that the Edge window could not register, usually because another app has them.
 * The Edge window writes this list, and the settings window shows it.
 */
export const shortcutsFailed = persisted<ShortcutAction[]>('shortcutsFailed', []);

/** The order of Settings > Widgets > Marketplace. */
export const browseSort = persisted<ListingSort>('browseSort', 'downloads');
/**
 * If true, the user turned the marketplace on and accepted its warning. The host reads it too.
 * While it is false, marketplace widgets do not run and the app does not contact the registry.
 * Only `switchMarketplace` changes it, so the host can restart the widgets in every window.
 */
export const marketplaceOn = persisted<boolean>('marketplace', false);

/**
 * If true, Ambient shows on the main screen. Only `switchAmbient` changes it, because the host
 * opens and closes the window and reads the value at launch.
 */
export const ambientOn = persisted<boolean>('ambient', false);
/** The Ambient pages. Each has a grid for open Ambient and one widget for closed Ambient. */
export const ambientPages = persisted<Page[]>('ambientPages', DEFAULT_AMBIENT_PAGES);
/** How Ambient turns its pages, open and closed. The Edge has its own `pageDirection`. */
export const ambientPageDirection = persisted<PageDirection>('ambientPageDirection', 'horizontal');
export const ambientPageTransition = persisted<PageTransition>('ambientPageTransition', 'slide');
/**
 * If true, closed Ambient goes to the next page on its own every `ambientAutoTurnSeconds`. After
 * the last page, it starts again at the first.
 */
export const ambientAutoTurn = persisted<boolean>('ambientAutoTurn', false);
/** The time in seconds that closed Ambient shows a page before it turns to the next. */
export const ambientAutoTurnSeconds = persisted<number>('ambientAutoTurnSeconds', 10);
/**
 * What Ambient is made of. Liquid glass by default. Where the web view cannot draw the glass,
 * Ambient is plain (see the Ambient page).
 */
export const ambientAppearance = persisted<AmbientAppearance>('ambientAppearance', 'glass');
/** The shape of Ambient, whatever it is made of. */
export const ambientShape = persisted<AmbientShape>('ambientShape', 'notch');
/** The tone of Ambient as liquid glass. */
export const ambientGlassTone = persisted<AmbientGlassTone>('ambientGlassTone', 'auto');
/**
 * If true, Ambient hides and its widgets pause while another app is full screen. The windows of
 * EdgeStation never count.
 */
export const ambientHideOnFullscreen = persisted<boolean>('ambientHideOnFullscreen', true);
/**
 * If true, the user has met Ambient: they answered the card that introduces it on the Edge, or
 * turned Ambient on. The card does not show again (see AmbientIntro).
 */
export const ambientIntroduced = persisted<boolean>('ambientIntroduced', false);
/**
 * If true, the user has met the community: they answered the card that introduces the subreddit
 * of EdgeStation on the Edge. The card does not show again (see CommunityIntro).
 */
export const communityIntroduced = persisted<boolean>('communityIntroduced', false);

// Keep this after the last `persisted()` of the file, so that it waits for all of them.
export const settingsReady = allRead();
