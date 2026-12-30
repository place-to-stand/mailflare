import { createContext, useContext, useEffect } from "react";
import type { DnsRecordsPublisher, DnsTableRecord } from "./types";

/** Lets a provider's setup add its records to the domain's one records table. */
export const DnsRecordsContext = createContext<DnsRecordsPublisher>(() => {});

export function usePublishDnsRecords(source: string, records: DnsTableRecord[]): void {
	const publish = useContext(DnsRecordsContext);
	const signature = JSON.stringify(records);
	useEffect(() => {
		publish(source, JSON.parse(signature) as DnsTableRecord[]);
		return () => publish(source, []);
	}, [publish, source, signature]);
}
