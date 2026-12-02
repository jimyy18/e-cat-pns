"""Soal TIU figural berbasis SVG (dibuat terprogram).

Setiap soal menghasilkan:
- figureSvg  : SVG gambar soal (deret/matriks/contoh),
- figureAlt  : deskripsi teks gambar soal (untuk pembaca layar),
- options    : 5 opsi, masing-masing berisi SVG + teks alternatif.

Jawaban yang dapat dihitung (rotasi, jumlah titik, XOR garis, jaring-jaring kubus,
jumlah segitiga) diverifikasi dengan kode; opsi gambar dipastikan unik (tidak ada dua SVG identik).
Format hasil: dict {topic, difficulty, question, figureSvg, figureAlt, options:[(alt, svg)], correct, explanation}
"""
import math
from itertools import combinations

STROKE = "#1f2937"
ACCENT = "#1f2937"
CELL = 64
GAP = 12


# ----------------------------------------------------------------- primitif SVG
def svg_doc(width, height, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">'
            f'{body}</svg>')


def cell_frame(x=0, y=0, size=CELL):
    return f'<rect x="{x + 1}" y="{y + 1}" width="{size - 2}" height="{size - 2}" rx="6" fill="#fff" stroke="#94a3b8" stroke-width="1.5"/>'


def question_mark(x=0, y=0):
    return (cell_frame(x, y) + f'<text x="{x + CELL / 2}" y="{y + CELL / 2 + 11}" text-anchor="middle" '
            f'font-family="Arial, sans-serif" font-size="32" font-weight="700" fill="#64748b">?</text>')


def group(inner, x=0, y=0, transform=""):
    t = f"translate({x} {y})" + (f" {transform}" if transform else "")
    return f'<g transform="{t}">{inner}</g>'


def single(inner):
    """Satu sel gambar (untuk opsi)."""
    return svg_doc(CELL, CELL, cell_frame() + inner)


def sequence(cells, with_question=True):
    """Deret sel gambar mendatar, diakhiri tanda tanya."""
    n = len(cells) + (1 if with_question else 0)
    width = n * CELL + (n - 1) * GAP
    body = ""
    for i, inner in enumerate(cells):
        x = i * (CELL + GAP)
        body += cell_frame(x) + group(inner, x)
    if with_question:
        body += question_mark(len(cells) * (CELL + GAP))
    return svg_doc(width, CELL, body)


def labelled_row(parts):
    """parts: daftar ('cell', inner) | ('text', str) | ('q', None)."""
    width = 0
    body = ""
    for kind, value in parts:
        if kind == "text":
            body += (f'<text x="{width + 14}" y="{CELL / 2 + 8}" text-anchor="middle" font-family="Arial, sans-serif" '
                     f'font-size="22" font-weight="700" fill="#334155">{value}</text>')
            width += 28
        elif kind == "q":
            body += question_mark(width)
            width += CELL
        else:
            body += cell_frame(width) + group(value, width)
            width += CELL
        width += 6
    return svg_doc(width - 6, CELL, body)


def rotate(inner, angle):
    return f'<g transform="rotate({angle} 32 32)">{inner}</g>'


def mirror_h(inner):  # cermin terhadap sumbu vertikal (kiri-kanan tertukar)
    return f'<g transform="translate(64 0) scale(-1 1)">{inner}</g>'


def mirror_v(inner):  # cermin terhadap sumbu horizontal (atas-bawah tertukar)
    return f'<g transform="translate(0 64) scale(1 -1)">{inner}</g>'


def arrow(angle):
    body = (f'<line x1="32" y1="52" x2="32" y2="16" stroke="{STROKE}" stroke-width="4" stroke-linecap="round"/>'
            f'<polygon points="32,8 22,22 42,22" fill="{STROKE}"/>')
    return rotate(body, angle)


# Lengan tegak lebih panjang dan ujung kaki diberi titik agar setiap rotasi/pencerminan tampak berbeda.
SHAPE_L = (f'<path d="M22 10 V50 H38" fill="none" stroke="{STROKE}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
           f'<circle cx="46" cy="50" r="5" fill="{STROKE}"/>')
