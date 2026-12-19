# Third-Party Notices

ClipForge AI is original work by its author (MIT license, see LICENSE). It depends on the following third-party open-source components, which remain under their own licenses. You must comply with their licenses when redistributing/running.

| Component | Use | License | Source |
|---|---|---|---|
| Next.js / React / React DOM | Web app framework | MIT | https://github.com/vercel/next.js |
| ffmpeg / ffprobe | Video/audio processing | LGPL/GPL (depends on build) | https://ffmpeg.org |
| yt-dlp | Link/video ingestion | Unlicense | https://github.com/yt-dlp/yt-dlp |
| faster-whisper | Local transcription | MIT | https://github.com/SYSTRAN/faster-whisper |
| CTranslate2 | Whisper inference backend | MIT | https://github.com/OpenNMT/CTranslate2 |
| OpenCV (opencv-python-headless) | Face-tracked reframing | Apache-2.0 | https://github.com/opencv/opencv-python |
| NumPy | Numeric ops for reframing | BSD-3-Clause | https://numpy.org |
| DejaVu Sans (fonts-dejavu-core) | Caption font rendering | Bitstream Vera / DejaVu license | https://dejavu-fonts.github.io |
| lucide-react | Icons | ISC | https://github.com/lucide-icons/lucide |
| clsx | Classnames utility | MIT | https://github.com/lukeed/clsx |
| zod | Schema validation | MIT | https://github.com/colinhacks/zod |

Notes:
- ffmpeg is distributed by system packages / Docker base image; this package does not bundle ffmpeg binaries except via the Dockerfile instructions.
- YouTube/Instagram/Facebook/WhatsApp are trademarks of their respective owners. ClipForge is not affiliated with or endorsed by YouTube/Meta/WhatsApp.
- Users supply their own API keys and must follow each provider's terms of service.
