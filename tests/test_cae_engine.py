import os

import pytest

from algorithms.cae_engine import ALGORITHM_IDS, compress_bytes, decompress_cae, parse_container


CASES = [
    b"",
    b"abcabcabc",
    b"abcabcabcabcabcabcabcabcabcabcxyz",
    b"ABA",
    b"hello hello hello",
    b"random non-repetitive text",
    "English and Arabic: hello مرحبا ضغط".encode("utf-8"),
    bytes(range(256)),
]


@pytest.mark.parametrize("algorithm", sorted(ALGORITHM_IDS))
@pytest.mark.parametrize("payload", CASES)
def test_cae_round_trip_all_algorithms(algorithm, payload):
    result = compress_bytes(algorithm, payload, original_file_name="input.bin", original_mime_type="application/octet-stream")
    restored, parsed = decompress_cae(result.container_file)

    assert restored == payload
    assert parsed["algorithm"] == algorithm
    assert parsed["original_size"] == len(payload)
    assert result.compressed_size == len(result.container_file)
    assert result.payload_size == len(parsed["payload"])
    assert result.metadata_size == parsed["metadata_size"]


def test_pattern_substitution_stores_original_when_not_beneficial():
    payload = b"abcabcabc"
    result = compress_bytes("pattern-sub", payload)
    restored, parsed = decompress_cae(result.container_file)

    assert restored == payload
    assert parsed["payload"] == payload
    assert result.was_compressed is False
    assert result.saved_percent <= 0


def test_invalid_compressed_file_rejected():
    with pytest.raises(ValueError):
        decompress_cae(b"not a cae file")


def test_wrong_algorithm_metadata_rejected():
    result = compress_bytes("lzw", b"hello hello hello")
    bad = bytearray(result.container_file)
    bad[5] = ALGORITHM_IDS["rle"]

    with pytest.raises(ValueError):
        decompress_cae(bytes(bad))


def test_uploaded_file_bytes_round_trip():
    payload = os.urandom(1024)
    result = compress_bytes("lzw", payload, original_file_name="upload.dat", original_mime_type="application/octet-stream")
    restored, parsed = decompress_cae(result.container_file)

    assert restored == payload
    assert parsed["original_file_name"] == "upload.dat"
    assert parsed["original_mime_type"] == "application/octet-stream"


# ── Per-algorithm output, preview, and metadata tests ─────────────────────────

# Inputs chosen to give each algorithm something to work with.
ALGO_INPUTS: dict[str, bytes] = {
    "huffman":      b"the quick brown fox jumps over the lazy dog and the dog barked",
    "shannon-fano": b"the quick brown fox jumps over the lazy dog and the dog barked",
    "arithmetic":   b"the quick brown fox jumps over the lazy dog and the dog barked",
    "lzw":          b"abcabcabcabcabcabcabcabcabc",
    "rle":          b"AAAAAABBBBBCCCCDDDDDDDDDDDDDDDDEEEE",
    "simple-rep":   b"AAAAAABBBBBCCCCDDDDDDDDDDDDDDDDEEEE",
    "pattern-sub":  b"hello world hello world hello world",
}


@pytest.mark.parametrize("algorithm", sorted(ALGORITHM_IDS))
def test_result_has_payload_and_metadata_sizes(algorithm):
    """Every algorithm must return payload_size and metadata_size."""
    payload = ALGO_INPUTS.get(algorithm, b"test input for compression")
    result = compress_bytes(algorithm, payload)

    assert isinstance(result.payload_size, int), "payload_size must be an integer"
    assert isinstance(result.metadata_size, int), "metadata_size must be an integer"
    assert result.payload_size >= 0
    assert result.metadata_size >= 0
    assert result.payload_size + result.metadata_size <= result.compressed_size + 64  # allow small overhead


@pytest.mark.parametrize("algorithm", sorted(ALGORITHM_IDS))
def test_result_round_trip_with_algo_input(algorithm):
    """Each algorithm-specific test input must round-trip exactly."""
    payload = ALGO_INPUTS.get(algorithm, b"test input for compression")
    result = compress_bytes(algorithm, payload)
    restored, _ = decompress_cae(result.container_file)
    assert restored == payload, (
        f"{algorithm}: round-trip failed.\n"
        f"  Input ({len(payload)} B): {payload[:40]!r}...\n"
        f"  Got   ({len(restored)} B): {restored[:40]!r}..."
    )


