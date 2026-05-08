"""Arithmetic coding compression.

Algorithm summary
-----------------
Each symbol is assigned a probability interval [lo/n, hi/n) based on its
frequency.  Encoding narrows an initial interval [0, 1) one symbol at a time:

    new_high = low + width * hi_prob
    new_low  = low + width * lo_prob

After all symbols are processed the result is the shortest binary fraction
k / 2^m that lies inside the final interval — that fraction IS the compressed
stream.  The number of bits m needed satisfies:

    m = ceil(-log2(interval_width)) + 1

For inputs up to EXACT_LIMIT characters the interval is computed with Python's
fractions.Fraction so there is zero floating-point error.  Longer inputs fall
back to float64 arithmetic and report the theoretical Shannon-entropy bit count
instead of the exact bitstream.
"""

import math
from collections import Counter
from fractions import Fraction

# Above this length, Fraction denominators grow too large to compute quickly.
# For longer inputs we use float arithmetic and Shannon entropy as the bit estimate.
_EXACT_LIMIT = 32


def arithmetic_encode(data: str) -> tuple:
    """Arithmetic coding: encode *data* as a minimal binary bitstream.

    Returns (display_str, original_bits, compressed_bits).
      - original_bits  = len(data) * 8  (8-bit characters assumed)
      - compressed_bits = exact bits needed to represent the coded interval,
                          or Shannon-entropy estimate for long inputs
    """
    if not data:
        return ('', 0, 0)

    n = len(data)
    freq = Counter(data)

    # ── Single-symbol alphabet ───────────────────────────────────────────────
    # No frequency distinction possible; encode run length instead.
    if len(freq) == 1:
        ch = next(iter(freq))
        bits_for_count = max(1, n.bit_length())
        display = (
            f'Single-symbol input: {repr(ch)} \xd7 {n}\n'
            f'All characters identical — encode run length only.\n'
            f'Run-length binary: {n:b}  ({bits_for_count} bit'
            f'{"s" if bits_for_count > 1 else ""})'
        )
        return (display, n * 8, bits_for_count)

    # ── Build probability table ──────────────────────────────────────────────
    # Sort so output is deterministic; assign cumulative integer counts.
    chars = sorted(freq.keys())
    cumulative = 0
    sym_lo: dict[str, int] = {}   # lo numerator (denominator = n)
    sym_hi: dict[str, int] = {}   # hi numerator (denominator = n)
    for ch in chars:
        sym_lo[ch] = cumulative
        sym_hi[ch] = cumulative + freq[ch]
        cumulative += freq[ch]

    table_rows = '\n'.join(
        f'  {repr(ch):>8}  [{sym_lo[ch]/n:.5f}, {sym_hi[ch]/n:.5f})  '
        f'count={freq[ch]}  p={freq[ch]}/{n}'
        for ch in chars
    )

    # ── Short input: exact Fraction arithmetic ───────────────────────────────
    if n <= _EXACT_LIMIT:
        low = Fraction(0)
        high = Fraction(1)
        for ch in data:
            width = high - low
            high = low + width * Fraction(sym_hi[ch], n)
            low  = low + width * Fraction(sym_lo[ch], n)

        interval_width = high - low
        bits_needed = math.ceil(-math.log2(float(interval_width))) + 1

        # Find the smallest k such that k / 2^bits_needed lies in [low, high).
        scale = 2 ** bits_needed
        k = math.ceil(float(low) * scale)
        # Exact Fraction check guards against float rounding in the ceil.
        if Fraction(k, scale) >= high:
            bits_needed += 1
            scale <<= 1
            k = math.ceil(float(low) * scale)

        bitstream = format(k, f'0{bits_needed}b')
        display = (
            'Symbol probability table:\n'
            + table_rows
            + f'\n\nEncoding trace:'
            + f'\n  Start interval : [0.00000000, 1.00000000)'
            + f'\n  Final interval : [{float(low):.8f}, {float(high):.8f})'
            + f'\n  Interval width : {float(interval_width):.2e}'
            + f'\n\nBinary bitstream ({bits_needed} bit{"s" if bits_needed > 1 else ""}):'
            + f'\n  {bitstream}'
            + f'\n\n(Decode by finding which symbol range contains {bitstream} = '
            + f'{k}/{scale} = {float(Fraction(k, scale)):.6f})'
        )
        return (display, n * 8, bits_needed)

    # ── Long input: float arithmetic + Shannon entropy estimate ──────────────
    low_f, high_f = 0.0, 1.0
    precision_lost = False
    for ch in data:
        width = high_f - low_f
        high_f = low_f + width * (sym_hi[ch] / n)
        low_f  = low_f + width * (sym_lo[ch] / n)
        if high_f - low_f < 1e-15:
            precision_lost = True
            break

    entropy = -sum((c / n) * math.log2(c / n) for c in freq.values())
    bits_needed = math.ceil(entropy * n) + 2   # +2 guards the interval boundary

    note = (
        'Float64 precision exhausted mid-encoding — '
        'exact bitstream unavailable for long inputs.'
        if precision_lost
        else 'Float64 interval shown (may lose precision near end).'
    )
    display = (
        'Symbol probability table:\n'
        + table_rows
        + f'\n\nEntropy: {entropy:.4f} bits/symbol'
        + f'\nShannon lower bound: {entropy * n:.2f} bits  '
        + f'→ padded to {bits_needed} bits'
        + f'\n\n{note}'
        + (
            f'\nFloat interval (unreliable): [{low_f:.10f}, {high_f:.10f})'
            if not precision_lost
            else '\nInterval: <precision lost>'
        )
    )
    return (display, n * 8, bits_needed)


def compress(input_bytes: bytes):
    from .cae_engine import compress_bytes
    return compress_bytes("arithmetic", bytes(input_bytes))


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
