"""Pattern Substitution compression.

Algorithm summary
-----------------
1. Scan all substrings of length 2..MAX_PATTERN_LEN and count occurrences.
2. Rank candidate patterns by gross byte saving before dictionary overhead:
       gross_saving = (pattern_len - TOKEN_LEN) * count
   Only patterns longer than the token are candidates.
3. Greedily apply the top-ranked patterns that do not collide with existing
   tokens in the (already-substituted) text.
4. Build a header encoding the dictionary:
       #0=<pattern0>;<1>=<pattern1>;...;<k>=<patternk>|<body>
5. Report the total encoded length (header + body) as the compressed size.
   If the dictionary overhead makes the result larger than the input the
   compressed size will exceed the original — this is reported honestly.

Token format: #0 … #19 (each 2 characters, using ASCII-safe '#' prefix).
"""

from __future__ import annotations


# Maximum number of substitution tokens.
_MAX_TOKENS = 20

# Token length in characters ('#' + digit, e.g. '#0').
_TOKEN_LEN = 2

# Tokens available for substitution.
_TOKENS: list[str] = [f'#{i}' for i in range(_MAX_TOKENS)]

# Upper bound on pattern length to avoid O(n³) on very large inputs.
_MAX_PATTERN_LEN_SMALL = 30   # for inputs ≤ 5 000 chars
_MAX_PATTERN_LEN_LARGE = 15   # for inputs > 5 000 chars


def _find_candidates(data: str) -> list[tuple[str, int]]:
    """Return (pattern, count) pairs sorted by occurrence count, best first.

    Only patterns with pattern_len > _TOKEN_LEN and count >= 2 are included.
    Sorting by count (most-frequent first) ensures that the shortest, most
    repeated pattern is substituted before longer overlapping superstrings.
    For equal counts, longer patterns rank higher (more bytes saved per hit).
    """
    max_len = (
        _MAX_PATTERN_LEN_LARGE if len(data) > 5_000
        else min(_MAX_PATTERN_LEN_SMALL, len(data) // 2)
    )
    if max_len < _TOKEN_LEN + 1:
        return []

    freq: dict[str, int] = {}
    for length in range(_TOKEN_LEN + 1, max_len + 1):
        for i in range(len(data) - length + 1):
            sub = data[i : i + length]
            freq[sub] = freq.get(sub, 0) + 1

    candidates = [
        (pattern, count)
        for pattern, count in freq.items()
        if count >= 2 and len(pattern) > _TOKEN_LEN
    ]
    # Primary sort: count descending (most frequent first).
    # Secondary sort: length descending (longer pattern = more saving per hit).
    candidates.sort(key=lambda pc: (pc[1], len(pc[0])), reverse=True)
    return candidates


def _dict_header(table: list[tuple[str, str]]) -> str:
    """Encode the substitution dictionary as a header string terminated by '|'."""
    if not table:
        return ''
    return ';'.join(f'{token}={pattern}' for token, pattern in table) + '|'


def pattern_substitution_encode(data: str) -> tuple:
    """Pattern substitution: replace repeated substrings with compact tokens.

    Returns (display_str, original_chars, total_encoded_chars).
      - original_chars    = len(data)
      - total_encoded_chars = len(dict_header) + len(compressed_body)
        (may exceed original_chars for short inputs — reported honestly)

    The display string shows the dictionary and substituted text separately
    so the viewer can see which patterns were found and how they were used.
    """
    if not data:
        return ('', 0, 0)

    n = len(data)

    # ── Edge: too short to contain any pattern longer than the token ─────────
    if n <= _TOKEN_LEN * 2:
        display = (
            f'Input too short ({n} char{"s" if n != 1 else ""}) '
            f'for pattern substitution (minimum {_TOKEN_LEN * 2 + 1} chars).\n\n'
            f'Original text:\n  {data}'
        )
        return (display, n, n)

    candidates = _find_candidates(data)

    # ── Apply substitutions greedily ─────────────────────────────────────────
    table: list[tuple[str, str]] = []   # (token, pattern)
    body = data

    for pattern, _ in candidates:
        if len(table) >= _MAX_TOKENS:
            break
        token = _TOKENS[len(table)]

        # Skip if this token already appears in the (possibly already-substituted)
        # text — reusing it would create an ambiguous encoding.
        if token in body:
            continue

        # Skip if the pattern no longer appears 2+ times in the current body.
        # Earlier substitutions may have consumed overlapping occurrences.
        if body.count(pattern) < 2:
            continue

        next_body = body.replace(pattern, token)
        body = next_body
        table.append((token, pattern))

    # ── Compute sizes ────────────────────────────────────────────────────────
    header = _dict_header(table)
    total_encoded = len(header) + len(body)

    # ── Build human-readable display ─────────────────────────────────────────
    if not table:
        display = (
            'No repeated patterns found that benefit from substitution.\n\n'
            f'Original text:\n  {data}'
        )
        return (display, n, n)

    dict_lines = '\n'.join(f'  {token} = {pattern}' for token, pattern in table)
    size_note = (
        f'Encoded size: {total_encoded} chars  '
        + (
            f'(saves {n - total_encoded} chars, '
            f'{(n - total_encoded) / n * 100:.1f}% reduction)'
            if total_encoded < n
            else f'(+{total_encoded - n} chars overhead -- '
            f'dictionary cost exceeds savings for this input)'
        )
    )
    display = (
        f'Dictionary ({len(table)} pattern{"s" if len(table) != 1 else ""}):\n'
        + dict_lines
        + f'\n\nCompressed text:\n  {body}'
        + f'\n\n{size_note}'
        + f'\nFull encoded form: {header}{body}'
    )
    return (display, n, total_encoded)


def compress(input_bytes: bytes):
    from .cae_engine import compress_bytes
    return compress_bytes("pattern-sub", bytes(input_bytes))


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
