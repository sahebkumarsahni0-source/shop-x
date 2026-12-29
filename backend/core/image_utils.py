from io import BytesIO
from PIL import Image, ImageOps


def normalize_product_image(image_bytes: bytes, target_size: tuple[int, int] = (800, 800)) -> bytes:
    """
    Standardizes every seller-uploaded product photo to an exact 800x800 (1:1) square
    on a clean white canvas without cropping or stretching the product.
    """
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
