"""Build a side-by-side launcher carrying the original signed Unity APK."""
import argparse
from pathlib import Path
from zipfile import ZipFile

from build_android import ROOT, build
from build_unity_client import REFERENCE_SHA256, digest


def verify_embedded_apk(signed):
    with ZipFile(signed) as package, package.open("assets/WeFire-Original-4.34.0.apk") as stream:
        if digest(stream) != REFERENCE_SHA256:
            raise ValueError("The embedded original APK failed its SHA-256 check.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original_apk", type=Path)
    parser.add_argument("--sdk")
    parser.add_argument("--out", type=Path, default=ROOT/"build/WeFire-Companion-4.34.0.apk")
    parser.add_argument("--keystore", type=Path, default=Path.home()/".android/breakwater-debug.p12")
    args = parser.parse_args()
    if args.out.resolve() == args.original_apk.resolve() or (
            args.out.exists() and args.out.samefile(args.original_apk)):
        parser.error("The output must be a different file from the original.")
    with args.original_apk.open("rb") as stream:
        if digest(stream) != REFERENCE_SHA256:
            parser.error("Expected the original WeFire 4.34.0 APK, version code 8313.")
    sources = Path(__file__).with_name("unity_companion")
    build(args, package="studio.northline.wefire.companion", manifest_path=sources/"AndroidManifest.xml",
          additional_sources=[sources/"ClientLauncher.java"], embedded_apk=args.original_apk,
          verify_signed=verify_embedded_apk, version=(1, "4.34.0"))
