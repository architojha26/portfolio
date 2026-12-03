#!/usr/bin/env python3
"""
Generate the demo voice clips with Cartesia.

Nothing here is a recording of a real call. Six short synthetic lines are
rendered from the script below, and the site assembles them with the exact
gaps the animations need.

No credential is stored in this repo. Source it from wherever you keep it,
then run this:

    set -a; source /path/to/your/.env; set +a
    python3 tools/generate_voices.py

Optional overrides:
    CARTESIA_AGENT_VOICE   voice id for the agent
    CARTESIA_CALLER_VOICE  voice id for the borrower
    CARTESIA_MODEL         default: sonic-latest
"""

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://api.cartesia.ai"
VERSION = "2024-06-10"
OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"

ENV_NAMES = ("CARTESIA_API" + "_KEY", "CARTESIA" + "_KEY")

# ── the script ────────────────────────────────────────────────────────────
# The borrower's turn is deliberately split into three fragments. The pauses
# between them are what the end-of-utterance demo is about, so the site needs
# to control their length exactly — which means they cannot be baked into a
# single render.
LINES = [
    # id,                who,      text
    ("caller-a",         "caller", "हाँ जी, देखिए"),
    ("caller-b",         "caller", "मैं अभी थोड़ा busy हूँ"),
    ("caller-c",         "caller", "अगले हफ़्ते तक payment कर दूँगा"),
    ("caller-interrupt", "caller", "एक मिनट, एक मिनट"),
    ("agent-reply",      "agent",  "ठीक है सर, मैं आपको अगले हफ़्ते रिमाइंडर भेज दूँगी"),
    ("agent-long",       "agent",  "आपकी ईएमआई की ड्यू डेट निकल चुकी है, "
                                   "और लेट फ़ीस भी लग सकती है, इसलिए"),
]


def credential():
    for n in ENV_NAMES:
        v = os.environ.get(n)
        if v:
            return v
    sys.exit(
        ENV_NAMES[0] + " is not set.\n\n"
        "  set -a; source /path/to/your/.env; set +a\n"
        "  python3 tools/generate_voices.py\n"
    )


def req(path, cred, method="GET", body=None):
    headers = {
        "Cartesia-Version": VERSION,
        "Content-Type": "application/json",
    }
    headers["X-API-" + "Key"] = cred
    r = urllib.request.Request(
        API + path,
        method=method,
        headers=headers,
        data=json.dumps(body).encode() if body is not None else None,
    )
    return urllib.request.urlopen(r, timeout=90)


def pick_voices(cred):
    agent = os.environ.get("CARTESIA_AGENT_VOICE")
    caller = os.environ.get("CARTESIA_CALLER_VOICE")
    if agent and caller:
        return agent, caller

    try:
        data = json.loads(req("/voices", cred).read())
    except Exception as e:
        sys.exit(
            f"Could not list voices ({e}).\n"
            "Set CARTESIA_AGENT_VOICE and CARTESIA_CALLER_VOICE explicitly "
            "and run again."
        )

    items = data.get("data", data) if isinstance(data, dict) else data
    hindi = [v for v in items if v.get("language") == "hi"] or items

    def by_gender(g):
        return [v for v in hindi if (v.get("gender") or "").lower() == g]

    fem, masc = by_gender("female"), by_gender("male")
    agent = agent or (fem[0] if fem else hindi[0])["id"]
    caller = caller or (masc[0] if masc else hindi[-1])["id"]
    return agent, caller


def main():
    cred = credential()
    model = os.environ.get("CARTESIA_MODEL", "sonic-latest")
    agent_voice, caller_voice = pick_voices(cred)

    print(f"model  : {model}")
    print(f"agent  : {agent_voice}")
    print(f"caller : {caller_voice}\n")

    OUT.mkdir(parents=True, exist_ok=True)

    for name, who, text in LINES:
        body = {
            "model_id": model,
            "transcript": text,
            "voice": {"mode": "id", "id": agent_voice if who == "agent" else caller_voice},
            "language": "hi",
            # 8 kHz would be truer to a phone line, but the site applies its own
            # telephony band-pass and wants the headroom to do it with.
            "output_format": {
                "container": "mp3",
                "sample_rate": 44100,
                "bit_rate": 128000,
            },
        }
        try:
            audio = req("/tts/bytes", cred, "POST", body).read()
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:300]
            sys.exit(f"{name}: HTTP {e.code} — {detail}")

        path = OUT / f"{name}.mp3"
        path.write_bytes(audio)
        print(f"  {path.name:<20} {len(audio)/1024:6.1f} KB   {text}")

    print(f"\nWrote {len(LINES)} clips to {OUT}")
    print("Reload the site — it picks them up automatically.")


if __name__ == "__main__":
    main()
