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
  'pr view') cat "$RUNNER_TEMP/merge-pr.json" ;;
  'pr create') echo create >> "$RUNNER_TEMP/writes"; echo 'URL' ;;
  'api --method')
    if [[ $3 == PUT ]]; then
      [[ $4 == repos/example/polls/pulls/7/merge && $5 == -f && $6 == "sha=$EXPECTED_HEAD" ]]
      [[ $7 == -f && $8 == merge_method=merge && $GH_TOKEN == app-token ]]
      echo merge >> "$RUNNER_TEMP/writes"
      echo true
      exit
    fi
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
            head = self.git("rev-parse", "origin/" + BRANCH)
            self.assertEqual(json.loads(result.stdout), {"url": URL, "head": head})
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

    def merge(self, pr, **report_changes):
        report = {"status": "validated change", "changed": True, "corrections": [], "reviewFlags": []}
        report.update(report_changes)
        report_path = self.tmp / "report.json"
        report_path.write_text(json.dumps(report))
        (self.tmp / "merge-pr.json").write_text(json.dumps(pr))
        head = self.git("rev-parse", "origin/" + BRANCH)
        proposal = json.dumps({"url": URL, "head": head})
        result = subprocess.run(["bash", str(ROOT / "scripts/merge_polls.sh"),
                                 str(report_path), proposal, self.base],
                                cwd=self.repo, capture_output=True, text=True,
                                env=dict(self.env, GH_TOKEN="read-token", POLLS_APP_TOKEN="app-token",
                                         EXPECTED_HEAD=head))
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def approved_pr(self):
        return {
            "number": 7, "state": "OPEN", "isDraft": False, "isCrossRepository": False,
            "author": {"login": "app/poll-updater", "is_bot": True},
            "baseRefName": "main", "headRefName": BRANCH,
            "headRefOid": self.git("rev-parse", "origin/" + BRANCH),
            "files": [{"path": "data/polls.json"}],
            "statusCheckRollup": [{"name": "Usability Contract (full suite)",
                                   "workflowName": "Usability Contract", "conclusion": "SUCCESS"}],
        }

    def test_merge_only_after_required_check_passes(self):
        self.revise()
        self.propose()
        pr = self.approved_pr()
        check = pr["statusCheckRollup"][0]
        check["conclusion"] = "FAILURE"
        self.assertIn("concluded FAILURE", self.merge(pr))
        check["conclusion"] = "SUCCESS"
        self.assertIn("Automatically merged", self.merge(pr))
        self.assertEqual((self.tmp / "writes").read_text().splitlines(), ["create", "merge"])

    def test_flags_corrections_and_changed_proposals_stay_open(self):
        self.revise()
        self.propose()
        pr = self.approved_pr()
        for report_changes in ({"corrections": ["weekly 396"]}, {"reviewFlags": ["large movement"]}):
            with self.subTest(**report_changes):
                self.assertIn("report does not qualify", self.merge(pr, **report_changes))
        for change in ({"headRefOid": "new-head"}, {"files": [{"path": "data/mps.json"}]}):
            with self.subTest(**change):
                self.assertIn("no longer matches", self.merge({**pr, **change}))
        self.git("switch", "main")
        self.git("commit", "--allow-empty", "-m", "main advanced")
        self.git("push", "origin", "main")
        self.assertIn("Main advanced", self.merge(pr))
        self.assertEqual((self.tmp / "writes").read_text().splitlines(), ["create"])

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
