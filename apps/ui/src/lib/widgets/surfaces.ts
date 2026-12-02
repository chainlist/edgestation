import type { WidgetManifest, WidgetSurface } from './types';

/** True if the widget can show on `surface`. Only a widget with `ambient: true` fits the pill. */
export const showsOn = (manifest: Pick<WidgetManifest, 'ambient'>, surface: WidgetSurface) =>
	surface === 'card' || manifest.ambient === true;
