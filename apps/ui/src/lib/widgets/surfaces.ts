import type { WidgetManifest, WidgetSurface } from './types';

/** True if the widget can show on `surface`. Only a widget with `ambient: true` fits closed Ambient. */
export const showsOn = (manifest: Pick<WidgetManifest, 'ambient'>, surface: WidgetSurface) =>
	surface === 'card' || manifest.ambient === true;
