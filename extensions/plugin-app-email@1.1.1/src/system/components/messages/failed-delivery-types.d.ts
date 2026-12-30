import type { OutboundFailure } from "@mailflare/plugin-sdk/host/lib/email/outbound-failure-types";

export type FailedDeliveryProps = {
	messageId: string;
	failure?: OutboundFailure;
	className?: string;
};
