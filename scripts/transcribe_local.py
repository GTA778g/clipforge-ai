#!/usr/bin/env python3
"""
Local transcription with faster-whisper. Prints a single JSON object:

  {"language": "en", "segments": [{"start":0,"end":3.2,"text":"..."}],
   "words": [{"start":0,"end":0.4,"text":"Hello"}]}

Install once:  pip install faster-whisper
Run:           python3 transcribe_local.py --input audio.wav --model small
"""

import argparse
import json
import sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--model", default="small")
    ap.add_argument("--device", default="auto")
    ap.add_argument("--compute-type", default="int8")
    args = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except Exception as exc:  # noqa: BLE001
        print(
            "faster-whisper is not installed. Run: pip install faster-whisper\n"
            f"({exc})",
            file=sys.stderr,
        )
        return 2

    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)
    segments_iter, info = model.transcribe(
        args.input,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
    )

    segments = []
    words = []
    for seg in segments_iter:
        item = {"start": float(seg.start), "end": float(seg.end), "text": (seg.text or "").strip()}
        seg_words = []
        for w in seg.words or []:
            word = {"start": float(w.start), "end": float(w.end), "text": (w.word or "").strip()}
            words.append(word)
            seg_words.append(word)
        if seg_words:
            item["words"] = seg_words
        segments.append(item)

    payload = {"language": getattr(info, "language", None), "segments": segments, "words": words}
    json.dump(payload, sys.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
