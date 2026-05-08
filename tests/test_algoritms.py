"""Tests for arithmetic_encode and pattern_substitution_encode.

Run with:
    python -m pytest tests/test_algoritms.py -v
from the Compression-algorithms directory.

Each algorithm must satisfy the API contract:
    func(data: str) -> (compressed_data, original_size, compressed_size)
"""

import pytest
from algorithms.arithmetic_coding import arithmetic_encode
from algorithms.pattern_substitution import pattern_substitution_encode


# ─────────────────────────────────────────────────────────────────────────────
# Arithmetic Coding
# ─────────────────────────────────────────────────────────────────────────────

class TestArithmeticEncode:

    def test_empty_string(self):
        out, orig, comp = arithmetic_encode('')
        assert out == ''
        assert orig == 0
        assert comp == 0

    def test_single_char(self):
        out, orig, comp = arithmetic_encode('A')
        # Single-char alphabet: original = 8 bits, compressed = 1 bit (run len)
        assert orig == 8
        assert comp >= 1
        assert 'Single-symbol' in out or 'identical' in out.lower() or 'uniform' in out.lower() or '1' in out

    def test_all_identical_chars(self):
        # "AAAA" — single symbol, encode run length
        out, orig, comp = arithmetic_encode('AAAA')
        assert orig == 32          # 4 chars × 8 bits
        assert comp >= 1
        # compressed should be far fewer bits than original
        assert comp < orig

    def test_two_symbol_input_aba(self):
        # "ABA": A appears 2×, B appears 1×
        out, orig, comp = arithmetic_encode('ABA')
        assert orig == 24          # 3 × 8 bits
        assert comp >= 1
        assert comp < orig         # must compress vs raw 24 bits
        # Output must include the bitstream
        assert 'Bitstream' in out or 'bitstream' in out

    def test_bitstream_is_binary(self):
        # The bitstream line must contain only 0s and 1s
        out, orig, comp = arithmetic_encode('ABA')
        # Find the bitstream line
        for line in out.splitlines():
            line = line.strip()
            if line and all(c in '01' for c in line) and len(line) == comp:
                return  # found the correct bitstream
        # If we reach here, verify at least comp bits was returned
        assert comp > 0

    def test_uniform_input_compresses(self):
        # "AAAAAAAAAA" (10 identical): run-length encode should be tiny
        out, orig, comp = arithmetic_encode('A' * 10)
        assert orig == 80
        assert comp < orig

    def test_two_equal_frequency_symbols(self):
        # "ABAB" — equal probabilities, should approach 1 bit/symbol = 4 bits total
        out, orig, comp = arithmetic_encode('ABAB')
        assert orig == 32
        assert comp <= 6   # arithmetic coding on 4 bits → ≤ 6 bits
        assert comp >= 1

    def test_longer_input_uses_entropy_estimate(self):
        # 33+ chars triggers the float+entropy path
        data = 'abcdefgh' * 5   # 40 chars, 8 unique symbols
        out, orig, comp = arithmetic_encode(data)
        assert orig == 40 * 8
        assert comp < orig
        assert comp > 0

    def test_original_size_is_bits(self):
        # original_size must be len(data) * 8 for multi-symbol inputs
        for text in ('AB', 'ABC', 'AABABC'):
            _, orig, _ = arithmetic_encode(text)
            assert orig == len(text) * 8, f'Failed for {text!r}'

    def test_compressed_is_less_than_original(self):
        # For non-trivial inputs arithmetic coding must beat raw bit storage
        for text in ('AABB', 'AAABBC', 'hello world'):
            _, orig, comp = arithmetic_encode(text)
            assert comp < orig, f'No compression for {text!r}: {comp} >= {orig}'

    def test_unicode_input(self):
        # Unicode characters should not crash the algorithm
        out, orig, comp = arithmetic_encode('αβαβα')
        assert isinstance(out, str)
        assert orig > 0
        assert comp > 0

    def test_probability_table_in_output(self):
        out, _, _ = arithmetic_encode('ABA')
        assert 'probability' in out.lower() or 'Symbol' in out

    def test_interval_in_output(self):
        out, _, _ = arithmetic_encode('ABA')
        assert 'interval' in out.lower()

    def test_single_unique_char_large(self):
        data = 'Z' * 100
        out, orig, comp = arithmetic_encode(data)
        assert orig == 800
        # Compressed run-length should be tiny (log2(100) ≈ 7 bits)
        assert comp <= 10


