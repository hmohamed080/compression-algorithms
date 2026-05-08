from __future__ import annotations

import base64
import time
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from algorithms.cae_engine import compress_bytes, decompress_cae, parse_container


app = FastAPI(title="Compression Algorithms Engine", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3003", "http://localhost:3003", "http://127.0.0.1:3000", "http://localhost:3000", "https://compression-algorithms-three.vercel.app/"],
    allow_origin_regex=r"https?://(127\.0\.0\.1|localhost):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/compress")
async def compress_endpoint(
    algorithm: Annotated[str, Form()],
    file: Annotated[UploadFile, File()],
):
    data = await file.read()
    started = time.perf_counter()
    try:
        result = compress_bytes(
            algorithm,
            data,
            original_file_name=file.filename or "",
            original_mime_type=file.content_type or "application/octet-stream",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    runtime_ms = round((time.perf_counter() - started) * 1000, 2)
    return JSONResponse(_result_payload(result, runtime_ms))


@app.post("/decompress")
async def decompress_endpoint(file: Annotated[UploadFile, File()]):
    data = await file.read()
    try:
        restored, parsed = decompress_cae(data)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "algorithm": parsed["algorithm"],
        "originalFileName": parsed["original_file_name"] or _restored_name(file.filename),
        "originalMimeType": parsed["original_mime_type"] or "application/octet-stream",
        "originalSize": parsed["original_size"],
        "restoredSize": len(restored),
        "restoredBase64": base64.b64encode(restored).decode("ascii"),
        "restoredPreview": restored[:500].decode("utf-8", errors="replace"),
    }


def _algorithm_output(result) -> str | None:
    """Derive a human-readable algorithm output string from the preview data."""
    preview = getattr(result, "algorithm_preview", None)
    if not isinstance(preview, dict):
        return None
    kind = preview.get("type")
    if kind in ("rle", "simple-rep"):
        runs = preview.get("runs", [])
        if runs:
            return "".join(f"{r.get('symbol', '')}{r.get('count', 0)}" for r in runs[:80])
    elif kind == "prefix":
        # For Huffman/Shannon-Fano: bitstream is the primary human-readable output
        return preview.get("bitstreamPreview")
    elif kind == "arithmetic":
        # For Arithmetic: lead with the encoded interval, then append bitstream
        final = preview.get("finalInterval")
        bitstream = preview.get("bitstreamPreview", "")
        if final and isinstance(final, dict):
            low = final.get("low", 0)
            high = final.get("high", 0)
            interval_str = f"[{low:.6f}, {high:.6f})"
            return f"{interval_str}\n{bitstream}" if bitstream else interval_str
        return bitstream or None
    elif kind == "lzw":
        codes = preview.get("codes", [])
        labels = preview.get("codeLabels") or []
        parts = []
        for i, code in enumerate(codes[:40]):
            label = labels[i] if i < len(labels) else (chr(code) if code < 256 else f"[{code}]")
            parts.append(f"{code}({label})" if len(label) <= 4 else str(code))
        return ", ".join(parts) or None
    elif kind == "pattern-sub":
        return preview.get("transformedOutput") or preview.get("encodedPreview")
    return None


def _result_payload(result, runtime_ms: float) -> dict:
    return {
        "algorithm": result.algorithm,
        "originalSize": result.original_size,
        "compressedSize": result.compressed_size,
        "payloadSize": result.payload_size,
        "metadataSize": result.metadata_size,
        "containerOverhead": result.container_overhead,
        "binaryEfficiency": result.binary_efficiency,
        "wasCompressed": result.was_compressed,
        "canDecompress": result.can_decompress,
        "status": result.status,
        "ratio": result.ratio,
        "savedPercent": result.saved_percent,
        "runtimeMs": runtime_ms,
        "notes": result.notes,
        "preview": result.preview,
        "restoredPreview": result.restored_preview,
        "algorithmPreview": result.algorithm_preview,
        "algorithmOutput": _algorithm_output(result),
        "containerBase64": base64.b64encode(result.container_file).decode("ascii"),
        "payloadBase64": base64.b64encode(result.compressed_payload).decode("ascii"),
    }


def _restored_name(filename: str | None) -> str:
    if not filename:
        return "restored.bin"
    path = Path(filename)
    return path.stem if path.suffix.lower() == ".cae" else f"{filename}.restored"
