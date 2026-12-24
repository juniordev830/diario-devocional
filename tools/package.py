"""Produce reproducible source and browser bundles and verify a clean extracted build."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_STORED
from hashlib import sha256
import argparse
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FILES = (
    ".github/workflows/ci.yml", ".gitignore", "LICENSE", "README.md",
    "docs/ENGENHARIA_REVERSA.md", "docs/FONTES.md", "docs/specs/limpar-filtros.md",
    "docs/specs/restaurar-backup-utf8.md", "index.html", "package-lock.json",
    "package.json", "src/App.tsx", "src/assets/DM-Sans-LICENSE.txt",
    "src/assets/dm-sans.woff2", "src/backup-file.ts", "src/dates.ts",
    "src/download.ts", "src/journal.ts", "src/main.tsx", "src/storage-snapshot.ts",
    "src/storage.ts", "src/style.css", "tests/backup-file.test.ts",
    "tests/dates.test.ts", "tests/journal.test.ts", "tests/storage-snapshot.test.ts",
    "tsconfig.json", "vite.config.ts", "tools/browser.mjs", "tools/package.py",
)

def build(root, files, destination):
    with ZipFile(destination, "x", compression=ZIP_STORED) as archive:
        for name in sorted(files):
            path = root / name
            if path.is_symlink() or not path.is_file():
                raise ValueError("Invalid distribution file: " + name)
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes())
    return sha256(destination.read_bytes()).hexdigest()

def checked_pair(root, files, folder, prefix):
    a, b = folder / (prefix + "-a.zip"), folder / (prefix + "-b.zip")
    digest = build(root, files, a)
    assert digest == build(root, files, b) and a.read_bytes() == b.read_bytes()
    with ZipFile(a) as archive:
        assert archive.testzip() is None and set(archive.namelist()) == set(files)
        archive.extractall(folder / prefix)
    print(prefix, a.stat().st_size, "SHA256", digest, flush=True)
    return folder / prefix

def verify(output=None):
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        extracted = checked_pair(ROOT, FILES, folder, "source")
        subprocess.run(["npm", "ci", "--offline", "--no-audit"], cwd=extracted, check=True)
        subprocess.run(["npm", "test"], cwd=extracted, check=True)
        subprocess.run(["npm", "run", "build"], cwd=extracted, check=True)
        dist = extracted / "dist"
        expected = {"LICENSE", "licenses/DM-Sans.txt", "licenses/react.txt",
                    "licenses/react-dom.txt", "licenses/scheduler.txt"}
        files = tuple(str(p.relative_to(dist)) for p in dist.rglob("*") if p.is_file())
        assert expected.issubset(files)
        for name in ["react", "react-dom", "scheduler"]:
            assert (dist / "licenses" / (name+".txt")).read_bytes() == (extracted / "node_modules" / name / "LICENSE").read_bytes()
        assert (dist / "licenses/DM-Sans.txt").read_bytes() == (extracted / "src/assets/DM-Sans-LICENSE.txt").read_bytes()
        assert (dist / "LICENSE").read_bytes() == (extracted / "LICENSE").read_bytes()
        if (ROOT / "dist").is_dir():
            assert all((ROOT / "dist" / name).read_bytes() == (dist / name).read_bytes() for name in files)
        browser = checked_pair(dist, files, folder, "browser")
        subprocess.run(["node", "tools/browser.mjs", str(browser)], cwd=ROOT, check=True)
        if output is not None:
            output.mkdir(parents=True, exist_ok=True)
            for name in ("source", "browser"):
                destination = output / ("diario-devocional-1.0.0-" + name + ".zip")
                with destination.open("xb") as target, (folder / (name + "-a.zip")).open("rb") as source:
                    shutil.copyfileobj(source, target)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, help="Keep both verified ZIPs in this folder")
    verify(parser.parse_args().output_dir)
