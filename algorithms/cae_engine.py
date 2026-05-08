"""Binary CAE compression engine used by the FastAPI backend.

The original algorithm modules remain the public algorithm entry points.  This
module holds the shared CAE2 container and byte-level reversible codec helpers
so the GUI/web/API do not duplicate compression logic in JavaScript.
"""

from __future__ import annotations

import heapq
import math
import struct
from collections import Counter
from dataclasses import dataclass, field
from typing import Callable


MAGIC = b"CAE2"
VERSION = 2
FIXED_HEADER_SIZE = 20
FLAG_COMPRESSED = 1

ALGORITHM_IDS = {
    "huffman": 1,
    "shannon-fano": 2,
    "arithmetic": 3,
    "lzw": 4,
    "rle": 5,
    "pattern-sub": 6,
    "simple-rep": 7,
}
ALGORITHMS_BY_ID = {v: k for k, v in ALGORITHM_IDS.items()}


@dataclass
class EngineResult:
    algorithm: str
    original_size: int
    compressed_size: int
    payload_size: int
    metadata_size: int
    container_overhead: int
    compressed_payload: bytes
    container_file: bytes
    was_compressed: bool
    can_decompress: bool
    restored_preview: str
    notes: list[str]
    status: str
    preview: str
    algorithm_preview: dict = field(default_factory=dict)

    @property
    def ratio(self) -> float:
        if self.original_size == 0 or self.compressed_size == 0:
            return 1.0
        return round(self.original_size / self.compressed_size, 2)

    @property
    def saved_percent(self) -> float:
        if self.original_size == 0:
            return 0.0
        return round(((self.original_size - self.compressed_size) / self.original_size) * 100, 1)

    @property
    def binary_efficiency(self) -> float:
        if self.compressed_size == 0:
            return 100.0
        return round((self.payload_size / self.compressed_size) * 100, 1)


def make_container(
    algorithm: str,
    original_size: int,
    codec_metadata: bytes,
    payload: bytes,
    *,
    was_compressed: bool,
    original_file_name: str = "",
    original_mime_type: str = "",
) -> bytes:
    algorithm_id = ALGORITHM_IDS[algorithm]
    name = original_file_name.encode("utf-8")
    mime = original_mime_type.encode("utf-8")
    if len(name) > 0xFFFF or len(mime) > 0xFFFF:
        raise ValueError("Filename or MIME type is too large for CAE metadata")
    metadata = struct.pack(">HH", len(name), len(mime)) + name + mime + codec_metadata
    flags = FLAG_COMPRESSED if was_compressed else 0
    header = MAGIC + bytes([VERSION, algorithm_id, flags, 0]) + struct.pack(">III", original_size, len(metadata), len(payload))
    return header + metadata + payload


def parse_container(container: bytes) -> dict:
    if len(container) < FIXED_HEADER_SIZE:
        raise ValueError("Invalid CAE file: file is too small")
    if container[:4] != MAGIC:
        raise ValueError("Invalid CAE file: missing CAE2 magic header")
    version, algorithm_id, flags = container[4], container[5], container[6]
    if version != VERSION:
        raise ValueError(f"Unsupported CAE version: {version}")
    algorithm = ALGORITHMS_BY_ID.get(algorithm_id)
    if not algorithm:
        raise ValueError(f"Unknown CAE algorithm id: {algorithm_id}")
    original_size, metadata_size, payload_size = struct.unpack(">III", container[8:20])
    payload_offset = FIXED_HEADER_SIZE + metadata_size
    if payload_offset + payload_size != len(container):
        raise ValueError("Invalid CAE file: metadata or payload size mismatch")
    metadata = container[FIXED_HEADER_SIZE:payload_offset]
    if len(metadata) < 4:
        raise ValueError("Invalid CAE file: metadata is too small")
    name_len, mime_len = struct.unpack(">HH", metadata[:4])
    codec_offset = 4 + name_len + mime_len
    if codec_offset > len(metadata):
        raise ValueError("Invalid CAE file: corrupt file metadata")
    return {
        "algorithm": algorithm,
        "original_size": original_size,
        "metadata_size": metadata_size,
        "payload_size": payload_size,
        "fixed_header_size": FIXED_HEADER_SIZE,
        "was_compressed": bool(flags & FLAG_COMPRESSED),
        "original_file_name": metadata[4:4 + name_len].decode("utf-8") if name_len else "",
        "original_mime_type": metadata[4 + name_len:codec_offset].decode("utf-8") if mime_len else "",
        "codec_metadata": metadata[codec_offset:],
        "payload": container[payload_offset:],
    }


