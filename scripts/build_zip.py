"""Build a safe, non-recursive portfolio ZIP.

The archive intentionally includes ``frontend/dist`` so the project runs
immediately after unzipping. It excludes the archive itself (including the
copy under ``frontend/dist/downloads``), secrets, virtual environments, package
caches, local databases and logs.

Usage:
    python scripts/build_zip.py
"""
from __future__ import annotations

import os
import shutil
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "churn-project.zip"
ARCHIVE_NAME = "churn-project.zip"

EXCLUDED_DIRS = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".vite",
    "htmlcov",
}

EXCLUDED_FILES = {
    ARCHIVE_NAME,
    ".DS_Store",
    "Thumbs.db",
    "training.log",
}

EXCLUDED_SUFFIXES = {
    ".pyc",
    ".pyo",
    ".log",
    ".tsbuildinfo",
    ".zip",
}

# Generated/local state must never ship in a portfolio archive.
EXCLUDED_RELATIVE_PREFIXES = {
    "data/churne.db",
    "frontend/dist/downloads/",
}


def should_exclude(path: Path) -> bool:
    rel = path.relative_to(ROOT).as_posix()
    parts = set(path.relative_to(ROOT).parts)
    name = path.name

    if path == OUTPUT or name == ARCHIVE_NAME:
        return True
    if parts & EXCLUDED_DIRS:
        return True
    if name in EXCLUDED_FILES:
        return True
    if path.suffix.lower() in EXCLUDED_SUFFIXES:
        return True
    if name.startswith(".env") and name != ".env.example":
        return True
    if any(rel.startswith(prefix) for prefix in EXCLUDED_RELATIVE_PREFIXES):
        return True
    return False


def iter_files():
    for current, dirs, files in os.walk(ROOT):
        current_path = Path(current)
        dirs[:] = sorted(
            directory
            for directory in dirs
            if not should_exclude(current_path / directory)
        )
        for filename in sorted(files):
            path = current_path / filename
            if not should_exclude(path):
                yield path


def main() -> None:
    files = list(iter_files())
    if not files:
        raise SystemExit("No files selected for the archive.")

    if OUTPUT.exists():
        OUTPUT.unlink()

    # Write to a temporary file outside the project, then move it into place.
    # This makes it impossible for the archive to include a partially written
    # copy of itself.
    fd, temp_name = tempfile.mkstemp(prefix="churne-", suffix=".zip")
    os.close(fd)
    temp_path = Path(temp_name)
    try:
        with zipfile.ZipFile(temp_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for path in files:
                archive.write(path, path.relative_to(ROOT).as_posix())
        shutil.move(str(temp_path), OUTPUT)
    finally:
        if temp_path.exists():
            temp_path.unlink()

    print(f"Wrote {OUTPUT.name}: {len(files):,} files, {OUTPUT.stat().st_size / 1024 / 1024:.2f} MB")
    print("Excluded: archive copies, .env files, .venv, node_modules, caches, databases and logs.")


if __name__ == "__main__":
    main()
