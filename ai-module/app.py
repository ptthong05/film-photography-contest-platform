import hmac
import io
import ipaddress
import os
import socket
import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlparse

import httpx
import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, HttpUrl
from starlette.concurrency import run_in_threadpool
from tagging import MODEL_ID as TAG_MODEL_ID, ZeroShotTagger

MODEL_ID = "buildborderless/CommunityForensics-DeepfakeDet-ViT"
MODEL_REVISION = os.getenv("AI_MODEL_REVISION", "1cb42f5")
MODEL_PATH = Path(os.getenv("AI_MODEL_PATH", "/models/model_int8.onnx"))
MODEL_URL = (
    f"https://huggingface.co/{MODEL_ID}/resolve/{MODEL_REVISION}/"
    "onnx/model_int8.onnx?download=true"
)
MAX_IMAGE_BYTES = 15 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000
ALLOWED_HOSTS = {
    host.strip().lower()
    for host in os.getenv("AI_ALLOWED_IMAGE_HOSTS", "res.cloudinary.com").split(",")
    if host.strip()
}
TOKEN = os.getenv("AI_MODULE_SERVICE_TOKEN", "")
session: ort.InferenceSession | None = None
tagger: ZeroShotTagger | None = None
inference_slots = asyncio.Semaphore(2)
logger = logging.getLogger(__name__)


class Metadata(BaseModel):
    filmStock: str | None = None
    camera: str | None = None


class AnalysisRequest(BaseModel):
    submissionId: str
    imageUrl: HttpUrl
    metadata: Metadata | None = None


def download_model() -> None:
    if MODEL_PATH.is_file() and MODEL_PATH.stat().st_size > 1_000_000:
        return
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = MODEL_PATH.with_suffix(".download")
    with httpx.stream("GET", MODEL_URL, timeout=120, follow_redirects=True) as response:
        response.raise_for_status()
        with temporary_path.open("wb") as output:
            for chunk in response.iter_bytes():
                output.write(chunk)
    if temporary_path.stat().st_size < 1_000_000:
        temporary_path.unlink(missing_ok=True)
        raise RuntimeError("Model download was incomplete")
    temporary_path.replace(MODEL_PATH)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global session, tagger
    download_model()
    options = ort.SessionOptions()
    options.intra_op_num_threads = max(1, int(os.getenv("AI_INTRA_OP_THREADS", "2")))
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(
        str(MODEL_PATH), sess_options=options, providers=["CPUExecutionProvider"]
    )
    if os.getenv("AI_TAG_SUGGESTIONS_ENABLED", "true").lower() in {"1", "true", "yes"}:
        try:
            tagger = await run_in_threadpool(ZeroShotTagger)
        except Exception:
            # A tag model download/load problem must not disable the AI image check.
            logger.exception("Tag suggestion model could not be loaded")
    yield
    session = None
    tagger = None


app = FastAPI(title="Film Contest AI Module", version="0.1.0", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok" if session is not None else "loading",
        "model": MODEL_ID,
        "tagSuggestionModel": TAG_MODEL_ID if tagger is not None else "unavailable",
    }


def validate_image_url(url: HttpUrl) -> str:
    parsed = urlparse(str(url))
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or host not in ALLOWED_HOSTS:
        raise HTTPException(status_code=400, detail="Image host is not allowed")
    try:
        addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError as error:
        raise HTTPException(status_code=502, detail="Could not resolve image host") from error
    for address in addresses:
        ip = ipaddress.ip_address(address[4][0])
        if not ip.is_global:
            raise HTTPException(status_code=400, detail="Image host resolved to a private address")
    return str(url)


def decode_image_bytes(data: bytes) -> Image.Image:
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image is too large")
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.width * image.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions are too large")
            return image.convert("RGB")
    except (UnidentifiedImageError, OSError) as error:
        raise HTTPException(status_code=422, detail="Image could not be decoded") from error


async def load_image(url: str) -> Image.Image:
    async with httpx.AsyncClient(timeout=15, follow_redirects=False) as client:
        async with client.stream("GET", url) as response:
            response.raise_for_status()
            content_length = response.headers.get("content-length")
            if content_length and int(content_length) > MAX_IMAGE_BYTES:
                raise HTTPException(status_code=413, detail="Image is too large")
            data = bytearray()
            async for chunk in response.aiter_bytes():
                data.extend(chunk)
                if len(data) > MAX_IMAGE_BYTES:
                    raise HTTPException(status_code=413, detail="Image is too large")
    return decode_image_bytes(bytes(data))


def preprocess(image: Image.Image) -> np.ndarray:
    width, height = image.size
    scale = 440 / min(width, height)
    resized = image.resize((int(width * scale), int(height * scale)), Image.Resampling.BICUBIC)
    left = (resized.width - 384) // 2
    top = (resized.height - 384) // 2
    cropped = resized.crop((left, top, left + 384, top + 384))
    values = np.asarray(cropped, dtype=np.float32) / 255.0
    mean = np.array([0.4815, 0.4578, 0.4082], dtype=np.float32)
    std = np.array([0.2686, 0.2613, 0.2758], dtype=np.float32)
    return np.expand_dims(((values - mean) / std).transpose(2, 0, 1), axis=0)


def predict(image: Image.Image) -> float:
    if session is None:
        raise RuntimeError("Model is not ready")
    logit = float(session.run(None, {"pixel_values": preprocess(image)})[0][0, 0])
    return float(1 / (1 + np.exp(-np.clip(logit, -80, 80))))


def suggest_tags(image: Image.Image) -> list[str]:
    if tagger is None:
        return []
    return tagger.suggest(image)


def verify_service_access(authorization: str | None) -> None:
    if not TOKEN or not authorization or not hmac.compare_digest(authorization, f"Bearer {TOKEN}"):
        raise HTTPException(status_code=401, detail="Invalid service token")
    if session is None:
        raise HTTPException(status_code=503, detail="Model is not ready")


async def run_inference_response(submission_id: str, image: Image.Image) -> dict:
    tags: list[str] = []
    try:
        async with inference_slots:
            confidence = await run_in_threadpool(predict, image)
            try:
                tags = await run_in_threadpool(suggest_tags, image)
            except Exception:
                # Keep the independent AI-generated-image signal if tag inference fails.
                logger.exception("Tag suggestion failed for submission %s", submission_id)
    except (KeyError, IndexError, ValueError, RuntimeError, ort.OrtError) as error:
        raise HTTPException(status_code=500, detail="Model inference failed") from error
    # No binary verdict: score is an investigation signal, not proof of AI generation.
    return {
        "submissionId": submission_id,
        "aiFlags": {
            "isDuplicate": None,
            "duplicateOf": None,
            "isAiGenerated": None,
            "aiConfidenceScore": confidence,
        },
        "autoTags": tags,
        "modelName": MODEL_ID,
        "modelVersion": MODEL_REVISION,
        "tagModelName": TAG_MODEL_ID if tagger is not None else None,
        "tagModelVersion": tagger.model_revision if tagger is not None else None,
    }


@app.post("/analyze")
async def analyze(request: AnalysisRequest, authorization: str | None = Header(default=None)):
    verify_service_access(authorization)
    image_url = validate_image_url(request.imageUrl)
    image = await load_image(image_url)
    return await run_inference_response(request.submissionId, image)


@app.post("/analyze-file")
async def analyze_file(
    file: UploadFile = File(...),
    submissionId: str = Form(default="precheck"),
    authorization: str | None = Header(default=None),
):
    verify_service_access(authorization)
    raw = await file.read()
    image = decode_image_bytes(raw)
    return await run_inference_response(submissionId, image)
