def compress(data: str) -> tuple:
    """Simple Repetition: encode repeating units with compact notation.

    Single-char runs: "aaabbb" → "3a3b"    (compact, like RLE)
    Multi-char blocks: "ababab" → "3*(ab)"  (repeating unit notation)
    Whole-string period: "abcabc" → "2*(abc)"
    """
    if isinstance(data, (bytes, bytearray)):
        from .cae_engine import compress_bytes
        return compress_bytes("simple-rep", bytes(data))
    if not data:
        return ('', 0, 0)

    # 1. Try whole-string repeating unit
    for unit_len in range(1, len(data) // 2 + 1):
        unit = data[:unit_len]
        reps = len(data) / unit_len
        if reps == int(reps) and unit * int(reps) == data:
            encoded = f'{int(reps)}*({unit})'
            if len(encoded) < len(data):
                return (encoded, len(data), len(encoded))

    # 2. Greedy run encoding
    result = []
    i = 0
    while i < len(data):
        best_pat_len, best_count = 1, 1
        max_pat = min(32, (len(data) - i) // 2)
        for pat_len in range(2, max_pat + 1):
            pat = data[i:i + pat_len]
            count = 1
            while data[i + count * pat_len:i + (count + 1) * pat_len] == pat:
                count += 1
            encoded = f'{count}*({pat})'
            raw = pat_len * count
            if count > 1 and len(encoded) < raw and pat_len * count > best_pat_len * best_count:
                best_pat_len, best_count = pat_len, count

        if best_pat_len > 1 and best_count > 1:
            pat = data[i:i + best_pat_len]
            result.append(f'{best_count}*({pat})')
            i += best_pat_len * best_count
        else:
            # Single-char run: compact "Nc" format
            count = 1
            while i + count < len(data) and data[i + count] == data[i]:
                count += 1
            count_str = str(count)
            if count > len(count_str):
                result.append(count_str + data[i])
            else:
                result.append(data[i:i + count])
            i += count

    compressed = ''.join(result)
    final = compressed if len(compressed) < len(data) else data
    return (final, len(data), len(final))


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
