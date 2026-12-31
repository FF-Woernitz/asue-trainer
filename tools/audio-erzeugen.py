"""Erzeugt die Sprachclips mit Piper. Nur nötig, wenn sich content/satzbausteine.json ändert.

  node tools/bausteine-liste.mjs > bausteine.json
  python tools/audio-erzeugen.py bausteine.json <Ordner mit .onnx-Stimmen> [nur diese Stimme]

Benötigt: pip install piper-tts lameenc numpy onnx
Einmalig, damit Kerstin Lautgrenzen liefert:
  python -m piper.patch_voice_with_alignment <Ordner>/de_DE-kerstin-low.onnx
"""
import json, re, sys, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np, lameenc
from piper_tts import PiperVoice, SynthesisConfig

HIER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Modell und Sprechtempo. tief und hoch werden im Trainer langsamer oder schneller abgespielt, das gleicht die Länge hier aus.
STIMMEN = {"thorsten": ("de_DE-thorsten-medium.onnx", .95), "tief": ("de_DE-thorsten-medium.onnx", .83), "hoch": ("de_DE-thorsten-medium.onnx", 1.08), "kerstin": ("de_DE-kerstin-low.onnx", .95)}
# Notrufe spricht dieselbe Person aufgeregt
NOTRUF, NOTMODELL = ("mayday", "not_", "lage_not"), "de_DE-thorsten_emotional-medium.onnx"
liste = json.load(open(sys.argv[1], encoding="utf-8"))
ordner = sys.argv[2]
nur = sys.argv[3] if len(sys.argv) > 3 else None
RATE = 16000
# Piper liest das Wort sonst als "Maidäi". So geschrieben stimmt der Klang.
LAUTE = {"mayday": "Mäjday"}

def lautschrift(text): return re.sub("|".join(LAUTE), lambda m: LAUTE[m[0].lower()], text, flags=re.I)

def trimme(x, rate):
    laut = np.where(np.abs(x) > 0.012)[0]
    if len(laut) == 0: return x
    a, e = max(0, laut[0] - int(.02 * rate)), min(len(x), laut[-1] + int(.05 * rate))
    return x[a:e]

def sprich(stimme, text, tempo=0.95, sprecher=None):
    cfg = SynthesisConfig(speaker_id=sprecher, length_scale=tempo, noise_scale=0.4, noise_w_scale=0.3)
    return trimme(np.concatenate([c.audio_float_array for c in stimme.synthesize(lautschrift(text), cfg)]), stimme.config.sample_rate)

def aus_satz(stimme, wort):
    """Kerstin verschluckt einzelne kurze Wörter. Im Satz gesprochen und an den Lautgrenzen herausgeschnitten sind sie klar."""
    cfg = SynthesisConfig(length_scale=1.2, noise_scale=0.4, noise_w_scale=0.3)
    c, = stimme.synthesize(f"Jawohl, {lautschrift(wort)}, jawohl.", cfg, include_alignments=True)
    if not c.phoneme_alignments: raise SystemExit("Stimme ohne Lautgrenzen, siehe Kopf dieser Datei")
    x, rate, pos, kommas = c.audio_float_array, stimme.config.sample_rate, 0, []
    for q in c.phoneme_alignments:
        if q.phoneme == ",": kommas.append((pos, pos + q.num_samples))
        pos += q.num_samples
    # Der Ausklang reicht in die Kommapause hinein, sonst wird aus "bar" ein "bei"
    y = x[kommas[0][1]:kommas[1][0] + int(.07 * rate)].copy(); f = int(.01 * rate)
    y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y

def clip(stimme, text, im_satz, tempo, sprecher=None):
    rate = stimme.config.sample_rate
    x = aus_satz(stimme, text.strip(" .")) if im_satz else sprich(stimme, text, tempo, sprecher)
    n = int(len(x) * RATE / rate)
    if rate != RATE:
        f = np.fft.rfft(x); g = np.fft.rfftfreq(len(x), 1 / rate); f[g > 7600] = 0
        x = np.interp(np.arange(n) * rate / RATE, np.arange(len(x)), np.fft.irfft(f, len(x)))
    # Gleiche Lautheit für alle Clips, sonst sind Zahlen leiser als Sätze
    rms = np.sqrt(np.mean(x ** 2)); x = np.clip(x * (0.11 / max(rms, 1e-4)), -0.97, 0.97)
    enc = lameenc.Encoder(); enc.set_bit_rate(40); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2); enc.silence()
    mp3 = enc.encode((x * 32767).astype(np.int16).tobytes()) + enc.flush()
    return bytes(mp3), round(len(x) / RATE * 1000)

def stimme_bauen(eintrag):
    name, (datei, tempo) = eintrag
    v = PiperVoice.load(os.path.join(ordner, datei)); not_v = PiperVoice.load(os.path.join(ordner, NOTMODELL)); aufgeregt = not_v.config.speaker_id_map["surprised"]
    daten, index = b"", {}
    for k, text in liste[name].items():
        if name != "kerstin" and k.startswith(NOTRUF): mp3, ms = clip(not_v, text, False, tempo * 1.15, aufgeregt)
        else: mp3, ms = clip(v, text, name == "kerstin" and " " not in text.strip() and len(text) <= 12, tempo)
        index[k] = [len(daten), len(mp3), ms]; daten += mp3
    open(os.path.join(HIER, "public", "audio", name + ".bin"), "wb").write(daten)
    print(name, len(index), "Clips", len(daten) // 1024, "KB")
    return name, index

with ThreadPoolExecutor(3) as pool:
    ergebnis = dict(pool.map(stimme_bauen, [s for s in STIMMEN.items() if nur in (None, s[0])]))
ziel = os.path.join(HIER, "content", "audio-index.json")
if nur: ergebnis = {**json.load(open(ziel, encoding="utf-8")), **ergebnis}
json.dump(ergebnis, open(ziel, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
