import os
import re
from io import BytesIO
from PIL import Image, ImageOps

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
DANGEROUS_EXT_RE = re.compile(r"(?i)\.(php\d?|phtml|phar|exe|sh|bat|cmd|js|mjs|html?|svg|jsp|asp|aspx|py|rb|pl)(\.|$)")
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB


def validate_safe_image_upload(filename: str, image_bytes: bytes) -> None:
    """Blocks double extensions (e.g. selfie.jpg.php), oversized files, and fake non-image payloads."""
    if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image size must be under 8 MB.")
    name = os.path.basename(filename or "upload.jpg").strip()
    if DANGEROUS_EXT_RE.search(name):
        raise ValueError("Blocked unsafe executable or double-extension file name.")
    _, ext = os.path.splitext(name.lower())
    if ext and ext not in ALLOWED_IMAGE_EXTS:
        raise ValueError("Only JPG, PNG, and WEBP images are allowed.")
    # Verify genuine image bytes before processing
    probe = Image.open(BytesIO(image_bytes))
    probe.verify()


def normalize_product_image(image_bytes: bytes, target_size: tuple[int, int] = (800, 800), filename: str = "upload.jpg") -> bytes:
    """
    Validates & re-encodes every uploaded photo to a clean 800x800 JPEG (strips any embedded EXIF/script payloads).
    """
    validate_safe_image_upload(filename, image_bytes)
    img = Image.open(BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img).convert("RGBA")
    img.thumbnail((target_size[0] - 40, target_size[1] - 40), Image.Resampling.LANCZOS)

    canvas = Image.new("RGB", target_size, (255, 255, 255))
    offset_x = (target_size[0] - img.width) // 2
    offset_y = (target_size[1] - img.height) // 2
    canvas.paste(img, (offset_x, offset_y), img)

    out = BytesIO()
    canvas.save(out, format="JPEG", quality=88, optimize=True)
    return out.getvalue()
