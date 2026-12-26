import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { read, root } from './helpers/repo.mjs';

const script = join(root, 'skills/security-review/scripts/redact-outbound');
const privateKeyBegin = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
const privateKeyEnd = ['-----END ', 'PRIVATE KEY-----'].join('');
const credentialAuthority = ['alice:', 'correct-horse-battery-staple'].join('');
const providerTokens = [
  ['ghp_', 'A'.repeat(36)],
  ['glpat-', 'B'.repeat(24)],
  ['xoxb-', '000000000000-000000000000-' + 'C'.repeat(24)],
  ['sk-proj-', 'D'.repeat(36)],
  ['sk-ant-api03-', 'E'.repeat(36)],
  ['AKIA', '0000000000000000'],
].map(([prefix, value]) => prefix + value);

function runRedactor(input, environment = {}) {
  return spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, ...environment },
    input,
    encoding: 'utf8',
  });
}

const CASES = [
  {
    name: 'empty input is unchanged',
    input: '',
    expected: '',
    environment: {},
    secrets: [],
    mutation: 'Returning a placeholder for empty input would change an otherwise valid payload.',
  },
  {
    name: 'ordinary lookalikes remain unchanged',
    input: 'tokenized keyboard monkey monkey=value sk-short ghp_public xoxb-short AKIA123 TOKENIZER=public not_a_marker=value',
    expected: 'tokenized keyboard monkey monkey=value sk-short ghp_public xoxb-short AKIA123 TOKENIZER=public not_a_marker=value',
    environment: {},
    secrets: [],
    mutation: 'Using unbounded marker matching would redact benign words and non-sensitive assignments.',
  },
  {
    name: 'trailing newlines and other payload bytes are preserved',
    input: 'review body\n',
    expected: 'review body\n',
    environment: {},
    secrets: [],
    mutation: 'Trimming stdin before replacement would change the payload shape sent to the provider.',
  },
  {
    name: 'sensitive environment values are replaced at every occurrence',
    input: 'first env-secret-value-123 second env-api-token-value-456 third env-key-value-789 fourth env-password-value-012 fifth env-credential-value-345 sixth env-connection-string-value-678 seventh env-secret-value-123',
    expected: 'first <REDACTED> second <REDACTED> third <REDACTED> fourth <REDACTED> fifth <REDACTED> sixth <REDACTED> seventh <REDACTED>',
    environment: {
      RAZORBACK_TEST_SECRET: 'env-secret-value-123',
      RAZORBACK_TEST_API_TOKEN: 'env-api-token-value-456',
      RAZORBACK_TEST_KEY: 'env-key-value-789',
      RAZORBACK_TEST_PASSWORD: 'env-password-value-012',
      RAZORBACK_TEST_CREDENTIAL: 'env-credential-value-345',
      RAZORBACK_TEST_CONNECTION_STRING: 'env-connection-string-value-678',
    },
    secrets: ['env-secret-value-123', 'env-api-token-value-456'],
    mutation: 'Replacing only the first occurrence or ignoring environment-derived values would leak a later match.',
  },
  {
    name: 'short sensitive environment values fail closed when present and name the variable',
    input: 'example text p4ss line 1',
    expected: null,
    status: 1,
    stderrIncludes: 'API_KEY',
    environment: { API_KEY: 'p4ss' },
    secrets: ['p4ss'],
    mutation: 'Replacing a short environment value globally would corrupt benign payload text instead of failing closed, and an unnamed variable leaves the caller guessing.',
  },
  {
    name: 'short sensitive environment values absent from the payload are ignored',
    input: 'safe review body',
    expected: 'safe review body',
    environment: { API_KEY: 'p4ss' },
    secrets: [],
    mutation: 'Failing on an absent short environment value would block a safe dispatch unnecessarily.',
  },
  {
    name: 'short lowercase config words in sensitive-named variables are not secrets',
    input: 'the cached result and the cache itself',
    expected: 'the cached result and the cache itself',
    environment: { GCM_CREDENTIAL_STORE: 'cache' },
    secrets: [],
    mutation: 'Treating a plain configuration word as a secret by variable name alone blocks every payload that contains the word.',
  },
  {
    name: 'single-digit flags in sensitive-named variables are not secrets',
    input: 'step 1 of 10',
    expected: 'step 1 of 10',
    environment: { MCP_CONNECTION_NONBLOCKING: '1' },
    secrets: [],
    mutation: 'Treating a 0 or 1 flag as a secret by variable name alone blocks every payload that contains that digit.',
  },
  {
    name: 'short multi-digit values still fail closed',
    input: 'pin 482913',
    expected: null,
    status: 1,
    stderrIncludes: 'API_KEY',
    environment: { API_KEY: '482913' },
    secrets: ['482913'],
    mutation: 'Widening the single-digit exemption to any number would send a numeric password or PIN unredacted.',
  },
  {
    name: 'unterminated quoted sensitive assignments fail closed',
    input: 'api_key="unterminated-secret',
    expected: null,
    status: 1,
    environment: {},
    secrets: ['unterminated-secret'],
    mutation: 'Accepting an unterminated quoted assignment would forward its credential value unchanged.',
  },
  {
    name: 'a string that leaves its hunk does not take the next file with it',
    input: 'diff --git a/a.js b/a.js\n@@ -1,2 +1,2 @@\n-const label_key = "Old\n+const label_key = "First line\n second line\ndiff --git a/b.js b/b.js\n@@ -1 +1 @@\n-x("a")\n+x("b")\nEnd of diff.',
    expected: 'diff --git a/a.js b/a.js\n@@ -1,2 +1,2 @@\n-const label_key = "<REDACTED> (2 more diff lines removed)\ndiff --git a/b.js b/b.js\n@@ -1 +1 @@\n-x("a")\n+x("b")\nEnd of diff.',
    environment: {},
    secrets: ['Old', 'First line'],
    mutation: 'An unbounded quote search removes b.js from the review and still exits 0.',
  },
  {
    name: 'a quote that never closes in its hunk is removed to the end of that hunk only',
    input: '@@ -0,0 +1,2 @@\n+api_key = "first-part\n+second-part\n@@ -9 +11 @@\n-old()\n+fresh()\nReview this.',
    expected: '@@ -0,0 +1,2 @@\n+api_key = "<REDACTED> (1 more diff lines removed)\n@@ -9 +11 @@\n-old()\n+fresh()\nReview this.',
    environment: {},
    secrets: ['first-part', 'second-part'],
    mutation: 'Refusing the payload blocks a chosen review; forwarding the rest of the hunk leaks a multi-line secret.',
  },
  {
    name: 'benign unmatched quotes remain unchanged',
    input: 'description="unterminated',
    expected: 'description="unterminated',
    environment: {},
    secrets: [],
    mutation: 'Treating every unmatched quote as sensitive would alter harmless prose instead of protecting credentials.',
  },
  {
    name: 'private key blocks are replaced as one value',
    input: `before\n${privateKeyBegin}\nbase64-material\n${privateKeyEnd}\nafter`,
    expected: 'before\n<REDACTED>\nafter',
    environment: {},
    secrets: ['base64-material'],
    mutation: 'Matching only a key line would leave private-key material or delimiters in the outbound payload.',
  },
  {
    name: 'unterminated private key input fails closed',
    input: `prefix\n${privateKeyBegin}\ntruncated-material`,
    expected: null,
    status: 1,
    environment: {},
    secrets: ['truncated-material'],
    mutation: 'Sending a malformed private-key block would leak possible key material instead of stopping the dispatch.',
  },
  {
    name: 'common provider token formats are replaced',
    input: providerTokens.join(' '),
    expected: '<REDACTED> <REDACTED> <REDACTED> <REDACTED> <REDACTED> <REDACTED>',
    environment: {},
    secrets: [
      ...providerTokens,
    ],
    mutation: 'Removing one provider pattern would leave that provider token visible while the other formats still pass.',
  },
  {
    name: 'credential-bearing URL authority is replaced while the host remains',
    input: `Connect at https://${credentialAuthority}@example.com/path?q=1`,
    expected: 'Connect at https://<REDACTED>@example.com/path?q=1',
    environment: {},
    secrets: [credentialAuthority],
    mutation: 'Redacting only the password or the entire URL would either leak the authority or destroy useful routing context.',
  },
  {
    name: 'common assignment forms preserve their keys and separators',
    input: 'API_TOKEN = "quoted value with spaces"\npassword: single-value\nclient_secret => \'another-value\'\nKEY: raw-key-value\n{"apiKey":"json-value", "client_secret": "json-secret", "clientSecret": "camel-value"}',
    expected: 'API_TOKEN = "<REDACTED>"\npassword: <REDACTED>\nclient_secret => \'<REDACTED>\'\nKEY: <REDACTED>\n{"apiKey":"<REDACTED>", "client_secret": "<REDACTED>", "clientSecret": "<REDACTED>"}',
    environment: {},
    secrets: ['quoted value with spaces', 'single-value', 'another-value', 'raw-key-value', 'json-value', 'json-secret', 'camel-value'],
    mutation: 'Skipping one assignment separator or dropping its quote would leave a common credential representation exposed.',
  },
  {
    name: 'CLI flag secret assignments redact single-dash, double-dash, quoted, and JSON array forms',
    input: '--password=hunter2longvalue\n-token=abcdef12345\n--api-key=abcdefghijklmnop\n--password="quoted flag secret"\n["--api-key=array-flag-secret"]',
    expected: '--password=<REDACTED>\n-token=<REDACTED>\n--api-key=<REDACTED>\n--password="<REDACTED>"\n["--api-key=<REDACTED>',
    environment: {},
    secrets: ['hunter2longvalue', 'abcdef12345', 'abcdefghijklmnop', 'quoted flag secret', 'array-flag-secret'],
    mutation: 'Excluding dashes from the assignment prefix boundary would leak CLI-flag credentials in Dockerfiles, Kubernetes manifests, and scripts.',
  },
];

