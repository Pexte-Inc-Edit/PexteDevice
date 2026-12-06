"""Assemble the three HTML launchers and optionally create the release ZIP."""
import argparse
from pathlib import Path
import shutil
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
MODELS = {"A": "index.html", "B": "device-b.html", "C": "device-c.html"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", action="store_true")
    args = parser.parse_args()
    dist = ROOT / "dist"
    web = dist / "web"
    shutil.copytree(ROOT / "web", web, dirs_exist_ok=True)
    template = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
    for edition, filename in MODELS.items():
        page = template.replace('data-device="A"', f'data-device="{edition}"')
        page = page.replace("<title>Pexte Device A</title>", f"<title>Pexte Device {edition}</title>")
        if (dist / "native" / f"Pexte-Device-{edition}.html").is_file():
            page = page.replace("<body ", '<body data-native="available" ')
        (web / filename).write_text(page, encoding="utf-8")
    if not args.bundle:
        return
    projects = [dist / "projects" / f"Pexte-Device-{edition}.pmp" for edition in MODELS]
    for project in projects:
        if not project.is_file():
            parser.error(f"Missing PenguinMod project: {project.name}")
    shutil.copy2(ROOT / "README.md", dist / "README.md")
    with ZipFile(dist / "Pexte-Device-ABC.zip", "w", ZIP_DEFLATED, compresslevel=3) as bundle:
        bundle.write(dist / "README.md", "README.md")
        for path in sorted(web.rglob("*")) + projects + sorted((dist / "native").glob("Pexte-Device-?.html")):
            if path.is_file() and not path.name.startswith("."):
                bundle.write(path, path.relative_to(dist))
        for directory in (ROOT / "tools", ROOT / "tests"):
            for path in sorted(directory.iterdir()):
                if path.is_file() and path.suffix in (".py", ".js", ".mjs", ".cjs"):
                    bundle.write(path, path.relative_to(ROOT))
    print(dist / "Pexte-Device-ABC.zip")


if __name__ == "__main__":
    main()