SHAPE_F = (f'<path d="M24 52 V12 H44 M24 30 H40" fill="none" stroke="{STROKE}" stroke-width="6" '
           f'stroke-linecap="round" stroke-linejoin="round"/>')
SHAPE_FLAG = (f'<line x1="20" y1="10" x2="20" y2="54" stroke="{STROKE}" stroke-width="4" stroke-linecap="round"/>'
              f'<polygon points="20,10 46,18 20,26" fill="{STROKE}"/><circle cx="20" cy="54" r="4" fill="{STROKE}"/>')


def polygon(sides, r=22, cx=32, cy=32, filled=False, stroke_width=3):
    if sides == 0:
        return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{STROKE if filled else "none"}" stroke="{STROKE}" stroke-width="{stroke_width}"/>'
    pts = []
    for k in range(sides):
        a = -math.pi / 2 + 2 * math.pi * k / sides
        pts.append(f"{cx + r * math.cos(a):.1f},{cy + r * math.sin(a):.1f}")
    return (f'<polygon points="{" ".join(pts)}" fill="{STROKE if filled else "none"}" stroke="{STROKE}" '
            f'stroke-width="{stroke_width}" stroke-linejoin="round"/>')


def square_shape(size, cx=32, cy=32, filled=False, stroke_width=3):
    h = size / 2
    return (f'<rect x="{cx - h}" y="{cy - h}" width="{size}" height="{size}" fill="{STROKE if filled else "none"}" '
            f'stroke="{STROKE}" stroke-width="{stroke_width}"/>')


def dots(count, cols=None, r=4.5, area=(12, 12, 52, 52)):
    cols = cols or math.ceil(math.sqrt(count))
    rows = math.ceil(count / cols)
    x0, y0, x1, y1 = area
    out = ""
    for i in range(count):
        row, col = divmod(i, cols)
        in_row = min(cols, count - row * cols)
        cx = (x0 + x1) / 2 + (col - (in_row - 1) / 2) * ((x1 - x0) / max(cols, 1))
        cy = (y0 + y1) / 2 + (row - (rows - 1) / 2) * ((y1 - y0) / max(rows, 1))
        out += f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{STROKE}"/>'
    return out


def small_shape(kind, cx, cy, size=12, filled=True):
    fill = STROKE if filled else "none"
    if kind == "circle":
        return f'<circle cx="{cx}" cy="{cy}" r="{size / 2}" fill="{fill}" stroke="{STROKE}" stroke-width="2"/>'
    if kind == "square":
        return (f'<rect x="{cx - size / 2}" y="{cy - size / 2}" width="{size}" height="{size}" fill="{fill}" '
                f'stroke="{STROKE}" stroke-width="2"/>')
    h = size * 0.9
    return (f'<polygon points="{cx},{cy - h / 2} {cx - size / 2},{cy + h / 2} {cx + size / 2},{cy + h / 2}" '
            f'fill="{fill}" stroke="{STROKE}" stroke-width="2"/>')


def shapes_in_row(kind, count, size=12, filled=True):
    spacing = 16
    start = 32 - (count - 1) * spacing / 2
    return "".join(small_shape(kind, start + i * spacing, 32, size, filled) for i in range(count))


GRID_CELLS = {  # posisi sel 3x3: (kolom, baris)
    "kiri atas": (0, 0), "tengah atas": (1, 0), "kanan atas": (2, 0),
    "kanan tengah": (2, 1), "kanan bawah": (2, 2), "tengah bawah": (1, 2),
    "kiri bawah": (0, 2), "kiri tengah": (0, 1), "tengah": (1, 1),
}
PERIMETER = ["kiri atas", "tengah atas", "kanan atas", "kanan tengah", "kanan bawah", "tengah bawah", "kiri bawah", "kiri tengah"]


