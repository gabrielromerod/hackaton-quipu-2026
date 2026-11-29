"""Project progress log built from Git history: every team branch, one timeline.

Reads the commits reachable from ``main`` and from every branch on ``origin`` (merged or not),
removes duplicates, and writes two files next to this script:

* ``progress-log.md``: a dated timeline and per-branch summary for the jury and the team;
* ``../generated/progress-table.tex``: the same timeline as a LaTeX table for the paper.

Times are shown in America/Lima, the event's official time zone, whatever offset each commit was
recorded with. Author names are printed as Git records them; e-mail addresses are never read. Run from anywhere
inside the repository after ``git fetch origin``::

    python3 presentation/progress/build_progress.py
"""

from __future__ import annotations

import subprocess
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
SEP = "\x1f"
LIMA = ZoneInfo("America/Lima")
KICKOFF = datetime(2026, 11, 27, 18, 30, tzinfo=LIMA)  # opening and hybrid kickoff (event rules, schedule)


@dataclass
class Commit:
    sha: str
    when: datetime
    author: str
    subject: str
    parents: int
    branches: set[str] = field(default_factory=set)
    files: int = 0
    added: int = 0
    removed: int = 0


def git(*args: str) -> str:
    """Output of a Git command run at the repository root."""
    return subprocess.run(["git", *args], cwd=HERE, capture_output=True, text=True, check=True).stdout


def branches() -> list[str]:
    """``main`` plus every branch on ``origin``, as refs (remote refs preferred)."""
    refs = [r for r in git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").split()
            if r != "origin/HEAD" and r != "origin"]
    return refs or ["main"]


def collect() -> list[Commit]:
    """Every commit on any branch, oldest first, with the branches that contain it and its diff size."""
    commits: dict[str, Commit] = {}
    for ref in branches():
        out = git("log", ref, f"--format=%H{SEP}%aI{SEP}%an{SEP}%P{SEP}%s")
        for line in out.splitlines():
            sha, when, author, parents, subject = line.split(SEP, 4)
            c = commits.setdefault(sha, Commit(sha, datetime.fromisoformat(when).astimezone(LIMA), author, subject,
                                               len(parents.split())))
            c.branches.add(ref.removeprefix("origin/"))
    for sha, c in commits.items():
        if c.parents > 1:
            continue
        for row in git("show", "--numstat", "--format=", sha).splitlines():
            add, rem, _ = row.split("\t", 2)
            c.files += 1
            c.added += int(add) if add.isdigit() else 0
            c.removed += int(rem) if rem.isdigit() else 0
    return sorted(commits.values(), key=lambda c: c.when)


def home(c: Commit) -> str:
    """The branch a commit belongs to: ``main`` if merged, else its only (or first) branch."""
    return "main" if "main" in c.branches else sorted(c.branches)[0]


def tex_escape(text: str) -> str:
    """Text safe inside a LaTeX table cell."""
    for a, b in (("\\", r"\textbackslash{}"), ("&", r"\&"), ("%", r"\%"), ("$", r"\$"), ("#", r"\#"),
                 ("_", r"\_"), ("{", r"\{"), ("}", r"\}"), ("~", r"\textasciitilde{}"), ("^", r"\^{}")):
        text = text.replace(a, b)
    return text


def markdown(commits: list[Commit]) -> str:
    """The progress log as Markdown."""
    work = [c for c in commits if c.parents <= 1]
    lines = [
        "# Project progress log",
        "",
        "Generated from Git history by [`build_progress.py`](build_progress.py); do not edit by hand. "
        "Regenerate after `git fetch origin` with `python3 presentation/progress/build_progress.py`.",
        "",
        f"Snapshot: {datetime.now(LIMA):%Y-%m-%d %H:%M} America/Lima. All times are America/Lima (UTC-5). Branches read: "
        + ", ".join(f"`{b.removeprefix('origin/')}`" for b in branches()) + ". "
        f"{len(work)} commits (merges excluded from counts), "
        f"{commits[0].when:%Y-%m-%d} to {commits[-1].when:%Y-%m-%d}. "
        f"The first commit ({commits[0].when:%a %d %H:%M}) is "
        f"{(commits[0].when - KICKOFF).total_seconds() / 3600:.1f} h after the kickoff ({KICKOFF:%a %d %H:%M}); "
        f"{sum(c.when < KICKOFF for c in commits)} commits predate it.",
        "",
        "Author names are shown as recorded by Git. Commits recorded under a shared name such as `team` are "
        "not attributed to a person here. Commit counts measure activity in the repository, not each "
        "member's contribution: research, design, mentoring checkpoints and the pitch are not commits.",
        "",
        "## By branch",
        "",
        "| Branch | State | Commits | Authors | First | Last |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    by_branch = defaultdict(list)
    for c in work:
        by_branch[home(c)].append(c)
    for b, cs in sorted(by_branch.items(), key=lambda kv: kv[1][0].when):
        authors = ", ".join(f"{a} ({n})" for a, n in Counter(c.author for c in cs).most_common())
        state = "merged into `main`" if b == "main" else "not merged"
        lines.append(f"| `{b}` | {state} | {len(cs)} | {authors} | {cs[0].when:%m-%d %H:%M} | {cs[-1].when:%m-%d %H:%M} |")
    lines += ["", "## Timeline", ""]
    day = None
    for c in commits:
        if c.when.date() != day:
            day = c.when.date()
            lines += ["", f"### {day:%A %d %B %Y}", "", "| Time | Commit | Author | Branch | Change | Files | +/- |",
                      "| --- | --- | --- | --- | --- | --- | --- |"]
        size = "merge" if c.parents > 1 else f"{c.files}"
        delta = "" if c.parents > 1 else f"+{c.added} / -{c.removed}"
        subject = c.subject.replace("|", "\\|")
        lines.append(f"| {c.when:%H:%M} | `{c.sha[:7]}` | {c.author} | `{home(c)}` | {subject} | {size} | {delta} |")
    return "\n".join(lines) + "\n"


def latex(commits: list[Commit]) -> str:
    """The timeline as a ``longtable`` body for the paper (merges omitted)."""
    rows = [r"% Generated by presentation/progress/build_progress.py; do not edit."]
    for c in commits:
        if c.parents > 1:
            continue
        rows.append(f"{c.when:%m-%d %H:%M} & \\texttt{{{c.sha[:7]}}} & {tex_escape(c.author)} & "
                    f"\\texttt{{{tex_escape(home(c))}}} & {tex_escape(c.subject)} \\\\")
    return "\n".join(rows) + "\n"


def main() -> None:
    """Write the Markdown log and the LaTeX table."""
    commits = collect()
    (HERE / "progress-log.md").write_text(markdown(commits), encoding="utf-8")
    out = HERE.parent / "generated"
    out.mkdir(exist_ok=True)
    (out / "progress-table.tex").write_text(latex(commits), encoding="utf-8")
    print(f"{len(commits)} commits -> {HERE / 'progress-log.md'} and {out / 'progress-table.tex'}")


if __name__ == "__main__":
    main()
