#!/usr/bin/env python3
"""Print the saved values of AcroForm fields in a PDF. Standard library only, read-only.

Usage: python extract_form_fields.py <file.pdf>

A form saved by a PDF viewer is usually an incremental update: the blank field
objects stay in the file and the filled versions are appended. This script keeps
the last version of each field, so a filled form is not reported as empty.

Limits: fields stored in compressed object streams (/ObjStm) or encrypted files
are not supported. The script exits with an error instead of reporting blanks.
"""
import re
import sys

BACKSLASH, OPEN, CLOSE, LESS = 0x5C, 0x28, 0x29, 0x3C
ESCAPES = {0x6E: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12}


def read_literal(buf, i):
    """Read a (literal) PDF string whose opening parenthesis is at index i."""
    out, depth = bytearray(), 1
    i += 1
    while depth:
        c = buf[i]
        if c == BACKSLASH:
            octal = re.match(rb"[0-7]{1,3}", buf[i + 1:i + 4])
            if octal:
                out.append(int(octal[0], 8) & 0xFF)
                i += 1 + len(octal[0])
                continue
            following = buf[i + 1]
            if following in ESCAPES:
                out.append(ESCAPES[following])
            elif following not in (10, 13):
                out.append(following)
            i += 2
            continue
        if c == OPEN:
            depth += 1
        elif c == CLOSE:
            depth -= 1
            if depth == 0:
                break
        out.append(c)
        i += 1
    return bytes(out)


def read_value(buf, i):
    """Decode a PDF string or name starting at index i."""
    if buf[i] == OPEN:
        raw = read_literal(buf, i)
    elif buf[i] == LESS:
        digits = re.sub(rb"\s", b"", buf[i + 1:buf.index(b">", i)]).decode()
        raw = bytes.fromhex(digits + "0" * (len(digits) % 2))
    else:
        return re.match(rb"/?[^\s/<>\[\]()]*", buf[i:])[0].decode("latin-1")
    if raw[:2] in (b"\xfe\xff", b"\xff\xfe"):
        return raw.decode("utf-16")
    return raw.decode("latin-1")


def extract(data):
    fields = {}
    for obj in re.finditer(rb"(?<!\d)\d+ \d+ obj(.*?)endobj", data, re.S):
        body = obj[1]
        name = re.search(rb"/T\s*(?=[(<])", body)
        if b"/Widget" not in body or not name:
            continue
        value = re.search(rb"/V\s*(?=[(</])", body)
        text = read_value(body, value.end()) if value else ""
        fields[read_value(body, name.end())] = text.strip()
    return fields


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    with open(sys.argv[1], "rb") as handle:
        data = handle.read()
    if b"/Encrypt" in data:
        sys.exit("ERROR: the PDF is encrypted; use another tool.")
    fields = extract(data)
    if not fields:
        reason = " (it uses object streams)" if b"/ObjStm" in data else ""
        sys.exit("ERROR: no form fields could be read" + reason + ". This does not mean the form is blank.")
    for name, value in fields.items():
        print(f"{name}: {' '.join(value.split()) or '<empty>'}")
    print(f"\n{len(fields)} fields, {sum(bool(v) for v in fields.values())} filled")
    if b"/ObjStm" in data:
        print("WARNING: the file also has object streams, so some fields may be missing.")


if __name__ == "__main__":
    main()
