import z from "@deepseek-ai/schemastery";
import { lstat, readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

/**
 * Host HTTP endpoint serving Antigravity subagent run metadata and transcripts
 * from `~/.dsh/agy-runs/<parentSessionId>/` for the right-sidebar panel.
 * Named exports only so the Cordis loader preserves metadata.
 *
 * @module @douglarek/dsh-subagent-agy/panel
 */
const name = "panel-subagent-agy";
const inject = ["connection"];
const RUNS_PATH = "/api/agy-runs";
const MAX_RUNS = 50;
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;
const ALLOWED_FORMATS = new Set(["md", "jsonl"]);

const Config = z.object({
	transcriptDir: z.string().default("")
});

/** Resolve the configured transcript root, expanding a leading `~`. */
function transcriptRoot(configured) {
	if (!configured) return resolve(homedir(), ".dsh", "agy-runs");
	if (configured === "~") return resolve(homedir());
	if (configured.startsWith("~/")) return resolve(homedir(), configured.slice(2));
	if (configured.startsWith("~")) return resolve(homedir(), configured.slice(1));
	return resolve(configured);
}

/** Validate a single path segment against the strict allowlist and traversal checks. */
function isSafeSegment(value) {
	if (typeof value !== "string" || value.length === 0) return false;
	if (value === "." || value === ".." || value.includes("..")) return false;
	return SAFE_SEGMENT.test(value);
}

/** Join segments under `root` and assert the resolved path stays strictly inside `root`. */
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
		status: deriveStatus(meta)
	};
}

function timestampMs(iso) {
	if (typeof iso !== "string" || iso.length === 0) return 0;
	const parsed = Date.parse(iso);
	return Number.isFinite(parsed) ? parsed : 0;
}

/** List up to 50 recent runs for one parent session, sorted newest first. */
async function listSessionRuns(root, session) {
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
		if (error?.code === "ENOENT") return jsonResponse({ session, runs: [] });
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
			runs.push(parseMetaSummary(raw, stem));
		} catch {
			// Skip unreadable or partially written metadata files without failing the list.
		}
	}

	runs.sort((a, b) => {
		const diff = timestampMs(b.startedAt) - timestampMs(a.startedAt);
		if (diff !== 0) return diff;
		return b.stem.localeCompare(a.stem);
	});

	return jsonResponse({ session, runs: runs.slice(0, MAX_RUNS) });
}

/** Read full markdown or incremental JSONL lines for one run. */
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

function apply(ctx, config) {
	const root = transcriptRoot(config.transcriptDir);

	const respond = async (request) => {
		try {
			const url = new URL(request.url, "http://localhost");
			const session = url.searchParams.get("session");
			if (!session) return jsonResponse({ error: "missing session parameter" }, 400);
			if (!isSafeSegment(session)) return jsonResponse({ error: "invalid session parameter" }, 400);

			const run = url.searchParams.get("run");
			if (run === null) return await listSessionRuns(root, session);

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
				path: RUNS_PATH,
				methods: ["GET"],
				requestBody: "buffered",
				fetch: respond
			}),
		"panel-subagent-agy: runs route"
	);
}

export { Config, RUNS_PATH, apply, inject, isSafeSegment, name, resolveWithin, transcriptRoot };