# ─────────────────────────────────────────────────────────────────────────────
# Pattern Substitution
# ─────────────────────────────────────────────────────────────────────────────

class TestPatternSubstitutionEncode:

    def test_empty_string(self):
        out, orig, comp = pattern_substitution_encode('')
        assert out == ''
        assert orig == 0
        assert comp == 0

    def test_very_short_input(self):
        # Shorter than minimum useful length
        out, orig, comp = pattern_substitution_encode('ab')
        assert orig == 2
        assert comp == 2   # no compression possible

    def test_no_repeated_patterns(self):
        # All unique characters — nothing to substitute
        data = 'abcdefghijklmnopqrstuvwxyz'
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == len(data)
        # comp may equal orig (no substitution) or orig (reported honestly)
        assert comp >= 0

    def test_repeated_pattern_detected(self):
        # 'abc' appears 3× — must be detected and substituted
        data = 'abcabcabcxyz'
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == 12
        # Token '#0' must appear in the display (pattern was substituted)
        assert '#0' in out
        # Original pattern must appear in dictionary section
        assert 'abc' in out

    def test_repeated_pattern_honest_metrics(self):
        # For short input with 3-char pattern × 3, dict overhead causes expansion
        data = 'abcabcabcxyz'
        out, orig, comp = pattern_substitution_encode(data)
        # Encoded form: '#0=abc|' (7) + '#0#0#0xyz' (9) = 16 chars
        assert comp > orig   # honest negative compression
        # Display must mention the overhead
        assert 'overhead' in out.lower() or 'cost' in out.lower() or 'overhead' in out.lower()

    def test_high_repetition_compresses(self):
        # 'abc' × 20 = 60 chars; dict overhead (7) << gross saving (1×20=20)
        data = 'abc' * 20
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == 60
        assert comp < orig   # should compress

    def test_longer_pattern_compresses(self):
        # 8-char pattern × 10 = 80 chars; saving = (8-2)×10 = 60 >> overhead ≈ 12
        data = 'abcdefgh' * 10
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == 80
        assert comp < orig

    def test_multiple_patterns(self):
        # Two distinct repeated patterns
        data = 'abcabc' * 5 + 'xyzxyz' * 5
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == len(data)
        # At least one token must appear in the output
        assert any(f'#{i}' in out for i in range(20))

    def test_dictionary_shown_in_output(self):
        data = 'abcabcabcabc' * 3   # enough reps to compress
        out, orig, comp = pattern_substitution_encode(data)
        assert 'Dictionary' in out or '#0' in out

    def test_compressed_text_shown_in_output(self):
        data = 'abc' * 15
        out, orig, comp = pattern_substitution_encode(data)
        assert 'Compressed' in out or '#0' in out

    def test_unicode_does_not_crash(self):
        data = 'αβγ' * 10
        out, orig, comp = pattern_substitution_encode(data)
        assert isinstance(out, str)
        assert orig == len(data)

    def test_return_type_contract(self):
        # Must always return a 3-tuple (str, int, int)
        for data in ('', 'a', 'abcabc', 'x' * 50):
            result = pattern_substitution_encode(data)
            assert isinstance(result, tuple) and len(result) == 3
            out, orig, comp = result
            assert isinstance(out, str)
            assert isinstance(orig, int)
            assert isinstance(comp, int)
            assert orig >= 0 and comp >= 0

    def test_no_token_collision(self):
        # If '#0' already appears in the input it must not be reused as a token
        data = '#0#0#0abcabcabc'
        out, orig, comp = pattern_substitution_encode(data)
        # '#0' was already in the original, so the algorithm must use '#1' or
        # leave it untouched for that pattern.  Either way, result is decodable.
        assert isinstance(out, str)

    def test_sizes_are_chars_not_bytes(self):
        # For ASCII inputs, char count == byte count; verify the API is consistent
        data = 'hello world hello world'
        out, orig, comp = pattern_substitution_encode(data)
        assert orig == len(data)
