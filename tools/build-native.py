"""Build native PenguinMod editions from the three repaired PextePhone projects."""

import argparse
from copy import copy
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import quote, unquote
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
MODELS = {
    "A": "PextePhone-2010-improved.pmp",
    "B": "PextePhone-2011-improved.pmp",
    "C": "PextePhone-14-Reloaded-improved.pmp",
}
STAGE_MODEL = "☁ 機種名(ローカル)"
EDITION = "Pexte Device エディション"
EDITION_ID = "pexte_device_edition"
STOP_EVENT = "アプリ強制終了"
APP_VARIABLE = "App名"
HOME = "ホーム"
INLINE_EXTENSION = "data:application/javascript,"


def exactly_one(items, description):
    found = list(items)
    if len(found) != 1:
        raise ValueError(f"Expected one {description}, found {len(found)}")
    return found[0]


def named_target(project, name):
    return exactly_one((target for target in project["targets"] if target["name"] == name), name)


def block_records(blocks):
    return ((key, value) for key, value in blocks.items() if isinstance(value, dict))


def without_descendants(blocks, root, keep=()):
    descendants = {root}
    while True:
        children = {
            key for key, block in block_records(blocks)
            if block.get("parent") in descendants and key not in keep
        } - descendants
        if not children:
            return descendants
        descendants.update(children)


def remove_blocks(target, removed):
    for key in removed:
        del target["blocks"][key]
    for comment in target.get("comments", {}).values():
        if comment["blockId"] in removed:
            comment["blockId"] = None


def update_stop_scripts(project):
    chip = named_target(project, "デバイス//チップ")
    blocks = chip["blocks"]
    _, old_sender = exactly_one(
        ((key, block) for key, block in block_records(blocks)
         if block["opcode"] == "event_broadcast"
         and block["inputs"]["BROADCAST_INPUT"][1][1] == STOP_EVENT),
        "legacy FPS broadcast",
    )
    legacy_root = old_sender["parent"]
    if blocks[legacy_root]["opcode"] != "event_whenanything":
        raise ValueError("The legacy FPS sender has an unexpected parent")
    remove_blocks(chip, without_descendants(blocks, legacy_root))

    ui = named_target(project, "App//UI背景")
    blocks = ui["blocks"]
    receiver_id, receiver = exactly_one(
        ((key, block) for key, block in block_records(blocks)
         if block["opcode"] == "event_whenbroadcastreceived"
         and block["fields"]["BROADCAST_OPTION"][0] == STOP_EVENT),
        "native task cleanup receiver",
    )
    wait = receiver["next"]
    condition = blocks[wait]["next"]
    if blocks[condition]["opcode"] != "control_expandableIf":
        raise ValueError("The legacy FPS receiver has an unexpected guard")
    app_reset_id = blocks[condition]["inputs"]["SUBSTACK1"][1]
    app_reset = blocks[app_reset_id]
    size = blocks[app_reset["next"]]
    hide = blocks[size["next"]]
    if (
        app_reset["opcode"] != "data_setvariableto"
        or app_reset["fields"]["VARIABLE"][0] != APP_VARIABLE
        or app_reset["inputs"]["VALUE"][1][1] != HOME
        or size["opcode"] != "looks_setsizeto"
        or hide["opcode"] != "looks_hide"
    ):
        raise ValueError("Native UI reset did not match the original script")
    removed = without_descendants(blocks, wait, keep={app_reset_id})
    removed.update(without_descendants(blocks, hide["next"]))
    receiver["next"] = app_reset_id
    app_reset["parent"] = receiver_id
    hide["next"] = None
    remove_blocks(ui, removed)


def name_edition(project, edition):
    stage = exactly_one((target for target in project["targets"] if target["isStage"]), "stage")
    stage["variables"][EDITION_ID] = [EDITION, edition]
    blocks = named_target(project, "設定＞デバイス//機種名テキスト")["blocks"]
    _, display = exactly_one(
        ((key, block) for key, block in block_records(blocks)
         if block["opcode"] == "text_setText"
         and block["inputs"]["TEXT"][1][1] == STAGE_MODEL),
        "device name label",
    )
    display["inputs"]["TEXT"][1] = [12, EDITION, EDITION_ID]
    return stage


