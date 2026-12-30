export type DomainRuleAction = "store" | "forward" | "reject";
export type DomainRuleField = "recipient" | "sender" | "title" | "content" | "mail_type";
export type DomainRuleOperator = "contains" | "exact" | "starts_with" | "ends_with" | "regex";

export type DomainRule = {
	id: string;
	domainId: string;
	name: string | null;
	enabled: boolean;
	matchField: DomainRuleField;
	matchOperator: DomainRuleOperator;
	matchValue: string;
	action: DomainRuleAction;
	mailboxId: string | null;
	forwardTo: string | null;
	keepCopy: boolean;
	rejectReason: string | null;
	priority: number;
	matchCount: number;
	lastMatchedAt: string | number | null;
};

export type DomainRuleMailbox = {
	id: string;
	localPart: string;
	displayName: string | null;
	disabled: boolean;
};

export type DomainRuleInput = {
	domainId: string;
	/** Step-up grant, sent when the server asks to confirm a forward to an outside address. */
	stepUpToken?: string;
	name?: string;
	enabled: boolean;
	matchField: DomainRuleField;
	matchOperator: DomainRuleOperator;
	matchValue: string;
	action: DomainRuleAction;
	mailboxId?: string | null;
	forwardTo?: string | null;
	keepCopy: boolean;
	rejectReason?: string | null;
	priority: number;
};

export type DomainRoutingProps = {
	domain?: {
		id: string;
		hostname: string;
	};
};

export type DomainRoutingPageProps = DomainRoutingProps & {
	/** Domain dropdown, shown at the top right of the page header. */
	picker?: import("react").ReactNode;
	/** Without it (released Email app versions) the page draws its own header. */
	renderHeader?: (actions: import("react").ReactNode) => import("react").ReactNode;
};
