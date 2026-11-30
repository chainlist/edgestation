import { invoke } from '@tauri-apps/api/core';

export const openLink = (url: string) => invoke('open_link', { url });
