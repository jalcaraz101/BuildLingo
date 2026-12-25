import json
import shutil
import tempfile
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

INDEX = "https://raw.githubusercontent.com/argosopentech/argospm-index/main/index.json"


class Command(BaseCommand):
    help = "Download free Argos translation models, to and from English. Each language uses 200 to 600 MB."

    def add_arguments(self, parser):
        parser.add_argument("languages", nargs="+", help="Language codes, for example: es pt fr")

    def handle(self, *args, languages, **options):
        with urllib.request.urlopen(INDEX, timeout=30) as response:
            packages = {(p["from_code"], p["to_code"]): p["links"][0] for p in json.load(response)}
        root = Path(settings.TRANSLATION_MODELS_DIR)
        for pair in [pair for code in languages for pair in (("en", code), (code, "en"))]:
            target = root / "_".join(pair)
            if target.exists():
                self.stdout.write(f"{target.name}: already installed")
                continue
            if pair not in packages:
                raise CommandError(f"No free model exists for {pair[0]} to {pair[1]}.")
            self.install(packages[pair], target)
            self.stdout.write(self.style.SUCCESS(f"{target.name}: installed"))

    def install(self, url, target):
        if not url.startswith("https://"):
            raise CommandError(f"Refusing to download over an insecure address: {url}")
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as folder:
            archive, unpacked = Path(folder) / "package.zip", Path(folder) / "model"
            with urllib.request.urlopen(url, timeout=60) as response, archive.open("wb") as file:  # noqa: S310
                shutil.copyfileobj(response, file)
            with zipfile.ZipFile(archive) as package:
                for name in package.namelist():
                    # Drop the package's own top folder, and the sentence splitter we don't use.
                    parts = PurePosixPath(name).parts[1:]
                    if name.endswith("/") or not parts or parts[0] == "stanza" or ".." in parts:
                        continue
                    path = unpacked.joinpath(*parts)
                    path.parent.mkdir(parents=True, exist_ok=True)
                    with package.open(name) as source, path.open("wb") as file:
                        shutil.copyfileobj(source, file)
            if not (unpacked / "model" / "model.bin").exists():
                raise CommandError(f"{url} did not contain a usable model.")
            unpacked.rename(target)
