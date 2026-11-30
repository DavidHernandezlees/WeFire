"""Build an offline debug APK with only Python, a JDK, and installed Android SDK tools."""
from pathlib import Path
import argparse
import os
import re
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MAIN = ROOT / "app/src/main"
APP = "studio.northline.breakwater"


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def sdk_path(explicit):
    candidates = [explicit, os.getenv("ANDROID_SDK_ROOT"), os.getenv("ANDROID_HOME")]
    if os.name == "nt":
        candidates += [Path(os.getenv("LOCALAPPDATA", "")) / "Android/Sdk",
                       Path(os.getenv("ProgramFiles(x86)", "")) / "Android/android-sdk"]
    else:
        candidates += [Path.home() / "Android/Sdk", Path.home() / "Library/Android/sdk"]
    for item in candidates:
        if item and (Path(item) / "build-tools").is_dir():
            return Path(item).resolve()
    raise SystemExit("Specify your installed Android SDK with --sdk PATH.")


def java_tool(name):
    home = os.environ.get("JAVA_HOME")
    candidate = Path(home) / "bin" / (name + (".exe" if os.name == "nt" else "")) if home else None
    tool = candidate if candidate and candidate.exists() else shutil.which(name)
    if not tool:
        raise SystemExit(f"Install a JDK and place {name} on PATH or set JAVA_HOME.")
    return tool


def toolchain(sdk):
    platforms = [p for p in (sdk / "platforms").glob("android-*")
                 if re.fullmatch(r"android-\d+", p.name) and int(p.name[8:]) >= 35 and (p/"android.jar").is_file()]
    toolsets = [p for p in (sdk/"build-tools").iterdir() if re.fullmatch(r"\d+\.\d+\.\d+", p.name)]
    if not platforms or not toolsets:
        raise SystemExit("Install an Android SDK platform 35 or later and stable Android Build-Tools.")
    platform = max(platforms, key=lambda p:int(p.name[8:])) / "android.jar"
    bt = max(toolsets, key=lambda p:tuple(map(int,p.name.split("."))))
    def android(name):
        ext = (".bat" if name in ("d8", "apksigner") else ".exe") if os.name == "nt" else ""
        return bt / (name + ext)
    return platform, android


def compile_game_dex(work, platform, android, min_api, additional_sources=()):
    (work/"classes").mkdir()
    (work/"dex").mkdir()
    run(java_tool("javac"), "-encoding", "UTF-8", "-source", "8", "-target", "8",
        "-classpath", platform, "-d", work/"classes", *sorted((MAIN/"java").rglob("*.java")),
        *additional_sources)
    run(android("d8"), "--lib", platform, "--min-api", min_api, "--output", work/"dex",
        *sorted((work/"classes").rglob("*.class")))
    return work/"dex/classes.dex"


def build(args, *, package=APP, manifest_path=MAIN/"AndroidManifest.xml", additional_sources=(),
          embedded_apk=None, verify_signed=None, version=(3, "2.1")):
    platform, android = toolchain(sdk_path(args.sdk))
    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    key = Path(args.keystore).expanduser().resolve()
    if not key.exists():
        key.parent.mkdir(parents=True, exist_ok=True)
        run(java_tool("keytool"), "-genkeypair", "-keystore", key, "-storetype", "PKCS12",
            "-storepass", "android", "-keypass", "android", "-alias", "androiddebugkey",
            "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=Breakwater Debug")
    with tempfile.TemporaryDirectory(prefix="build-", dir=out.parent) as tmp:
        w = Path(tmp)
        manifest = manifest_path.read_text(encoding="utf-8")
        manifest = manifest.replace("<manifest ", f'<manifest package="{package}" ', 1)
        (w/"AndroidManifest.xml").write_text(manifest, encoding="utf-8")
        run(android("aapt2"), "compile", "--dir", MAIN/"res", "-o", w/"res.zip")
        run(android("aapt2"), "link", "-I", platform, "--manifest", w/"AndroidManifest.xml",
            "--min-sdk-version", "27", "--target-sdk-version", "35", "--version-code", str(version[0]),
            "--version-name", version[1], "-A", MAIN/"assets", "-o", w/"base.apk", w/"res.zip")
        dex = compile_game_dex(w, platform, android, 27, additional_sources)
        with zipfile.ZipFile(w/"base.apk") as base, zipfile.ZipFile(w/"with-code.apk", "w") as apk:
            for entry in base.infolist():
                apk.writestr(entry.filename, base.read(entry), compress_type=entry.compress_type)
            apk.write(dex, "classes.dex", compress_type=zipfile.ZIP_DEFLATED)
            if embedded_apk:
                apk.write(embedded_apk, "assets/WeFire-Original-4.34.0.apk", compress_type=zipfile.ZIP_STORED)
        run(android("zipalign"), "-f", "4", w/"with-code.apk", w/"aligned.apk")
        run(android("apksigner"), "sign", "--ks", key, "--ks-key-alias", "androiddebugkey",
            "--ks-pass", "pass:android", "--key-pass", "pass:android", "--v4-signing-enabled", "false",
            "--out", w/"signed.apk", w/"aligned.apk")
        run(android("apksigner"), "verify", "--verbose", w/"signed.apk")
        if verify_signed:
            verify_signed(w/"signed.apk")
        os.replace(w/"signed.apk", out)
    print(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk")
    parser.add_argument("--out", default=ROOT/"build/Breakwater.apk")
    parser.add_argument("--keystore", default=Path.home()/".android/breakwater-debug.p12")
    build(parser.parse_args())
