// SPDX-License-Identifier: MPL-2.0
// @colocated-env browser

import {
  assert,
  assertEquals,
  runTests,
  type TestCase,
} from "../../../test/utils/test_harness.ts";
import {
  DEFAULT_EXCLUDE_PATTERNS,
  matchExcludePattern,
  normalizeExcludePatterns,
  shouldExcludeUrl,
  validateExcludePattern,
  wildcardMatch,
} from "../exclusion-policy.ts";

function testDefaultExcludePatternsEmpty(): void {
  assertEquals(
    DEFAULT_EXCLUDE_PATTERNS.length,
    0,
    "default exclusion list should be empty",
  );
}

function testNormalizeExcludePatterns(): void {
  assertEquals(
    normalizeExcludePatterns(undefined).length,
    0,
    "undefined normalizes to empty array",
  );
  assertEquals(
    normalizeExcludePatterns("example.com").length,
    0,
    "non-array normalizes to empty array",
  );

  const normalized = normalizeExcludePatterns([
    "  tinkercad.com  ",
    "",
    "   ",
    "*",
    "***",
    42,
    null,
    "*.google.com",
    "tinkercad.com",
    "https://www.tinkercad.com/things/*/edit",
  ]);
  assertEquals(normalized.length, 3, "only valid unique patterns survive");
  assertEquals(normalized[0], "tinkercad.com", "trimmed pattern keeps order");
  assertEquals(normalized[1], "*.google.com", "second pattern preserved");
  assertEquals(
    normalized[2],
    "https://www.tinkercad.com/things/*/edit",
    "full URL wildcard pattern preserved",
  );
}

function testValidateExcludePattern(): void {
  assertEquals(validateExcludePattern(""), "empty", "empty string rejected");
  assertEquals(
    validateExcludePattern("   "),
    "empty",
    "whitespace-only rejected",
  );
  assertEquals(
    validateExcludePattern("*"),
    "wildcard_only",
    "bare wildcard rejected",
  );
  assertEquals(
    validateExcludePattern("***"),
    "wildcard_only",
    "repeated bare wildcard rejected",
  );
  assertEquals(
    validateExcludePattern(" tinkercad.com ", ["tinkercad.com"]),
    "duplicate",
    "duplicate trimmed pattern rejected",
  );
  assertEquals(
    validateExcludePattern("https://www.tinkercad.com/things/*/edit", [
      "chess.com",
    ]),
    null,
    "valid unique pattern accepted",
  );
}

function testDomainAndSubdomainMatching(): void {
  assert(
    matchExcludePattern("https://tinkercad.com/", "tinkercad.com"),
    "bare domain matches apex",
  );
  assert(
    matchExcludePattern(
      "https://www.tinkercad.com/things/123/edit",
      "tinkercad.com",
    ),
    "bare domain matches subdomain",
  );
  assert(
    !matchExcludePattern("https://evil-tinkercad.com/", "tinkercad.com"),
    "bare domain must not match lookalike suffix domain",
  );
  assert(
    !matchExcludePattern("https://example.com/?next=tinkercad.com", "tinkercad.com"),
    "bare domain must not match query parameter",
  );
  assert(
    matchExcludePattern("https://www.chess.com/play/online", "chess.com"),
    "bare domain matches chess.com subdomain",
  );
  assert(
    matchExcludePattern("https://mail.google.com/mail/u/0/", "*.google.com"),
    "leading wildcard matches subdomain",
  );
  assert(
    matchExcludePattern("https://google.com/", "*.google.com"),
    "leading wildcard matches apex consistently with tab-auto-unload",
  );
  assert(
    !matchExcludePattern("https://notgoogle.com/", "*.google.com"),
    "leading wildcard respects dot boundary",
  );
}

