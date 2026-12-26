"""Optional: turns the preview's pictures into small WebP files. Needs Pillow."""
import base64, io, json, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

path = sys.argv[1] if len(sys.argv) > 1 else "dist-preview/pictures.json"
pics = json.load(open(path))

def small(item):
    key, data = item
    im = Image.open(io.BytesIO(base64.b64decode(data))).convert("RGBA")
    im.thumbnail((1100, 640) if key.startswith("ARENA:") else (300, 218) if key.split(":")[1].isdigit() else (220, 220))
    out = io.BytesIO()
    im.save(out, "WEBP", quality=70 if key.startswith("ARENA:") else 78)
    return key, base64.b64encode(out.getvalue()).decode()

with ThreadPoolExecutor(4) as ex:
    pics = dict(ex.map(small, pics.items()))
json.dump(pics, open(path, "w"))
