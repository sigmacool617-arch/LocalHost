#!/usr/bin/env python3
"""Добавляет classes.dex в APK от aapt2 с выравниванием несжатых записей."""
import struct
import sys
import zipfile


def main():
    base, out, dex = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(dex, "rb") as f:
        dexdata = f.read()

    with zipfile.ZipFile(base) as zin, zipfile.ZipFile(out, "w") as zout:
        items = [(i, zin.read(i.filename)) for i in zin.infolist()]
        items.insert(1, (None, dexdata))

        for info, data in items:
            name = "classes.dex" if info is None else info.filename
            compress = True if info is None else (
                info.compress_type == zipfile.ZIP_DEFLATED)
            zi = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED if compress else zipfile.ZIP_STORED
            zi.external_attr = 0o644 << 16
            if not compress:
                pos = zout.fp.tell()
                off = pos + 30 + len(name.encode("utf-8"))
                pad = (-off) % 4
                if pad:
                    if pad < 4:
                        pad += 4
                    zi.extra = struct.pack("<HH", 0xD935, pad - 4) + b"\x00" * (pad - 4)
            zout.writestr(zi, data)

    print("packed", out)


if __name__ == "__main__":
    main()
