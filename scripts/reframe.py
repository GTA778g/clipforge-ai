#!/usr/bin/env python3
"""
Face-aware vertical reframe.

Reads a slice of the source video, finds the most interesting subject with a
Haar face detector, crops a 9:16 window around it (smoothed, with a dead zone so
the camera does not jitter) and streams raw frames into ffmpeg while copying the
original audio.

Usage:
  python3 reframe.py --input in.mp4 --output out.mp4 --start 12.5 --duration 45 \
      --width 1080 --height 1920 --fps 30 --mode face
"""

import argparse
import json
import subprocess
import sys

def log(msg):
    print(f"[reframe] {msg}", file=sys.stderr, flush=True)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--duration", type=float, required=True)
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--fps", type=float, default=30.0)
    ap.add_argument("--mode", choices=["face", "center"], default="face")
    args = ap.parse_args()

    try:
        import cv2  # noqa: F401
        import numpy as np
    except Exception as exc:
        log(f"opencv/numpy missing: {exc}")
        return 2

    cap = cv2.VideoCapture(args.input)
    if not cap.isOpened():
        log("could not open input")
        return 3

    src_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    src_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    if src_w <= 0 or src_h <= 0:
        log("invalid source size")
        return 3

    start = max(0.0, args.start)
    cap.set(cv2.CAP_PROP_POS_MSEC, start * 1000.0)

    out_w, out_h = args.width, args.height
    target_ratio = out_w / out_h  # 0.5625

    # Crop window inside the source frame, then scale to the output.
    if src_w / src_h > target_ratio:
        crop_h = src_h
        crop_w = int(round(src_h * target_ratio))
    else:
        crop_w = src_w
        crop_h = int(round(src_w / target_ratio))
    crop_w = max(2, min(crop_w, src_w))
    crop_h = max(2, min(crop_h, src_h))

    cascade = None
    if args.mode == "face":
        path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        cascade = cv2.CascadeClassifier(path)
        if cascade.empty():
            log("haar cascade unavailable, using center crop")
            cascade = None

    center_x = src_w / 2.0
    center_y = src_h / 2.0
    smooth_x = center_x
    smooth_y = center_y

    ffmpeg = subprocess.Popen(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "rawvideo", "-pix_fmt", "bgr24",
            "-s", f"{out_w}x{out_h}", "-framerate", f"{src_fps:.6f}", "-i", "-",
            "-ss", f"{start:.3f}", "-t", f"{args.duration:.3f}", "-i", args.input,
            "-map", "0:v:0", "-map", "1:a:0?",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", "-shortest", args.output,
        ],
        stdin=subprocess.PIPE,
    )

    frames_written = 0
    frames_read = 0
    max_frames = int(args.duration * src_fps) + 2
    proc_every = 4

    while frames_read < max_frames:
        ok, frame = cap.read()
        if not ok:
            break
        frames_read += 1

        if cascade is not None and frames_read % proc_every == 0:
            small = cv2.resize(frame, (src_w // 4, src_h // 4)) if src_w > 480 else frame
            gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
            faces = cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(24, 24))
            if len(faces):
                # Prefer the largest face, weighted towards the middle of the frame.
                best = None
                best_score = -1.0
                scale = src_w / small.shape[1]
                for (x, y, w, h) in faces:
                    cx = (x + w / 2.0) * scale
                    cy = (y + h / 2.0) * scale
                    size = w * h
                    central = 1.0 - abs(cx - src_w / 2.0) / (src_w / 2.0)
                    score = size * (0.6 + 0.4 * central)
                    if score > best_score:
                        best_score = score
                        best = (cx, cy)
                if best:
                    center_x, center_y = best

        # Exponential smoothing + dead zone to avoid jitter.
        if abs(center_x - smooth_x) > src_w * 0.012:
            smooth_x += (center_x - smooth_x) * 0.18
        if abs(center_y - smooth_y) > src_h * 0.012:
            smooth_y += (center_y - smooth_y) * 0.18

        x0 = int(round(smooth_x - crop_w / 2.0))
        y0 = int(round(smooth_y - crop_h / 2.0))
        x0 = max(0, min(x0, src_w - crop_w))
        y0 = max(0, min(y0, src_h - crop_h))

        crop = frame[y0:y0 + crop_h, x0:x0 + crop_w]
        if crop.shape[1] != out_w or crop.shape[0] != out_h:
            crop = cv2.resize(crop, (out_w, out_h), interpolation=cv2.INTER_AREA)

        try:
            ffmpeg.stdin.write(crop.tobytes())
            frames_written += 1
        except (BrokenPipeError, OSError):
            break

        if frames_read % int(src_fps * 10) == 0:
            log(f"{frames_read} frames read")

    cap.release()
    try:
        ffmpeg.stdin.close()
    except Exception:
        pass
    code = ffmpeg.wait()
    log(f"done: {frames_written} frames, ffmpeg exit {code}")
    return 0 if code == 0 else code


if __name__ == "__main__":
    sys.exit(main())
