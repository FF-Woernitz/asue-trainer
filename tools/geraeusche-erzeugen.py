"""Baut public/audio/geraeusche.bin und content/geraeusche.json aus freien Aufnahmen.

  python tools/geraeusche-erzeugen.py <Ordner mit den MP3 von bigsoundbank.com> <Ordner mit .onnx-Stimmen>

Benötigt: pip install piper-tts lameenc numpy av
Die Nummern sind die von bigsoundbank.com (CC0), siehe CREDITS.md. Martinshorn und Brandrauschen
sind berechnet, die Hilferufe kommen aus Piper.
"""
import io, json, os, sys
import av, lameenc, numpy as np
from piper_tts import PiperVoice, SynthesisConfig

HIER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUELLEN, STIMMEN = sys.argv[1], sys.argv[2]
RATE = 24000
zufall = np.random.default_rng(112)

def lade(quelle, von=0.0, bis=1e9):
    teile = []
    c = av.open(quelle); r = av.AudioResampler("flt", "mono", RATE); n = 0
    for f in c.decode(audio=0):
        for q in r.resample(f):
            z = q.to_ndarray().ravel(); teile.append(z); n += len(z)
        if n > bis * RATE: break
    return np.concatenate(teile)[int(von * RATE):int(min(bis, n / RATE) * RATE)].astype(np.float64)

def datei(nr, von, bis): return lade(os.path.join(QUELLEN, f"{nr}.mp3"), von, bis)
def band(x, tief, hoch):
    f = np.fft.rfft(x); g = np.fft.rfftfreq(len(x), 1 / RATE)
    f *= 1 / np.sqrt(1 + (tief / np.maximum(g, 1)) ** 4) / np.sqrt(1 + (g / hoch) ** 4)
    return np.fft.irfft(f, len(x))
def pegel(x, ziel_db, spitze=0.95):
    """Auf gleiche Lautheit bringen. Weicher Deckel statt harter Kante."""
    x = x * (10 ** (ziel_db / 20) / max(np.sqrt(np.mean(x ** 2)), 1e-6))
    return np.tanh(x / spitze) * spitze
def blende(x, ein=0.01, aus=0.08):
    x = x.copy(); a, b = int(ein * RATE), int(aus * RATE)
    x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b); return x
def hall(x, sek, anteil):
    n = int(sek * RATE); h = zufall.standard_normal(n) * np.exp(-np.arange(n) / n * 6.5); h /= np.sqrt(np.sum(h ** 2))
    m = len(x) + n; return np.pad(x, (0, n)) * (1 - anteil) + np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(h, m), m) * anteil
def tempo(x, faktor): return np.interp(np.arange(0, len(x) - 1, faktor), np.arange(len(x)), x)

def brandrauschen(sek):
    """Tiefes Fauchen eines Vollbrands: gefiltertes Rauschen mit langsamen Schwankungen."""
    n = int(sek * RATE); r = band(zufall.standard_normal(n), 40, 380)
    welle = band(zufall.standard_normal(n), 0.3, 5); welle /= np.abs(welle).max()
    return r / np.sqrt(np.mean(r ** 2)) * (0.7 + 0.6 * welle)

def feuer():
    x = datei("0987", 4, 26)
    return pegel(pegel(x, -20) + pegel(brandrauschen(len(x) / RATE + 1)[:len(x)], -25), -20)

def horn():
    """Martinshorn, Tonfolge a' und d'', kommt näher und fährt vorbei."""
    n = int(11 * RATE); t = np.arange(n) / RATE
    ort = (t - 7.2) * 13; abstand = np.sqrt(ort ** 2 + 18 ** 2); naehe = 18 / abstand
    f = np.where((t / 0.72).astype(int) % 2 == 0, 440.0, 585.0); f = np.convolve(f, np.ones(240) / 240, "same") * (1 - np.gradient(abstand, t) / 343)
    p = 2 * np.pi * np.cumsum(f) / RATE; x = np.zeros(n)
    for k, a in enumerate([1, .8, .95, .6, .5, .36, .25, .17, .11, .07], 1): x += a * np.sin(k * p + k * .7) + a * .6 * np.sin(k * p * 1.006)
    return blende(hall(band(x * naehe, 250, 4200), 0.9, 0.45)[:n], 1.2, 2.5)

