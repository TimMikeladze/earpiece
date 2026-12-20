export function clock(at: string | Date) {
	return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function ago(at: string | Date, now = new Date()) {
	const seconds = Math.max(0, Math.round((now.getTime() - new Date(at).getTime()) / 1000));
	if (seconds < 60) return `${seconds} s ago`;
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes} min ago`;
	const date = new Date(at);
	const days = Math.floor((startOfDay(now) - startOfDay(date)) / 86_400_000);
	if (days === 0) return `today at ${clock(date)}`;
	if (days === 1) return `yesterday at ${clock(date)}`;
	return `${date.toLocaleDateString([], { month: "short", day: "numeric" })} at ${clock(date)}`;
}

function startOfDay(date: Date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function duration(start: string, end: string | null, now = new Date()) {
	const minutes = Math.round(((end ? new Date(end) : now).getTime() - new Date(start).getTime()) / 60_000);
	if (minutes < 60) return `${minutes} min`;
	const hours = Math.floor(minutes / 60);
	return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

export function sessionLabel(start: string, now = new Date()) {
	const date = new Date(start);
	const days = Math.floor((startOfDay(now) - startOfDay(date)) / 86_400_000);
	if (days === 0) return `Today, ${clock(date)}`;
	if (days === 1) return `Yesterday, ${clock(date)}`;
	return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${clock(date)}`;
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