function testFullUrlAndPathWildcardMatching(): void {
  const tinkercadPattern = "https://www.tinkercad.com/things/*/edit";
  assert(
    matchExcludePattern(
      "https://www.tinkercad.com/things/abc123/edit",
      tinkercadPattern,
    ),
    "full URL wildcard matches middle path segment",
  );
  assert(
    !matchExcludePattern(
      "https://www.tinkercad.com/dashboard",
      tinkercadPattern,
    ),
    "full URL wildcard does not match non-matching path",
  );
  assert(
    !matchExcludePattern(
      "http://www.tinkercad.com/things/abc123/edit",
      tinkercadPattern,
    ),
    "explicit https scheme does not match http",
  );
  assert(
    matchExcludePattern(
      "https://www.tinkercad.com/things/abc123/edit",
      "www.tinkercad.com/things/*/edit",
    ),
    "scheme-less host+path matches across schemes",
  );
  assert(
    matchExcludePattern(
      "https://mail.google.com/mail/u/0/#inbox",
      "https://mail.google.com",
    ),
    "full URL without wildcard matches as prefix",
  );
  assert(
    matchExcludePattern(
      "HTTPS://WWW.TINKERCAD.COM/THINGS/42/EDIT",
      tinkercadPattern,
    ),
    "matching is case-insensitive",
  );
}

function testPortAndSpecialSchemeMatching(): void {
  assert(
    matchExcludePattern("http://localhost:8188/", "localhost:8188"),
    "host:port matches matching local app (e.g. ComfyUI)",
  );
  assert(
    !matchExcludePattern("http://localhost:3000/", "localhost:8188"),
    "host:port does not match different port",
  );
  assert(
    matchExcludePattern("about:config", "about:config"),
    "non-authority about: URL matches exact/prefix",
  );
  assert(
    !matchExcludePattern("about:hub#/features/gesture", "about:config"),
    "non-authority about: pattern does not match other about: page",
  );
  assert(
    matchExcludePattern("about:preferences#privacy", "about:*"),
    "non-authority scheme wildcard matches",
  );
  assert(
    matchExcludePattern("file:///tmp/model.html", "file:///*"),
    "file scheme wildcard matches",
  );
  assert(
    matchExcludePattern(
      "https://app-staging.example.com/view",
      "app-*.example.com",
    ),
    "infix hostname wildcard matches",
  );
}

function testShouldExcludeUrlAndSafety(): void {
  assertEquals(
    shouldExcludeUrl("https://tinkercad.com/", []),
    false,
    "empty exclusion list never excludes",
  );
  assertEquals(
    shouldExcludeUrl(null, ["tinkercad.com"]),
    false,
    "null URL is never excluded",
  );
  assertEquals(
    shouldExcludeUrl("", ["tinkercad.com"]),
    false,
    "empty URL is never excluded",
  );
  assertEquals(
    shouldExcludeUrl("https://www.tinkercad.com/things/1/edit", [
      "chess.com",
      "https://www.tinkercad.com/things/*/edit",
    ]),
    true,
    "matches when any pattern matches",
  );
  assertEquals(
    matchExcludePattern("https://example.com/", "*"),
    false,
    "bare wildcard is ignored even if passed directly",
  );

  // ReDoS safety: repeated wildcards against a long non-matching string must
  // finish quickly in linear/polynomial time without exponential backtracking.
  const longText = `${"a".repeat(2000)}b`;
  const manyStars = "*a*a*a*a*a*a*a*a*a*a*a*a*c";
  assertEquals(
    wildcardMatch(longText, manyStars),
    false,
    "many-wildcard non-match completes cleanly",
  );
}

const tests: TestCase[] = [
  {
    name: "default exclude patterns is empty",
    fn: testDefaultExcludePatternsEmpty,
  },
  {
    name: "normalizeExcludePatterns trims, filters, and deduplicates",
    fn: testNormalizeExcludePatterns,
  },
  {
    name: "validateExcludePattern flags empty, bare wildcard, and duplicates",
    fn: testValidateExcludePattern,
  },
  {
    name: "domain and subdomain matching respects hostname boundaries",
    fn: testDomainAndSubdomainMatching,
  },
  {
    name: "full URL and path wildcard matching",
    fn: testFullUrlAndPathWildcardMatching,
  },
  {
    name: "host:port and non-HTTP scheme matching",
    fn: testPortAndSpecialSchemeMatching,
  },
  {
    name: "shouldExcludeUrl and wildcard ReDoS safety",
    fn: testShouldExcludeUrlAndSafety,
  },
];

export async function runAllTests(): Promise<void> {
  await runTests("exclusionPolicy.test.ts", tests);
}
