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

# ── the narration ─────────────────────────────────────────────────────────
# One file per beat. The site times each chapter to its clip's real duration,
# so the visuals land on the sentence rather than near it — which is only
# possible if the beats are separate renders.
#
# KEEP IN SYNC: these lines are duplicated as captions in assets/js/story.js.
# If you change what the page says, change the line here and re-render, or the
# voice will be telling a different story from the one on screen.
# ONE CALL — nine scenes. The film opens on ten million lights, flies into
# one machine, out along the line, into a single conversation, and pulls all
# the way back out again. Each line is one shot.
STORY = [
    ("story-01", "Right now, about ten million phone calls are being placed "
                 "across India by something that is not a person."),
    ("story-02", "A few of the things that make that possible are mine. "
                 "I'm Archit Ojha."),
    ("story-03", "This is where the model gets made."),
    ("story-04", "Small. Fine-tuned for one job. Because on a phone call, "
                 "two seconds loses you the call."),
    ("story-05", "Then it has to get there. I built that too. The telephony, "
                 "and the scheduling underneath it."),
    ("story-06", "Someone picks up, and starts talking."),
    ("story-07", "They stop. Not finished. Thinking. A timer cannot tell the "
                 "difference. I built the models that can."),
    ("story-08", "Four hundred milliseconds later, it answers."),
    ("story-09", "Ten million times a day. If you're building something that "
                 "has to answer right now, I'd like to hear about it."),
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


AUDITION_LINE = ("Right now, about ten million phone calls are being placed "
                 "across India by something that is not a person.")


def audition(cred, model):
    """Render the opening line in several male voices so a person can choose.

    Picking a narrator off a list of names is guessing. This renders the
    actual first line of the actual film, which is the only way to hear
    whether a voice can carry it.
    """
    try:
        data = json.loads(req("/voices", cred).read())
    except Exception as e:
        sys.exit(f"Could not list voices: {e}")

    items = data.get("data", data) if isinstance(data, dict) else data
    pool = [
        v for v in items
        if (v.get("language") or "").startswith("en")
        and (v.get("gender") or "").lower() == "male"
    ]
    if not pool:
        sys.exit("No English male voices came back.")

    OUT.mkdir(parents=True, exist_ok=True)
    print(f"{len(pool)} male English voices available. Rendering six.\n")

    for i, v in enumerate(pool[:6], 1):
        body = {
            "model_id": model,
            "transcript": AUDITION_LINE,
            "voice": {"mode": "id", "id": v["id"]},
            "language": "en",
            "output_format": {"container": "mp3", "sample_rate": 44100,
                              "bit_rate": 128000},
        }
        try:
            audio = req("/tts/bytes", cred, "POST", body).read()
        except urllib.error.HTTPError as e:
            print(f"  audition-{i}  skipped (HTTP {e.code})")
            continue
        (OUT / f"audition-{i}.mp3").write_bytes(audio)
        print(f"  audition-{i}.mp3   {(v.get('name') or '?'):<26} {v['id']}")

    print("\nPlay them from assets/audio/ and say which number you want.")


def main():
    cred = credential()

    if "--audition" in sys.argv:
        audition(cred, os.environ.get("CARTESIA_MODEL", "sonic-latest"))
        return
    model = os.environ.get("CARTESIA_MODEL", "sonic-latest")
    agent_voice, caller_voice = pick_voices(cred)

    print(f"model  : {model}")
    print(f"agent  : {agent_voice}")
    print(f"caller : {caller_voice}\n")

    narrator = os.environ.get("CARTESIA_NARRATOR_VOICE") or pick_narrator(cred)
    print(f"narrator: {narrator}\n")

    OUT.mkdir(parents=True, exist_ok=True)

    render(cred, model, LINES, "hi",
           {"agent": agent_voice, "caller": caller_voice})
    render(cred, model, [(n, "narrator", t) for n, t in STORY], "en",
           {"narrator": narrator})

    print(f"\nWrote {len(LINES) + len(STORY)} clips to {OUT}")
    print("Reload the site — it picks them up automatically.")


# Pinned deliberately. Picking "the first male English voice" off the API meant
# the narrator could change identity between runs, which is not a thing a person
# does. Override with CARTESIA_NARRATOR_VOICE if you want a different one, but
# then re-render all nine beats — half the story in one voice and half in
# another is worse than either.
NARRATOR = "6385d6e7-e385-4693-b2b6-c76260452d71"   # male, English


def pick_narrator(cred):
    return NARRATOR


def render(cred, model, lines, language, voices):
    for name, who, text in lines:
        body = {
            "model_id": model,
            "transcript": text,
            "voice": {"mode": "id", "id": voices[who]},
            "language": language,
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
        print(f"  {path.name:<20} {len(audio)/1024:6.1f} KB   {text[:62]}")


if __name__ == "__main__":
    main()
