"""Pure Python stdlib RFC 8032 Ed25519 signing and verification (zero external deps)."""
from __future__ import annotations

import hashlib
import json
from typing import Any

_P = 2**255 - 19
_L = 2**252 + 27742317777372353535851937790883648493
_D = (-121665 * pow(121666, _P - 2, _P)) % _P
_I = pow(2, (_P - 1) // 4, _P)


def _xrecover(y: int) -> int:
    xx = (y * y - 1) * pow(_D * y * y + 1, _P - 2, _P) % _P
    x = pow(xx, (_P + 3) // 8, _P)
    if (x * x - xx) % _P != 0:
        x = (x * _I) % _P
    if x % 2 != 0:
        x = _P - x
    return x


_BY = (4 * pow(5, _P - 2, _P)) % _P
_BX = _xrecover(_BY)
_B = (_BX % _P, _BY % _P, 1, (_BX * _BY) % _P)


def _edwards_add(pt1: tuple[int, int, int, int], pt2: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    x1, y1, z1, t1 = pt1
    x2, y2, z2, t2 = pt2
    a = ((y1 - x1) * (y2 - x2)) % _P
    b = ((y1 + x1) * (y2 + x2)) % _P
    c = (2 * _D * t1 * t2) % _P
    d = (2 * z1 * z2) % _P
    e = (b - a) % _P
    f = (d - c) % _P
    g = (d + c) % _P
    h = (b + a) % _P
    return ((e * f) % _P, (g * h) % _P, (f * g) % _P, (e * h) % _P)


def _scalarmult(pt: tuple[int, int, int, int], e: int) -> tuple[int, int, int, int]:
    res = (0, 1, 1, 0)
    cur = pt
    while e > 0:
        if e & 1:
            res = _edwards_add(res, cur)
        cur = _edwards_add(cur, cur)
        e >>= 1
    return res


def _encodepoint(pt: tuple[int, int, int, int]) -> bytes:
    x, y, z, _ = pt
    zi = pow(z, _P - 2, _P)
    xp = (x * zi) % _P
    yp = (y * zi) % _P
    bits = yp | ((xp & 1) << 255)
    return bits.to_bytes(32, "little")


def _decodepoint(s: bytes) -> tuple[int, int, int, int]:
    if len(s) != 32:
        raise ValueError("Invalid Ed25519 point length")
    un = int.from_bytes(s, "little")
    y = un & ((1 << 255) - 1)
    if y >= _P:
        raise ValueError("Invalid y coordinate")
    x_sign = (un >> 255) & 1
    x = _xrecover(y)
    if (x & 1) != x_sign:
        x = _P - x
    pt = (x, y, 1, (x * y) % _P)
    if (-x * x + y * y - 1 - _D * x * x * y * y) % _P != 0:
        raise ValueError("Point is not on Curve25519")
    return pt


def _expand_seed(seed32: bytes) -> tuple[int, bytes]:
    if len(seed32) != 32:
        raise ValueError("Ed25519 seed must be exactly 32 bytes")
    h = hashlib.sha512(seed32).digest()
    a = int.from_bytes(h[:32], "little")
    a &= (1 << 254) - 8
    a |= 1 << 254
    return a, h[32:]


def public_key_from_seed(seed32: bytes) -> bytes:
    """Derive 32-byte Ed25519 public key from a 32-byte secret seed."""
    a, _ = _expand_seed(seed32)
    return _encodepoint(_scalarmult(_B, a))


def sign(message: bytes, seed32: bytes) -> bytes:
    """Produce a 64-byte deterministic RFC 8032 Ed25519 signature."""
    a, prefix = _expand_seed(seed32)
    pk = _encodepoint(_scalarmult(_B, a))
    r = int.from_bytes(hashlib.sha512(prefix + message).digest(), "little") % _L
    r_pt = _scalarmult(_B, r)
    r_enc = _encodepoint(r_pt)
    k = int.from_bytes(hashlib.sha512(r_enc + pk + message).digest(), "little") % _L
    s = (r + k * a) % _L
    return r_enc + s.to_bytes(32, "little")


def verify(message: bytes, signature64: bytes, pubkey32: bytes) -> bool:
    """Verify a 64-byte Ed25519 signature against message and 32-byte public key."""
    if len(signature64) != 64 or len(pubkey32) != 32:
        return False
    try:
        a_pt = _decodepoint(pubkey32)
        r_enc = signature64[:32]
        r_pt = _decodepoint(r_enc)
        s = int.from_bytes(signature64[32:], "little")
        if s >= _L:
            return False
        k = int.from_bytes(hashlib.sha512(r_enc + pubkey32 + message).digest(), "little") % _L
        lhs = _scalarmult(_B, s)
        rhs = _edwards_add(r_pt, _scalarmult(a_pt, k))
        return _encodepoint(lhs) == _encodepoint(rhs)
    except ValueError:
        return False


def build_census_signing_payload(bundle: dict[str, Any]) -> bytes:
    """Canonical deterministic JSON payload covered by Ed25519 census attestation."""
    doc = {
        "schema_version": bundle.get("schema_version"),
        "generated_at": bundle.get("generated_at"),
        "headline_metrics": bundle.get("headline_metrics"),
        "venue_leaderboard": bundle.get("venue_leaderboard"),
        "receipt_hashes": [[r.get("id"), r.get("sha256")] for r in (bundle.get("receipts") or [])],
    }
    return json.dumps(doc, sort_keys=True, separators=(",", ":")).encode("utf-8")
