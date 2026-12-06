"""Check edition identity, original assets and the native block graph."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import NamedTemporaryFile
from urllib.parse import unquote
from zipfile import ZipFile

BASE_FILES = {
    "A": "PextePhone-2010-improved.pmp",
    "B": "PextePhone-2011-improved.pmp",
    "C": "PextePhone-14-Reloaded-improved.pmp",
}


def broken_connections(project):
    broken = set()
    for sprite in project["targets"]:
        blocks = sprite["blocks"]
        for identifier, block in blocks.items():
            if not isinstance(block, dict):
                continue
            links = [block["next"], block["parent"]]
            links.extend(link for socket in block["inputs"].values() for link in socket[1:] if isinstance(link, str))
            for link in links:
                if link is not None and link not in blocks:
                    broken.add((sprite["name"], identifier, link))
    return broken


def assets(package):
    return {entry: sha256(package.read(entry)).hexdigest() for entry in package.namelist() if entry != "project.json"}


def check(base_dir, output, edition, name):
    with ZipFile(base_dir / name) as base, ZipFile(output / f"Pexte-Device-{edition}.pmp") as final:
        assert base.testzip() is None and final.testzip() is None
        assert assets(base) == assets(final)
        original = json.loads(base.read("project.json"))
        project = json.loads(final.read("project.json"))
        old_stage = original["targets"][0]
        new_stage = project["targets"][0]
        assert new_stage["variables"]["pexte_device_edition"][1] == f"Pexte Device {edition}"
        assert dict(new_stage["variables"], pexte_device_edition=None) == dict(old_stage["variables"], pexte_device_edition=None)
        assert set(old_stage["comments"]).issubset(new_stage["comments"])
        assert sum(name.startswith("pexte_device_history_") for name in new_stage["comments"]) >= 4
        assert [target["name"] for target in original["targets"]] == [target["name"] for target in project["targets"]]
        assert not (broken_connections(project) - broken_connections(original))
        external = lambda data: {key: value for key, value in data["extensionURLs"].items() if key != "pexteSystem"}
        assert external(original) == external(project)

        with NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".js") as extension:
            extension.write(unquote(project["extensionURLs"]["pexteSystem"].split(",", 1)[1]))
            extension.flush()
            subprocess.run(["node", "--check", extension.name], check=True)
        print(f"{edition}: {len(final.namelist()) - 1} original assets, identity, history and block references passed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base_dir", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    for edition, name in BASE_FILES.items():
        check(args.base_dir, args.output, edition, name)


if __name__ == "__main__":
    main()
