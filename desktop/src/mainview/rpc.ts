import Electrobun, { Electroview } from "electrobun/view";
import { useEffect, useState } from "react";
import type { CheckActionId, EarpieceRPC, SaveResult, Snapshot } from "../shared/types";

let current: Snapshot | null = null;
const listeners = new Set<(snapshot: Snapshot) => void>();

export function publishSnapshot(snapshot: Snapshot) {
	current = snapshot;
	listeners.forEach((listener) => listener(snapshot));
}

const rpc = Electroview.defineRPC<EarpieceRPC>({
	maxRequestTime: 60_000,
	handlers: {
		requests: {},
		messages: { snapshotChanged: publishSnapshot },
	},
});

new Electrobun.Electroview({ rpc });

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

// A request that times out or throws comes back as a failed result, so a button never stays busy.
async function attempt(request: Promise<{ ok: boolean; message: string }>) {
	try {
		return await request;
	} catch (error) {
		return { ok: false, message: reason(error) };
	}
}

async function save(request: Promise<SaveResult>): Promise<SaveResult> {
	try {
		return await request;
	} catch (error) {
		return { ok: false, error: reason(error) };
	}
}

type Params<K extends keyof EarpieceRPC["bun"]["requests"]> = EarpieceRPC["bun"]["requests"][K]["params"];

export const api = {
	settings: () => rpc.request.settings({}),
	runAction: (id: CheckActionId) => attempt(rpc.request.runAction({ id })),
	openTask: (id: string) => attempt(rpc.request.openTask({ id })),
	checkForUpdate: () => attempt(rpc.request.checkForUpdate({})),
	startTestLine: () => rpc.request.startTestLine({}).then(publishSnapshot, () => undefined),
	stopTestLine: () => rpc.request.stopTestLine({}).then(publishSnapshot, () => undefined),
	pickFolder: (from: string) => rpc.request.pickFolder({ from }).catch(() => null),
	saveCommand: (params: Params<"saveCommand">) => save(rpc.request.saveCommand(params)),
	deleteCommand: (name: string) => save(rpc.request.deleteCommand({ name })),
	saveSettings: (params: Params<"saveSettings">) => save(rpc.request.saveSettings(params)),
	setDirty: (dirty: boolean) => void rpc.request.setDirty({ dirty }).catch(() => undefined),
	quit: () => void rpc.request.quit({}).catch(() => undefined),
};

export function useSnapshot() {
	const [snapshot, setSnapshot] = useState(current);
	useEffect(() => {
		listeners.add(setSnapshot);
		if (current) setSnapshot(current);
		else void rpc.request.snapshot({ refresh: true }).then(publishSnapshot, () => undefined);
		return () => void listeners.delete(setSnapshot);
	}, []);
	return snapshot;
}
