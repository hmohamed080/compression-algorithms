import math


def compress(data: str) -> tuple:
    """LZW: dictionary-based compression that builds itself during encoding."""
    if isinstance(data, (bytes, bytearray)):
        from .cae_engine import compress_bytes
        return compress_bytes("lzw", bytes(data))
    if not data:
        return ('', 0, 0)

    dictionary = {chr(i): i for i in range(256)}
    output: list[int] = []
    current = ''
    next_code = 256

    for char in data:
        combined = current + char
        if combined in dictionary:
            current = combined
        else:
            output.append(dictionary[current])
            if next_code < 65536:
                dictionary[combined] = next_code
                next_code += 1
            current = char

    if current:
        output.append(dictionary[current])

    # Adaptive bit width
    total_bits = 0
    dict_size = 256
    bits_per_code = 9
    for _ in output:
        total_bits += bits_per_code
        dict_size += 1
        if dict_size >= (1 << bits_per_code):
            bits_per_code = min(bits_per_code + 1, 16)

    compressed_bytes = (total_bits + 7) // 8
    preview = ','.join(map(str, output[:12])) + (',…' if len(output) > 12 else '')
    return (preview, len(data), compressed_bytes)


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
