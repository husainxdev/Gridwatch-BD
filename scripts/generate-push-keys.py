"""Generate a local VAPID key pair; keep output private."""

import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def encode(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


key = ec.generate_private_key(ec.SECP256R1())
private = key.private_bytes(
    serialization.Encoding.DER,
    serialization.PrivateFormat.PKCS8,
    serialization.NoEncryption(),
)
public = key.public_key().public_bytes(
    serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
)
print("ALERT_PUSH_PRIVATE_KEY=" + encode(private))
print("ALERT_PUSH_PUBLIC_KEY=" + encode(public))