def grid_with_dot(position):
    out = ""
    for i in range(1, 3):
        out += f'<line x1="{8 + i * 16}" y1="8" x2="{8 + i * 16}" y2="56" stroke="#cbd5e1" stroke-width="1.5"/>'
        out += f'<line x1="8" y1="{8 + i * 16}" x2="56" y2="{8 + i * 16}" stroke="#cbd5e1" stroke-width="1.5"/>'
    out += f'<rect x="8" y="8" width="48" height="48" fill="none" stroke="{STROKE}" stroke-width="2"/>'
    c, r = GRID_CELLS[position]
    out += f'<circle cx="{16 + c * 16}" cy="{16 + r * 16}" r="5.5" fill="{STROKE}"/>'
    return out


SEGMENTS = {
    "atas": (10, 10, 54, 10), "kanan": (54, 10, 54, 54), "bawah": (10, 54, 54, 54), "kiri": (10, 10, 10, 54),
    "diagonal turun": (10, 10, 54, 54), "diagonal naik": (10, 54, 54, 10), "tegak tengah": (32, 10, 32, 54), "mendatar tengah": (10, 32, 54, 32),
}
SEGMENT_ORDER = list(SEGMENTS)


def segments(names):
    out = '<rect x="10" y="10" width="44" height="44" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="3 3"/>'
    for name in SEGMENT_ORDER:
        if name in names:
            x1, y1, x2, y2 = SEGMENTS[name]
            out += f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{STROKE}" stroke-width="4" stroke-linecap="round"/>'
    return out


def seg_alt(names):
    return "Garis " + ", ".join(n for n in SEGMENT_ORDER if n in names)


def corner_square(corner, filled):
    pos = {"kiri atas": (12, 12), "kanan atas": (36, 12), "kanan bawah": (36, 36), "kiri bawah": (12, 36)}[corner]
    return (f'<rect x="8" y="8" width="48" height="48" fill="none" stroke="#94a3b8" stroke-width="1.5"/>'
            f'<rect x="{pos[0]}" y="{pos[1]}" width="16" height="16" fill="{STROKE if filled else "#fff"}" stroke="{STROKE}" stroke-width="2.5"/>')


def polyomino(cells):
    """Gambar jaring-jaring dari daftar sel (kolom, baris)."""
    max_c = max(c for c, _ in cells) + 1
    max_r = max(r for _, r in cells) + 1
    unit = min(54 / max_c, 54 / max_r)
    ox = (64 - unit * max_c) / 2
    oy = (64 - unit * max_r) / 2
    return "".join(
        f'<rect x="{ox + c * unit:.1f}" y="{oy + r * unit:.1f}" width="{unit:.1f}" height="{unit:.1f}" fill="#e2e8f0" stroke="{STROKE}" stroke-width="1.8"/>'
        for c, r in cells)


# ----------------------------------------------------------------- verifikasi
def folds_into_cube(cells):
    """Gulingkan kubus di atas jaring-jaring; valid bila keenam sel menempati enam sisi kubus yang berbeda."""
    cells = set(cells)
    start = next(iter(cells))
    # orientasi: sisi-sisi kubus (label 0..5) pada posisi bawah, atas, utara, selatan, timur, barat
    seen = {start: {"down": 0, "up": 1, "north": 2, "south": 3, "east": 4, "west": 5}}
    stack = [start]
    while stack:
        c, r = stack.pop()
        o = seen[(c, r)]
        moves = {
            (1, 0): {"down": o["east"], "east": o["up"], "up": o["west"], "west": o["down"], "north": o["north"], "south": o["south"]},
            (-1, 0): {"down": o["west"], "west": o["up"], "up": o["east"], "east": o["down"], "north": o["north"], "south": o["south"]},
            (0, 1): {"down": o["south"], "south": o["up"], "up": o["north"], "north": o["down"], "east": o["east"], "west": o["west"]},
            (0, -1): {"down": o["north"], "north": o["up"], "up": o["south"], "south": o["down"], "east": o["east"], "west": o["west"]},
        }
        for (dc, dr), new in moves.items():
            nxt = (c + dc, r + dr)
            if nxt in cells and nxt not in seen:
                seen[nxt] = new
                stack.append(nxt)
    return len(cells) == 6 and len(seen) == 6 and len({o["down"] for o in seen.values()}) == 6


