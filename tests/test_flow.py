import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from workflow.flow import ROOT, PACK, doctor, snapshot


class Worktree(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.git("init", "-q")
        self.script = ROOT / "workflow/flow.py"

    def git(self, *args):
        return subprocess.check_output(["git", "-C", self.root, *args])

    def flow(self, *args, ok=True):
        result = subprocess.run([sys.executable, self.script, *args], text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, ok, (result.stdout, result.stderr))
        return result.stdout

    def adopt(self):
        self.flow("install", self.root, "--apply")
        self.script = self.root / "workflow/flow.py"
        (self.root / ".gitignore").write_text(".workflow/\n")

    def test_pack_is_valid_and_small(self):
        info = doctor(ROOT)
        self.assertLess(info["guidance_bytes"], 3000)
        self.assertEqual(info["skills"], 7)
        self.assertEqual(info["roles"], 4)

    def test_preview_install_repeat(self):
        self.flow("install", self.root)
        self.assertFalse((self.root / "AGENTS.md").exists())
        self.adopt()
        self.assertTrue(all((self.root / path).is_file() for path in PACK))
        self.assertEqual(json.loads(self.flow("install", self.root, "--apply"))["create"], [])

    def test_conflict_prevents_partial_installs(self):
        file = self.root / "AGENTS.md"
        file.write_text("local guidance")
        self.flow("install", self.root, "--apply", ok=False)
        self.assertEqual(file.read_text(), "local guidance")
        self.assertFalse((self.root / "workflow").exists())

    def test_refuse_symlinked_destination(self):
        (self.root / "other").mkdir()
        (self.root / ".agents").symlink_to(self.root / "other", target_is_directory=True)
        self.flow("install", self.root, "--apply", ok=False)
        self.assertFalse((self.root / "AGENTS.md").exists())

    def test_existing_lock_excludes_writers_but_allows_preview(self):
        lock = self.root / ".workflow-install.lock"
        lock.mkdir()
        self.flow("install", self.root)
        self.flow("install", self.root, "--apply", ok=False)
        self.assertTrue(lock.is_dir())
        self.assertFalse((self.root / "AGENTS.md").exists())

    def test_non_directory_prevents_partial_install(self):
        (self.root / ".codex").write_text("reserved")
        self.flow("install", self.root, "--apply", ok=False)
        self.assertFalse((self.root / "AGENTS.md").exists())
        self.assertEqual((self.root / ".codex").read_text(), "reserved")

    def test_linked_worktree_has_kit_and_separate_local_state(self):
        self.adopt()
        self.git("add", ".")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "kit")
        self.flow("checkpoint", "جلسه", "--goal", "Resume", "--done", "بررسی", "--next", "test")
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp).resolve() / "workspace نمونه"
            self.git("worktree", "add", "--detach", "-q", str(target))
            self.assertTrue((target / ".git").is_file())
            self.assertEqual(json.loads(self.flow("install", target))["create"], [])
            self.script = target / "workflow" / "flow.py"
            self.assertEqual(json.loads(self.flow("doctor"))["skills"], 7)
            self.flow("resume", "جلسه", ok=False)
            self.assertFalse((target / ".workflow").exists())

    def test_inspection_reports_catalogs_without_choosing_a_language(self):
        self.adopt()
        folder = self.root / "ui" / "locales"
        folder.mkdir(parents=True)
        for name in ("en", "fa"):
            (folder / f"{name}.json").write_text('{}')
        (self.root / "RUNBOOK.md").touch()
        report = json.loads(self.flow("inspect"))
        self.assertEqual(report["localization_paths"], ["ui/locales"])
        self.assertIn("RUNBOOK.md", report["entry_points"])

    def test_inventory_does_not_run_scripts(self):
        self.adopt()
        (self.root / "package.json").write_text('{"scripts":{"test":"touch ran"}}')
        (self.root / "playwright.config.ts").touch()
        report = json.loads(self.flow("inspect"))
        self.assertEqual(report["browser"], ["playwright.config.ts"])
        self.assertEqual(report["npm_scripts"], {"package.json": ["test"]})
        self.assertFalse((self.root / "ran").exists())

    def test_untracked_modified_deleted_and_head(self):
        self.adopt()
        before = snapshot(self.root)
        file = self.root / "example.txt"
        file.write_text("one")
        self.assertNotEqual(snapshot(self.root), before)
        self.git("add", "example.txt")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "test")
        committed = snapshot(self.root)
        file.write_text("two")
        self.assertNotEqual(snapshot(self.root), committed)
        file.unlink()
        self.assertNotEqual(snapshot(self.root), before)
        self.assertEqual(snapshot(self.root)["tree"], before["tree"])

    def test_gate_requires_all_checks_on_same_tree(self):
        self.adopt()
        self.flow("check", "unit", sys.executable, "-c", "pass")
        self.flow("gate", "unit", "integration", ok=False)
        (self.root / "source").touch()
        self.flow("check", "integration", sys.executable, "-c", "pass")
        gate = json.loads(self.flow("gate", "unit", "integration", ok=False))
        self.assertEqual(gate["checks"], {"unit": "stale", "integration": "passed"})
        self.assertEqual(gate["verdict"], "incomplete")
        self.flow("check", "unit", sys.executable, "-c", "pass")
        self.assertEqual(json.loads(self.flow("gate", "unit", "integration"))["verdict"], "passed")

    def test_failures_take_precedence_and_reads_do_not_create_state(self):
        self.adopt()
        result = json.loads(self.flow("gate", "missing", ok=False))
        self.assertEqual(result["verdict"], "incomplete")
        self.assertFalse((self.root / ".workflow").exists())
        self.flow("check", "پرداخت", sys.executable, "-c", "exit(1)", ok=False)
        result = json.loads(self.flow("gate", "missing", "پرداخت", ok=False))
        self.assertEqual(result["checks"], {"missing": "missing", "پرداخت": "failed"})
        self.assertEqual(result["verdict"], "failed")

    def test_receipt_rejects_later_edits(self):
        self.adopt()
        self.flow("check", "unit", "--", sys.executable, "-c", "pass")
        self.assertEqual(json.loads(self.flow("status", "unit"))["status"], "passed")
        (self.root / "untracked").touch()
        self.assertEqual(json.loads(self.flow("status", "unit", ok=False))["status"], "stale")

    def test_failed_or_missing_command_invalidates_pass(self):
        self.adopt()
        self.flow("check", "unit", sys.executable, "-c", "pass")
        self.flow("check", "unit", sys.executable, "-c", "exit(2)", ok=False)
        self.assertEqual(json.loads(self.flow("status", "unit", ok=False))["exit_code"], 2)
        self.flow("check", "unit", "no-such-binary-for-workflow", ok=False)
        self.assertEqual(json.loads(self.flow("status", "unit", ok=False))["status"], "incomplete")

    def test_mutating_command_and_literal_arguments(self):
        self.adopt()
        self.flow("check", "literal", "--", sys.executable, "-c",
                  "import sys; assert sys.argv[1] == '$(echo hi)'", "$(echo hi)")
        self.flow("check", "mutator", "--", sys.executable, "-c", "open('new','w').close()", ok=False)
        self.assertEqual(json.loads(self.flow("status", "mutator", ok=False))["status"], "stale")

    def test_empty_rerun_invalidates_pass(self):
        self.adopt()
        self.flow("check", "unit", sys.executable, "-c", "pass")
        self.flow("check", "unit", "--", ok=False)
        result = json.loads(self.flow("gate", "unit", ok=False))
        self.assertEqual(result["checks"]["unit"], "incomplete")

    def test_corrupt_state_cannot_pass_or_hide_another_failure(self):
        self.adopt()
        self.flow("check", "unit", sys.executable, "-c", "pass")
        self.flow("check", "broken", sys.executable, "-c", "exit(2)", ok=False)
        path = self.root / ".workflow/check-unit.json"
        data = json.loads(path.read_bytes())
        for invalid in ("{", "null", json.dumps(dict(data, exit_code=9)),
                        json.dumps(dict(data, command="no")), json.dumps(dict(data, exit_code=False))):
            with self.subTest(invalid=invalid):
                path.write_text(invalid)
                self.assertEqual(json.loads(self.flow("status", "unit", ok=False))["status"], "invalid")
                result = json.loads(self.flow("gate", "unit", "broken", ok=False))
                self.assertEqual(result["checks"]["unit"], "invalid")
                self.assertEqual(result["verdict"], "failed")

    def test_check_cannot_redirect_its_final_write(self):
        self.adopt()
        sentinel = self.root / "other/check-unit.json"
        sentinel.parent.mkdir()
        sentinel.write_text("untouched")
        self.flow("check", "unit", sys.executable, "-c",
                  "import os; os.rename('.workflow', 'old'); os.symlink('other', '.workflow')", ok=False)
        self.assertEqual(sentinel.read_text(), "untouched")

    def test_resume_requires_reconciliation(self):
        self.adopt()
        self.flow("checkpoint", "build", "--goal", "الف", "--done", "b", "--next", "c")
        self.assertEqual(json.loads(self.flow("resume", "build"))["goal"], "الف")
        (self.root / "AGENTS.md").write_text("changed")
        self.assertEqual(json.loads(self.flow("resume", "build", ok=False))["status"], "stale")

    def test_refuses_unignored_or_redirected_state(self):
        self.adopt()
        (self.root / ".gitignore").write_text("")
        self.flow("check", "unit", sys.executable, "-c", "pass", ok=False)
        (self.root / ".gitignore").write_text(".workflow/\n")
        self.flow("check", "../other", "unused", ok=False)
        self.assertFalse((self.root / ".workflow").exists())
        (self.root / ".workflow").symlink_to(self.root / "workflow", target_is_directory=True)
        self.flow("check", "unit", sys.executable, "-c", "pass", ok=False)
        self.assertFalse((self.root / "workflow/check-unit.json").exists())