def ruf(stimme, sprecher, text, hoeher):
    """Hilferuf: höher, gepresst und mit etwas Hall, wie von einem Fenster gegenüber."""
    cfg = SynthesisConfig(speaker_id=sprecher, length_scale=1.15, noise_scale=0.7, noise_w_scale=0.8)
    x = np.concatenate([c.audio_float_array for c in stimme.synthesize(text, cfg)]).astype(np.float64)
    r = stimme.config.sample_rate * hoeher; x = np.interp(np.arange(0, len(x) - 1, r / RATE), np.arange(len(x)), x)
    laut = np.where(np.abs(x) > 0.02)[0]; x = x[laut[0]:laut[-1]]
    x = band(np.tanh(pegel(x, -12) * 5), 500, 4500)
    return blende(hall(x, 0.7, 0.35), 0.01, 0.3)

ker = PiperVoice.load(os.path.join(STIMMEN, "de_DE-kerstin-low.onnx")); emo = PiperVoice.load(os.path.join(STIMMEN, "de_DE-thorsten_emotional-medium.onnx"))
wuetend, erschrocken = emo.config.speaker_id_map["angry"], emo.config.speaker_id_map["surprised"]

# Schleifen laufen nahtlos, Einzelgeräusche werden zwischendurch eingestreut
SCHLEIFEN = {
    "motor": lambda: datei("1145", 5, 21), "pumpe": lambda: datei("0967", 5, 21), "feuer": feuer, "wasser": lambda: band(datei("0507", 3, 17), 180, 9000),
    "luefter": lambda: datei("0174", 3, 15), "menge": lambda: datei("2969", 10, 34),
}
EINZELN = {
    "horn": horn, "saege": lambda: blende(datei("0983", 16, 24), 0.6, 1.0), "glas": lambda: blende(datei("0148", 0, 1.6), 0.003, 0.4), "glas2": lambda: blende(datei("0771", 0.1, 2.0), 0.003, 0.4),
    "balken": lambda: blende(tempo(datei("2854", 0, 1.2), 0.55), 0.004, 0.5),
    "schrei1": lambda: blende(hall(datei("1150", 0.1, 2.0), 0.6, 0.3)), "schrei2": lambda: blende(hall(datei("1228", 0, 2.3), 0.6, 0.3)), "schrei3": lambda: blende(hall(datei("1148", 1.0, 3.4), 0.6, 0.3)),
    "schrei4": lambda: blende(hall(datei("2361", 0, 1.1), 0.6, 0.3)),
    "hilfe1": lambda: ruf(ker, None, "Hilfe! Hilfe! Wir sind hier oben!", 1.12), "hilfe2": lambda: ruf(emo, erschrocken, "Hallo! Hier oben! Hilfe!", 1.18),
    "hilfe3": lambda: ruf(emo, wuetend, "Hilfe! Wir kommen hier nicht raus!", 1.12), "hilfe4": lambda: ruf(ker, None, "Helft uns! Bitte, schnell!", 1.18),
}

daten, index = b"", {}
for name, bau in {**SCHLEIFEN, **EINZELN}.items():
    x = pegel(bau(), -20 if name in SCHLEIFEN else -17); schleife = 0
    if name in SCHLEIFEN:
        # Ende in den Anfang überblenden, dann an beiden Seiten etwas Vorrat, damit die MP3-Ränder nicht stören
        b = int(0.8 * RATE); w = np.linspace(0, np.pi / 2, b); k = x[:-b].copy(); k[:b] = k[:b] * np.sin(w) + x[-b:] * np.cos(w)
        schleife = round(len(k) / RATE * 1000); v = int(0.3 * RATE); x = np.concatenate([k[-v:], k, k[:v]])
    enc = lameenc.Encoder(); enc.set_bit_rate(48); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2); enc.silence()
    mp3 = bytes(enc.encode((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
    index[name] = [len(daten), len(mp3), round(len(x) / RATE * 1000), schleife]; daten += mp3
    print(f"{name:8} {len(x) / RATE:5.1f} s {len(mp3) // 1024:4} KB")
open(os.path.join(HIER, "public", "audio", "geraeusche.bin"), "wb").write(daten)
json.dump(index, open(os.path.join(HIER, "content", "geraeusche.json"), "w", encoding="utf-8"), separators=(",", ":"))
print("gesamt", len(daten) // 1024, "KB")
