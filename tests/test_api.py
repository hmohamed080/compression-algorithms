import base64

from fastapi.testclient import TestClient

from api import app


client = TestClient(app)


def test_compress_and_decompress_cae_file_flow():
    source = b"abcabcabcabcabcabcabcabcabcabcxyz"
    compressed = client.post(
        "/compress",
        data={"algorithm": "lzw"},
        files={"file": ("sample.txt", source, "text/plain")},
    )

    assert compressed.status_code == 200
    payload = compressed.json()
    assert payload["algorithm"] == "lzw"
    assert payload["originalSize"] == len(source)
    assert payload["compressedSize"] == len(base64.b64decode(payload["containerBase64"]))

    restored = client.post(
        "/decompress",
        files={"file": ("sample.cae", base64.b64decode(payload["containerBase64"]), "application/octet-stream")},
    )

    assert restored.status_code == 200
    assert base64.b64decode(restored.json()["restoredBase64"]) == source
    assert restored.json()["originalFileName"] == "sample.txt"


def test_invalid_cae_upload_returns_400():
    restored = client.post(
        "/decompress",
        files={"file": ("bad.cae", b"not-a-cae", "application/octet-stream")},
    )

    assert restored.status_code == 400


def test_compress_returns_algorithm_visualization_payloads():
    source = b"to be or not to be that is the question"
    expected_types = {
        "huffman": "prefix",
        "shannon-fano": "prefix",
        "arithmetic": "arithmetic",
        "lzw": "lzw",
        "rle": "rle",
        "pattern-sub": "pattern-sub",
        "simple-rep": "simple-rep",
    }

    for algorithm, preview_type in expected_types.items():
        response = client.post(
            "/compress",
            data={"algorithm": algorithm},
            files={"file": ("sample.txt", source, "text/plain")},
        )

        assert response.status_code == 200
        preview = response.json()["algorithmPreview"]
        assert preview["type"] == preview_type
        assert preview["payloadBytes"] >= 0
