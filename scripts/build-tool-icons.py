#!/usr/bin/env python3
"""Build offline icon assets from the same pinned sources used by Otzaria.
No upstream code is executed. Only checked archives, fonts and SVG data are read.
"""
import hashlib
import io
import json
import re
import tarfile
import urllib.request
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/tool-icons"
FLUENT_VERSION = "1.1.273"
FLUENT_SHA = "1592ae32dae75fb66741ab2c0607bc6554ef086f1c457e27ef937fb4901d33da"
OTZARIA_REVISIONS = {
    "legacy": "5a614a7046c17e4321af31066cd9f0feae7c2e47",
    "current": "483fec355339f54f9e094994a106dad9a63b82e3",
}
ICON_NAME = re.compile(r"[a-z0-9_]+_24_(?:regular|filled|light)")
SVG_NS = "http://www.w3.org/2000/svg"
SVG_TAGS = {"svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "defs", "clipPath", "mask", "title", "desc"}


def download(url, sha=None):
    with urllib.request.urlopen(url, timeout=120) as response:
        data = response.read(80 * 1024 * 1024 + 1)
    if len(data) > 80 * 1024 * 1024:
        raise ValueError("Source archive is too large")
    if sha and hashlib.sha256(data).hexdigest() != sha:
        raise ValueError("Archive hash mismatch: " + url)
    return data


def validate_svg(data):
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper():
        raise ValueError("Unexpected SVG document declaration")
    root = ET.fromstring(data)
    if root.tag != "{" + SVG_NS + "}svg" or not root.get("viewBox"):
        raise ValueError("Expected an SVG canvas")
    for el in root.iter():
        if not el.tag.startswith("{" + SVG_NS + "}") or el.tag.split("}")[-1] not in SVG_TAGS:
            raise ValueError("Unexpected SVG element: " + el.tag)
        for key, value in el.attrib.items():
            if key.lower().startswith("on") or "href" in key.lower() or key.lower() == "style":
                raise ValueError("Unexpected SVG attribute: " + key)
            if "url(" in value.lower() and not re.fullmatch(r"url\(#[a-zA-Z0-9_:-]+\)", value):
                raise ValueError("Unexpected SVG URL")
    return data.decode("utf-8")


def fluent_assets(names):
    raw = download("https://pub.dev/api/archives/fluentui_system_icons-" + FLUENT_VERSION + ".tar.gz", FLUENT_SHA)
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        (OUT / "LICENSE-Fluent.txt").write_bytes(archive.extractfile("LICENSE").read())
        for family, items in sorted(names.items()):
            font_name = "FluentSystemIcons-" + family.title()
            candidates = [member for member in archive.getmembers()
                          if member.isfile() and member.name.rsplit("/", 1)[-1].lower() == (font_name + ".ttf").lower()]
            if len(candidates) != 1:
                raise ValueError(f"Expected one {font_name}.ttf, found {[m.name for m in candidates]}; font archive paths: {[m.name for m in archive.getmembers() if m.name.lower().endswith(('.ttf', '.otf'))]}")
            font = TTFont(io.BytesIO(archive.extractfile(candidates[0]).read()), recalcTimestamp=False)
            missing = set(items.values()) - set(font.getBestCmap())
            if missing:
                raise ValueError(f"{font_name}: missing {len(missing)} host codepoints")
            options = subset.Options()
            options.recalc_timestamp = False
            sub = subset.Subsetter(options=options)
            sub.populate(unicodes=set(items.values()))
            sub.subset(font)
            if set(items.values()) - set(font.getBestCmap()):
                raise ValueError("Subset lost icon glyphs")
            font.flavor = "woff"
            font.save(OUT / (family + ".woff"))
            font.close()


def otzaria_assets(revision, label):
    raw = download("https://codeload.github.com/Otzaria/otzaria_icons/zip/" + revision)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        prefix = "otzaria_icons-" + revision + "/"
        manifest = archive.read(prefix + "icon_manifest.yaml").decode("utf-8")
        names = {}
        # Source manifest is stable, one name and SVG path per entry. Check
        # path ownership and validate every file without extracting the ZIP.
        for part in re.split(r"(?m)^  - id: ", manifest)[1:]:
            name = re.search(r"(?m)^    name: ([a-z0-9_]+)$", part)
            source = re.search(r"(?m)^    source: (assets_src/svg/[a-z0-9_]+\.svg)$", part)
            if not name or not ICON_NAME.fullmatch(name[1]):
                continue
            if not source:
                raise ValueError(f"No SVG source for {name[1]}")
            names[name[1]] = validate_svg(archive.read(prefix + source[1]))
        if len(names) != {"legacy": 201, "current": 512}[label]:
            raise ValueError("Incomplete Otzaria Icons manifest")
        for file in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
            (OUT / (label + "-" + file + ".txt")).write_bytes(archive.read(prefix + file))
        return names


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    data = json.loads((ROOT / "scripts/tool-icon-names.json").read_text(encoding="utf-8"))
    fluent_assets(data["fluent"])
    custom = {label: otzaria_assets(revision, label) for label, revision in OTZARIA_REVISIONS.items()}
    for alias, name in data["aliases"].items():
        if name not in custom["current"]:
            raise ValueError("Missing current compatibility icon: " + name)
    all_data = {"fluent": data["fluent"], "aliases": data["aliases"], "otzaria": custom}
    (OUT / "catalog.js").write_text("window.BOOK_HOME_TOOL_ICONS = " + json.dumps(all_data, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + ";\n", encoding="utf-8")
    (OUT / "SOURCES.txt").write_text(
        "Fluent UI System Icons (MIT), Microsoft, package " + FLUENT_VERSION +
        "\nhttps://pub.dev/packages/fluentui_system_icons/versions/" + FLUENT_VERSION +
        "\nArchive SHA256: " + FLUENT_SHA +
        "\nFont subsets retain original glyph outlines; generator: scripts/build-tool-icons.py." +
        "\nOtzaria Icons (GPL-3.0-only and noted MIT components). Original SVG source and notices:\n" +
        "\n".join(label + ": https://github.com/Otzaria/otzaria_icons/tree/" + revision
                  for label, revision in OTZARIA_REVISIONS.items()) +
        "\nThe exact SVG source strings are preserved in catalog.js. See the included licenses and notices.\n",
        encoding="utf-8")
    print("Bundled tool icons:", {key: len(value) for key, value in data["fluent"].items()},
          {key: len(value) for key, value in custom.items()})


if __name__ == "__main__":
    main()
