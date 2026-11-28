import z from "@deepseek-ai/schemastery";
import { lstat, readdir, readFile, symlink, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

const name = "panel-subagent-agy";
const inject = ["connection"];
const RUNS_PATH = "/api/agy-runs";
const WATCH_PATH = "/api/agy-runs/watch";
const WATCH_TIMEOUT_MS = 20000;
const BUS = Symbol.for("dsh-subagent-agy:events");
const MAX_RUNS = 50;
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;
const SAFE_CALL = /^[A-Za-z0-9._:-]{1,128}$/;
const ALLOWED_FORMATS = new Set(["md", "jsonl"]);

const Config = z.object({
	transcriptDir: z.string().default("")
});


function transcriptRoot(configured) {
	if (!configured) return resolve(homedir(), ".dsh", "agy-runs");
	if (configured === "~") return resolve(homedir());
	if (configured.startsWith("~/")) return resolve(homedir(), configured.slice(2));
	if (configured.startsWith("~")) return resolve(homedir(), configured.slice(1));
	return resolve(configured);
}


function isSafeSegment(value) {
	if (typeof value !== "string" || value.length === 0) return false;
	if (value === "." || value === ".." || value.includes("..")) return false;
	return SAFE_SEGMENT.test(value);
}


function resolveWithin(root, ...segments) {
	const rootWithSep = root.endsWith(sep) ? root : root + sep;
	const target = resolve(root, ...segments);
	if (!target.startsWith(rootWithSep)) return null;
	return target;
}

function jsonResponse(payload, status = 200) {
	return Response.json(payload, {
		status,
		headers: { "cache-control": "no-store" }
	});
}

function textResponse(body, contentType, extraHeaders = {}) {
	return new Response(body, {
		status: 200,
		headers: {
			"content-type": contentType,
			"cache-control": "no-store",
			...extraHeaders
		}
	});
}

function deriveStatus(meta) {
	if (meta?.endedAt || meta?.stopReason) {
		if (meta.stopReason === "completed") return "completed";
		return meta.stopReason || "ended";
	}
	return "running";
}

function parseMetaSummary(raw, stem) {
	const meta = JSON.parse(raw);
	return {
		runId: typeof meta.runId === "string" ? meta.runId : stem,
		stem,
		sessionId: typeof meta.sessionId === "string" ? meta.sessionId : null,
		startedAt: typeof meta.startedAt === "string" ? meta.startedAt : null,
		endedAt: typeof meta.endedAt === "string" ? meta.endedAt : null,
		stopReason: typeof meta.stopReason === "string" ? meta.stopReason : null,
		usage: meta.usage && typeof meta.usage === "object" ? meta.usage : null,
		model: typeof meta.model === "string" ? meta.model : "",
		callId: typeof meta.callId === "string" ? meta.callId : null,
		title: typeof meta.title === "string" ? meta.title : "",
		rootCallId: typeof meta.rootCallId === "string" ? meta.rootCallId : null,
		status: deriveStatus(meta)
	};
}

function timestampMs(iso) {
	if (typeof iso !== "string" || iso.length === 0) return 0;
	const parsed = Date.parse(iso);
	return Number.isFinite(parsed) ? parsed : 0;
}

/** List up to 50 runs of one session; `call` narrows to one tool call. */
async function listSessionRuns(root, session, call) {
	const sessionDir = resolveWithin(root, session);
	if (sessionDir === null) return jsonResponse({ error: "invalid session path" }, 400);

	let entries;
	try {
		const dirStat = await lstat(sessionDir);
		if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
			return jsonResponse({ error: "invalid session directory" }, 403);
		}
		entries = await readdir(sessionDir, { withFileTypes: true });
	} catch (error) {
		if (error?.code === "ENOENT") return jsonResponse({ session, ...call === undefined ? {} : { call }, runs: [] });
		throw error;
	}

	const runs = [];
	for (const entry of entries) {
		if (!entry.isFile() || !entry.name.endsWith(".meta.json")) continue;
		const stem = entry.name.slice(0, -".meta.json".length);
		if (!isSafeSegment(stem)) continue;
		const metaPath = resolveWithin(sessionDir, entry.name);
		if (metaPath === null) continue;
		try {
			const fileStat = await lstat(metaPath);
			if (fileStat.isSymbolicLink() || !fileStat.isFile()) continue;
			const raw = await readFile(metaPath, "utf8");
			const summary = await backfillTitle(sessionDir, stem, metaPath, parseMetaSummary(raw, stem));
			if (call !== undefined && summary.callId !== call && summary.rootCallId !== call) continue;
			runs.push(summary);
		} catch {
		}
	}

	runs.sort((a, b) => {
		const diff = timestampMs(b.startedAt) - timestampMs(a.startedAt);
		if (diff !== 0) return diff;
		return b.stem.localeCompare(a.stem);
	});

	return jsonResponse({ session, ...call === undefined ? {} : { call }, runs: runs.slice(0, MAX_RUNS) });
}