for (const { name, input, expected, status = 0, stderrIncludes, environment, secrets, mutation } of CASES) {
  test(`${name} (${mutation})`, () => {
    const result = runRedactor(input, environment);
    assert.equal(result.status, status, result.stderr || 'redactor returned an unexpected exit status');
    if (status !== 0) {
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /^redact-outbound: unable to process input: .+\n$/);
      if (stderrIncludes) assert.ok(result.stderr.includes(stderrIncludes), result.stderr);
    } else {
      assert.equal(result.stdout, expected);
      assert.equal(result.stderr, '');
    }
    for (const secret of secrets) {
      assert.equal(result.stdout.includes(secret), false);
      assert.equal(result.stderr.includes(secret), false);
    }
  });
}

test('long hyphenated input completes in linear time without regex backtracking', () => {
  const input = 'a-'.repeat(50000);
  const startedAt = Date.now();
  const result = runRedactor(input);
  const elapsedMs = Date.now() - startedAt;

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, input);
  assert.ok(elapsedMs < 2000, `expected linear-time redaction (<2000ms), took ${elapsedMs}ms`);
});

test('the security review template passes redaction with GCM_CREDENTIAL_STORE=cache in the environment', () => {
  const template = read('skills/security-review/security-adversarial-prompt.txt');
  const result = runRedactor(template, { GCM_CREDENTIAL_STORE: 'cache' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, template);
});
