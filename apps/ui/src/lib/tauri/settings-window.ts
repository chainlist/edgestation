import { invoke } from '@tauri-apps/api/core';

/**
 * Opens the settings on the page at `path`, such as `/settings/ambient/display`, and gives them the
 * focus. If they are open, their page goes there (`onSettingsNavigate`). The host refuses a path
 * outside the settings.
 */
export const openSettings = (path: string) => invoke<void>('settings_open', { path });
