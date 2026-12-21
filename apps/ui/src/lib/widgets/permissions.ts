import type { InstalledWidget, WidgetManifest, WidgetPermission } from './types';

type Declares = Pick<WidgetManifest, 'permissions'>;

/**
 * What each permission lets a widget do, in display order. `label` names it on a widget row, and
 * `allows` is a line of the install dialog. `tried` completes "它试图…" on the error card.
 */
export const PERMISSIONS: Record<
	WidgetPermission,
	{ label: string; allows: string; tried: string }
> = {
	system: {
		label: '电脑使用',
		allows: '查看 CPU、GPU 和网络占用，以及占用最高的程序。',
		tried: '读取电脑的负载情况'
	},
	media: {
		label: '媒体',
		allows: '查看正在播放的内容，并进行播放、暂停、跳过或快退。',
		tried: '控制正在播放的内容'
	},
	apps: {
		label: '应用',
		allows: '查看开始菜单或应用菜单中的应用并打开它们。',
		tried: '访问你的应用'
	},
	audio: {
		label: '声音',
		allows: '查看并调节扬声器、麦克风和各个应用的音量。',
		tried: '访问你的声音设置'
	},
	fetch: {
		label: '互联网',
		allows: '连接任意网站或在线服务。',
		tried: '连接互联网'
	},
	webview: {
		label: '网页',
		allows: '使用浏览器配置的登录状态打开网页。',
		tried: '打开网页'
	},
	links: {
		label: '链接',
		allows: '在默认浏览器中打开网页。',
		tried: '在浏览器中打开链接'
	}
};

/**
 * The permissions that `widget` asks for, in display order. The manifest is not checked at run
 * time, so this drops repeats and unkown names.
 */
export const declaredPermissions = (widget: Declares): WidgetPermission[] =>
	(Object.keys(PERMISSIONS) as WidgetPermission[]).filter((permission) =>
		widget.permissions?.includes(permission)
	);

/** Built-in widgets ship with the app, so only the others show what they ask for. */
export const shownPermissions = (widget: InstalledWidget) =>
	widget.source === 'builtin' ? [] : declaredPermissions(widget);

/** The permissions that `latest` asks for and `installed` does not have, in display order. */
export const addedPermissions = (installed: Declares, latest: Declares) =>
	declaredPermissions(latest).filter((permission) => !installed.permissions?.includes(permission));

/** Tells if `widget` can call `api.webview`. Its placements then also get a Profile setting. */
export const usesWebview = (widget: Declares) => !!widget.permissions?.includes('webview');