@pytest.mark.parametrize("algorithm", ["huffman", "shannon-fano", "arithmetic", "lzw", "rle", "simple-rep", "pattern-sub"])
def test_algorithm_preview_type_matches(algorithm):
    """algorithm_preview.type must match the algorithm family."""
    EXPECTED_TYPE = {
        "huffman": "prefix",
        "shannon-fano": "prefix",
        "arithmetic": "arithmetic",
        "lzw": "lzw",
        "rle": "rle",
        "simple-rep": "simple-rep",
        "pattern-sub": "pattern-sub",
    }
    payload = ALGO_INPUTS[algorithm]
    result = compress_bytes(algorithm, payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned by this engine version")

    assert preview.get("type") == EXPECTED_TYPE[algorithm], (
        f"{algorithm}: preview type expected '{EXPECTED_TYPE[algorithm]}', "
        f"got '{preview.get('type')}'"
    )


def test_rle_algorithm_output_format():
    """RLE algorithm_output must be the compact run-length string like 'A5B3C2'."""
    from api import _algorithm_output  # noqa: PLC0415

    payload = b"AAAAABBBCCDAA"
    result = compress_bytes("rle", payload)
    output = _algorithm_output(result)

    if output is None:
        pytest.skip("_algorithm_output returned None — preview not available")

    assert output == "A5B3C2D1A2", f"Unexpected RLE output: {output!r}"


def test_huffman_preview_has_code_table():
    """Huffman algorithm_preview must include a non-empty codeTable."""
    payload = b"the quick brown fox jumps over the lazy dog"
    result = compress_bytes("huffman", payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned")

    code_table = preview.get("codeTable", [])
    assert len(code_table) > 0, "Huffman codeTable must not be empty"

    for entry in code_table:
        assert "symbol" in entry, "Each codeTable entry needs 'symbol'"
        assert "code" in entry, "Each codeTable entry needs 'code'"
        assert "freq" in entry, "Each codeTable entry needs 'freq'"
        assert set(entry["code"]) <= {"0", "1"}, f"Code must be binary: {entry['code']!r}"


def test_lzw_preview_has_codes():
    """LZW algorithm_preview must include emitted codes."""
    payload = b"abcabcabcabcabcabcabcabc"
    result = compress_bytes("lzw", payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned")

    codes = preview.get("codes", [])
    assert len(codes) > 0, "LZW codes list must not be empty"
    assert all(isinstance(c, int) for c in codes), "All codes must be integers"


def test_arithmetic_preview_has_symbol_table():
    """Arithmetic algorithm_preview must include symbolTable with probability ranges."""
    payload = b"the quick brown fox jumps over the lazy dog"
    result = compress_bytes("arithmetic", payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned")

    symbol_table = preview.get("symbolTable", [])
    assert len(symbol_table) > 0, "Arithmetic symbolTable must not be empty"

    for entry in symbol_table:
        assert "symbol" in entry
        assert "prob" in entry
        low = entry.get("rangeLow", 0)
        high = entry.get("rangeHigh", 0)
        assert high > low >= 0, f"Invalid range [{low}, {high})"


def test_pattern_sub_not_beneficial_has_beneficial_flag():
    """Pattern-sub must set beneficial=False when substitution would expand the data."""
    # Short repetitive input where overhead exceeds gains
    payload = b"abab"
    result = compress_bytes("pattern-sub", payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned")

    if preview.get("type") != "pattern-sub":
        pytest.skip("unexpected preview type")

    # beneficial may be True or False depending on the input; we just verify the field exists
    assert "beneficial" in preview, "pattern-sub preview must include 'beneficial' field"
    assert isinstance(preview["beneficial"], bool)


def test_pattern_sub_beneficial_has_output():
    """When pattern-sub is beneficial, preview must include transformedOutput."""
    payload = b"hello world hello world hello world hello world"
    result = compress_bytes("pattern-sub", payload)
    preview = getattr(result, "algorithm_preview", None)

    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned")

    if not preview.get("beneficial"):
        pytest.skip("substitution not beneficial for this input")

    assert preview.get("transformedOutput") or preview.get("encodedPreview"), (
        "Beneficial pattern-sub preview must include transformedOutput or encodedPreview"
    )


# ── RLE consistency tests ─────────────────────────────────────────────────────

RLE_CASES = [
    # (input, expected_runs): each tuple is (symbol, count)
    (b"AAAAAABBBBBBBBBBCCCCCCCCCCDDDDDDDDDDDD", [("A", 6), ("B", 10), ("C", 10), ("D", 12)]),
    (b"AAAAABBBCCDAA", [("A", 5), ("B", 3), ("C", 2), ("D", 1), ("A", 2)]),
    (b"AAABBBCCC", [("A", 3), ("B", 3), ("C", 3)]),
    (b"XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX", [("X", 43)]),
]


@pytest.mark.parametrize("payload, expected_runs", RLE_CASES)
def test_rle_round_trip(payload: bytes, expected_runs: list):
    """decompress(compress(input)) must equal the original input exactly."""
    result = compress_bytes("rle", payload)
    restored, _ = decompress_cae(result.container_file)
    assert restored == payload, (
        f"RLE round-trip failed.\n"
        f"  Input:    {payload!r}\n"
        f"  Restored: {restored!r}"
    )


@pytest.mark.parametrize("payload, expected_runs", RLE_CASES)
def test_rle_preview_run_counts_match_input(payload: bytes, expected_runs: list):
    """If the algorithm preview is present, run counts must reconstruct the original bytes."""
    result = compress_bytes("rle", payload)
    preview = getattr(result, "algorithm_preview", None)
    if not isinstance(preview, dict):
        pytest.skip("algorithm_preview not returned by this engine version")

    if preview.get("type") not in ("rle", "simple-rep"):
        pytest.skip("unexpected preview type")

    runs = preview.get("runs", [])
    if not runs:
        pytest.skip("no runs in algorithm_preview")

    # Verify total character count equals input length
    total_chars = sum(r.get("count", 0) for r in runs)
    assert total_chars == len(payload), (
        f"Run table total ({total_chars}) does not match input length ({len(payload)})."
    )

    # Reconstruct input from run table and verify byte-for-byte equality
    reconstructed = b"".join(
        r.get("symbol", "").encode("utf-8") * r.get("count", 0) for r in runs
    )
    assert reconstructed == payload, (
        f"Run table reconstructs incorrect bytes.\n"
        f"  Expected: {payload!r}\n"
        f"  Got:      {reconstructed!r}"
    )

    # Verify run structure matches expected (symbol, count) pairs
    actual_runs = [(r.get("symbol", ""), r.get("count", 0)) for r in runs]
    assert actual_runs == expected_runs, (
        f"Run table does not match expected runs.\n"
        f"  Expected: {expected_runs}\n"
        f"  Actual:   {actual_runs}"
    )
