"""Erzeugt die Grafik für Google Play (1024 × 500): Wortmarke, ein Satz und ein Ausschnitt eines Bildschirmfotos.

Aufruf: python scripts/play-grafik.py [bildschirmfoto.png]   (braucht Pillow; ohne Foto nur Wortmarke und Satz)
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WURZEL = Path(__file__).resolve().parent.parent
SCHRIFT = WURZEL / "node_modules" / "@expo-google-fonts" / "inter"
ZIEL = WURZEL / "fastlane" / "metadata" / "android" / "en-US" / "images" / "featureGraphic.png"

BREITE, HOEHE = 1024, 500
INDIGO = (79, 70, 229)
INDIGO_HELL = (199, 210, 254)
WEISS = (255, 255, 255)


def schrift(schnitt: str, groesse: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(SCHRIFT / schnitt / f"Inter_{schnitt}.ttf"), groesse)


def main() -> None:
    bild = Image.new("RGB", (BREITE, HOEHE), INDIGO)
    zeichnen = ImageDraw.Draw(bild)
    links = 72

    marke = schrift("700Bold", 112)
    zeichnen.text((links, 150), "mandari", font=marke, fill=WEISS)
    breite_marke = zeichnen.textlength("mandari", font=marke)
    zeichnen.text((links + breite_marke, 150), ".", font=marke, fill=INDIGO_HELL)

    satz = schrift("500Medium", 34)
    zeichnen.text((links + 4, 300), "Rat und Fraktion, auch offline", font=satz, fill=INDIGO_HELL)

    if len(sys.argv) > 1:
        foto = Image.open(sys.argv[1]).convert("RGB")
        # Telefonbild auf 400 px Breite, oben ab der Statusleiste, unten vom Rand beschnitten
        breite = 400
        hoehe = round(foto.height * breite / foto.width)
        foto = foto.resize((breite, hoehe), Image.Resampling.LANCZOS)
        x, y = BREITE - breite - 56, 56
        rahmen = Image.new("L", (breite, HOEHE - y), 0)
        ImageDraw.Draw(rahmen).rounded_rectangle((0, 0, breite - 1, HOEHE - y + 40), radius=28, fill=255)
        bild.paste(foto.crop((0, 0, breite, HOEHE - y)), (x, y), rahmen)

    ZIEL.parent.mkdir(parents=True, exist_ok=True)
    bild.save(ZIEL, optimize=True)
    print(ZIEL)


if __name__ == "__main__":
    main()
