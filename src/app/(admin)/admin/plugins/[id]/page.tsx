"use client";

import { useParams } from "next/navigation";
import { PluginSlot, useAdminPluginPages } from "@/plugins/plugin-slot";

export default function PluginAdminPage() {
	const { id } = useParams<{ id: string }>();
	const page = useAdminPluginPages().find((item) => item.id === id);
	return page ? <PluginSlot name="admin.plugins" only={page.id} /> : null;
}
