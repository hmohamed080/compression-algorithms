def compress(data: str) -> tuple:
    """Run-Length Encoding: replace consecutive identical chars with count+char pairs."""
    if isinstance(data, (bytes, bytearray)):
        from .cae_engine import compress_bytes
        return compress_bytes("rle", bytes(data))
    if not data:
        return ('', 0, 0)

    result = []
    i = 0
    while i < len(data):
        count = 1
        while i + count < len(data) and data[i + count] == data[i]:
            count += 1
        result.append(f'{count}{data[i]}' if count > 1 else data[i])
        i += count

    compressed = ''.join(result)
    return (compressed, len(data), len(compressed))


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