def build_result(
    algorithm: str,
    original: bytes,
    codec_metadata: bytes,
    payload: bytes,
    preview: str,
    *,
    original_file_name: str = "",
    original_mime_type: str = "",
    restored: bytes | None = None,
    notes: list[str] | None = None,
    algorithm_preview: dict | None = None,
) -> EngineResult:
    tentative = make_container(
        algorithm, len(original), codec_metadata, payload,
        was_compressed=False,
        original_file_name=original_file_name,
        original_mime_type=original_mime_type,
    )
    was_compressed = len(tentative) < len(original)
    container = make_container(
        algorithm, len(original), codec_metadata, payload,
        was_compressed=was_compressed,
        original_file_name=original_file_name,
        original_mime_type=original_mime_type,
    )
    parsed = parse_container(container)
    status = "beneficial" if len(container) < len(original) else ("neutral" if len(container) == len(original) else "expanded")
    restored = original if restored is None else restored
    return EngineResult(
        algorithm=algorithm,
        original_size=len(original),
        compressed_size=len(container),
        payload_size=len(payload),
        metadata_size=parsed["metadata_size"],
        container_overhead=FIXED_HEADER_SIZE,
        compressed_payload=payload,
        container_file=container,
        was_compressed=was_compressed,
        can_decompress=True,
        restored_preview=restored[:500].decode("utf-8", errors="replace"),
        notes=notes or [],
        status=status,
        preview=preview,
        algorithm_preview=algorithm_preview or {},
    )


class BitWriter:
    def __init__(self) -> None:
        self.bytes = bytearray()
        self.current = 0
        self.used = 0
        self.bit_length = 0

    def write_bit(self, bit: int) -> None:
        self.current = (self.current << 1) | (bit & 1)
        self.used += 1
        self.bit_length += 1
        if self.used == 8:
            self.bytes.append(self.current)
            self.current = 0
            self.used = 0

    def write_bits(self, bits: str) -> None:
        for bit in bits:
            self.write_bit(1 if bit == "1" else 0)

    def to_bytes(self) -> bytes:
        out = bytearray(self.bytes)
        if self.used:
            out.append(self.current << (8 - self.used))
        return bytes(out)


