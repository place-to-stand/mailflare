import { useSyncExternalStore } from "react";

const STORAGE_KEY = "mailflare-preview-mode";
const CHANGE_EVENT = "mailflare:preview-mode-changed";

/** While on, opening an unread email leaves it unread. Read directly by the open handlers. */
export function isPreviewMode(): boolean {
	try {
		return localStorage.getItem(STORAGE_KEY) === "on";
	} catch {
		return false;
	}
}

export function setPreviewMode(enabled: boolean) {
	try {
		localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
	} catch {
		return;
	}
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
	window.addEventListener(CHANGE_EVENT, onChange);
	window.addEventListener("storage", onChange);
	return () => {
		window.removeEventListener(CHANGE_EVENT, onChange);
		window.removeEventListener("storage", onChange);
	};
}

export function usePreviewMode() {
	return useSyncExternalStore(subscribe, isPreviewMode, () => false);
}
