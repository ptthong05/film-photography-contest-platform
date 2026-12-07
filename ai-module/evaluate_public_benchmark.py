"""Small, reproducible pilot on the public split; not a production accuracy claim."""

import argparse
import csv
import concurrent.futures
import json
import random
import time
import urllib.parse
from pathlib import Path

import httpx
import numpy as np
import onnxruntime as ort
from PIL import Image

DATASET = "wasitaigeneratedcom/frontier-image-video-bench-2026-10"
MODEL_ID = "buildborderless/CommunityForensics-DeepfakeDet-ViT"
MODEL_REVISION = "1cb42f5"
HF_API = "https://datasets-server.huggingface.co/rows"
IMAGE_BASE = f"https://huggingface.co/datasets/{DATASET}/resolve/main/"


def preprocess(image: Image.Image) -> np.ndarray:
    width, height = image.size
    scale = 440 / min(width, height)
    resized = image.resize((int(width * scale), int(height * scale)), Image.Resampling.BICUBIC)
    left, top = (resized.width - 384) // 2, (resized.height - 384) // 2
    cropped = resized.crop((left, top, left + 384, top + 384))
    values = np.asarray(cropped, dtype=np.float32) / 255.0
    mean = np.array([0.4815, 0.4578, 0.4082], dtype=np.float32)
    std = np.array([0.2686, 0.2613, 0.2758], dtype=np.float32)
    return np.expand_dims(((values - mean) / std).transpose(2, 0, 1), axis=0)


def load_manifest(client: httpx.Client) -> list[dict]:
    selected = []
    for offset in range(0, 4000, 100):
        response = client.get(HF_API, params={
            "dataset": DATASET,
            "config": "default",
            "split": "train",
            "offset": offset,
            "length": 100,
        })
        response.raise_for_status()
        payload = response.json()
        selected.extend(
            item["row"] for item in payload["rows"]
            if item["row"]["media"] == "image" and item["row"]["variant"] == "original"
        )
        if offset + 100 >= payload["num_rows_total"]:
            break
    return selected


def fetch_image(row: dict, image_dir: Path, client: httpx.Client) -> Path:
    path = image_dir / Path(row["file"]).name
    if path.is_file() and path.stat().st_size > 0:
        return path
    encoded_path = urllib.parse.quote(row["file"], safe="/")
    response = client.get(IMAGE_BASE + encoded_path, follow_redirects=True)
    response.raise_for_status()
    if len(response.content) > 20 * 1024 * 1024:
        raise ValueError(f"Oversized benchmark image: {row['id']}")
    path.write_bytes(response.content)
    return path


def rank_auc(labels: list[int], scores: list[float]) -> float:
    positives = sum(labels)
    negatives = len(labels) - positives
    if not positives or not negatives:
        return float("nan")
    ordered = sorted(zip(scores, labels), key=lambda pair: pair[0])
    positive_rank_sum = 0.0
    start = 0
    while start < len(ordered):
        end = start + 1
        while end < len(ordered) and ordered[end][0] == ordered[start][0]:
            end += 1
        average_rank = ((start + 1) + end) / 2
        positive_rank_sum += average_rank * sum(label for _, label in ordered[start:end])
        start = end
    return (positive_rank_sum - positives * (positives + 1) / 2) / (positives * negatives)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-class", type=int, default=50)
    parser.add_argument("--seed", type=int, default=202610)
    parser.add_argument("--output", type=Path, default=Path("/evaluation"))
    parser.add_argument("--image-dir", type=Path)
    parser.add_argument("--model-path", type=Path, default=Path("/models/model_int8.onnx"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    image_dir = args.image_dir or args.output / "images"
    image_dir.mkdir(exist_ok=True)

    with httpx.Client(timeout=30) as client:
        manifest = load_manifest(client)
        groups = {
            label: [row for row in manifest if row["label"] == label]
            for label in ("real", "ai")
        }
        if any(len(rows) < args.per_class for rows in groups.values()):
            raise RuntimeError(f"Not enough public originals per label: { {k: len(v) for k, v in groups.items()} }")
        rng = random.Random(args.seed)
        sample = []
        for label in ("real", "ai"):
            sample.extend(rng.sample(groups[label], args.per_class))
        sample.sort(key=lambda row: row["id"])

        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            futures = [pool.submit(fetch_image, row, image_dir, client) for row in sample]
            image_paths = [future.result() for future in futures]

        session = ort.InferenceSession(str(args.model_path), providers=["CPUExecutionProvider"])
        rows_out = []
        started = time.perf_counter()
        for index, (row, path) in enumerate(zip(sample, image_paths), start=1):
            with Image.open(path) as image:
                inputs = preprocess(image.convert("RGB"))
            logit = float(session.run(None, {"pixel_values": inputs})[0][0, 0])
            score = float(1 / (1 + np.exp(-np.clip(logit, -80, 80))))
            rows_out.append({
                "id": row["id"], "label": row["label"], "score": score,
                "generator": row.get("generator") or "", "license": row["license"],
                "author": row.get("author") or "", "source_url": row.get("source_url") or "",
            })
            if index % 10 == 0:
                print(f"Scored {index}/{len(sample)} images", flush=True)

    labels = [1 if row["label"] == "ai" else 0 for row in rows_out]
    scores = [row["score"] for row in rows_out]
    predictions = [score >= 0.5 for score in scores]
    tp = sum(pred and label for pred, label in zip(predictions, labels))
    tn = sum((not pred) and (not label) for pred, label in zip(predictions, labels))
    fp = sum(pred and (not label) for pred, label in zip(predictions, labels))
    fn = sum((not pred) and label for pred, label in zip(predictions, labels))
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    summary = {
        "dataset": DATASET,
        "split": "public; image originals only",
        "seed": args.seed,
        "per_class": args.per_class,
        "threshold": 0.5,
        "model": MODEL_ID,
        "model_revision": MODEL_REVISION,
        "onnx_variant": args.model_path.name,
        "elapsed_seconds": round(time.perf_counter() - started, 3),
        "confusion_matrix": {"true_ai": tp, "false_ai": fp, "true_real": tn, "missed_ai": fn},
        "accuracy": (tp + tn) / len(labels),
        "precision_ai": precision,
        "recall_ai": recall,
        "specificity_real": tn / (tn + fp) if tn + fp else 0.0,
        "f1_ai": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "roc_auc": rank_auc(labels, scores),
        "caveat": "Small public benchmark pilot; not validated on film-contest submissions and not a production accuracy claim.",
    }
    csv_path = args.output / "scores.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=rows_out[0].keys())
        writer.writeheader()
        writer.writerows(rows_out)
    (args.output / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
