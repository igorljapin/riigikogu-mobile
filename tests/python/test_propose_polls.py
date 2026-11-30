"""Exercise the real proposal branch with a local Git remote and stubbed GitHub CLI."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
BRANCH = "automation/polls-data"
URL = "https://github.com/example/polls/pull/7"


class PollProposalTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.repo = self.tmp / "checkout"
        self.repo.mkdir()
        self.env = dict(os.environ, RUNNER_TEMP=tmp.name, GITHUB_REPOSITORY="example/polls",
                        POLLS_APP_SLUG="poll-updater", PATH=tmp.name + ":" + os.environ["PATH"])
        gh = self.tmp / "gh"
        gh.write_text("""#!/usr/bin/env bash
set -eu
case "$1 $2" in
  'api users/poll-updater[bot]') echo 123 ;;
  'pr list') cat "$RUNNER_TEMP/pr.json" ;;
  'pr create') echo create >> "$RUNNER_TEMP/writes"; echo 'URL' ;;
  'api --method')
    [[ $3 == PATCH && $4 == repos/example/polls/pulls/7 ]]
    jq -e '.body == "review this"' >/dev/null
    echo patch >> "$RUNNER_TEMP/writes"; echo 'URL' ;;
  *) exit 2 ;;
esac
""".replace("'URL'", repr(URL)))
        gh.chmod(0o755)
        self.git("init", "--bare", str(self.tmp / "remote"))
        self.git("init", "-b", "main")
        self.git("config", "user.email", "maintainer@example.com")
        self.git("config", "user.name", "Maintainer")
        self.git("remote", "add", "origin", str(self.tmp / "remote"))
        (self.repo / "data").mkdir()
        (self.repo / "scripts").symlink_to(ROOT / "scripts")
        self.data = self.repo / "data/polls.json"
        self.snapshot = json.loads((ROOT / "tests/fixtures/polls/normalized.json").read_text())
        self.data.write_text(json.dumps(self.snapshot))
        self.git("add", ".")
        self.git("commit", "-m", "baseline")
        self.base = self.git("rev-parse", "HEAD")
        self.git("push", "origin", "main")
        (self.tmp / "pr.json").write_text("[]")
        (self.tmp / "body").write_text("review this")
        self.candidate = self.tmp / "candidate.json"

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.repo, env=self.env, check=True,
                              capture_output=True, text=True).stdout.strip()

    def revise(self):
        self.snapshot["series"]["weekly"][-1]["sample"]["total"] += 1
        self.candidate.write_text(json.dumps(self.snapshot))

    def propose(self, success=True):
        result = subprocess.run(["bash", str(ROOT / "scripts/propose_polls.sh"),
                                 str(self.candidate), str(self.tmp / "body"), self.base],
                                cwd=self.repo, env=self.env, capture_output=True, text=True)
        if success:
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout.strip(), URL)
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("unexpected edits or ownership", result.stderr)

    def pending(self, author="app/poll-updater"):
        head = self.git("rev-parse", "origin/" + BRANCH)
        (self.tmp / "pr.json").write_text(json.dumps([{
            "number": 7, "url": URL, "author": {"is_bot": True, "login": author},
            "isCrossRepository": False, "headRefOid": head,
        }]))
        self.git("switch", "--detach", self.base)
        return head

    def test_create_update_and_reuse(self):
        self.revise()
        self.propose()
        first = self.pending()
        email = "123+poll-updater[bot]@users.noreply.github.com"
        self.assertEqual(self.git("show", "-s", "--format=%ae|%ce", first), f"{email}|{email}")
        self.revise()
        self.propose()
        second = self.pending()
        self.assertNotEqual(first, second)
        self.git("merge-base", "--is-ancestor", first, second)
        self.assertEqual(self.git("diff", "--name-only", self.base, second), "data/polls.json")
        self.propose()
        self.assertEqual(self.git("rev-parse", "origin/" + BRANCH), second)
        self.assertEqual((self.tmp / "writes").read_text().splitlines(), ["create", "patch"])

    def test_reject_foreign_pr_and_human_edit(self):
        self.revise()
        self.propose()
        first = self.pending("app/github-actions")
        self.propose(success=False)
        self.assertEqual(self.git("rev-parse", "origin/" + BRANCH), first)
        self.git("switch", "--detach", first)
        self.git("commit", "--allow-empty", "--author=Human <human@example.com>", "-m", "human edit")
        self.git("push", "origin", "HEAD:refs/heads/" + BRANCH)
        edited = self.pending()
        self.propose(success=False)
        self.assertEqual(self.git("rev-parse", "origin/" + BRANCH), edited)
        self.assertEqual((self.tmp / "writes").read_text().splitlines(), ["create"])