def count_triangles(points, lines):
    """Hitung segitiga: tiga titik tidak segaris yang setiap pasangnya terletak pada satu garis yang sama."""
    def on_common_line(a, b):
        return any(a in line and b in line for line in lines)

    def collinear(a, b, c):
        return any(a in line and b in line and c in line for line in lines)

    return sum(1 for a, b, c in combinations(points, 3)
               if on_common_line(a, b) and on_common_line(b, c) and on_common_line(a, c) and not collinear(a, b, c))


def fig(difficulty, question, figure_svg, figure_alt, options, correct_alt, explanation):
    alts = [a for a, _ in options]
    svgs = [s for _, s in options]
    assert len(options) == 5 and len(set(alts)) == 5 and len(set(svgs)) == 5, ("opsi figural harus unik", question)
    assert correct_alt in alts, (question, correct_alt)
    for s in svgs + [figure_svg]:
        assert s.startswith("<svg") and "<script" not in s.lower()
    return {
        "topic": "Figural", "difficulty": difficulty, "question": question, "figureSvg": figure_svg, "figureAlt": figure_alt,
        "options": options, "correct": alts.index(correct_alt), "explanation": explanation,
    }


# ----------------------------------------------------------------- soal
DIRECTIONS = {0: "atas", 45: "kanan atas", 90: "kanan", 135: "kanan bawah", 180: "bawah", 225: "kiri bawah", 270: "kiri", 315: "kiri atas"}