class BitReader:
    def __init__(self, data: bytes, bit_length: int) -> None:
        self.data = data
        self.bit_length = bit_length
        self.pos = 0

    def read_bit(self) -> int:
        if self.pos >= self.bit_length:
            return 0
        byte = self.data[self.pos // 8]
        shift = 7 - (self.pos % 8)
        self.pos += 1
        return (byte >> shift) & 1


def _counts(data: bytes) -> list[int]:
    counts = [0] * 256
    for byte in data:
        counts[byte] += 1
    return counts


def _symbol_label(byte: int) -> str:
    if byte == 32:
        return "space"
    if byte == 9:
        return "tab"
    if byte == 10:
        return "newline"
    if byte == 13:
        return "return"
    if 32 <= byte < 127:
        return chr(byte)
    return f"0x{byte:02X}"


def _hex_preview(data: bytes, limit: int = 24) -> str:
    shown = " ".join(f"{byte:02X}" for byte in data[:limit])
    return shown + (" ..." if len(data) > limit else "")


def _freq_metadata(counts: list[int], extra: bytes = b"") -> bytes:
    symbols = [(b, c) for b, c in enumerate(counts) if c]
    body = struct.pack(">BH", 1, len(symbols))
    body += b"".join(struct.pack(">BI", b, c) for b, c in symbols)
    return body + extra


def _parse_freq_metadata(meta: bytes) -> tuple[list[int], int]:
    if meta[0] == 0:
        return [0] * 256, 1
    count = struct.unpack(">H", meta[1:3])[0]
    offset = 3
    counts = [0] * 256
    for _ in range(count):
        byte = meta[offset]
        counts[byte] = struct.unpack(">I", meta[offset + 1:offset + 5])[0]
        offset += 5
    return counts, offset


def _prefix_tree_codes(counts: list[int], shannon: bool = False) -> dict[int, str]:
    if shannon:
        symbols = sorted([(b, c) for b, c in enumerate(counts) if c], key=lambda x: (-x[1], x[0]))
        codes: dict[int, str] = {}

        def divide(items, prefix=""):
            if len(items) == 1:
                codes[items[0][0]] = prefix or "0"
                return
            total = sum(c for _, c in items)
            acc = 0
            split = 1
            best = float("inf")
            for i in range(len(items) - 1):
                acc += items[i][1]
                diff = abs(total - 2 * acc)
                if diff < best:
                    best = diff
                    split = i + 1
            divide(items[:split], prefix + "0")
            divide(items[split:], prefix + "1")

        divide(symbols)
        return codes

    heap = [(c, b, {"byte": b}) for b, c in enumerate(counts) if c]
    if len(heap) == 1:
        return {heap[0][1]: "0"}
    heapq.heapify(heap)
    serial = 256
    while len(heap) > 1:
        f1, _, n1 = heapq.heappop(heap)
        f2, _, n2 = heapq.heappop(heap)
        heapq.heappush(heap, (f1 + f2, serial, {"left": n1, "right": n2}))
        serial += 1
    root = heap[0][2]
    codes: dict[int, str] = {}

    def walk(node, prefix=""):
        if "byte" in node:
            codes[node["byte"]] = prefix or "0"
        else:
            walk(node["left"], prefix + "0")
            walk(node["right"], prefix + "1")

    walk(root)
    return codes


def _shannon_partition_groups(counts: list[int]) -> list[dict]:
    symbols = sorted([(b, c) for b, c in enumerate(counts) if c], key=lambda x: (-x[1], x[0]))
    groups: list[dict] = []

    def divide(items, prefix: str = "", depth: int = 0) -> None:
        if len(items) <= 1 or len(groups) >= 16:
            return
        total = sum(c for _, c in items)
        acc = 0
        split = 1
        best = float("inf")
        for i in range(len(items) - 1):
            acc += items[i][1]
            diff = abs(total - 2 * acc)
            if diff < best:
                best = diff
                split = i + 1
        left = items[:split]
        right = items[split:]
        groups.append({
            "depth": depth,
            "prefix": prefix or "root",
            "left": {
                "bit": "0",
                "weight": sum(c for _, c in left),
                "symbols": [_symbol_label(b) for b, _ in left],
            },
            "right": {
                "bit": "1",
                "weight": sum(c for _, c in right),
                "symbols": [_symbol_label(b) for b, _ in right],
            },
        })
        divide(left, prefix + "0", depth + 1)
        divide(right, prefix + "1", depth + 1)

    divide(symbols)
    return groups


def _prefix_tree_preview(codes: dict[int, str]) -> list[dict]:
    return [
        {"symbol": _symbol_label(byte), "path": list(code), "code": code}
        for byte, code in sorted(codes.items(), key=lambda item: (len(item[1]), item[1], item[0]))[:18]
    ]


def _decode_prefix(payload: bytes, bit_length: int, original_size: int, codes: dict[int, str]) -> bytes:
    tree: dict = {}
    for byte, code in codes.items():
        node = tree
        for bit in code:
            node = node.setdefault(bit, {})
        node["byte"] = byte
    reader = BitReader(payload, bit_length)
    out = bytearray()
    node = tree
    while len(out) < original_size:
        if "byte" in node:
            out.append(node["byte"])
            node = tree
        else:
            node = node[str(reader.read_bit())]
    return bytes(out)


def _preview_prefix(algorithm: str, data: bytes, codes: dict[int, str], bit_length: int, payload_len: int) -> str:
    counts = _counts(data)
    freq_sorted = sorted([(b, c) for b, c in enumerate(counts) if c], key=lambda x: (-x[1], x[0]))
    top = freq_sorted[:min(10, len(freq_sorted))]
    table_lines = []
    for b, freq in top:
        ch = repr(chr(b)) if 32 <= b < 127 else f"0x{b:02X}"
        table_lines.append(f"  {ch:<8} → {codes[b]:<12}  (freq: {freq})")
    remaining = len(freq_sorted) - len(top)
    if remaining > 0:
        table_lines.append(f"  …+{remaining} more symbols")
    bits_shown = ""
    written = 0
    for b in data:
        bits_shown += codes[b]
        written += len(codes[b])
        if written >= 64:
            break
    bits_shown = bits_shown[:64]
    if bit_length > 64:
        bits_shown += "…"
    name = "Huffman Coding" if algorithm == "huffman" else "Shannon-Fano"
    return (
        f"{name} — Code table (by frequency):\n"
        + "\n".join(table_lines)
        + f"\n\nBitstream preview:\n  {bits_shown}\n\nTotal: {bit_length} bits → {payload_len} bytes · {len(codes)} symbols"
    )


def compress_prefix(data: bytes, algorithm: str, *, shannon: bool = False, **info) -> EngineResult:
    if not data:
        return build_result(algorithm, data, b"\x00", b"", f"{algorithm}: empty input stored unchanged.", **info)
    counts = _counts(data)
    codes = _prefix_tree_codes(counts, shannon=shannon)
    writer = BitWriter()
    for byte in data:
        writer.write_bits(codes[byte])
    payload = writer.to_bytes()
    meta = _freq_metadata(counts, struct.pack(">I", writer.bit_length))
    restored = _decode_prefix(payload, writer.bit_length, len(data), codes)
    freq_sorted = sorted([(b, c) for b, c in enumerate(counts) if c], key=lambda x: (-x[1], x[0]))
    bits_shown = ""
    written = 0
    for b in data:
        bits_shown += codes[b]
        written += len(codes[b])
        if written >= 64:
            break
    bits_shown = bits_shown[:64]
    if writer.bit_length > 64:
        bits_shown += "…"
    encoding_steps = [
        {"symbol": _symbol_label(byte), "code": codes[byte]}
        for byte in data[:20]
    ]
    ap: dict = {
        "type": "prefix",
        "algorithmName": "Huffman Coding" if algorithm == "huffman" else "Shannon-Fano",
        "codeTable": [
            {"symbol": _symbol_label(b), "freq": c, "code": codes[b], "prob": round(c / len(data), 4)}
            for b, c in freq_sorted
        ],
        "encodingSteps": encoding_steps,
        "bitstreamPreview": bits_shown,
        "totalBits": writer.bit_length,
        "payloadBytes": len(payload),
        "symbolCount": len(codes),
        "averageBitsPerSymbol": round(writer.bit_length / len(data), 2),
    }
    if shannon:
        ap["partitionGroups"] = _shannon_partition_groups(counts)
    else:
        ap["treePreview"] = _prefix_tree_preview(codes)
    return build_result(
        algorithm, data, meta, payload,
        _preview_prefix(algorithm, data, codes, writer.bit_length, len(payload)),
        restored=restored,
        notes=["Decompression verified." if restored == data else "Verification failed."],
        algorithm_preview=ap,
        **info,
    )


def decompress_prefix(container: bytes, algorithm: str, *, shannon: bool = False) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != algorithm:
        raise ValueError(f"Wrong algorithm metadata: expected {algorithm}, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    counts, offset = _parse_freq_metadata(parsed["codec_metadata"])
    bit_length = struct.unpack(">I", parsed["codec_metadata"][offset:offset + 4])[0]
    codes = _prefix_tree_codes(counts, shannon=shannon)
    return _decode_prefix(parsed["payload"], bit_length, parsed["original_size"], codes)


def _rle_encode(data: bytes) -> tuple[bytes, list[tuple[int, int]]]:
    out = bytearray()
    pairs: list[tuple[int, int]] = []
    i = 0
    while i < len(data):
        byte = data[i]
        count = 1
        while i + count < len(data) and data[i + count] == byte:
            count += 1
        _write_var(count, out)
        out.append(byte)
        pairs.append((count, byte))
        i += count
    return bytes(out), pairs


def _preview_rle(pairs: list[tuple[int, int]], payload_len: int, name: str = "RLE") -> str:
    shown = pairs[:12]
    pair_strs = []
    for count, byte in shown:
        ch = repr(chr(byte)) if 32 <= byte < 127 else f"0x{byte:02X}"
        pair_strs.append(f"({count}×{ch})")
    suffix = f"\n  …+{len(pairs) - 12} more runs" if len(pairs) > 12 else ""
    return (
        f"{name} — Run-length command stream:\n"
        f"  {' '.join(pair_strs)}{suffix}\n\n"
        f"Total: {len(pairs)} runs → {payload_len} bytes payload"
    )


def compress_rle(data: bytes, **info) -> EngineResult:
    out, pairs = _rle_encode(data)
    ap: dict = {
        "type": "rle",
        "runs": [{"symbol": _symbol_label(byte), "count": count} for count, byte in pairs],
        "commands": [
            {"run": i + 1, "command": f"emit {_symbol_label(byte)} x {count}"}
            for i, (count, byte) in enumerate(pairs[:40])
        ],
        "totalRuns": len(pairs),
        "payloadBytes": len(out),
    }
    return build_result("rle", data, b"\x01", out, _preview_rle(pairs, len(out)), restored=decompress_rle_parts(len(data), out), algorithm_preview=ap, **info)


def decompress_rle(container: bytes) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != "rle":
        raise ValueError(f"Wrong algorithm metadata: expected rle, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    return decompress_rle_parts(parsed["original_size"], parsed["payload"])


def decompress_rle_parts(size: int, payload: bytes) -> bytes:
    out = bytearray()
    offset = 0
    while offset < len(payload):
        count, offset = _read_var(payload, offset)
        byte = payload[offset]
        offset += 1
        out.extend([byte] * count)
    if len(out) != size:
        raise ValueError("Invalid RLE payload")
    return bytes(out)


def compress_lzw(data: bytes, **info) -> EngineResult:
    if not data:
        return build_result("lzw", data, b"\x00", b"", "LZW: empty input stored unchanged.", **info)
    dictionary = {bytes([i]): i for i in range(256)}
    codes: list[int] = []
    dictionary_additions: list[dict] = []
    code_growth: list[dict] = []
    current = b""
    next_code = 256
    for byte in data:
        combined = current + bytes([byte])
        if combined in dictionary:
            current = combined
        else:
            emitted = dictionary[current]
            codes.append(emitted)
            if next_code < 65536:
                if len(dictionary_additions) < 20:
                    dictionary_additions.append({
                        "code": next_code,
                        "entry": combined.decode("utf-8", errors="replace"),
                        "triggeredBy": current.decode("utf-8", errors="replace"),
                    })
                if len(code_growth) < 24:
                    code_growth.append({
                        "step": len(codes),
                        "emittedCode": emitted,
                        "addedCode": next_code,
                        "dictionarySize": next_code + 1,
                    })
                dictionary[combined] = next_code
                next_code += 1
            current = bytes([byte])
    if current:
        emitted = dictionary[current]
        codes.append(emitted)
        if len(code_growth) < 24:
            code_growth.append({
                "step": len(codes),
                "emittedCode": emitted,
                "addedCode": None,
                "dictionarySize": next_code,
            })
    payload = b"".join(struct.pack(">H", code) for code in codes)
    restored = decompress_lzw_parts(len(data), payload, len(codes))
    meta = b"\x01" + struct.pack(">I", len(codes))
    shown = codes[:14]
    codes_str = "[" + ", ".join(str(c) for c in shown)
    if len(codes) > 14:
        codes_str += f", …+{len(codes) - 14} more"
    codes_str += "]"
    lzw_preview = (
        f"LZW — Code sequence (first {len(shown)} of {len(codes)}):\n"
        f"  {codes_str}\n\n"
        f"Legend: 0–255 = literal byte   256+ = dictionary entry\n"
        f"Total: {len(codes)} codes → {len(payload)} bytes payload"
    )
    code_labels = []
    for c in codes[:32]:
        if 32 <= c < 127:
            code_labels.append(chr(c))
        elif c < 256:
            code_labels.append(f"\\x{c:02X}")
        else:
            code_labels.append(f"[{c}]")
    ap: dict = {
        "type": "lzw",
        "codes": codes[:32],
        "codeLabels": code_labels,
        "totalCodes": len(codes),
        "payloadBytes": len(payload),
        "dictionaryStartCode": 256,
        "dictionaryAdditions": dictionary_additions,
        "codeGrowth": code_growth,
        "finalDictSize": next_code,
    }
    return build_result("lzw", data, meta, payload, lzw_preview, restored=restored, algorithm_preview=ap, **info)


def decompress_lzw(container: bytes) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != "lzw":
        raise ValueError(f"Wrong algorithm metadata: expected lzw, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    code_count = struct.unpack(">I", parsed["codec_metadata"][1:5])[0]
    return decompress_lzw_parts(parsed["original_size"], parsed["payload"], code_count)


def decompress_lzw_parts(size: int, payload: bytes, code_count: int) -> bytes:
    codes = [struct.unpack(">H", payload[i * 2:i * 2 + 2])[0] for i in range(code_count)]
    if not codes:
        return b""
    dictionary = {i: bytes([i]) for i in range(256)}
    next_code = 256
    prev = dictionary[codes[0]]
    out = bytearray(prev)
    for code in codes[1:]:
        entry = dictionary.get(code)
        if entry is None and code == next_code:
            entry = prev + prev[:1]
        if entry is None:
            raise ValueError("Invalid LZW payload")
        out.extend(entry)
        if next_code < 65536:
            dictionary[next_code] = prev + entry[:1]
            next_code += 1
        prev = entry
    return bytes(out[:size])


def compress_arithmetic(data: bytes, **info) -> EngineResult:
    if not data:
        return build_result("arithmetic", data, b"\x00", b"", "Arithmetic Coding: empty input stored unchanged.", **info)
    counts = _counts(data)
    cumulative = _cumulative_counts(counts)
    total = len(data)
    low = 0
    high = (1 << 48) - 1
    half = 1 << 47
    quarter = 1 << 46
    three_quarter = quarter * 3
    pending = 0
    writer = BitWriter()

    def emit(bit: int) -> None:
        nonlocal pending
        writer.write_bit(bit)
        while pending:
            writer.write_bit(1 - bit)
            pending -= 1

    for byte in data:
        span = high - low + 1
        sym_low, sym_high = cumulative[byte], cumulative[byte + 1]
        high = low + (span * sym_high // total) - 1
        low = low + (span * sym_low // total)
        while True:
            if high < half:
                emit(0)
            elif low >= half:
                emit(1)
                low -= half
                high -= half
            elif low >= quarter and high < three_quarter:
                pending += 1
                low -= quarter
                high -= quarter
            else:
                break
            low <<= 1
            high = (high << 1) | 1

    pending += 1
    emit(0 if low < quarter else 1)
    payload = writer.to_bytes()
    meta = _freq_metadata(counts, struct.pack(">I", writer.bit_length))
    restored = _decompress_arithmetic_parts(len(data), meta, payload)
    bits_shown = ""
    written = 0
    for b in payload:
        bits_shown += f"{b:08b}"
        written += 8
        if written >= 56:
            break
    bits_shown = bits_shown[:56]
    if writer.bit_length > 56:
        bits_shown += "…"
    symbol_count = sum(1 for c in counts if c)
    arith_preview = (
        f"Arithmetic Coding — Range-coded bitstream:\n"
        f"  {bits_shown}\n\n"
        f"Symbols: {symbol_count}   Input: {len(data)} bytes   "
        f"Output: {writer.bit_length} bits → {len(payload)} bytes\n"
        f"Bits per symbol: {writer.bit_length / len(data):.2f}  (Shannon entropy lower bound)"
    )
    sym_table = []
    for b, c in sorted(enumerate(counts), key=lambda x: -x[1]):
        if c == 0:
            continue
        prob = round(c / len(data), 4)
        sym_table.append({
            "symbol": _symbol_label(b),
            "freq": c,
            "prob": prob,
            "rangeLow": round(cumulative[b] / len(data), 4),
            "rangeHigh": round(cumulative[b + 1] / len(data), 4),
        })
    # Educational simplified interval refinement (float approximation for display only)
    interval_steps = []
    low_f, high_f = 0.0, 1.0
    total_f = float(len(data))
    for byte in data[:10]:
        sym_low_f = cumulative[byte] / total_f
        sym_high_f = cumulative[byte + 1] / total_f
        span_f = high_f - low_f
        new_low_f = low_f + span_f * sym_low_f
        new_high_f = low_f + span_f * sym_high_f
        interval_steps.append({
            "symbol": _symbol_label(byte),
            "low": round(new_low_f, 6),
            "high": round(new_high_f, 6),
            "width": round(new_high_f - new_low_f, 8),
        })
        low_f, high_f = new_low_f, new_high_f
    final_interval = interval_steps[-1] if interval_steps else {"low": 0, "high": 1, "width": 1}
    ap: dict = {
        "type": "arithmetic",
        "symbolTable": sym_table,
        "intervalSteps": interval_steps,
        "finalInterval": final_interval,
        "bitstreamPreview": bits_shown,
        "packedPayloadPreview": _hex_preview(payload),
        "totalBits": writer.bit_length,
        "bitsPerSymbol": round(writer.bit_length / len(data), 2),
        "payloadBytes": len(payload),
    }
    return build_result(
        "arithmetic",
        data,
        meta,
        payload,
        arith_preview,
        restored=restored,
        notes=["Decompression verified." if restored == data else "Verification failed."],
        algorithm_preview=ap,
        **info,
    )


def decompress_arithmetic(container: bytes) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != "arithmetic":
        raise ValueError(f"Wrong algorithm metadata: expected arithmetic, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    return _decompress_arithmetic_parts(parsed["original_size"], parsed["codec_metadata"], parsed["payload"])


def _decompress_arithmetic_parts(size: int, meta: bytes, payload: bytes) -> bytes:
    counts, offset = _parse_freq_metadata(meta)
    bit_length = struct.unpack(">I", meta[offset:offset + 4])[0]
    cumulative = _cumulative_counts(counts)
    total = size
    low = 0
    high = (1 << 48) - 1
    half = 1 << 47
    quarter = 1 << 46
    three_quarter = quarter * 3
    reader = BitReader(payload, bit_length)
    value = 0
    for _ in range(48):
        value = (value << 1) | reader.read_bit()

    out = bytearray()
    symbols = [i for i, count in enumerate(counts) if count]
    for _ in range(size):
        span = high - low + 1
        scaled = (((value - low) + 1) * total - 1) // span
        symbol = symbols[-1]
        for byte in symbols:
            if cumulative[byte] <= scaled < cumulative[byte + 1]:
                symbol = byte
                break
        out.append(symbol)
        sym_low, sym_high = cumulative[symbol], cumulative[symbol + 1]
        high = low + (span * sym_high // total) - 1
        low = low + (span * sym_low // total)
        while True:
            if high < half:
                pass
            elif low >= half:
                value -= half
                low -= half
                high -= half
            elif low >= quarter and high < three_quarter:
                value -= quarter
                low -= quarter
                high -= quarter
            else:
                break
            low <<= 1
            high = (high << 1) | 1
            value = (value << 1) | reader.read_bit()
    return bytes(out)


def _cumulative_counts(counts: list[int]) -> list[int]:
    cumulative = [0] * 257
    running = 0
    for i, count in enumerate(counts):
        cumulative[i] = running
        running += count
    cumulative[256] = running
    return cumulative


def _render_pattern_escaped(escaped: bytes, limit: int = 160) -> str:
    out: list[str] = []
    i = 0
    chars = 0
    while i < len(escaped) and chars < limit:
        b = escaped[i]
        if b == 0xFF and i + 1 < len(escaped):
            next_b = escaped[i + 1]
            if next_b == 0x00:
                out.append("◆")
            elif next_b == 0xFF:
                out.append("\\xff")
            else:
                out.append(f"\\x{b:02x}")
                i += 1
                chars += 1
                continue
            i += 2
        elif 32 <= b < 127:
            out.append(chr(b))
            i += 1
        else:
            out.append(f"\\x{b:02x}")
            i += 1
        chars += 1
    result = "".join(out)
    if i < len(escaped):
        result += "…"
    return result


def compress_pattern(data: bytes, **info) -> EngineResult:
    # Conservative binary dictionary substitution.  Keeps original payload unless
    # the complete CAE file gets smaller.
    if not data:
        return build_result("pattern-sub", data, b"\x00", b"", "Pattern Substitution: empty input stored unchanged.", **info)
    pattern = _best_repeated_pattern(data)
    if not pattern:
        return build_result("pattern-sub", data, b"\x00", data, "Pattern Substitution:\nNo beneficial compression found. Stored original bytes.", algorithm_preview={"type": "pattern-sub", "beneficial": False, "patterns": [], "replacementDictionary": [], "encodedPreview": "", "transformedOutput": "", "payloadBytes": len(data)}, **info)
    token = b"\xff\x00"
    escaped = data.replace(b"\xff", b"\xff\xff").replace(pattern, token)
    meta = b"\x01\x01\x00" + struct.pack(">H", len(pattern)) + pattern
    tentative = make_container("pattern-sub", len(data), meta, escaped, was_compressed=False, **info)
    if len(tentative) >= len(data):
        return build_result("pattern-sub", data, b"\x00", data, "Pattern Substitution:\nNo beneficial compression found. Stored original bytes.", algorithm_preview={"type": "pattern-sub", "beneficial": False, "patterns": [], "replacementDictionary": [], "encodedPreview": "", "transformedOutput": "", "payloadBytes": len(data)}, **info)
    restored = decompress_pattern_parts(len(data), meta, escaped)
    pat_str = pattern.decode("utf-8", errors="replace")
    encoded_sample = _render_pattern_escaped(escaped)
    pat_preview = (
        f"Pattern Substitution — Dictionary:\n"
        f"  ◆  →  {pat_str!r}  ({len(pattern)} bytes)\n\n"
        f"Encoded sample:\n"
        f"  {encoded_sample}\n\n"
        f"Payload: {len(escaped)} bytes"
    )
    ap: dict = {
        "type": "pattern-sub",
        "beneficial": True,
        "patterns": [{"token": "◆", "pattern": pat_str, "bytes": len(pattern)}],
        "replacementDictionary": [{"token": "â—†", "pattern": pat_str, "bytes": len(pattern)}],
        "encodedPreview": encoded_sample,
        "transformedOutput": encoded_sample,
        "payloadBytes": len(escaped),
    }
    return build_result("pattern-sub", data, meta, escaped, pat_preview, restored=restored, algorithm_preview=ap, **info)


def decompress_pattern(container: bytes) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != "pattern-sub":
        raise ValueError(f"Wrong algorithm metadata: expected pattern-sub, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    return decompress_pattern_parts(parsed["original_size"], parsed["codec_metadata"], parsed["payload"])


def decompress_pattern_parts(size: int, meta: bytes, payload: bytes) -> bytes:
    length = struct.unpack(">H", meta[3:5])[0]
    pattern = meta[5:5 + length]
    out = bytearray()
    i = 0
    while i < len(payload):
        if payload[i] != 0xFF:
            out.append(payload[i])
            i += 1
        else:
            code = payload[i + 1]
            i += 2
            out.extend(b"\xff" if code == 0xFF else pattern)
    if len(out) != size:
        raise ValueError("Invalid pattern payload")
    return bytes(out)


def compress_simple(data: bytes, **info) -> EngineResult:
    return compress_rle(data, original_file_name=info.get("original_file_name", ""), original_mime_type=info.get("original_mime_type", ""))


def decompress_simple(container: bytes) -> bytes:
    parsed = parse_container(container)
    if parsed["algorithm"] != "simple-rep":
        # Backward compatibility not needed, but keep explicit error.
        raise ValueError(f"Wrong algorithm metadata: expected simple-rep, got {parsed['algorithm']}")
    if parsed["codec_metadata"][0] == 0:
        return parsed["payload"]
    return decompress_rle_parts(parsed["original_size"], parsed["payload"])


def compress_simple_rep(data: bytes, **info) -> EngineResult:
    out, pairs = _rle_encode(data)
    file_name = info.get("original_file_name", "")
    mime_type = info.get("original_mime_type", "")
    tentative = make_container("simple-rep", len(data), b"\x01", out, was_compressed=False, original_file_name=file_name, original_mime_type=mime_type)
    was_compressed = len(tentative) < len(data)
    container = make_container("simple-rep", len(data), b"\x01", out, was_compressed=was_compressed, original_file_name=file_name, original_mime_type=mime_type)
    parsed = parse_container(container)
    ap: dict = {
        "type": "simple-rep",
        "runs": [{"symbol": _symbol_label(byte), "count": count} for count, byte in pairs],
        "commands": [
            {"run": i + 1, "command": f"group {_symbol_label(byte)} x {count}"}
            for i, (count, byte) in enumerate(pairs[:40])
        ],
        "totalRuns": len(pairs),
        "payloadBytes": len(out),
    }
    return EngineResult(
        algorithm="simple-rep", original_size=len(data), compressed_size=len(container),
        payload_size=len(out), metadata_size=parsed["metadata_size"],
        container_overhead=FIXED_HEADER_SIZE, compressed_payload=out,
        container_file=container, was_compressed=was_compressed,
        can_decompress=True, restored_preview=data[:500].decode("utf-8", errors="replace"),
        notes=[], status="beneficial" if len(container) < len(data) else "expanded",
        preview=_preview_rle(pairs, len(out), "Simple Repetition"),
        algorithm_preview=ap,
    )


def _write_var(value: int, out: bytearray) -> None:
    while value >= 0x80:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    out.append(value)


def _read_var(data: bytes, offset: int) -> tuple[int, int]:
    shift = 0
    value = 0
    while offset < len(data):
        byte = data[offset]
        offset += 1
        value |= (byte & 0x7F) << shift
        if not (byte & 0x80):
            return value, offset
        shift += 7
    raise ValueError("Unexpected end of varint")


def _best_repeated_pattern(data: bytes) -> bytes | None:
    max_len = min(30, len(data) // 2)
    best = None
    best_score = 0
    for length in range(3, max_len + 1):
        seen: Counter[bytes] = Counter(data[i:i + length] for i in range(0, len(data) - length + 1))
        for pattern, count in seen.items():
            if count < 2:
                continue
            score = (length - 2) * count
            if score > best_score:
                best_score = score
                best = pattern
    return best


COMPRESSORS: dict[str, Callable[..., EngineResult]] = {
    "huffman": lambda data, **kw: compress_prefix(data, "huffman", shannon=False, **kw),
    "shannon-fano": lambda data, **kw: compress_prefix(data, "shannon-fano", shannon=True, **kw),
    "arithmetic": compress_arithmetic,
    "lzw": compress_lzw,
    "rle": compress_rle,
    "pattern-sub": compress_pattern,
    "simple-rep": compress_simple_rep,
}

DECOMPRESSORS: dict[str, Callable[[bytes], bytes]] = {
    "huffman": lambda c: decompress_prefix(c, "huffman", shannon=False),
    "shannon-fano": lambda c: decompress_prefix(c, "shannon-fano", shannon=True),
    "arithmetic": decompress_arithmetic,
    "lzw": decompress_lzw,
    "rle": decompress_rle,
    "pattern-sub": decompress_pattern,
    "simple-rep": decompress_simple,
}


def compress_bytes(algorithm: str, data: bytes, *, original_file_name: str = "", original_mime_type: str = "") -> EngineResult:
    if algorithm not in COMPRESSORS:
        raise ValueError(f"Unknown algorithm: {algorithm}")
    return COMPRESSORS[algorithm](data, original_file_name=original_file_name, original_mime_type=original_mime_type)


def decompress_cae(container: bytes) -> tuple[bytes, dict]:
    parsed = parse_container(container)
    restored = DECOMPRESSORS[parsed["algorithm"]](container)
    return restored, parsed
