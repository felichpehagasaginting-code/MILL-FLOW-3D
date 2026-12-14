"""Secret scan + project checks (Node, Rust, Go, Python). --all scans every tracked file (CI)."""
import json, re, shutil, subprocess, sys
from pathlib import Path

def git(*a):
    return subprocess.run(["git", *a], capture_output=True, check=True).stdout

def run_step(cmd, label, ok_codes=(0,), cwd=None):
    if subprocess.run(cmd, cwd=cwd).returncode not in ok_codes:
        sys.exit("GAGAL: " + label)

def resolve_venv_tool(mod_dir: Path, name: str):
    candidates = [
        mod_dir / ".venv" / "Scripts" / f"{name}.exe",
        mod_dir / ".venv" / "bin" / name,
    ]
    for c in candidates:
        if c.exists():
            return str(c)
    return shutil.which(name)

every = "--all" in sys.argv
cmd = ["ls-files", "-z"] if every else ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]
files = [f for f in git(*cmd).decode().split("\0") if f]
secret = re.compile(r"AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_\-]{35}|sk-[A-Za-z0-9_\-]{20,}|gh[pousr]_[A-Za-z0-9]{36}|-----BEGIN [A-Z ]*PRIVATE KEY-----")
bad = []
for f in files:
    name = Path(f).name
    if name == ".env" or (name.startswith(".env.") and name != ".env.example"):
        bad.append(f + " (file env)")
        continue
    text = git("show", ":" + f).decode("utf-8", "ignore")
    if secret.search(text):
        bad.append(f + " (kemungkinan secret)")
if bad:
    sys.exit("DIBLOKIR:\n" + "\n".join(bad))

if Path("package.json").exists():
    scripts = json.loads(Path("package.json").read_text(encoding="utf-8")).get("scripts", {})
    pm = "pnpm" if Path("pnpm-lock.yaml").exists() else "bun" if Path("bun.lock").exists() or Path("bun.lockb").exists() else "npm"
    exe = shutil.which(pm) or sys.exit(pm + " tidak ditemukan")
    for s in ["lint", "typecheck", "test"] + (["build"] if every else []):
        if s in scripts:
            run_step([exe, "run", s], s)

if Path("Cargo.toml").exists():
    cargo = shutil.which("cargo") or sys.exit("cargo tidak ditemukan")
    run_step([cargo, "fmt", "--all", "--", "--check"], "cargo fmt")
    run_step([cargo, "clippy", "--all-targets", "--", "-D", "warnings"], "cargo clippy")
    run_step([cargo, "test"], "cargo test")
    if every:
        run_step([cargo, "build"], "cargo build")

go_mods = [p for p in [Path("go.mod"), *sorted(Path("services").glob("*/go.mod"))] if p.exists()]
if go_mods:
    go = shutil.which("go") or sys.exit("go tidak ditemukan")
    for mod in go_mods:
        mod_dir = str(mod.parent)
        prefix = f"{mod_dir}: " if mod_dir != "." else ""
        run_step([go, "vet", "./..."], prefix + "go vet", cwd=mod_dir)
        run_step([go, "test", "./..."], prefix + "go test", cwd=mod_dir)
        if every:
            run_step([go, "build", "./..."], prefix + "go build", cwd=mod_dir)

py_mods = [
    p for p in [
        Path("pyproject.toml"),
        Path("requirements.txt"),
        *sorted(Path("services").glob("*/pyproject.toml")),
    ] if p.exists()
]
for mod in py_mods:
    mod_dir = mod.parent
    prefix = f"{mod_dir}: " if str(mod_dir) != "." else ""
    ruff = resolve_venv_tool(mod_dir, "ruff") or sys.exit("GAGAL: ruff tidak ditemukan (install: pip install ruff)")
    run_step([ruff, "check", "."], prefix + "ruff check", cwd=str(mod_dir))
    py_exe = resolve_venv_tool(mod_dir, "python")
    if py_exe and (mod_dir / ".venv").exists():
        run_step([py_exe, "-m", "pytest"], prefix + "pytest", ok_codes=(0, 5), cwd=str(mod_dir))
    else:
        pytest = shutil.which("pytest") or sys.exit("GAGAL: pytest tidak ditemukan (install: pip install pytest)")
        run_step([pytest], prefix + "pytest", ok_codes=(0, 5), cwd=str(mod_dir))

print("Cek lolos.")
