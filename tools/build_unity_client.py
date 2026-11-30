"""Build the full-content 4.34.0 Android client with the editable offline mode alongside it."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build_android import MAIN, ROOT, compile_game_dex, java_tool, run, sdk_path, toolchain


REFERENCE_SHA256 = "5d10f8e52b70932aa155e127cc70c0bf98965e7fb477c8a5a90287b477ddaee2"
ANDROID = "{http://schemas.android.com/apk/res/android}"
MANIFEST = "AndroidManifest.xml"
BUFFER_SIZE = 1024 * 1024
SIGNATURE = re.compile(r"META-INF/(?:MANIFEST\.MF|[^/]+\.(?:SF|RSA|DSA|EC)|SIG-[^/]+)$", re.I)


def digest(stream):
    result = hashlib.sha256()
    for chunk in iter(lambda: stream.read(BUFFER_SIZE), b""):
        result.update(chunk)
    return result.hexdigest()


def manifest_view(aapt, archive):
    """Normalized AAPT2 tree, preserving values, node order, namespaces and resource IDs."""
    data = subprocess.check_output([str(aapt), "dump", "xmltree", str(archive), "--file", MANIFEST])
    return [re.sub(r" \(line=\d+\)", "", line.rstrip()) for line in data.decode("utf-8").splitlines()]


def check_manifest(aapt, original, combined):
    expected = manifest_view(aapt, original)
    actual = manifest_view(aapt, combined)
    original_lines = []
    appended = []
    i = 0
    while i < len(actual):
        line = actual[i]
        if line.lstrip() != "E: activity":
            original_lines.append(line)
            i += 1
            continue
        indent = len(line) - len(line.lstrip())
        end = i + 1
        while end < len(actual) and len(actual[end]) - len(actual[end].lstrip()) > indent:
            end += 1
        block = actual[i:end]
        if any('="studio.northline.breakwater.' in s and ':name(' in s for s in block):
            appended.append("\n".join(block))
        else:
            original_lines.extend(block)
        i = end
    if expected != original_lines:
        raise ValueError("Original manifest declarations changed during the Android resource conversion")
    if (len(appended) != 2 or not any("breakwater.MainActivity" in s and "android.intent.category.LAUNCHER" in s
                                      and "Breakwater Offline" in s for s in appended)
            or not any("breakwater.RoomActivity" in s and "android.intent.category.LAUNCHER" not in s for s in appended)):
        raise ValueError("The offline entry points are incomplete")


def merge_manifest(source, work, sdk, platform, aapt):
    # Keep the large Unity payload out of AAPT2. Only its resulting manifest goes into the release.
    host = work / "host.apk"
    with ZipFile(host, "w", ZIP_DEFLATED) as resources:
        for entry in source.infolist():
            if entry.filename in (MANIFEST, "resources.arsc") or entry.filename.startswith("res/"):
                resources.writestr(entry.filename, source.read(entry))
    host_proto = work / "host-proto.apk"
    run(aapt, "convert", "--output-format", "proto", "-o", host_proto, host)
    overlay = ET.Element("manifest", package="studio.northline.breakwater")
    app = ET.SubElement(overlay, "application")
    base = ET.parse(MAIN / MANIFEST).getroot().find("application")
    for activity in base.findall("activity"):
        activity.set(ANDROID+"taskAffinity", "studio.northline.breakwater.offline")
        activity.set(ANDROID+"theme", base.get(ANDROID+"theme"))
        if activity.find("intent-filter") is not None:
            activity.set(ANDROID+"label", "Breakwater Offline")
        app.append(activity)
    ET.register_namespace("android", ANDROID[1:-1])
    overlay_xml = work / "overlay.xml"
    ET.ElementTree(overlay).write(overlay_xml, encoding="utf-8", xml_declaration=True)
    overlay_apk = work / "overlay.apk"
    run(aapt, "link", "--proto-format", "-I", platform, "--manifest", overlay_xml, "-o", overlay_apk)
    for apk, name in [(host_proto, "host.pb"), (overlay_apk, "overlay.pb")]:
        with ZipFile(apk) as package:
            (work / name).write_bytes(package.read(MANIFEST))
    tools_lib = (sdk / "cmdline-tools/latest/lib")
    aapt_jars = sorted(tools_lib.rglob("aapt2-proto*.jar"))
    proto_jars = sorted(tools_lib.rglob("protobuf-java-*.jar"))
    if not aapt_jars or not proto_jars:
        raise SystemExit("Install Android SDK Command-line Tools (latest) in the selected SDK.")
    classpath = os.pathsep.join(map(str, (aapt_jars[0], proto_jars[0])))
    source_java = Path(__file__).with_name("unity_client") / "MergeUnityManifest.java"
    run(java_tool("javac"), "-cp", classpath, "-d", work, source_java)
    run(java_tool("java"), "-cp", classpath+os.pathsep+str(work), "MergeUnityManifest",
        work/"host.pb", work/"overlay.pb", work/"merged.pb")
    merged_proto = work / "merged-proto.apk"
    with ZipFile(host_proto) as package, ZipFile(merged_proto, "w", ZIP_DEFLATED) as merged:
        for entry in package.infolist():
            merged.writestr(entry.filename, (work/"merged.pb").read_bytes() if entry.filename==MANIFEST else package.read(entry))
    binary = work / "merged-manifest.apk"
    run(aapt, "convert", "--output-format", "binary", "-o", binary, merged_proto)
    check_manifest(aapt, host, binary)
    with ZipFile(binary) as result:
        return result.read(MANIFEST)


def assemble(source, destination, manifest, dex):
    hashes = {}
    with ZipFile(destination, "w") as combined:
        for entry in source.infolist():
            name = entry.filename
            if SIGNATURE.fullmatch(name):
                continue
            if name == MANIFEST:
                combined.writestr(name, manifest, compress_type=entry.compress_type)
                continue
            if name in hashes or name.startswith("assets/game/") or name == "classes2.dex":
                raise ValueError("Unexpected duplicate or collision in the source: " + name)
            info = ZipInfo(name, date_time=entry.date_time)
            info.compress_type = entry.compress_type
            info.external_attr = entry.external_attr
            info.file_size = entry.file_size
            checksum = hashlib.sha256()
            with source.open(entry) as reader, combined.open(info, "w") as writer:
                for chunk in iter(lambda: reader.read(BUFFER_SIZE), b""):
                    writer.write(chunk)
                    checksum.update(chunk)
            hashes[name] = checksum.hexdigest()
        combined.write(dex, "classes2.dex", compress_type=ZIP_DEFLATED)
        for path in sorted((MAIN/"assets/game").rglob("*")):
            if path.is_file():
                combined.write(path, "assets/"+path.relative_to(MAIN/"assets").as_posix(), compress_type=ZIP_DEFLATED)
    return hashes


def verify_payload(package, hashes, manifest, dex):
    with ZipFile(package) as result:
        if len(result.namelist()) != len(set(result.namelist())):
            raise ValueError("Duplicate output entries")
        for name, expected in hashes.items():
            with result.open(name) as stream:
                if digest(stream) != expected:
                    raise ValueError("Original payload changed: " + name)
        if result.read(MANIFEST) != manifest or result.read("classes2.dex") != dex.read_bytes():
            raise ValueError("Manifest or offline bytecode mismatch")
        for path in (MAIN/"assets/game").rglob("*"):
            if path.is_file() and result.read("assets/"+path.relative_to(MAIN/"assets").as_posix()) != path.read_bytes():
                raise ValueError("Offline asset mismatch: " + path.name)
        counts = [sum(name.startswith(prefix) for name in hashes) for prefix in
                  ("assets/bin/Data/", "lib/arm64-v8a/", "lib/armeabi-v7a/")]
        if counts != [16858, 20, 20]:
            raise ValueError(f"Unexpected Unity or native library inventory: {counts}")
        print(f"Verified {counts[0]:,} Unity files and {sum(counts[1:])} native libraries against the input APK.")


def build(args):
    source = args.original_apk.resolve()
    out = args.out.resolve()
    if source == out or (out.exists() and os.path.samefile(source, out)):
        raise SystemExit("Choose an output path different from the original APK.")
    with source.open("rb") as stream:
        if digest(stream) != REFERENCE_SHA256:
            raise SystemExit("This build supports the supplied WeFire 4.34.0 APK, version code 8313.")
    sdk = sdk_path(args.sdk)
    platform, android = toolchain(sdk)
    out.parent.mkdir(parents=True, exist_ok=True)
    key = args.keystore.resolve()
    if not key.is_file():
        key.parent.mkdir(parents=True, exist_ok=True)
        run(java_tool("keytool"), "-genkeypair", "-keystore", key, "-storetype", "PKCS12",
            "-storepass", "android", "-keypass", "android", "-alias", "androiddebugkey",
            "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=WeFire Development")
    with tempfile.TemporaryDirectory(dir=out.parent, prefix="unity-client-") as temp:
        work = Path(temp)
        with ZipFile(source) as original:
            manifest = merge_manifest(original, work, sdk, platform, android("aapt2"))
            dex = compile_game_dex(work, platform, android, 21)
            unsigned = work / "unsigned.apk"
            hashes = assemble(original, unsigned, manifest, dex)
        aligned, signed = work/"aligned.apk", work/"signed.apk"
        run(android("zipalign"), "-f", "-P", "16", "4", unsigned, aligned)
        run(android("apksigner"), "sign", "--ks", key, "--ks-key-alias", "androiddebugkey",
            "--ks-pass", "pass:android", "--key-pass", "pass:android", "--v4-signing-enabled", "false",
            "--out", signed, aligned)
        run(android("apksigner"), "verify", "--verbose", signed)
        run(android("zipalign"), "-c", "-P", "16", "4", signed)
        verify_payload(signed, hashes, manifest, dex)
        os.replace(signed, out)
    print(f"{out} ({out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original_apk", type=Path)
    parser.add_argument("--sdk")
    parser.add_argument("--out", type=Path, default=ROOT/"build/WeFire-Unity-4.34.0.apk")
    parser.add_argument("--keystore", type=Path, default=Path.home()/".android/breakwater-debug.p12",
                        help="Development PKCS12 keystore with Android debug alias and password")
    build(parser.parse_args())