async function readRunTranscript(root, session, run, format, offset) {
	const fileName = `${run}.${format}`;
	const filePath = resolveWithin(root, session, fileName);
	if (filePath === null) return jsonResponse({ error: "invalid run path" }, 400);

	let fileStat;
	try {
		fileStat = await lstat(filePath);
	} catch (error) {
		if (error?.code === "ENOENT") return jsonResponse({ error: "run transcript not found" }, 404);
		throw error;
	}
	if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
		return jsonResponse({ error: "forbidden transcript target" }, 403);
	}

	const text = await readFile(filePath, "utf8");
	if (format === "md") {
		const slice = offset > 0 ? text.slice(offset) : text;
		return textResponse(slice, "text/markdown; charset=utf-8");
	}

	const lines = text.split("\n").filter((line) => line.length > 0);
	const incremental = lines.slice(offset);
	const body = incremental.length > 0 ? incremental.join("\n") + "\n" : "";
	return textResponse(body, "application/x-ndjson; charset=utf-8", {
		"x-next-offset": String(lines.length),
		"x-total-lines": String(lines.length)
	});
}

/** Read the ACP conversation title out of a transcript and cache it in the meta file. */
async function backfillTitle(dir, stem, metaPath, summary) {
	if (summary.title || summary.status === "running") return summary;
	const jsonl = resolveWithin(dir, stem + ".jsonl");
	if (jsonl === null) return summary;
	try {
		const info = await lstat(jsonl);
		if (!info.isFile() || info.size > 8 * 1024 * 1024) return summary;
		const text = await readFile(jsonl, "utf8");
		let title = "";
		for (const line of text.split("\n")) {
			if (!line.includes("session_info_update")) continue;
			try {
				const event = JSON.parse(line);
				if (typeof event.title === "string" && event.title.length > 0) {
					title = event.title;
					break;
				}
			} catch {}
		}
		if (!title) return summary;
		summary.title = title;
		try {
			const meta = JSON.parse(await readFile(metaPath, "utf8"));
			meta.title = title;
			await writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
		} catch {}
	} catch {}
	return summary;
}

/** Repoint latest.md/latest.json at the newest remaining run, or drop them. */
async function refreshLatest(dir) {
	let newest;
	try {
		const entries = await readdir(dir);
		for (const entry of entries) {
			if (!entry.endsWith(".meta.json")) continue;
			const stem = entry.slice(0, -".meta.json".length);
			let started = 0;
			try {
				started = timestampMs(JSON.parse(await readFile(resolveWithin(dir, entry), "utf8")).startedAt);
			} catch {}
			if (newest === undefined || started > newest.started) newest = { stem, started };
		}
	} catch {}
	for (const name of ["latest.md", "latest.json"]) {
		try {
			await unlink(resolveWithin(dir, name));
		} catch {}
	}
	if (newest === undefined) return;
	for (const [suffix, name] of [["md", "latest.md"], ["meta.json", "latest.json"]]) {
		try {
			await symlink(resolveWithin(dir, newest.stem + "." + suffix), resolveWithin(dir, name));
		} catch {}
	}
}

