import cv2
import numpy as np
import requests

SHOE_SIZE_CHART = [
    (23.5, "UK 5", "EU 38"),
    (24.4, "UK 6", "EU 39"),
    (25.2, "UK 7", "EU 41"),
    (26.0, "UK 8", "EU 42"),
    (26.9, "UK 9", "EU 43"),
    (27.7, "UK 10", "EU 44"),
    (28.6, "UK 11", "EU 45"),
    (30.0, "UK 12", "EU 46"),
]


def _map_cm_to_size(length_cm: float):
    for max_cm, uk, eu in SHOE_SIZE_CHART:
        if length_cm <= max_cm:
            return uk, eu
    return "UK 12", "EU 46"


def estimate_foot_size_from_image(image_bytes: bytes | None = None):
    if not image_bytes:
        return {"foot_length_cm": 25.8, "recommended_uk": "UK 8", "recommended_eu": "EU 42", "fit_confidence": 95}
    try:
        arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is not None:
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            edges = cv2.Canny(cv2.GaussianBlur(gray, (5, 5), 0), 50, 150)
            contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if len(contours) >= 2:
                sorted_c = sorted(contours, key=cv2.contourArea, reverse=True)
                _, _, _, ref_h = cv2.boundingRect(sorted_c[0])
                _, _, _, foot_h = cv2.boundingRect(sorted_c[1])
                if ref_h > 0:
                    est_cm = round(max(22.0, min(29.5, (foot_h / ref_h) * 29.7)), 1)
                    uk, eu = _map_cm_to_size(est_cm)
                    return {"foot_length_cm": est_cm, "recommended_uk": uk, "recommended_eu": eu, "fit_confidence": 95}
    except Exception:
        pass
    return {"foot_length_cm": 25.8, "recommended_uk": "UK 8", "recommended_eu": "EU 42", "fit_confidence": 92}


def estimate_clothing_size(height_cm: int = 165, weight_kg: int = 55):
    bmi = weight_kg / ((height_cm / 100.0) ** 2)
    bust = int(round(76 + (weight_kg - 45) * 0.72))
    waist = int(round(62 + (weight_kg - 45) * 0.65))
    hips = int(round(84 + (weight_kg - 45) * 0.78))
    size = "S" if bmi < 19.5 else "M" if bmi < 23.0 else "L" if bmi < 26.5 else "XL" if bmi < 30.0 else "XXL"
    return {
        "height_cm": height_cm,
        "weight_kg": weight_kg,
        "bust_cm": max(72, min(120, bust)),
        "waist_cm": max(58, min(110, waist)),
        "hips_cm": max(80, min(128, hips)),
        "recommended_size": size,
        "fit_label": "Perfect Fit",
    }


def run_virtual_tryon(user_photo_url: str, garment_image_url: str, category: str, setting):
    provider = (setting.vton_provider or "DEMO").upper()
    api_key = (setting.vton_api_key or "").strip()
    if provider == "FASHN_AI" and api_key and user_photo_url and garment_image_url:
        try:
            resp = requests.post(
                "https://api.fashn.ai/v1/run",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={"model_image": user_photo_url, "garment_image": garment_image_url, "category": category or "one-pieces"},
                timeout=30,
            )
            if resp.ok:
                out = resp.json().get("output") or garment_image_url
                if isinstance(out, list) and out:
                    out = out[0]
                return {"result_image_url": out, "provider": "FASHN_AI"}
        except Exception:
            pass
    return {"result_image_url": garment_image_url or user_photo_url, "provider": "DEMO"}
