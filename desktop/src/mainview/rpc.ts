import Electrobun, { Electroview } from "electrobun/view";
import { useEffect, useState } from "react";
import type { EarpieceRPC, Snapshot } from "../shared/types";

const snapshotListeners = new Set<(snapshot: Snapshot) => void>();
const reportListeners = new Set<(id: string) => void>();

const rpc = Electroview.defineRPC<EarpieceRPC>({
	maxRequestTime: 60_000,
	handlers: {
		requests: {},
		messages: {
			snapshotChanged: (snapshot) => snapshotListeners.forEach((listener) => listener(snapshot)),
			showReport: ({ id }) => reportListeners.forEach((listener) => listener(id)),
		},
	},
});

new Electrobun.Electroview({ rpc });

export const api = rpc.request;

export function useSnapshot() {
	const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
	useEffect(() => {
		snapshotListeners.add(setSnapshot);
		void api.snapshot({ refresh: true }).then(setSnapshot);
		return () => void snapshotListeners.delete(setSnapshot);
	}, []);
	return [snapshot, setSnapshot] as const;
}

export function onShowReport(listener: (id: string) => void) {
	reportListeners.add(listener);
	return () => void reportListeners.delete(listener);
}