def _items():
    q = []

    # 1. Rotasi panah 45° searah jarum jam
    seq = [0, 45, 90, 135]
    nxt = (seq[-1] + 45) % 360
    opts = [180, 225, 270, 45, 315]
    q.append(fig("easy", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([arrow(a) for a in seq]), "Deret panah: " + ", ".join(f"mengarah ke {DIRECTIONS[a]}" for a in seq) + ", lalu tanda tanya.",
                 [(f"Panah mengarah ke {DIRECTIONS[a]}", single(arrow(a))) for a in opts], f"Panah mengarah ke {DIRECTIONS[nxt]}",
                 "Panah berputar 45° searah jarum jam pada setiap langkah (atas → kanan atas → kanan → kanan bawah). Gambar berikutnya adalah panah yang mengarah ke bawah."))

    # 2. Bentuk L berputar 90° berlawanan arah jarum jam
    seq = [0, -90, -180]
    nxt = -270
    opts = [(nxt, False), (0, False), (-180, True), (-90, False), (nxt, True)]

    def l_alt(angle, mirrored):
        base = f"Bentuk L diputar {(-angle) % 360}° berlawanan arah jarum jam dari posisi awal"
        return base + (" lalu dicerminkan" if mirrored else "")

    def l_svg(angle, mirrored):
        shape = rotate(SHAPE_L, angle)
        return mirror_h(shape) if mirrored else shape

    q.append(fig("medium", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([l_svg(a, False) for a in seq]), "Deret bentuk L yang berputar 90° berlawanan arah jarum jam pada setiap langkah, lalu tanda tanya.",
                 [(l_alt(a, m), single(l_svg(a, m))) for a, m in opts], l_alt(nxt, False),
                 "Bentuk L berputar 90° berlawanan arah jarum jam pada setiap langkah. Setelah tiga langkah (0°, 90°, 180°), gambar berikutnya diputar 270° berlawanan arah jarum jam, tanpa dicerminkan."))

    # 3. Pencerminan kiri-kanan bentuk F
    opts = [("Bentuk F dicerminkan kiri-kanan", single(mirror_h(SHAPE_F))), ("Bentuk F diputar 180°", single(rotate(SHAPE_F, 180))),
            ("Bentuk F dicerminkan atas-bawah", single(mirror_v(SHAPE_F))), ("Bentuk F diputar 90° searah jarum jam", single(rotate(SHAPE_F, 90))),
            ("Bentuk F tanpa perubahan", single(SHAPE_F))]
    q.append(fig("easy", "Jika sebuah cermin diletakkan tegak di sebelah kanan gambar berikut, bayangan yang terbentuk adalah ...",
                 sequence([SHAPE_F], with_question=False), "Bentuk huruf F menghadap kanan.", opts, "Bentuk F dicerminkan kiri-kanan",
                 "Cermin tegak di sebelah kanan menukar sisi kiri dan kanan, tetapi tidak mengubah atas dan bawah. Garis mendatar F menjadi menghadap ke kiri, sedangkan posisinya tetap di bagian atas."))

    # 4. Rotasi 180° bentuk bendera
    opts = [("Bendera diputar 180°", single(rotate(SHAPE_FLAG, 180))), ("Bendera dicerminkan kiri-kanan", single(mirror_h(SHAPE_FLAG))),
            ("Bendera dicerminkan atas-bawah", single(mirror_v(SHAPE_FLAG))), ("Bendera diputar 90° searah jarum jam", single(rotate(SHAPE_FLAG, 90))),
            ("Bendera diputar 90° berlawanan arah jarum jam", single(rotate(SHAPE_FLAG, -90)))]
    q.append(fig("medium", "Gambar berikut diputar 180°. Hasil putarannya adalah ...",
                 sequence([SHAPE_FLAG], with_question=False), "Tiang bendera tegak di kiri, bendera segitiga di atas menghadap kanan, titik di kaki tiang.",
                 opts, "Bendera diputar 180°",
                 "Rotasi 180° membalik atas-bawah sekaligus kiri-kanan: bendera pindah ke bawah dan menghadap kiri, titik pindah ke atas, tiang berada di sisi kanan. Pencerminan saja hanya membalik salah satu arah."))

    # 5. Jumlah titik bertambah 2
    seq = [1, 3, 5, 7]
    nxt = seq[-1] + (seq[-1] - seq[-2])
    assert nxt == 9
    opts = [9, 8, 10, 11, 6]
    q.append(fig("easy", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([dots(n) for n in seq]), "Deret kotak berisi 1, 3, 5, dan 7 titik, lalu tanda tanya.",
                 [(f"{n} titik", single(dots(n))) for n in opts], f"{nxt} titik",
                 "Jumlah titik bertambah 2 pada setiap langkah: 1, 3, 5, 7, sehingga gambar berikutnya berisi 9 titik."))

    # 6. Jumlah sisi bertambah 1
    names = {3: "Segitiga", 4: "Segi empat", 5: "Segi lima", 6: "Segi enam", 7: "Segi tujuh", 8: "Segi delapan", 0: "Lingkaran"}
    seq = [3, 4, 5, 6]
    nxt = 7
    opts = [7, 8, 5, 0, 6]
    q.append(fig("easy", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([polygon(n) for n in seq]), "Deret segitiga, segi empat, segi lima, segi enam, lalu tanda tanya.",
                 [(names[n], single(polygon(n))) for n in opts], names[nxt],
                 "Banyak sisi bangun bertambah satu pada setiap langkah: 3, 4, 5, 6. Gambar berikutnya adalah bangun bersisi 7 (segi tujuh)."))

    # 7. Titik bergerak 3 sel searah jarum jam pada tepi kotak 3x3
    seq_pos = [PERIMETER[(3 * k) % 8] for k in range(3)]
    nxt = PERIMETER[(3 * 3) % 8]
    opts = [nxt, "kanan bawah", "tengah", "kiri tengah", "kanan atas"]
    q.append(fig("hard", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([grid_with_dot(p) for p in seq_pos]), "Kotak 3×3 dengan titik di sel " + ", lalu ".join(seq_pos) + ", lalu tanda tanya.",
                 [(f"Titik di sel {p}", single(grid_with_dot(p))) for p in opts], f"Titik di sel {nxt}",
                 f"Titik bergerak 3 sel searah jarum jam di sepanjang tepi kotak: {seq_pos[0]} → {seq_pos[1]} → {seq_pos[2]}. Tiga sel berikutnya dari {seq_pos[2]} adalah sel {nxt}."))

    # 8. Matriks 3x3: baris = bentuk, kolom = jumlah
    kinds = ["circle", "triangle", "square"]
    kind_name = {"circle": "lingkaran", "triangle": "segitiga", "square": "persegi"}
    body = ""
    size = 3 * CELL + 2 * 8
    for r, kind in enumerate(kinds):
        for c in range(3):
            x, y = c * (CELL + 8), r * (CELL + 8)
            if (r, c) == (2, 2):
                body += question_mark(x, y)
            else:
                body += cell_frame(x, y) + group(shapes_in_row(kind, c + 1), x, y)
    matrix = svg_doc(size, size, body)
    opts = [("square", 3), ("square", 2), ("triangle", 3), ("circle", 3), ("square", 4)]
    q.append(fig("medium", "Perhatikan matriks gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 matrix, "Matriks 3×3. Baris pertama: 1, 2, 3 lingkaran. Baris kedua: 1, 2, 3 segitiga. Baris ketiga: 1 persegi, 2 persegi, tanda tanya.",
                 [(f"{n} {kind_name[k]}", single(shapes_in_row(k, n))) for k, n in opts], "3 persegi",
                 "Setiap baris memuat bentuk yang sama, sedangkan jumlah bentuk bertambah dari kiri ke kanan (1, 2, 3). Sel kosong berada di baris persegi, kolom ketiga, sehingga isinya 3 persegi."))

    # 9. Gambar yang berbeda: rotasi vs pencerminan
    opts = [("Bentuk F diputar 90°", single(rotate(SHAPE_F, 90))), ("Bentuk F diputar 180°", single(rotate(SHAPE_F, 180))),
            ("Bentuk F dicerminkan lalu diputar 90°", single(rotate(mirror_h(SHAPE_F), 90))),
            ("Bentuk F diputar 270°", single(rotate(SHAPE_F, 270))), ("Bentuk F posisi awal", single(SHAPE_F))]
    q.append(fig("hard", "Empat dari lima gambar berikut adalah bentuk yang sama dalam posisi diputar. Gambar yang BERBEDA adalah ...",
                 sequence([SHAPE_F], with_question=False), "Contoh bentuk huruf F.", opts, "Bentuk F dicerminkan lalu diputar 90°",
                 "Empat gambar diperoleh hanya dengan memutar bentuk F (0°, 90°, 180°, 270°). Satu gambar merupakan hasil pencerminan, sehingga tidak dapat diperoleh dengan rotasi saja."))

    # 10. Analogi gambar
    a_fig = labelled_row([("cell", shapes_in_row("triangle", 1, 20, False)), ("text", ":"), ("cell", shapes_in_row("triangle", 2, 14, True)),
                          ("text", "="), ("cell", shapes_in_row("square", 1, 20, False)), ("text", ":"), ("q", None)])
    opts = [("Dua persegi hitam", single(shapes_in_row("square", 2, 14, True))), ("Satu persegi hitam", single(shapes_in_row("square", 1, 20, True))),
            ("Dua persegi putih", single(shapes_in_row("square", 2, 14, False))), ("Dua segitiga hitam", single(shapes_in_row("triangle", 2, 14, True))),
            ("Tiga persegi hitam", single(shapes_in_row("square", 3, 12, True)))]
    q.append(fig("medium", "Perhatikan hubungan gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 a_fig, "Satu segitiga putih berbanding dua segitiga hitam, sama dengan satu persegi putih berbanding tanda tanya.",
                 opts, "Dua persegi hitam",
                 "Pada pasangan pertama, satu bangun putih berubah menjadi dua bangun yang sama berwarna hitam. Dengan aturan yang sama, satu persegi putih menjadi dua persegi hitam."))

    # 11. Tukar bangun luar dan dalam
    def nested(outer, inner):
        o = {"circle": polygon(0, 24), "square": square_shape(44), "triangle": polygon(3, 27, cy=36)}[outer]
        i = {"circle": small_shape("circle", 32, 36 if outer == "triangle" else 32, 14, False),
             "square": small_shape("square", 32, 36 if outer == "triangle" else 32, 13, False),
             "triangle": small_shape("triangle", 32, 32, 15, False)}[inner]
        return o + i

    nm = {"circle": "lingkaran", "square": "persegi", "triangle": "segitiga"}
    a_fig = labelled_row([("cell", nested("circle", "square")), ("text", ":"), ("cell", nested("square", "circle")),
                          ("text", "="), ("cell", nested("triangle", "circle")), ("text", ":"), ("q", None)])
    opts = [("circle", "triangle"), ("triangle", "circle"), ("circle", "square"), ("square", "triangle"), ("triangle", "square")]
    q.append(fig("medium", "Perhatikan hubungan gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 a_fig, "Lingkaran berisi persegi berbanding persegi berisi lingkaran, sama dengan segitiga berisi lingkaran berbanding tanda tanya.",
                 [(f"{nm[o].capitalize()} besar berisi {nm[i]} kecil", single(nested(o, i))) for o, i in opts],
                 "Lingkaran besar berisi segitiga kecil",
                 "Bangun di luar dan bangun di dalam bertukar tempat. Segitiga berisi lingkaran menjadi lingkaran berisi segitiga."))

    # 12. Penggabungan garis: garis yang sama dihilangkan (XOR)
    g1 = {"atas", "kiri", "diagonal turun"}
    g2 = {"atas", "kanan", "diagonal turun", "mendatar tengah"}
    xor = g1 ^ g2
    assert xor == {"kiri", "kanan", "mendatar tengah"}
    cand = [xor, g1 | g2, g1 & g2, {"kiri", "kanan"}, xor | {"atas"}]
    a_fig = labelled_row([("cell", segments(g1)), ("text", "+"), ("cell", segments(g2)), ("text", "="), ("q", None)])
    q.append(fig("hard", "Gambar ketiga diperoleh dengan menggabungkan gambar pertama dan kedua. Garis yang terdapat pada KEDUA gambar dihilangkan, sedangkan garis yang hanya ada pada salah satu gambar tetap dipertahankan. Hasilnya adalah ...",
                 a_fig, f"Gambar pertama: {seg_alt(g1).lower()}. Gambar kedua: {seg_alt(g2).lower()}.",
                 [(seg_alt(c), single(segments(c))) for c in cand], seg_alt(xor),
                 "Garis atas dan diagonal turun ada pada kedua gambar sehingga dihilangkan. Garis yang tersisa: kiri (gambar 1), kanan dan mendatar tengah (gambar 2)."))

    # 13. Jumlah titik = jumlah sisi
    def poly_dots(sides, n_dots):
        shape = polygon(sides, 26, filled=False, stroke_width=2.5)
        return shape + dots(n_dots, cols=3, r=3, area=(22, 24, 42, 44))

    examples = [(3, 3), (4, 4), (5, 5)]
    a_fig = sequence([poly_dots(s, d) for s, d in examples], with_question=False)
    cand = [(6, 6), (6, 5), (4, 3), (3, 4), (5, 6)]
    valid = [c for c in cand if c[0] == c[1]]
    assert valid == [(6, 6)]
    q.append(fig("medium", "Ketiga gambar berikut mengikuti satu aturan yang sama. Gambar yang juga mengikuti aturan tersebut adalah ...",
                 a_fig, "Segitiga berisi 3 titik, segi empat berisi 4 titik, segi lima berisi 5 titik.",
                 [(f"{names[s]} berisi {d} titik", single(poly_dots(s, d))) for s, d in cand], "Segi enam berisi 6 titik",
                 "Aturannya: banyak titik di dalam bangun sama dengan banyak sisi bangun. Hanya segi enam berisi 6 titik yang memenuhi aturan tersebut."))

    # 14. Jaring-jaring kubus
    nets = {
        "Pola salib (1-4-1)": [(1, 0), (0, 1), (1, 1), (2, 1), (3, 1), (1, 2)],
        "Persegi panjang 2 × 3": [(0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (2, 1)],
        "Enam persegi dalam satu baris": [(i, 0) for i in range(6)],
        "Lima persegi sebaris dengan satu persegi di atas": [(i, 1) for i in range(5)] + [(2, 0)],
        "Empat persegi sebaris dengan dua persegi bersebelahan di atas": [(0, 1), (1, 1), (2, 1), (3, 1), (0, 0), (1, 0)],
    }
    valid = [name for name, cells in nets.items() if folds_into_cube(cells)]
    assert valid == ["Pola salib (1-4-1)"], valid
    q.append(fig("medium", "Manakah di antara gambar berikut yang merupakan jaring-jaring kubus?",
                 svg_doc(CELL, CELL, cell_frame() + f'<rect x="10" y="20" width="30" height="30" fill="#fff" stroke="{STROKE}" stroke-width="2"/>'
                         f'<path d="M10 20 L22 10 H52 L40 20 Z M40 20 L52 10 V40 L40 50 Z" fill="#e2e8f0" stroke="{STROKE}" stroke-width="2" stroke-linejoin="round"/>'),
                 "Gambar sebuah kubus.",
                 [(name, single(polyomino(cells))) for name, cells in nets.items()], "Pola salib (1-4-1)",
                 "Jaring-jaring kubus harus dapat dilipat menjadi enam sisi tanpa ada sisi yang bertumpuk. Pola 1-4-1 (salib) memenuhi syarat. Persegi panjang 2 × 3, enam persegi sebaris, lima persegi sebaris, dan pola dengan dua persegi bersebelahan di sisi yang sama selalu menghasilkan sisi yang bertumpuk."))

    # 15. Menghitung segitiga
    apex = "P"
    base = ["B0", "B1", "B2", "B3", "B4"]
    lines = [set(base)] + [{apex, b} for b in base]
    total = count_triangles([apex] + base, lines)
    assert total == 10
    bx = [8 + i * 37 for i in range(5)]
    body = f'<polygon points="82,8 {bx[0]},92 {bx[-1]},92" fill="none" stroke="{STROKE}" stroke-width="2.5" stroke-linejoin="round"/>'
    for x in bx[1:-1]:
        body += f'<line x1="82" y1="8" x2="{x}" y2="92" stroke="{STROKE}" stroke-width="2.5"/>'
    tri_fig = svg_doc(164, 100, body)

    def number_svg(n):
        return single(f'<text x="32" y="43" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="{STROKE}">{n}</text>')

    q.append(fig("hard", "Banyak segitiga yang terdapat pada gambar berikut adalah ...", tri_fig,
                 "Sebuah segitiga besar dengan tiga garis dari puncak ke alas, sehingga alas terbagi menjadi empat bagian.",
                 [(f"{n} segitiga", number_svg(n)) for n in (10, 4, 6, 8, 12)], f"{total} segitiga",
                 "Setiap segitiga terbentuk dari titik puncak dan dua titik pada alas. Alas memiliki 5 titik (2 ujung + 3 titik potong), sehingga banyak segitiga = C(5,2) = 10. Rinciannya: 4 segitiga kecil, 3 gabungan dua, 2 gabungan tiga, dan 1 segitiga besar."))

    # 16. Posisi berpindah searah jarum jam + warna berselang
    corners = ["kiri atas", "kanan atas", "kanan bawah", "kiri bawah"]
    seq = [(corners[k % 4], k % 2 == 0) for k in range(3)]
    nxt = (corners[3], False)
    cand = [nxt, (corners[3], True), (corners[0], False), (corners[2], False), (corners[1], True)]

    def corner_alt(corner, filled):
        return f"Persegi {'hitam' if filled else 'putih'} di pojok {corner}"

    q.append(fig("hard", "Perhatikan deret gambar berikut. Gambar yang tepat untuk menggantikan tanda tanya adalah ...",
                 sequence([corner_square(c, f) for c, f in seq]),
                 "Deret: " + ", ".join(corner_alt(c, f).lower() for c, f in seq) + ", lalu tanda tanya.",
                 [(corner_alt(c, f), single(corner_square(c, f))) for c, f in cand], corner_alt(*nxt),
                 "Ada dua pola sekaligus. Posisi persegi kecil berpindah searah jarum jam (kiri atas → kanan atas → kanan bawah → kiri bawah), dan warnanya berselang hitam-putih. Gambar keempat: persegi putih di pojok kiri bawah."))
    return q


FIGURAL = _items()
