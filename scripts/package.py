#!/usr/bin/env python3
"""Create and verify a reproducible plugin ZIP from an explicit runtime file list."""

import argparse
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path


RUNTIME_FILES = tuple(sorted((
    "manifest.json",
    "index.html",
    "script.js",
    "i18n.js",
    "diagnostics.js",
    "regex-worker.js",
    "style.css",
    "assets/tool-icons/catalog.js",
    "assets/tool-icons/regular.woff",
    "assets/tool-icons/filled.woff",
    "assets/tool-icons/light.woff",
    "assets/tool-icons/LICENSE-Fluent.txt",
    "assets/tool-icons/SOURCES.txt",
    "assets/tool-icons/legacy-LICENSE.txt",
    "assets/tool-icons/legacy-THIRD_PARTY_NOTICES.md.txt",
    "assets/tool-icons/current-LICENSE.txt",
    "assets/tool-icons/current-THIRD_PARTY_NOTICES.md.txt",
    "assets/fluent-icons/book_snowflake_24_regular.svg",
    "assets/fluent-icons/book_toolbox_24_regular.svg",
    "assets/fluent-icons/contact_card_24_regular.svg",
    "assets/fluent-icons/document_arrow_down_24_regular.svg",
    "assets/fluent-icons/library_24_regular.svg",
    "assets/fluent-icons/map_24_regular.svg",
    "assets/fluent-icons/puzzle_piece_24_regular.svg",
    "assets/fluent-icons/store_microsoft_24_regular.svg",
)))
ZIP_DATE = (1980, 1, 1, 0, 0, 0)


def read_sources(source):
    contents = {}
    for name in RUNTIME_FILES:
        path = source / name
        if not path.is_file() or path.is_symlink():
            raise ValueError(f"Missing runtime file or unsupported symlink: {name}")
        contents[name] = path.read_bytes()
    manifest = json.loads(contents["manifest.json"])
    version = manifest.get("version", "")
    if manifest.get("id") != "book-home" or not re.fullmatch(r"\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?", version):
        raise ValueError("Invalid manifest id/version")
    if manifest.get("entrypoint") != "index.html":
        raise ValueError("The package runtime file list expects entrypoint index.html")
    return contents, version


def verify_package(archive, contents, version):
    if archive.name != f"book-home-{version}.otzplugin":
        raise ValueError("Package filename must match the manifest version")
    with zipfile.ZipFile(archive) as package:
        if package.namelist() != list(RUNTIME_FILES):
            raise ValueError("Archive does not contain exactly the sorted runtime file list")
        damaged = package.testzip()
        if damaged is not None:
            raise ValueError(f"Archive CRC mismatch: {damaged}")
        for info in package.infolist():
            if package.read(info.filename) != contents[info.filename]:
                raise ValueError(f"Archive differs from source: {info.filename}")
            if info.date_time != ZIP_DATE or info.extra or info.comment:
                raise ValueError(f"Nondeterministic metadata: {info.filename}")
    return hashlib.sha256(archive.read_bytes()).hexdigest()


def build_package(source, output=None):
    contents, version = read_sources(source)
    output = output or source / f"book-home-{version}.otzplugin"
    if output.name != f"book-home-{version}.otzplugin":
        raise ValueError("Package filename must match the manifest version")
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(output.suffix + ".tmp")
    try:
        with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
            for name, data in contents.items():
                info = zipfile.ZipInfo(name, date_time=ZIP_DATE)
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                package.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        temporary.replace(output)
        digest = verify_package(output, contents, version)
    finally:
        temporary.unlink(missing_ok=True)
    return output, digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument("--output", type=Path, help="Path named book-home-<manifest version>.otzplugin")
    parser.add_argument("--verify", type=Path, help="Verify an existing archive against the current source")
    args = parser.parse_args()
    if args.verify:
        contents, version = read_sources(args.source)
        digest = verify_package(args.verify, contents, version)
        output = args.verify
    else:
        output, digest = build_package(args.source, args.output)
    print(json.dumps({"package": str(output), "sha256": digest, "bytes": output.stat().st_size, "files": len(RUNTIME_FILES)}))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, zipfile.BadZipFile) as error:
        print(f"Package error: {error}", file=sys.stderr)
        raise SystemExit(1)
