"""YOLOv8 vehicle detection bridge used by the NestJS traffic endpoint.

Reads a JSON request from argv[1] and prints the same JSON shape the FastAPI
endpoint returns: {vehicles, by_class, image_base64}.
"""

import base64
import json
import sys

import cv2
import numpy as np
import requests

UA = {"User-Agent": "Mozilla/5.0"}
DEFAULT_CLASSES = {"car", "truck", "bus", "motorcycle", "bicycle"}


def fetch_image(url: str, timeout: int = 10) -> np.ndarray:
    try:
        response = requests.get(url, headers=UA, timeout=timeout)
        response.raise_for_status()
        image = cv2.imdecode(
            np.frombuffer(response.content, np.uint8), cv2.IMREAD_COLOR
        )
        if image is not None:
            return image
    except Exception:
        pass

    capture = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
    ok, frame = capture.read()
    capture.release()
    if ok:
        return frame
    raise RuntimeError("Unable to fetch image from the provided URL.")


def to_data_url(image: np.ndarray, quality: int = 90) -> str:
    ok, buffer = cv2.imencode(
        ".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), quality]
    )
    if not ok:
        raise RuntimeError("Failed to encode image to JPEG.")
    return "data:image/jpeg;base64," + base64.b64encode(buffer).decode("ascii")


def main() -> None:
    payload = json.loads(sys.argv[1])
    url = payload["url"]
    model_path = payload.get("model") or "yolov8n.pt"
    confidence = float(payload.get("conf") or 0.2)
    allow = set(payload.get("vehicle_classes") or DEFAULT_CLASSES)

    from ultralytics import YOLO

    image = fetch_image(url)
    model = YOLO(model_path)
    results = model(image, conf=confidence, verbose=False)[0]

    by_class = {name: 0 for name in allow}
    total = 0

    for class_id in results.boxes.cls:
        name = model.names[int(class_id)]
        if name in allow:
            total += 1
            by_class[name] += 1

    annotated = results.plot()
    print(
        json.dumps(
            {
                "vehicles": total,
                "by_class": by_class,
                "image_base64": to_data_url(annotated),
            }
        )
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 - report any failure to Node
        print(str(error), file=sys.stderr)
        sys.exit(1)
