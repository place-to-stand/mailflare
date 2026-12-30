import { Globe2 } from "@/components/icons";
import { cn } from "@/lib/utils";

/** The domain's own favicon, over a globe for domains that have none. */
export default function DomainFavicon({ hostname, className }: { hostname: string; className?: string }) {
	return (
		<span className={cn("relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted text-fg-muted", className)}>
			<Globe2 className="h-1/2 w-1/2" />
			<img
				key={hostname}
				src={`https://${hostname}/favicon.ico`}
				alt=""
				className="absolute inset-0 h-full w-full bg-surface object-contain p-1"
				onError={(event) => event.currentTarget.remove()}
			/>
		</span>
	);
}
