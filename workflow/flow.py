"""Small, local utilities for a trusted Git worktree. Python 3.11+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import tomllib

ROOT = Path(__file__).resolve().parents[1]
SKILLS = ("assess-release", "deliver-feature", "design-and-inspect-ui", "diagnose-regression",
          "research-decision", "review-change", "verify-change")
ROLES = ("architecture_reviewer", "behavior_reviewer", "experience_reviewer", "source_analyst")
PACK = ("AGENTS.md", "workflow/flow.py", ".codex/config.toml",
        *(f".agents/skills/{name}/SKILL.md" for name in SKILLS),
        *(f".agents/skills/{name}/agents/openai.yaml" for name in SKILLS),
        *(f".codex/agents/{name}.toml" for name in ROLES))


def git(root, *args, optional=False):
    result = subprocess.run(["git", "-C", root, *args], capture_output=True)
    if result.returncode:
        if optional:
            return b""
        raise ValueError(result.stderr.decode(errors="replace").strip())
    return result.stdout


def paths(root):
    data = git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    return sorted({os.fsdecode(p) for p in data.split(b"\0") if p and not p.startswith(b".workflow/")})


def inspect(root):
    markers = {"package.json", "pnpm-lock.yaml", "yarn.lock", "package-lock.json", "bun.lock",
               "pyproject.toml", "requirements.txt", "uv.lock", "go.mod", "Cargo.toml",
               "pom.xml", "build.gradle", "build.gradle.kts", "Makefile", "justfile",
               "AGENTS.md", "Dockerfile", "composer.json", "Gemfile", "Package.swift",
               "CONTRIBUTING.md", "README.md", "pubspec.yaml", "deno.json", "DESIGN.md",
               "PRODUCT.md", "ARCHITECTURE.md", "QUALITY.md", "PLAN.md", "RUNBOOK.md",
               "AGENTS.override.md", "RELEASE.md"}
    result = {"head": head(root), "entry_points": [], "npm_scripts": {}, "browser": [],
              "localization_paths": []}
    catalogs = set()
    for path in paths(root):
        file = root / path
        if not file.is_file() or file.resolve() != file:
            continue
        if file.name in markers or path.startswith(".github/workflows/") or file.suffix == ".csproj":
            result["entry_points"].append(path)
        if file.name.startswith(("playwright.config.", "cypress.config.")):
            result["browser"].append(path)
        if file.name.startswith(("i18n.", "l10n.", "next-i18next.")):
            catalogs.add(path)
        for i, part in enumerate(Path(path).parts[:-1]):
            if part.lower() in {"locales", "translations", "locale", "i18n", "l10n"}:
                catalogs.add("/".join(Path(path).parts[:i + 1]))
                break
        if file.name == "package.json":
            try:
                result["npm_scripts"][path] = sorted(json.loads(file.read_bytes()).get("scripts", {}).keys())
            except (ValueError, AttributeError):
                result["npm_scripts"][path] = "invalid manifest"
    result["localization_paths"] = sorted(catalogs)
    return result


def head(root):
    return git(root, "rev-parse", "--verify", "HEAD", optional=True).decode().strip() or "unborn"


def snapshot(root):
    digest = hashlib.sha256()
    for name in paths(root):
        file = root / name
        if file.parent.resolve() != file.parent:
            raise ValueError(f"Unexpected symlink in {name}")
        try:
            mode = file.lstat().st_mode
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(mode):
            value = hashlib.sha256(os.fsencode(os.readlink(file))).hexdigest()
        elif stat.S_ISREG(mode):
            with file.open("rb") as stream:
                value = hashlib.file_digest(stream, "sha256").hexdigest()
        else:
            raise ValueError(f"Unsupported special file or submodule: {name}")
        digest.update(json.dumps([name, mode, value]).encode())
    return {"head": head(root), "tree": digest.hexdigest()}


def file_for(root, name, kind, *, create=False):
    if not re.fullmatch(r"[^\W_][\w-]{0,63}", name):
        raise ValueError("Use up to 64 letters, digits, underscores or hyphens, starting with a letter or digit")
    folder = root / ".workflow"
    path = folder / f"{kind}-{name}.json"
    if folder.is_symlink() or path.is_symlink():
        raise ValueError("Refusing symlinked state")
    if subprocess.run(["git", "-C", root, "check-ignore", "-q", path]).returncode:
        raise ValueError("Add .workflow/ to .gitignore before recording local state")
    if create:
        folder.mkdir(mode=0o700, exist_ok=True)
    return path


def save(path, data):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as stream:
        json.dump({"recorded_at": time.time(), **data}, stream, indent=2)
    os.replace(stream.name, path)


def read_record(path, kind, current):
    try:
        data = json.loads(path.read_bytes())
    except FileNotFoundError:
        return {"status": "missing"}
    except ValueError:
        return {"status": "invalid"}
    if not isinstance(data, dict) or not isinstance(data.get("snapshot"), dict):
        return {"status": "invalid"}
    if data["snapshot"] != current:
        return {**data, "status": "stale"}
    status = data.get("status")
    if kind == "checkpoint":
        valid = status == "saved" and all(isinstance(data.get(k), str) for k in ("goal", "done", "next"))
    elif status == "incomplete":
        valid = "exit_code" not in data
    else:
        command = data.get("command")
        code = data.get("exit_code")
        valid = (isinstance(command, list) and command and command[0]
                 and all(isinstance(arg, str) for arg in command)
                 and type(code) is int and status in ("stale", "failed" if code else "passed"))
    return data if valid else {"status": "invalid"}


def gate(root, names):
    """Require successful command receipts for the same current source tree."""
    current = snapshot(root)
    verdicts = {}
    for name in names:
        path = file_for(root, name, "check")
        verdicts[name] = read_record(path, "check", current)["status"]
    outcome = "incomplete"
    if "failed" in verdicts.values():
        outcome = "failed"
    elif verdicts and all(v == "passed" for v in verdicts.values()):
        outcome = "passed"
    print(json.dumps({"snapshot": current, "checks": verdicts, "verdict": outcome}, indent=2))
    return 0 if outcome == "passed" else 1


def record(root, args):
    kind = "check" if args.action in ("status", "check") else "checkpoint"
    path = file_for(root, args.name, kind, create=args.action in ("check", "checkpoint"))
    before = snapshot(root)
    if args.action in ("status", "resume"):
        data = read_record(path, kind, before)
    elif args.action == "checkpoint":
        data = dict(snapshot=before, goal=args.goal, done=args.done, next=args.next, status="saved")
        save(path, data)
    else:
        command = args.command
        if command[:1] == ["--"]:
            command = command[1:]
        data = dict(snapshot=before, command=command, status="incomplete")
        save(path, data)
        if not command:
            raise ValueError("Missing check command")
        start = time.monotonic()
        result = subprocess.run(command, cwd=root)
        data.update(exit_code=result.returncode, seconds=round(time.monotonic() - start, 3),
                    status="failed" if result.returncode else "passed")
        if snapshot(root) != before:
            data["status"] = "stale"
        # A check may have replaced .workflow or changed its ignore rules.
        save(file_for(root, args.name, kind), data)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0 if data["status"] == ("passed" if kind == "check" else "saved") else 1


def manifest(root):
    for path in PACK:
        file = root / path
        if not file.is_file() or file.resolve() != file:
            raise ValueError(f"Expected regular file {path}")
    return PACK


def doctor(root):
    manifest(root)
    for role in ROLES:
        doc = tomllib.loads((root / f".codex/agents/{role}.toml").read_text(encoding="utf-8"))
        if doc.get("name") != role or not all(doc.get(k) for k in ("description", "developer_instructions")):
            raise ValueError(f"Invalid role {role}")
    tomllib.loads((root / ".codex/config.toml").read_text(encoding="utf-8"))
    guidance = (root / "AGENTS.md").read_text(encoding="utf-8")
    for name in SKILLS:
        skill = (root / f".agents/skills/{name}/SKILL.md").read_text(encoding="utf-8")
        ui = (root / f".agents/skills/{name}/agents/openai.yaml").read_text(encoding="utf-8")
        if f"${name}" not in ui or "display_name:" not in ui or "short_description:" not in ui:
            raise ValueError(f"Missing skill picker metadata: {name}")
        if name not in guidance or not re.match(rf"^---\nname: {name}\ndescription: .+\n---\n\s*# ", skill):
            raise ValueError(f"Missing skill routing or malformed header: {name}")
    version = subprocess.run(["codex", "--version"], capture_output=True, text=True).stdout.strip() if shutil.which("codex") else "not installed"
    return {"skills": len(SKILLS), "roles": len(ROLES), "guidance_bytes": len(guidance.encode()), "codex": version}


def install(target, apply):
    target = target.resolve(strict=True)
    if git(target, "rev-parse", "--show-prefix").strip() or not (target / ".git").exists():
        raise ValueError("Choose the root of a Git worktree")
    doctor(ROOT)
    new, conflicts = [], []
    for name in PACK:
        path = target / name
        if any(p.exists() and not p.is_dir() for p in path.parents if p.is_relative_to(target)):
            raise ValueError(f"Expected a directory above {name}")
        if path.is_symlink() or path.resolve() != path:
            raise ValueError(f"Refusing symlinked destination: {path}")
        if not path.exists():
            new.append(name)
        elif not path.is_file() or path.read_bytes() != (ROOT / name).read_bytes():
            conflicts.append(name)
    print(json.dumps(dict(create=new, conflicts=conflicts), indent=2))
    if conflicts:
        raise ValueError("Resolve differences manually. No files written.")
    if apply:
        lock = target / ".workflow-install.lock"
        lock.mkdir()
        created = []
        try:
            for name in new:
                path = target / name
                path.parent.mkdir(parents=True, exist_ok=True)
                if path.parent.resolve() != path.parent:
                    raise ValueError(f"Destination changed: {path}")
                with path.open("xb") as stream:
                    created.append(path)
                    stream.write((ROOT / name).read_bytes())
        except BaseException:
            for path in reversed(created):
                if not path.is_symlink() and path.is_file() and path.read_bytes() == (ROOT / path.relative_to(target)).read_bytes():
                    path.unlink()
            raise
        finally:
            lock.rmdir()
        print("Review the files and add .workflow/ to the target .gitignore before using local records.",
              file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    for action in ("doctor", "inspect", "manifest"):
        actions.add_parser(action)
    actions.add_parser("gate").add_argument("names", nargs="+")
    for action in ("check", "status", "checkpoint", "resume"):
        cmd = actions.add_parser(action)
        cmd.add_argument("name")
        if action == "check":
            cmd.add_argument("command", nargs=argparse.REMAINDER)
        elif action == "checkpoint":
            for key in ("goal", "done", "next"):
                cmd.add_argument("--" + key, required=True)
    cmd = actions.add_parser("install")
    cmd.add_argument("target", type=Path)
    cmd.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if args.action == "install":
        install(args.target, args.apply)
    elif args.action == "doctor":
        print(json.dumps(doctor(ROOT), indent=2))
    elif args.action == "manifest":
        print(json.dumps(manifest(ROOT), indent=2))
    elif args.action == "inspect":
        print(json.dumps(inspect(ROOT), indent=2))
    elif args.action == "gate":
        return gate(ROOT, args.names)
    else:
        return record(ROOT, args)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError) as error:
        sys.exit(f"workflow: {error}")
