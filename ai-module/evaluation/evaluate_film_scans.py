"""Measure false AI flags on real, public 35mm film scans (real-only evaluation)."""

import argparse
import concurrent.futures
import csv
import hashlib
import json
import sys
import time
from pathlib import Path

import httpx
import numpy as np
import onnxruntime as ort
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from evaluate_public_benchmark import MODEL_ID, MODEL_REVISION, preprocess

FIGSHARE_ARTICLE_ID = 21803304
DATASET_DOI = "10.6084/m9.figshare.21803304.v2"
DATASET_NAME = "Authentically damaged & manually restored film scans"


def get_original_manifest() -> list[dict]:
    response = httpx.get(
        f"https://api.figshare.com/v2/articles/{FIGSHARE_ARTICLE_ID}", timeout=30
    )
    response.raise_for_status()
    article = response.json()
    if article.get("license", {}).get("name") != "CC BY 4.0":
        raise RuntimeError("Unexpected dataset license; review before using this data")
    return [file for file in article["files"] if not file["name"].endswith("_restored.jpg")]


def download_scan(file: dict, destination: Path) -> Path:
    path = destination / file["name"]
    if path.is_file() and hashlib.md5(path.read_bytes()).hexdigest() == file["computed_md5"]:
        return path
    response = httpx.get(file["download_url"], timeout=120, follow_redirects=True)
    response.raise_for_status()
    if len(response.content) != file["size"]:
        raise ValueError(f"Unexpected file size for {file['name']}")
    if hashlib.md5(response.content).hexdigest() != file["computed_md5"]:
        raise ValueError(f"Checksum mismatch for {file['name']}")
    path.write_bytes(response.content)
    return path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("/evaluation/film-scans"))
    parser.add_argument("--image-dir", type=Path)
    parser.add_argument("--model-path", type=Path, default=Path("/models/model_int8.onnx"))
    parser.add_argument("--threshold", type=float, default=0.5)
    args = parser.parse_args()

    args.output.mkdir(parents=True, exist_ok=True)
    image_dir = args.image_dir or args.output / "images"
    image_dir.mkdir(parents=True, exist_ok=True)
    manifest = get_original_manifest()
    if len(manifest) != 44:
        raise RuntimeError(f"Expected 44 authentic film scans, got {len(manifest)}")

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(download_scan, file, image_dir) for file in manifest]
        paths = [future.result() for future in futures]

    session = ort.InferenceSession(str(args.model_path), providers=["CPUExecutionProvider"])
    rows = []
    started = time.perf_counter()
    for index, (file, path) in enumerate(zip(manifest, paths), start=1):
        with Image.open(path) as source:
            image = source.convert("RGB")
            pixel_values = preprocess(image)
        logit = float(session.run(None, {"pixel_values": pixel_values})[0][0, 0])
        score = float(1 / (1 + np.exp(-np.clip(logit, -80, 80))))
        rows.append({
            "filename": file["name"],
            "label": "real_analog_film_scan",
            "ai_confidence_score": score,
            "flagged_ai_at_threshold": score >= args.threshold,
            "source_doi": DATASET_DOI,
        })
        if index % 10 == 0:
            print(f"Scored {index}/{len(manifest)} scans", flush=True)

    scores = np.array([row["ai_confidence_score"] for row in rows], dtype=np.float64)
    flagged = int(np.sum(scores >= args.threshold))
    summary = {
        "dataset": DATASET_NAME,
        "dataset_doi": DATASET_DOI,
        "license": "CC BY 4.0",
        "sample_type": "44 original authentic 35mm film scans; all labels are real",
        "model": MODEL_ID,
        "model_revision": MODEL_REVISION,
        "onnx_variant": args.model_path.name,
        "threshold": args.threshold,
        "sample_count": len(rows),
        "flagged_as_ai": flagged,
        "false_positive_rate_on_this_sample": flagged / len(rows),
        "score_mean": float(np.mean(scores)),
        "score_median": float(np.median(scores)),
        "score_p95": float(np.percentile(scores, 95)),
        "score_max": float(np.max(scores)),
        "inference_seconds": round(time.perf_counter() - started, 3),
        "caveat": (
            "Real-only external scan set; this estimates false flags only. It cannot measure recall, "
            "precision, or behavior on AI-generated film-style images and is not a production benchmark."
        ),
    }

    with (args.output / "scores.csv").open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    (args.output / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
