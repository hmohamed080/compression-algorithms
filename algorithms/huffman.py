import heapq
from collections import Counter


class _Node:
    __slots__ = ('char', 'freq', 'left', 'right')

    def __init__(self, char, freq, left=None, right=None):
        self.char = char
        self.freq = freq
        self.left = left
        self.right = right

    def __lt__(self, other):
        return self.freq < other.freq


def compress(data: str) -> tuple:
    """Huffman Coding: optimal prefix-free codes from character frequency trees."""
    if isinstance(data, (bytes, bytearray)):
        from .cae_engine import compress_bytes
        return compress_bytes("huffman", bytes(data))
    if not data:
        return ('', 0, 0)

    freq = Counter(data)

    if len(freq) == 1:
        char = next(iter(freq))
        count = freq[char]
        compressed_bytes = (count + 7) // 8
        return (f'1-bit×{count}', len(data), compressed_bytes)

    heap = [_Node(ch, f) for ch, f in freq.items()]
    heapq.heapify(heap)

    while len(heap) > 1:
        left = heapq.heappop(heap)
        right = heapq.heappop(heap)
        heapq.heappush(heap, _Node(None, left.freq + right.freq, left, right))

    codes: dict[str, str] = {}

    def _build(node, code=''):
        if node is None:
            return
        if node.char is not None:
            codes[node.char] = code or '0'
            return
        _build(node.left, code + '0')
        _build(node.right, code + '1')

    _build(heap[0])

    encoded_bits = ''.join(codes[ch] for ch in data)
    compressed_bytes = (len(encoded_bits) + 7) // 8

    preview = '  '.join(
        f'{repr(ch)}→{codes[ch]}'
        for ch, _ in freq.most_common(5)
    )
    return (preview, len(data), compressed_bytes)


def decompress(compressed_bytes: bytes) -> bytes:
    from .cae_engine import decompress_cae
    restored, _ = decompress_cae(compressed_bytes)
    return restored