/** Delete one run's files and repoint the latest links. */
async function deleteRun(root, session, run) {
	const dir = resolveWithin(root, session);
	if (dir === null) return jsonResponse({ error: "invalid session path" }, 400);
	let removed = 0;
	for (const suffix of ["meta.json", "md", "jsonl"]) {
		const file = resolveWithin(dir, run + "." + suffix);
		if (file === null) continue;
		try {
			await unlink(file);
			removed += 1;
		} catch {}
	}
	await refreshLatest(dir);
	return jsonResponse({ session, run, removed });
}

/** In-process run-event bus shared with the provider. */
function eventBus() {
	if (globalThis[BUS] === undefined) {
		globalThis[BUS] = {
			listeners: new Set(),
			bump(sessionId) {
				for (const listener of this.listeners) {
					try {
						listener(sessionId);
					} catch {}
				}
			}
		};
	}
	return globalThis[BUS];
}

/** Answer once the session's run set changes, or after the timeout with changed:false. */
async function watchRuns(request) {
	const url = new URL(request.url, "http://localhost");
	const session = url.searchParams.get("session");
	if (session === null || !isSafeSegment(session)) return jsonResponse({ error: "invalid session parameter" }, 400);
	const bus = eventBus();
	return await new Promise((resolve) => {
		let settled = false;
		const finish = (changed) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			bus.listeners.delete(onBump);
			resolve(jsonResponse({ changed }));
		};
		const onBump = (changedSession) => {
			if (changedSession === undefined || changedSession === session) finish(true);
		};
		const timer = setTimeout(() => finish(false), WATCH_TIMEOUT_MS);
		bus.listeners.add(onBump);
		try {
			request.signal?.addEventListener?.("abort", () => finish(false), { once: true });
		} catch {}
	});
}

function apply(ctx, config) {
	const root = transcriptRoot(config.transcriptDir);

	const respond = async (request) => {
		try {
			const url = new URL(request.url, "http://localhost");
			const session = url.searchParams.get("session");
			if (!session) return jsonResponse({ error: "missing session parameter" }, 400);
			if (!isSafeSegment(session)) return jsonResponse({ error: "invalid session parameter" }, 400);

			const call = url.searchParams.get("call");
			if (call !== null && !SAFE_CALL.test(call)) return jsonResponse({ error: "invalid call parameter" }, 400);

			const run = url.searchParams.get("run");
			if (run === null) return await listSessionRuns(root, session, call ?? void 0);

			if (!isSafeSegment(run)) return jsonResponse({ error: "invalid run parameter" }, 400);
			const format = url.searchParams.get("format") ?? "md";
			if (!ALLOWED_FORMATS.has(format)) return jsonResponse({ error: "invalid format parameter" }, 400);

			const offsetRaw = url.searchParams.get("offset");
			let offset = 0;
			if (offsetRaw !== null && offsetRaw !== "") {
				const parsed = Number(offsetRaw);
				if (!Number.isInteger(parsed) || parsed < 0) {
					return jsonResponse({ error: "invalid offset parameter" }, 400);
				}
				offset = parsed;
			}

			if (request.method === "DELETE") return await deleteRun(root, session, run);

			return await readRunTranscript(root, session, run, format, offset);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			ctx.logger?.error?.("panel-subagent-agy: request failed", error);
			return jsonResponse({ error: message }, 500);
		}
	};

	ctx.effect(
		() =>
			ctx.connection.fetch.register({
				path: WATCH_PATH,
				methods: ["GET"],
				requestBody: "buffered",
				fetch: watchRuns
			}),
		"panel-subagent-agy: watch route"
	);

	ctx.effect(
		() =>
			ctx.connection.fetch.register({
				path: RUNS_PATH,
				methods: ["GET", "DELETE"],
				requestBody: "buffered",
				fetch: respond
			}),
		"panel-subagent-agy: runs route"
	);
}

export { Config, RUNS_PATH, apply, inject, isSafeSegment, name, resolveWithin, transcriptRoot };
