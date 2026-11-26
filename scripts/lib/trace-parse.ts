/**
 * APP-23D-R3B-R3-HOTFIX-05 — canonical client-trace line parser.
 *
 * The trace line format evolved across HV02 → HV04-R1:
 *   HV02:      ts=… event=E trace=pv-…
 *   HV04-R1:   ts=… event=E session=… build=… fnv=… win=… route=… trace=pv-…
 *
 * The HV02 classifier kept a positional regex that only worked for the old
 * shape, so every HV04-R1 line failed to parse and the tool reported that the
 * button had "never been clicked" while the UI was showing a successful
 * preview. Parsing must be **key-based**, never positional.
 */

export interface ParsedTraceLine {
  index: number;
  timestamp: string | null;
  event: string;
  session: string | null;
  build: string | null;
  fingerprint: string | null;
  window: string | null;
  route: string | null;
  traceId: string | null;
  fields: Record<string, string>;
  raw: string;
}

/**
 * All syntactically valid `key=value` tokens are kept. The producer already
 * applies an allow-list + deny-list, and dropping unknown keys here silently
 * hid fields such as `ticker`, `branch` and `status` (HOTFIX-05 finding).
 */

/**
 * Parses `key=value` tokens separated by whitespace. Values never contain
 * spaces in this format (routes and ids are space-free), so a simple
 * first-`=` split is exact and avoids regex backtracking.
 */
export function parseTraceLine(line: string, index = 0): ParsedTraceLine | null {
  const trimmed = line.trim();
  if (trimmed.length === 0) return null;

  const fields: Record<string, string> = {};
  for (const token of trimmed.split(/\s+/)) {
    const separator = token.indexOf('=');
    if (separator <= 0) continue;
    const key = token.slice(0, separator);
    const value = token.slice(separator + 1);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (fields[key] === undefined) fields[key] = value;
  }

  const event = fields.event;
  if (!event) return null;

  return {
    index,
    timestamp: fields.ts ?? null,
    event,
    session: fields.session && fields.session !== '-' ? fields.session : null,
    build: fields.build ?? null,
    fingerprint: fields.fnv ?? null,
    window: fields.win ?? null,
    route: fields.route ?? null,
    traceId: fields.trace && fields.trace !== '-' ? fields.trace : null,
    fields,
    raw: trimmed,
  };
}

export function parseTraceLines(lines: string[]): ParsedTraceLine[] {
  const parsed: ParsedTraceLine[] = [];
  lines.forEach((line, index) => {
    const entry = parseTraceLine(line, index);
    if (entry) parsed.push(entry);
  });
  return parsed;
}

/**
 * Groups parsed lines by client session, preserving order. Lines without a
 * session (shell markers from older builds) are grouped under `pre-session`.
 */
export function groupBySession(
  entries: ParsedTraceLine[],
): Array<{ session: string; entries: ParsedTraceLine[] }> {
  const groups = new Map<string, ParsedTraceLine[]>();
  for (const entry of entries) {
    const key = entry.session ?? 'pre-session';
    const bucket = groups.get(key) ?? [];
    bucket.push(entry);
    groups.set(key, bucket);
  }
  return [...groups.entries()].map(([session, list]) => ({ session, entries: list }));
}
