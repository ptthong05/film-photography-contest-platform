"""Experimental, zero-shot tag suggestions for film photographs."""

import os

import torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor

MODEL_ID = "openai/clip-vit-base-patch32"
MODEL_REVISION = os.getenv("AI_TAG_MODEL_REVISION", "3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268")

# Prompts stay in English because the CLIP model card documents English-only evaluation.
# Returned values match the Vietnamese labels used by the frontend.
TAG_PROMPTS: tuple[tuple[str, str], ...] = (
    ("Chân dung", "a film photograph of a portrait of a person"),
    ("Đường phố", "a film photograph of candid street photography in a city"),
    ("Thiên nhiên", "a film photograph of a natural landscape, mountains, forest, or sea"),
    ("Kiến trúc", "a film photograph focused on architecture and buildings"),
    ("Đời sống", "a documentary film photograph of everyday life and people"),
    ("Tĩnh vật", "a film photograph of a still life with arranged objects"),
    ("Động vật", "a film photograph of a wild or domestic animal"),
    ("Cảnh đêm", "a film photograph of a city or landscape at night"),
)


class ZeroShotTagger:
    def __init__(self) -> None:
        torch.set_num_threads(max(1, int(os.getenv("AI_TAG_INTRA_OP_THREADS", "2"))))
        self.processor = CLIPProcessor.from_pretrained(
            MODEL_ID, revision=MODEL_REVISION
        )
        self.model = CLIPModel.from_pretrained(MODEL_ID, revision=MODEL_REVISION)
        self.model.eval()
        self.model_revision = MODEL_REVISION

        self.labels = [label for label, _ in TAG_PROMPTS]
        self.prompts = [prompt for _, prompt in TAG_PROMPTS]

    def suggest(self, image: Image.Image) -> list[str]:
        inputs = self.processor(
            text=self.prompts,
            images=image.convert("RGB"),
            return_tensors="pt",
            padding=True,
        )
        with torch.inference_mode():
            logits = self.model(**inputs).logits_per_image[0]
            relative_scores = logits.softmax(dim=-1)

        minimum_score = float(os.getenv("AI_TAG_MIN_RELATIVE_SCORE", "0.12"))
        maximum_tags = max(1, min(3, int(os.getenv("AI_TAG_MAX_SUGGESTIONS", "3"))))
        ranked = relative_scores.topk(min(maximum_tags, len(self.labels)))
        return [
            self.labels[index]
            for score, index in zip(ranked.values.tolist(), ranked.indices.tolist())
            if score >= minimum_score
        ]
