from collections import Counter


def compress(data: str) -> tuple:
    """Shannon-Fano coding: recursive probability splitting for prefix-free codes."""
    if isinstance(data, (bytes, bytearray)):
        from .cae_engine import compress_bytes
        return compress_bytes("shannon-fano", bytes(data))
    if not data:
        return ('', 0, 0)

    freq = Counter(data)

    if len(freq) == 1:
        count = len(data)
        return (f'1-bit×{count}', len(data), (count + 7) // 8)

    sorted_symbols = sorted(freq.items(), key=lambda x: -x[1])
    codes: dict[str, str] = {}

    def divide(symbols, prefix=''):
        if len(symbols) == 1:
            codes[symbols[0][0]] = prefix or '0'
            return
        total = sum(f for _, f in symbols)
        cumulative = 0
        split_idx = len(symbols) - 1
        best_diff = float('inf')
        for i in range(len(symbols) - 1):
            cumulative += symbols[i][1]
            diff = abs(total - 2 * cumulative)
            if diff < best_diff:
                best_diff = diff
                split_idx = i + 1
        divide(symbols[:split_idx], prefix + '0')
        divide(symbols[split_idx:], prefix + '1')

    divide(sorted_symbols)

    total_bits = sum(len(codes[ch]) for ch in data)
    compressed_bytes = (total_bits + 7) // 8

    preview = '  '.join(f'{repr(ch)}→{codes[ch]}' for ch, _ in sorted_symbols[:5])
    return (preview, len(data), compressed_bytes)


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
