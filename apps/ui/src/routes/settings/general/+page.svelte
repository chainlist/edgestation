<script lang="ts">
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
	import PageHeader from '#lib/components/settings/PageHeader.svelte';
	import SettingsGroup from '#lib/components/settings/SettingsGroup.svelte';
	import SettingsRow from '#lib/components/settings/SettingsRow.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { createAppUpdate, openChangelog } from '#lib/state/app-update.svelte.ts';
	import { freezeOnFullscreen, returnMouseAfterTouch } from '#lib/state/settings.svelte.ts';
	import { appVersion } from '#lib/tauri/app-version.ts';

	const id = $props.id();

	/**
	 * True if the system opens the app when you sign in. It is `undefined` until the read is
	 * done. The system keeps this value, not the store, so a change in Task Manager (Windows) or
	 * in the autostart folder (Linux) also shows here.
	 */
	let openAtStartup = $state<boolean>();
	isEnabled().then((on) => (openAtStartup = on), console.error);

	async function setOpenAtStartup(on: boolean) {
		openAtStartup = on;
		try {
			await (on ? enable() : disable());
		} catch (e) {
			console.error(e);
			openAtStartup = !on;
		}
	}

	let version = $state<string>();
	appVersion().then((v) => (version = v), console.error);

	/** The newer release that Check for updates found. It installs only when the user says so. */
	const offer = createAppUpdate();
	/** The result of Check for updates. It shows in place of the row description. */
	let updateStatus = $state<string>();

	async function checkForUpdates() {
		updateStatus = '正在查找新版本…';
		const found = await offer.check();
		updateStatus = offer.error
			? undefined
			: found
				? `EdgeStation ${found.version} 已发布，你当前是 ${found.currentVersion}。`
				: '你已经在使用最新版本。';
	}

	async function install() {
		if (!offer.update) return;
		const shown = updateStatus;
		updateStatus = `正在更新到 ${offer.update.version}。更新完成后 EdgeStation 会自动关闭并重新打开。`;
		if (!(await offer.install())) updateStatus = shown;
	}
</script>

<PageHeader
	title="通用"
	description="EdgeStation 的运行方式：登录时是否自动启动、其他应用全屏时副屏是否暂停、触摸后鼠标指针去哪，以及如何更新。"
/>

<div class="grid gap-8">
	<SettingsGroup title="启动">
		<SettingsRow
			label="开机自动启动"
			description="登录后在副屏上自动启动 EdgeStation。要打开设置，可点击托盘图标或再次启动 EdgeStation。"
			for="{id}-startup"
		>
			<Switch
				id="{id}-startup"
				bind:checked={() => openAtStartup ?? false, setOpenAtStartup}
				disabled={openAtStartup === undefined}
			/>
		</SettingsRow>
	</SettingsGroup>

	<SettingsGroup title="其他应用全屏时">
		<SettingsRow
			label="暂停小部件"
			description="有游戏或视频全屏覆盖任意显示器时，小部件会暂停轮询和重绘，副屏上会显示“已暂停”标记。"
			for="{id}-pause"
		>
			<Switch
				id="{id}-pause"
				bind:checked={() => freezeOnFullscreen.current, (on) => (freezeOnFullscreen.current = on)}
			/>
		</SettingsRow>
		{#snippet note()}
			切换到其他应用或退出全屏后，小部件会恢复运行；触摸副屏不会恢复。
		{/snippet}
	</SettingsGroup>

	<SettingsGroup title="触摸">
		<SettingsRow
			label="触摸后鼠标回到原位"
			description="在 Windows 以及使用 X11 的 Linux 上，触摸副屏会把鼠标指针移到触摸位置。开启此项后，手指一抬起，指针就会回到原来的位置。"
			for="{id}-mouse"
		>
			<Switch
				id="{id}-mouse"
				bind:checked={
					() => returnMouseAfterTouch.current, (on) => (returnMouseAfterTouch.current = on)
				}
			/>
		</SettingsRow>
	</SettingsGroup>

	<SettingsGroup title="更新">
		<SettingsRow
			label={version ? `Version ${version}` : 'Version'}
			description={updateStatus ??
				'EdgeStation looks for a newer release each time it opens, and asks on the Edge before it installs it.'}
			error={offer.error}
		>
			<Button variant="link" onclick={openChangelog}><ExternalLink />更新内容</Button>
			{#if offer.update}
				<Button onclick={install} disabled={offer.busy}>
					{offer.installLabel}
				</Button>
			{:else}
				<Button variant="outline" onclick={checkForUpdates} disabled={offer.busy}>检查更新</Button>
			{/if}
		</SettingsRow>
	</SettingsGroup>
</div>
