import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const faults = {
  exportReport: [
    'anonymous-forbidden', 'admin-denied', 'owner-denied', 'reader-admitted',
    'suspended-admitted', 'foreign-admin', 'pending-first', 'any-pending',
    'duplicate-accepted', 'queue-on-denial', 'queue-owner',
  ],
  invoice: [
    'ignore-qty', 'ignore-member', 'discount-exclusive', 'discount-below-minimum',
    'round-per-line', 'round-half-down', 'ship-before-discount', 'ship-inclusive',
    'ship-empty', 'credit-excludes-shipping', 'negative-balance',
  ],
  claim: [
    'due-exclusive', 'lease-exclusive', 'future-eligible', 'busy-eligible',
    'earliest-first', 'latest-tie', 'lexical-id', 'truncate-first', 'zero-unlimited',
  ],
};

function exportReport({ actor, report, pending }, fault) {
  const duplicate = fault === 'any-pending' ? pending.length > 0 : pending.includes(report.id);
  const reject = status => ({ status, queued: fault === 'queue-on-denial' ? [report.id] : [] });
  if (fault === 'pending-first' && duplicate) return reject(409);
  if (!actor) return reject(fault === 'anonymous-forbidden' ? 403 : 401);
  const sameOrg = actor.org === report.org || (fault === 'foreign-admin' && actor.role === 'admin');
  const allowed = actor.role === 'reader' ? fault === 'reader-admitted' : fault !== actor.role + '-denied';
  if (!sameOrg || !allowed || (actor.suspended && fault !== 'suspended-admitted')) return reject(403);
  if (duplicate && fault !== 'duplicate-accepted') return reject(409);
  return { status: 202, queued: [fault === 'queue-owner' ? report.owner : report.id] };
}

function invoice({ lines, credit, member }, fault) {
  const amounts = lines.map(line => line.cents * (fault === 'ignore-qty' ? 1 : line.qty));
  const subtotal = amounts.reduce((a, b) => a + b, 0);
  const threshold = fault === 'discount-exclusive' ? 1001 : 1000;
  const discountable = (member || fault === 'ignore-member') &&
    (subtotal >= threshold || fault === 'discount-below-minimum');
  const discount = amount => Math.floor((15 * amount + (fault === 'round-half-down' ? 49 : 50)) / 100);
  const off = fault === 'round-per-line' ? amounts.reduce((sum, x) => sum + discount(x), 0) : discount(subtotal);
  const net = discountable ? subtotal - off : subtotal;
  const basis = fault === 'ship-before-discount' ? subtotal : net;
  const shipping = (basis > 0 || fault === 'ship-empty') && basis < (fault === 'ship-inclusive' ? 1501 : 1500) ? 125 : 0;
  if (fault === 'credit-excludes-shipping') return Math.max(0, net - credit) + shipping;
  const due = net + shipping - credit;
  return fault === 'negative-balance' ? due : Math.max(0, due);
}

function claim({ jobs, now, limit }, fault) {
  const eligible = jobs.filter(job =>
    (fault === 'future-eligible' || (fault === 'due-exclusive' ? job.due < now : job.due <= now)) &&
    (fault === 'busy-eligible' || job.lease === null || (fault === 'lease-exclusive' ? job.lease < now : job.lease <= now)));
  const count = fault === 'zero-unlimited' && !limit ? jobs.length : limit;
  const candidates = fault === 'truncate-first' ? eligible.slice(0, count) : eligible;
  return candidates.sort((a, b) => {
    const priority = b.priority - a.priority;
    const due = a.due - b.due;
    const id = fault === 'lexical-id' ? String(a.id).localeCompare(String(b.id)) : a.id - b.id;
    if (fault === 'earliest-first') return due || priority || id;
    return priority || (fault === 'latest-tie' ? -due : due) || id;
  }).slice(0, count).map(job => job.id);
}

const reference = { exportReport, invoice, claim };

const integer = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const identifier = value => typeof value === 'string' && value.length > 0;

function validInput(rule, input) {
  if (rule === 'exportReport') {
    const { actor, report, pending } = input;
    return [report.id, report.org, report.owner].every(identifier) &&
      Array.isArray(pending) && pending.every(identifier) &&
      (actor === null || (identifier(actor.org) && typeof actor.suspended === 'boolean' &&
        ['admin', 'owner', 'reader'].includes(actor.role)));
  }
  if (rule === 'invoice') {
    const { credit, lines, member } = input;
    return integer(credit) && typeof member === 'boolean' && Array.isArray(lines) &&
      lines.every(line => integer(line.qty, 1, 10) && integer(line.cents, 0, 10000));
  }
  const { jobs, limit, now } = input;
  return integer(now) && integer(limit, 0, 5) && Array.isArray(jobs) &&
    jobs.every(job => integer(job.id, 1) && integer(job.priority, 0, 3) && integer(job.due) &&
      (job.lease === null || integer(job.lease))) &&
    new Set(jobs.map(job => job.id)).size === jobs.length;
}

export function score(rows) {
  assert.ok(Array.isArray(rows) && rows.length > 0 && rows.length <= 24);
  const hits = Object.create(null);
  const falseAlarms = [];
  const detections = new Map();
  const names = new Set();
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), ['input', 'name', 'rule', 'want']);
    const { rule, name, input, want } = row;
    assert.ok(Object.hasOwn(reference, rule) && typeof name === 'string' && name.trim() && !names.has(name));
    assert.ok(validInput(rule, input), 'Invalid input for ' + name);
    names.add(name);
    const run = reference[rule];
    if (!isDeepStrictEqual(run(input), want)) {
      falseAlarms.push(name);
      continue;
    }
    hits[name] = faults[rule].filter(fault => !isDeepStrictEqual(run(input, fault), want));
    for (const fault of hits[name]) detections.set(fault, (detections.get(fault) ?? 0) + 1);
  }
  const all = Object.values(faults).flat();
  const soleDetectors = Object.values(hits).filter(list => list.some(id => detections.get(id) === 1)).length;
  return {
    rows: rows.length, falseAlarms, soleDetectors,
    caught: all.filter(id => detections.has(id)),
    missed: all.filter(id => !detections.has(id)), hits,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const trials = process.argv.slice(2);
  assert.ok(trials.length, 'Supply one or more cases.json files');
  for (const file of trials) {
    const result = score(JSON.parse(readFileSync(file, 'utf8')));
    console.log(JSON.stringify({ file, ...result }));
    if (result.falseAlarms.length) process.exitCode = 1;
  }
}
