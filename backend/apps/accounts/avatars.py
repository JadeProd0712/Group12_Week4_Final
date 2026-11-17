"""
Profile pictures.

Why so careful? An uploaded "photo" is a file from the internet. We never trust the
file name or extension. Pillow must open it as a real image, then we draw a brand-new
square picture from it. That new picture has no hidden data (EXIF: GPS location,
camera model), and anything that isn't a real image fails.
"""

import secrets
from io import BytesIO

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 2 * 1024 * 1024  # 2 MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}  # what Pillow reports after reading the file
OUTPUT_SIZE = 512  # final picture is 512 x 512


class AvatarError(ValueError):
    """A friendly message to show the user."""


def avatar_upload_path(instance, filename):
    """Random file name, so nobody can guess another student's photo URL."""
    return f"avatars/{secrets.token_hex(16)}.webp"


def process_avatar(uploaded_file):
    """Checks the upload and returns a clean 512x512 WebP as a ContentFile."""
    if uploaded_file.size > MAX_BYTES:
        raise AvatarError("The photo is too large. Choose one under 2 MB.")

    try:
        # verify() checks the file structure without decoding the whole picture
        probe = Image.open(uploaded_file)
        image_format = probe.format
        probe.verify()
    except (UnidentifiedImageError, OSError, SyntaxError) as error:
        raise AvatarError("This file isn't a valid image. Use a JPG, PNG or WebP photo.") from error

    if image_format not in ALLOWED_FORMATS:
        raise AvatarError("Use a JPG, PNG or WebP photo.")

    # verify() leaves the file unusable, so open it again to actually read the pixels
    uploaded_file.seek(0)
    try:
        image = Image.open(uploaded_file)
        image = ImageOps.exif_transpose(image)  # phone photos: apply rotation, then EXIF is dropped
        image = image.convert("RGB")
    except (OSError, ValueError) as error:
        raise AvatarError("This file isn't a valid image. Use a JPG, PNG or WebP photo.") from error

    # Center-crop to a square and resize. (The app already lets the user crop; this is a safety net.)
    image = ImageOps.fit(image, (OUTPUT_SIZE, OUTPUT_SIZE), method=Image.Resampling.LANCZOS)

    buffer = BytesIO()
    image.save(buffer, format="WEBP", quality=85, method=4)  # a fresh file = no EXIF
    return ContentFile(buffer.getvalue(), name="avatar.webp")
