export type TextSizePreference = "small" | "normal" | "large";

export const TEXT_SIZE_STORAGE_KEY = "mailflare-text-size";

// Root font size: Tailwind sizes are in rem, so text and spacing scale together.
const ROOT_SIZES: Record<TextSizePreference, string> = { small: "93.75%", normal: "", large: "112.5%" };

// Runs in <head> before paint, so the page does not resize after it loads. Keep it in sync with applyTextSize.
export const textSizeBootstrapScript = `(() => {
	try {
		const size = ${JSON.stringify(ROOT_SIZES)}[localStorage.getItem("${TEXT_SIZE_STORAGE_KEY}")];
		if (size) document.documentElement.style.fontSize = size;
	} catch {}
})();`;

export function readTextSizePreference(): TextSizePreference {
	if (typeof window === "undefined") return "normal";
	try {
		const saved = localStorage.getItem(TEXT_SIZE_STORAGE_KEY);
		return saved === "small" || saved === "large" ? saved : "normal";
	} catch {
		return "normal";
	}
}

export function applyTextSize(preference: TextSizePreference): void {
	if (typeof document === "undefined") return;
	document.documentElement.style.fontSize = ROOT_SIZES[preference];
}

export function saveTextSizePreference(preference: TextSizePreference): void {
	try {
		if (preference === "normal") localStorage.removeItem(TEXT_SIZE_STORAGE_KEY);
		else localStorage.setItem(TEXT_SIZE_STORAGE_KEY, preference);
	} catch {
		// Storage can be unavailable in private windows; the size still applies for this page.
	}
	applyTextSize(preference);
}
