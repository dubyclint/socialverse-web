"""
Viorp language-detection worker (Chasi task 6).

Contract (Postgres RPCs, service-role only — see db-group10-rendering-engine.sql):
  claim_language_detection_jobs(p_limit int) -> [{post_id, media_urls, content, language_tag}]
  complete_language_detection(p_post uuid, p_detected text, p_confidence numeric,
                              p_universal boolean, p_error text)

Pipeline per post:
  1. FFmpeg extracts 16 kHz mono audio (videos) and 3 frames (videos/images).
  2. Silero VAD gatekeeper: no speech -> universal audio, skip transcription.
  3. faster-whisper language ID on speech.
  4. PaddleOCR reads burned-in text from frames.
  5. FastText lid.176 classifies caption + OCR text.
  Speech wins when confident (>= 0.6); otherwise text; otherwise unverifiable.
"""
import ipaddress, os, socket, subprocess, tempfile, time, traceback
from urllib.parse import urlparse
import requests

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
VIDEO_EXT = (".mp4", ".mov", ".webm", ".m4v", ".mkv", ".3gp")
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".webp", ".heic")

# Media is only fetched from our own storage hosts (comma-separated MEDIA_HOSTS, default: the Supabase host).
MEDIA_HOSTS = {h.strip().lower() for h in os.environ.get("MEDIA_HOSTS", urlparse(SUPABASE_URL).hostname or "").split(",") if h.strip()}

_models = {}

def rpc(name, payload):
    r = requests.post(f"{SUPABASE_URL}/rest/v1/rpc/{name}", json=payload, headers=HEADERS, timeout=60)
    r.raise_for_status()
    return r.json() if r.content else None

def model(name):
    if name in _models:
        return _models[name]
    if name == "vad":
        from silero_vad import load_silero_vad
        _models[name] = load_silero_vad()
    elif name == "whisper":
        from faster_whisper import WhisperModel
        _models[name] = WhisperModel(os.environ.get("WHISPER_MODEL", "small"), device="cpu", compute_type="int8")
    elif name == "ocr":
        from paddleocr import PaddleOCR
        _models[name] = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
    elif name == "fasttext":
        import fasttext
        _models[name] = fasttext.load_model(os.environ.get("FASTTEXT_MODEL", "/app/lid.176.ftz"))
    return _models[name]

def ff(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True, timeout=180)

def safe_media_url(url):
    u = urlparse(url)
    host = (u.hostname or "").lower()
    if u.scheme != "https" or host not in MEDIA_HOSTS:
        raise ValueError(f"media host not allowed: {host}")
    for info in socket.getaddrinfo(host, 443):
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise ValueError("media host resolves to a private address")
    return url

def download(url, folder):
    url = safe_media_url(url)
    path = os.path.join(folder, "src" + os.path.splitext(url.split("?")[0])[1][:6])
    with requests.get(url, stream=True, timeout=120, allow_redirects=False) as r:
        r.raise_for_status()
        with open(path, "wb") as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    return path

def speech_language(wav):
    from silero_vad import read_audio, get_speech_timestamps
    audio = read_audio(wav, sampling_rate=16000)
    stamps = get_speech_timestamps(audio, model("vad"), sampling_rate=16000)
    speech_s = sum(s["end"] - s["start"] for s in stamps) / 16000
    if speech_s < 1.5:
        return None, 0.0, True  # gatekeeper: music / ambient only
    _, info = model("whisper").transcribe(wav, beam_size=1, without_timestamps=True)
    return info.language, float(info.language_probability), False

def ocr_text(frames):
    out = []
    for fr in frames:
        for block in model("ocr").ocr(fr, cls=True) or []:
            for line in block or []:
                if line and line[1] and float(line[1][1]) >= 0.7:
                    out.append(line[1][0])
    return " ".join(out)

def text_language(text):
    text = " ".join(text.split())
    if len(text) < 12:
        return None, 0.0
    labels, probs = model("fasttext").predict(text, k=1)
    return labels[0].replace("__label__", ""), float(probs[0])

def process(job):
    urls = job.get("media_urls") or []
    caption = job.get("content") or ""
    detected, conf, universal = None, 0.0, False
    with tempfile.TemporaryDirectory() as tmp:
        frames = []
        video = next((u for u in urls if u.lower().split("?")[0].endswith(VIDEO_EXT)), None)
        image = next((u for u in urls if u.lower().split("?")[0].endswith(IMAGE_EXT)), None)
        if video:
            src = download(video, tmp)
            wav = os.path.join(tmp, "a.wav")
            try:
                ff("-i", src, "-vn", "-ac", "1", "-ar", "16000", "-t", "120", wav)
                detected, conf, universal = speech_language(wav)
            except subprocess.CalledProcessError:
                universal = True  # no audio track
            ff("-i", src, "-vf", "fps=1/3,scale=960:-1", "-frames:v", "3", os.path.join(tmp, "f%d.jpg"))
            frames = sorted(os.path.join(tmp, f) for f in os.listdir(tmp) if f.startswith("f"))
        elif image:
            frames = [download(image, tmp)]
        if not detected or conf < 0.6:
            text = caption + " " + (ocr_text(frames) if frames else "")
            t_lang, t_conf = text_language(text)
            if t_lang and t_conf > conf:
                detected, conf = t_lang, t_conf
    rpc("complete_language_detection", {"p_post": job["post_id"], "p_detected": detected, "p_confidence": round(conf, 4), "p_universal": universal, "p_error": None})

def main():
    poll, batch = int(os.environ.get("POLL_SECONDS", 15)), int(os.environ.get("BATCH", 3))
    while True:
        try:
            jobs = rpc("claim_language_detection_jobs", {"p_limit": batch}) or []
        except Exception as e:  # network / DB hiccup: back off
            print("claim failed:", e); time.sleep(poll); continue
        for job in jobs:
            try:
                process(job)
            except Exception as e:
                traceback.print_exc()
                try:
                    rpc("complete_language_detection", {"p_post": job["post_id"], "p_detected": None, "p_confidence": 0, "p_universal": False, "p_error": str(e)[:500]})
                except Exception:
                    pass
        if not jobs:
            time.sleep(poll)

if __name__ == "__main__":
    main()