def stage_comments(stage, edition, history_path):
    if not history_path.is_file():
        return
    manifest = json.loads(history_path.read_text(encoding="utf-8"))
    entries = manifest if isinstance(manifest, list) else manifest["entries"]
    comments = stage.setdefault("comments", {})
    definitions = (
        ("変更", "changed", "change"),
        ("修正", "fixed", "fix"),
        ("維持", "kept", "unchanged", "preserved"),
        ("課題", "todo", "next"),
    )
    x = max(
        (comment["x"] + comment["width"] for comment in comments.values()
         if isinstance(comment.get("x"), (int, float))
         and isinstance(comment.get("width"), (int, float))),
        default=600,
    ) + 100
    for index, entry in enumerate(entries):
        scope = str(entry.get("device", "all")).casefold()
        if scope not in ("all", edition.casefold(), edition[-1].casefold()):
            continue
        lines = [entry.get("stage") or entry.get("section") or "開発履歴"]
        for title, *keys in definitions:
            value = next((entry[name] for name in keys if entry.get(name)), None)
            if value is not None:
                lines.append(f"{title}　{value}")
        comments[f"pexte_device_history_{index}"] = {
            "blockId": None, "x": x, "y": 60 + 235 * index, "width": 420,
            "height": 200, "minimized": False, "text": "\n".join(lines),
        }


def build(source, output, edition, history_path, watchdog):
    with ZipFile(source) as original:
        project = json.loads(original.read("project.json"))
        stage = name_edition(project, edition)
        stage_comments(stage, edition, history_path)
        if watchdog:
            update_stop_scripts(project)
            urls = project["extensionURLs"]
            inline = urls["pexteSystem"]
            if not inline.startswith(INLINE_EXTENSION):
                raise ValueError("Expected the embedded Pexte System extension")
            extension = unquote(inline.removeprefix(INLINE_EXTENSION))
            extension += "\n" + watchdog + "\n" + camera_extension()
            urls["pexteSystem"] = INLINE_EXTENSION + quote(extension, safe="")
        project_bytes = json.dumps(project, ensure_ascii=False, separators=(",", ":")).encode()

        with NamedTemporaryFile(dir=output.parent, suffix=".pmp", delete=False) as temporary:
            temporary_path = Path(temporary.name)
        try:
            with ZipFile(temporary_path, "w") as archive:
                archive.comment = original.comment
                for member in original.infolist():
                    content = project_bytes if member.filename == "project.json" else original.read(member)
                    archive.writestr(copy(member), content)
            temporary_path.replace(output)
        finally:
            temporary_path.unlink(missing_ok=True)


def camera_extension():
    web_source = (ROOT / "web" / "camera.js").read_text(encoding="utf-8")
    helpers, found, _ = web_source.partition("export function mountCamera(")
    if not found:
        raise ValueError("Expected the browser autofocus helpers")
    native = Path(__file__).with_name("native-camera.js").read_text(encoding="utf-8")
    return native.replace("/* PEXTE_CAMERA_HELPERS */", helpers.strip(), 1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-dir", type=Path, default=ROOT.parent / "PextePhone-review" / "projects")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "projects")
    parser.add_argument("--history", type=Path, default=ROOT / "web" / "development-history.json")
    parser.add_argument("--model", choices=MODELS, help="Build one device")
    parser.add_argument("--branding-only", action="store_true", help="Build a working copy before integrating the watchdog")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    watchdog = "" if args.branding_only else Path(__file__).with_name("native-watchdog.js").read_text(encoding="utf-8")
    for model in ([args.model] if args.model else MODELS):
        output = args.output / f"Pexte-Device-{model}.pmp"
        build(args.base_dir / MODELS[model], output, f"Pexte Device {model}", args.history, watchdog)
        print(output)


if __name__ == "__main__":
    main()
