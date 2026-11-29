// Fast drop-in replacement for makefun-diff 1.0.0: run(input) returns the
// exact patch string the reference returns, computed with an integer-id
// Myers search over interned lines and V-array snapshots for backtracking.

const KEEP = 0;
const DEL = 1;
const INS = 2;
const NEG = -1000000000;
const CONTEXT = 3;

// Split a text into lines (cut after every "\n"; a trailing line without one
// is a line too) and intern each line to an integer id shared by both texts.
// Returns the id array; the line strings themselves are kept in `out`.
function splitIds(text, map, out) {
  let ids = new Int32Array(1024);
  let used = 0;
  let start = 0;
  let idx = text.indexOf("\n", start);
  while (idx !== -1) {
    const line = text.slice(start, idx + 1);
    out.push(line);
    let id = map.get(line);
    if (id === undefined) {
      id = map.size;
      map.set(line, id);
    }
    if (used === ids.length) {
      const bigger = new Int32Array(ids.length * 2);
      bigger.set(ids);
      ids = bigger;
    }
    ids[used++] = id;
    start = idx + 1;
    idx = text.indexOf("\n", start);
  }
  if (start < text.length) {
    const line = text.slice(start);
    out.push(line);
    let id = map.get(line);
    if (id === undefined) {
      id = map.size;
      map.set(line, id);
    }
    if (used === ids.length) {
      const bigger = new Int32Array(ids.length * 2);
      bigger.set(ids);
      ids = bigger;
    }
    ids[used++] = id;
  }
  return ids.subarray(0, used);
}

// Myers's greedy search on the middle slices A (length N) and B (length M),
// with the pinned tie-break (deletion wins when both candidates reach the
// same x). Returns coalesced runs [{kind, count}] for the middle.
function middleRuns(A, B, N, M) {
  if (N === 0) return M === 0 ? [] : [{ kind: INS, count: M }];
  if (M === 0) return [{ kind: DEL, count: N }];
  const max = N + M;
  const offset = max;
  const V = new Int32Array(2 * max + 1);
  V.fill(NEG);
  // Snapshots of every V (one typed-array slice per step) for backtracking.
  const snaps = [];
  const saveSnap = (d) => {
    snaps.push(V.slice(offset - d, offset + d + 1));
  };
  // d = 0: the initial snake.
  let x = 0;
  while (x < N && x < M && A[x] === B[x]) x++;
  V[offset] = x;
  saveSnap(0);
  let found = -1;
  if (x === N && x === M) found = 0;
  for (let d = 1; found < 0 && d <= max; d++) {
    const lo = offset - d;
    const hi = offset + d;
    for (let i = lo; i <= hi; i += 2) {
      const k = i - offset;
      let delCand = NEG;
      let insCand = NEG;
      if (k > -d) {
        const xp = V[i - 1];
        if (xp >= 0 && xp < N) delCand = xp + 1;
      }
      if (k < d) {
        const xp = V[i + 1];
        if (xp >= 0 && xp - (k + 1) < M) insCand = xp;
      }
      if (delCand === NEG && insCand === NEG) {
        V[i] = NEG;
        continue;
      }
      let nx = delCand >= insCand ? delCand : insCand;
      let y = nx - k;
      while (nx < N && y < M && A[nx] === B[y]) {
        nx++;
        y++;
      }
      V[i] = nx;
      if (nx === N && y === M) {
        found = d;
        break;
      }
    }
    saveSnap(d);
  }
  if (found < 0) throw new Error("makefun-diff: the search ended without reaching both ends");
  // Backtrack through the snapshots, collecting runs in reverse.
  const rev = [];
  const pushRev = (kind, count) => {
    if (count <= 0) return;
    const last = rev[rev.length - 1];
    if (last !== undefined && last.kind === kind) last.count += count;
    else rev.push({ kind, count });
  };
  let cx = N;
  let cy = M;
  for (let d = found; d >= 1; d--) {
    const k = cx - cy;
    const prev = snaps[d - 1];
    const getPrev = (kk) => prev[kk + (d - 1)];
    let delCand = NEG;
    let insCand = NEG;
    if (k > -d) {
      const xp = getPrev(k - 1);
      if (xp >= 0 && xp < N) delCand = xp + 1;
    }
    if (k < d) {
      const xp = getPrev(k + 1);
      if (xp >= 0 && xp - (k + 1) < M) insCand = xp;
    }
    let xStart;
    let prevX;
    let prevK;
    let editKind;
    if (delCand >= insCand) {
      xStart = delCand;
      prevK = k - 1;
      prevX = getPrev(k - 1);
      editKind = DEL;
    } else {
      xStart = insCand;
      prevK = k + 1;
      prevX = getPrev(k + 1);
      editKind = INS;
    }
    pushRev(KEEP, cx - xStart);
    pushRev(editKind, 1);
    cx = prevX;
    cy = prevX - prevK;
  }
  pushRev(KEEP, cx);
  rev.reverse();
  // Coalesce neighbours of the same kind (reversal can split a run).
  const runs = [];
  for (const r of rev) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

function written(out, op, line) {
  if (line.charCodeAt(line.length - 1) === 10) out.push(op + line);
  else out.push(op + line + "\n%\n");
}

export function run(input) {
  if (input === null || typeof input !== "object" || typeof input.old !== "string" || typeof input.new !== "string") {
    throw new TypeError("makefun-diff: the input is { old, new }, two strings");
  }
  const map = new Map();
  const linesA = [];
  const linesB = [];
  const a = splitIds(input.old, map, linesA);
  const b = splitIds(input.new, map, linesB);
  const n = a.length;
  const m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const N = n - prefix - suffix;
  const M = m - prefix - suffix;
  const mid = middleRuns(a.subarray(prefix, prefix + N), b.subarray(prefix, prefix + M), N, M);

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  for (const r of mid) runs.push(r);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // Change runs between kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // Hunks: change runs at most 2*CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h === undefined ? undefined : h[h.length - 1];
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) written(out, "=", linesA[at]);
      for (let i = 0; i < c.dels; i++) written(out, "-", linesA[c.o + i]);
      for (let i = 0; i < c.ins; i++) written(out, "+", linesB[c.p + i]);
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) written(out, "=", linesA[at]);
  }
  return out.join("");
}
