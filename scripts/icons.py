"""Erzeugt App-Icons und Startbild aus der Wortmarke „m.“ von mandari (Pfade aus static/brand/favicon.svg).

Aufruf: python scripts/icons.py   (braucht Pillow)
"""

import re
from pathlib import Path

from PIL import Image, ImageDraw

M = "M128.0 0V-1118H406.0L421.0 -840H421.0Q425.0 -943 475.5 -1008.0Q526.0 -1073 594.0 -1104.0Q662.0 -1135 737.0 -1135Q858.0 -1135 932.0 -1058.5Q1006.0 -982 1041.0 -822H1041.0Q1031.0 -929 1087.5 -998.5Q1144.0 -1068 1221.5 -1101.5Q1299.0 -1135 1384.0 -1135Q1487.0 -1135 1567.5 -1090.0Q1648.0 -1045 1694.5 -960.5Q1741.0 -876 1741.0 -754V0H1441.0V-697Q1441.0 -792 1389.5 -838.0Q1338.0 -884 1263.0 -884Q1207.0 -884 1165.5 -859.5Q1124.0 -835 1101.5 -791.0Q1079.0 -747 1079.0 -688V0H789.0V-705Q789.0 -787 740.5 -835.5Q692.0 -884 615.0 -884Q562.0 -884 519.5 -860.0Q477.0 -836 452.5 -789.5Q428.0 -743 428.0 -676V0Z"
PUNKT = "M2159.8 19Q2086.8 19 2036.8000000000002 -30.5Q1986.8 -80 1986.8 -153Q1986.8 -226 2036.8000000000002 -275.0Q2086.8 -324 2159.8 -324Q2232.8 -324 2282.8 -275.0Q2332.8 -226 2332.8 -153Q2332.8 -80 2282.8 -30.5Q2232.8 19 2159.8 19Z"

INDIGO = (79, 70, 229)
INDIGO_HELL = (129, 140, 248)
WEISS = (255, 255, 255)

# Ausdehnung der Marke
X0, X1, Y0, Y1 = 128.0, 2332.8, -1135.0, 19.0


def punkte(pfad: str) -> list[tuple[float, float]]:
    teile = re.findall(r"[MVHLQZ]|-?\d+(?:\.\d+)?", pfad)
    i, x, y, aus = 0, 0.0, 0.0, []
    befehl = ""
    while i < len(teile):
        t = teile[i]
        if t in "MVHLQZ":
            befehl = t
            i += 1
            if befehl == "Z":
                continue
        zahlen = lambda n: [float(v) for v in teile[i : i + n]]  # noqa: E731
        if befehl in "ML":
            x, y = zahlen(2)
            i += 2
            aus.append((x, y))
        elif befehl == "H":
            (x,) = zahlen(1)
            i += 1
            aus.append((x, y))
        elif befehl == "V":
            (y,) = zahlen(1)
            i += 1
            aus.append((x, y))
        elif befehl == "Q":
            cx, cy, ex, ey = zahlen(4)
            i += 4
            for s in range(1, 13):
                u = s / 12
                aus.append(((1 - u) ** 2 * x + 2 * (1 - u) * u * cx + u * u * ex, (1 - u) ** 2 * y + 2 * (1 - u) * u * cy + u * u * ey))
            x, y = ex, ey
    return aus


def marke(groesse: int, anteil: float, hintergrund, buchstabe, punkt) -> Image.Image:
    """Marke mittig, Breite = anteil × groesse; 4fach gezeichnet und verkleinert (Kantenglättung)."""
    f = 4
    g = groesse * f
    bild = Image.new("RGBA", (g, g), hintergrund)
    zeichnen = ImageDraw.Draw(bild)
    skala = (g * anteil) / (X1 - X0)
    hoehe = (Y1 - Y0) * skala
    ox = (g - (X1 - X0) * skala) / 2 - X0 * skala
    oy = (g - hoehe) / 2 - Y0 * skala
    for pfad, farbe in ((M, buchstabe), (PUNKT, punkt)):
        zeichnen.polygon([(ox + px * skala, oy + py * skala) for px, py in punkte(pfad)], fill=farbe)
    return bild.resize((groesse, groesse), Image.LANCZOS)


def main() -> None:
    ziel = Path(__file__).resolve().parent.parent / "assets" / "images"
    ziel.mkdir(parents=True, exist_ok=True)
    # iOS: ohne Transparenz
    marke(1024, 0.66, INDIGO + (255,), WEISS, WEISS).convert("RGB").save(ziel / "icon.png")
    # Android adaptiv: Vordergrund in der sicheren Zone (66 % von 108 dp), Hintergrund einfarbig
    marke(1024, 0.44, (0, 0, 0, 0), WEISS, WEISS).save(ziel / "android-icon-foreground.png")
    Image.new("RGB", (1024, 1024), INDIGO).save(ziel / "android-icon-background.png")
    marke(1024, 0.44, (0, 0, 0, 0), WEISS, WEISS).save(ziel / "android-icon-monochrome.png")
    # Startbild: Marke in Indigo auf Weiß bzw. hell auf Dunkel (Hintergrund setzt app.config)
    marke(400, 0.9, (0, 0, 0, 0), INDIGO, INDIGO_HELL).save(ziel / "splash-icon.png")
    marke(400, 0.9, (0, 0, 0, 0), (165, 180, 252), (199, 210, 254)).save(ziel / "splash-icon-dark.png")
    marke(48, 0.8, INDIGO + (255,), WEISS, WEISS).save(ziel / "favicon.png")
    print("Icons geschrieben nach", ziel)


if __name__ == "__main__":
    main()
