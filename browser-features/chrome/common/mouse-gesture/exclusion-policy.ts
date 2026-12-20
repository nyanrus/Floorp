/* -*- indent-tabs-mode: nil; js-indent-level: 2 -*-
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const DEFAULT_EXCLUDE_PATTERNS: readonly string[] = [];

export type ExcludePatternValidationError =
  | "empty"
  | "wildcard_only"
  | "duplicate"
  | null;

const BARE_WILDCARD_PATTERN = /^\*+$/;
const NON_AUTHORITY_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:(?!\d+(?:\/|$))/i;
const HOST_WITH_PORT_PATTERN =
  /^(?:\*\.)?[a-z0-9*](?:[a-z0-9*.-]*[a-z0-9*])?:\d+$/i;
const DOMAIN_PATTERN = /^(?:\*\.)?[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;

function isBareWildcard(pattern: string): boolean {
  return BARE_WILDCARD_PATTERN.test(pattern);
}

/**
 * Validates a user-entered exclusion pattern before adding it to settings.
 */
export function validateExcludePattern(
  raw: string,
  existing: readonly string[] = [],
): ExcludePatternValidationError {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "empty";
  }
  if (isBareWildcard(trimmed)) {
    return "wildcard_only";
  }
  if (existing.includes(trimmed)) {
    return "duplicate";
  }
  return null;
}

/**
 * Trims, drops empty or bare-wildcard entries, and removes duplicates while
 * preserving the order the user entered.
 */
export function normalizeExcludePatterns(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const seen = new Set<string>();
  const patterns: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string") {
      continue;
    }
    const trimmed = value.trim();
    if (!trimmed || isBareWildcard(trimmed) || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    patterns.push(trimmed);
  }
  return patterns;
}

/**
 * Iterative two-pointer `*` wildcard matcher.
 * Avoids RegExp backtracking / ReDoS regardless of how many `*` appear.
 */
export function wildcardMatch(text: string, pattern: string): boolean {
  let textIdx = 0;
  let patternIdx = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (textIdx < text.length) {
    if (patternIdx < pattern.length && pattern[patternIdx] === "*") {
      while (patternIdx < pattern.length && pattern[patternIdx] === "*") {
        patternIdx++;
      }
      starIdx = patternIdx - 1;
      matchIdx = textIdx;
    } else if (
      patternIdx < pattern.length &&
      pattern[patternIdx] === text[textIdx]
    ) {
      textIdx++;
      patternIdx++;
    } else if (starIdx !== -1) {
      patternIdx = starIdx + 1;
      matchIdx++;
      textIdx = matchIdx;
    } else {
      return false;
    }
  }

  while (patternIdx < pattern.length && pattern[patternIdx] === "*") {
    patternIdx++;
  }
  return patternIdx === pattern.length;
}

function parseUrl(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function getEffectiveHostWithPort(parsed: URL): string {
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    return "";
  }
  if (parsed.port) {
    return `${hostname}:${parsed.port}`;
  }
  if (parsed.protocol === "http:") {
    return `${hostname}:80`;
  }
  if (parsed.protocol === "https:") {
    return `${hostname}:443`;
  }
  return hostname;
}

/**
 * Matches a URL against a single mouse-gesture exclusion pattern.
 *
 * Supported forms (aligned with Floorp's tab-auto-unload exclusions):
 * - `example.com` matches the domain and its subdomains
 * - `*.google.com` matches the domain and its subdomains
 * - `localhost:8188` matches host and port
 * - `https://www.tinkercad.com/things/*\/edit` matches a full URL with `*` wildcards
 * - `tinkercad.com/things/*\/edit` matches host + path across schemes
 * - Full URLs or scheme patterns without `*` (e.g. `https://mail.google.com`,
 *   `about:config`) act as prefixes
 */
export function matchExcludePattern(url: string, pattern: string): boolean {
  if (!url) {
    return false;
  }

  const trimmed = pattern.trim();
  if (!trimmed || isBareWildcard(trimmed)) {
    return false;
  }

  const lowerPattern = trimmed.toLowerCase();
  const lowerUrl = url.toLowerCase();

  // Full URL with scheme separator (e.g. https://..., file:///..., *://...)
  if (lowerPattern.includes("://")) {
    const targetPattern = lowerPattern.includes("*")
      ? lowerPattern
      : `${lowerPattern}*`;
    return wildcardMatch(lowerUrl, targetPattern);
  }

  // Non-authority scheme (e.g. about:config, about:*, data:text/html*)
  if (NON_AUTHORITY_SCHEME_PATTERN.test(lowerPattern)) {
    const targetPattern = lowerPattern.includes("*")
      ? lowerPattern
      : `${lowerPattern}*`;
    return wildcardMatch(lowerUrl, targetPattern);
  }

  // Scheme-less host + path (e.g. www.tinkercad.com/things/*/edit)
  if (lowerPattern.includes("/")) {
    const schemeSep = lowerUrl.indexOf("://");
    if (schemeSep === -1) {
      return false;
    }
    const withoutScheme = lowerUrl.slice(schemeSep + 3);
    const targetPattern = lowerPattern.includes("*")
      ? lowerPattern
      : `${lowerPattern}*`;
    return wildcardMatch(withoutScheme, targetPattern);
  }

  const parsed = parseUrl(url);
  if (!parsed) {
    return false;
  }

  // Host with explicit port (e.g. localhost:8188, *.local:3000)
  if (HOST_WITH_PORT_PATTERN.test(lowerPattern)) {
    const hostWithPort = getEffectiveHostWithPort(parsed);
    if (!hostWithPort) {
      return false;
    }
    if (lowerPattern.startsWith("*.")) {
      const domainPort = lowerPattern.slice(2);
      return (
        hostWithPort === domainPort || hostWithPort.endsWith(`.${domainPort}`)
      );
    }
    return lowerPattern.includes("*")
      ? wildcardMatch(hostWithPort, lowerPattern)
      : hostWithPort === lowerPattern;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname) {
    return false;
  }

  // Plain domain or leading-wildcard domain (e.g. example.com, *.google.com)
  if (DOMAIN_PATTERN.test(lowerPattern)) {
    const domain = lowerPattern.startsWith("*.")
      ? lowerPattern.slice(2)
      : lowerPattern;
    return hostname === domain || hostname.endsWith(`.${domain}`);
  }

  // Hostname wildcard pattern (e.g. app-*.example.com)
  if (lowerPattern.includes("*")) {
    return wildcardMatch(hostname, lowerPattern);
  }

  return false;
}

/**
 * Returns true if any exclusion pattern matches the given URL.
 */
export function shouldExcludeUrl(
  url: string | null | undefined,
  patterns: readonly string[],
): boolean {
  if (!url || patterns.length === 0) {
    return false;
  }
  return patterns.some((pattern) => matchExcludePattern(url, pattern));
}
