import hashlib
from pathlib import Path
from urllib.request import urlopen
from shutil import copyfileobj

folder = Path(".model")
folder.mkdir(exist_ok=True)
revision = "1e76775f628fbf1350fbe4dbb3d971ba64af25a1"
files = {
    "config.json": "784825b6b6cdde47a1602278db0e66d6764169af4a8e662404701bc636a2686a",
    "tokenizer.json": "b074ad869d4f45d1265ca5c9814f78604f3d7e187acc063b15dd232b27585fcf",
    "model.safetensors": "1a5ed29c492ef4d485df3b7c2c8109771696589855b2162ad1ba618b6067cbea",
}


def digest(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


for name, checksum in files.items():
    path = folder / name
    if path.exists() and digest(path) == checksum:
        continue
    print("Downloading", name, flush=True)
    url = f"https://huggingface.co/state-spaces/mamba-130m-hf/resolve/{revision}/{name}"
    temp = path.with_suffix(".part")
    with urlopen(url, timeout=120) as response, temp.open("wb") as file:
        copyfileobj(response, file)
    if digest(temp) != checksum:
        raise ValueError(f"SHA256 mismatch: {name}")
    temp.replace(path)
