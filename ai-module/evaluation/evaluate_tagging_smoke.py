"""Small manual sanity check for the fixed CLIP tag taxonomy; not a benchmark."""

import argparse
import csv
import io
import os
import sys
import urllib.request
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["AI_TAG_MAX_SUGGESTIONS"] = "3"

from tagging import ZeroShotTagger  # noqa: E402


# Manually assigned scene labels for existing public stock-photo URLs referenced by
# this repository's frontend mocks. The set is deliberately small and mixed-domain.
CASES = (
    ("mountain_range", "Thiên nhiên", "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80"),
    ("coast", "Thiên nhiên", "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80"),
    ("forest", "Thiên nhiên", "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=600&q=80"),
    ("city_skyline", "Kiến trúc", "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=600&q=80"),
    ("city_street", "Đường phố", "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=600&q=80"),
    ("skyscrapers", "Kiến trúc", "https://images.unsplash.com/photo-1477959858617-67f30bc75b82?auto=format&fit=crop&w=600&q=80"),
    ("man_portrait", "Chân dung", "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80"),
    ("woman_portrait", "Chân dung", "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=600&q=80"),
    ("portrait", "Chân dung", "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80"),
    ("camera_still_life", "Tĩnh vật", "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80"),
    ("night_sky", "Cảnh đêm", "https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=600&q=80"),
    ("mountain_lake", "Thiên nhiên", "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=600&q=80"),
)


def load_image(url: str) -> Image.Image:
    request = urllib.request.Request(url, headers={"User-Agent": "FilmContestTagSmoke/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        data = response.read(15 * 1024 * 1024 + 1)
    if len(data) > 15 * 1024 * 1024:
        raise ValueError("image exceeds 15 MiB")
    with Image.open(io.BytesIO(data)) as image:
        return image.convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path("/tmp/tagging-smoke.csv"))
    args = parser.parse_args()
    tagger = ZeroShotTagger()
    rows = []
    for case_id, expected, url in CASES:
        try:
            image = load_image(url)
            predictions = tagger.suggest(image)
            rows.append({
                "case": case_id,
                "reference_label": expected,
                "top1_suggestion": predictions[0] if predictions else "",
                "top3_suggestions": " | ".join(predictions),
                "top1_match": bool(predictions and predictions[0] == expected),
                "top3_match": expected in predictions,
                "status": "ok",
            })
        except Exception as error:
            rows.append({
                "case": case_id,
                "reference_label": expected,
                "top1_suggestion": "",
                "top3_suggestions": "",
                "top1_match": False,
                "top3_match": False,
                "status": f"unavailable: {type(error).__name__}",
            })

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)

    available = [row for row in rows if row["status"] == "ok"]
    top1 = sum(row["top1_match"] for row in available)
    top3 = sum(row["top3_match"] for row in available)
    print(f"available={len(available)}/{len(rows)} top1={top1}/{len(available)} top3={top3}/{len(available)}")
    for row in rows:
        print(f"{row['case']}: expected={row['reference_label']}; status={row['status']}; suggestions={row['top3_suggestions']}")
    print(f"csv={args.output}")


if __name__ == "__main__":
    main()
