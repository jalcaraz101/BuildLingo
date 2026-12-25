import io
import uuid

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from PIL import Image, ImageOps

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 40_000_000


def clean_image(upload):
    """Validate an upload and re-encode it, which drops metadata and any non-image payload."""
    if upload.size > MAX_BYTES:
        raise ValidationError("Choose an image up to 5 MB.")
    try:
        with Image.open(upload, formats=["PNG", "JPEG", "WEBP", "GIF"]) as image:
            if image.width * image.height > MAX_PIXELS:
                raise ValidationError("This image is too large.")
            image = ImageOps.exif_transpose(image)
            image = image.convert(
                "RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB"
            )
            image.thumbnail((1200, 1200))
            output = io.BytesIO()
            image.save(output, "WEBP", quality=85)
    except ValidationError:
        raise
    except Exception as error:
        raise ValidationError("Choose a PNG, JPEG, WebP, or GIF image.") from error
    return ContentFile(output.getvalue(), name=f"{uuid.uuid4().hex}.webp")
