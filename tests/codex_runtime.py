"""Opt-in compatibility probe. Requires a reviewed checkout, Codex CLI and Git."""
import json
import os
from pathlib import Path
import queue
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[1]


def request(server, inbox, number, method, params):
    message = {"method": method, "params": params}
    if number is not None:
        message["id"] = number
    server.stdin.write(json.dumps(message) + "\n")
    server.stdin.flush()
    if number is None:
        return
    deadline = time.monotonic() + 30
    while True:
        try:
            line = inbox.get(timeout=max(0, deadline - time.monotonic()))
        except queue.Empty:
            raise RuntimeError(f"Timeout waiting for {method}") from None
        if line is None:
            raise RuntimeError(f"Codex stopped before answering {method}")
        reply = json.loads(line)
        if reply.get("id") != number or "method" in reply:
            continue
        if "error" in reply:
            raise RuntimeError(f"{method} failed: {reply['error']['message']}")
        return reply["result"]


def read_lines(stream, inbox):
    for line in stream:
        inbox.put(line)
    inbox.put(None)


def check(project, env):
    nested = project / "packages" / "sample"
    nested.mkdir(parents=True)
    desired = {path.parent.name: path.resolve() for path in
               (project / ".agents/skills").glob("*/SKILL.md")}
    inbox = queue.Queue()
    with subprocess.Popen(["codex", "app-server", "--strict-config", "--listen", "stdio://"],
                          cwd=project, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          encoding="utf-8") as server:
        reader = threading.Thread(target=read_lines, args=(server.stdout, inbox), daemon=True)
        reader.start()
        try:
            request(server, inbox, 1, "initialize", {"clientInfo": {
                "name": "workflow_probe", "version": "1.0", "title": "Workflow check"}})
            request(server, inbox, None, "initialized", {})
            paths = [str(project), str(nested)]
            entries = request(server, inbox, 2, "skills/list", {"cwds": paths, "forceReload": True})
            if not desired or {row["cwd"] for row in entries["data"]} != set(paths):
                raise RuntimeError("Missing discovery scope")
            for row in entries["data"]:
                for name, file in desired.items():
                    matches = [item for item in row["skills"] if item["name"] == name
                               and item["enabled"] and Path(item["path"]).resolve() == file]
                    if len(matches) != 1:
                        raise RuntimeError(f"Cannot resolve {name} in {row['cwd']}")
                    ui = matches[0].get("interface") or {}
                    if not (ui.get("displayName") and ui.get("shortDescription")
                            and "$" + name in (ui.get("defaultPrompt") or "")):
                        raise RuntimeError(f"Missing skill UI metadata for {name}")
            config = request(server, inbox, 3, "config/read", {"cwd": str(project)})
            limit = config["config"].get("agents", {}).get("max_concurrent_threads_per_session")
            if limit != 2:
                raise RuntimeError(f"Project concurrency setting not loaded: {limit}")
            return {"skills": sorted(desired), "locations": ["root", "nested"],
                    "ui_metadata": True, "agent_limit": limit}
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
            reader.join(timeout=2)


def main():
    with tempfile.TemporaryDirectory() as temp:
        base = Path(temp).resolve()
        project, home = base / "demo نمونه", base / "home"
        home.mkdir()
        env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "TEMP", "TMP", "LANG")
               if k in os.environ}
        env.update(HOME=str(home), CODEX_HOME=str(home), USERPROFILE=str(home))
        subprocess.run(["git", "init", "-q", project], env=env, check=True)
        subprocess.run([sys.executable, ROOT / "workflow/flow.py", "install", project, "--apply"],
                       env=env, stdout=subprocess.DEVNULL, check=True)
        # Trust applies only to this generated fixture, in a disposable profile.
        (home / "config.toml").write_text(
            f'[projects.{json.dumps(str(project), ensure_ascii=False)}]\ntrust_level = "trusted"\n',
            encoding="utf-8")
        result = check(project, env)
        result["cli"] = subprocess.check_output(["codex", "--version"], env=env, text=True).strip()
        print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
