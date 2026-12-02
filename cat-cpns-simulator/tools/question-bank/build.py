"""Membangun data/twk.json, data/tiu.json, data/tkp.json, dan data/question-metadata.json.

Jalankan dari root proyek:  python3 tools/question-bank/build.py
Skrip bersifat deterministik (seed tetap) sehingga hasil build selalu sama.

Catatan penting: seluruh soal adalah soal latihan buatan penyusun, BUKAN soal resmi BKN.
"""
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import base_bank  # noqa: E402
from figural import FIGURAL  # noqa: E402
from tiu_extra import TIU_EXTRA, SOURCE as TIU_SOURCE  # noqa: E402
from tkp_extra_a import PELAYANAN, JEJARING, SOSIAL, TEKNOLOGI  # noqa: E402
from tkp_extra_b import PROFESIONALISME, ADAPTASI, INTEGRITAS  # noqa: E402
from twk_extra import TWK_EXTRA  # noqa: E402

ROOT = HERE.parent.parent
OUT = ROOT / "data"
LETTERS = "ABCDE"
APPROVED, NEEDS_REVIEW = "approved", "needs_review"

TARGETS = {
    "TWK": {"Nasionalisme": 30, "Integritas": 30, "Bela Negara": 30, "Pilar Negara": 35, "Bahasa Negara": 25},
    "TIU": {"Analogi verbal": 25, "Silogisme": 25, "Analitis": 25, "Numerik": 35, "Deret angka": 25,
            "Perbandingan kuantitatif": 20, "Figural": 20},
    "TKP": {"Pelayanan Publik": 40, "Jejaring Kerja": 30, "Sosial Budaya": 30, "Teknologi Informasi": 30,
            "Profesionalisme": 35, "Adaptasi": 25, "Integritas": 35},
}

# Sumber untuk 30 soal TWK awal (urutan sesuai base_bank.TWK).
UUD = "UUD NRI Tahun 1945"
BASE_TWK_SOURCES = [
    "Pembukaan UUD NRI Tahun 1945 alinea keempat",
    "Kakawin Sutasoma karya Mpu Tantular; PP Nomor 66 Tahun 1951 tentang Lambang Negara",
    f"{UUD} Pasal 1 ayat (3)",
    f"{UUD} Pasal 3 ayat (1)",
    "Pancasila sila keempat (Pembukaan UUD NRI Tahun 1945)",
    "Keputusan Presiden Nomor 24 Tahun 2016 tentang Hari Lahir Pancasila",
    "Sejarah Kongres Pemuda II, 27–28 Oktober 1928",
    "Keputusan Presiden Nomor 316 Tahun 1959 (Hari Kebangkitan Nasional); sejarah Budi Utomo",
    "Materi wawasan kebangsaan (konsep nasionalisme)",
    "Materi wawasan kebangsaan (konsep chauvinisme)",
    "Sejarah peristiwa Rengasdengklok, 16 Agustus 1945",
    "Sejarah penyusunan naskah Proklamasi Kemerdekaan Indonesia",
    "Materi integritas dan antikorupsi (konsep integritas)",
    "UU Nomor 31 Tahun 1999 jo. UU Nomor 20 Tahun 2001, Pasal 12C",
    "Prinsip pengelolaan konflik kepentingan dalam pengadaan barang/jasa pemerintah",
    "UU Nomor 20 Tahun 2023 tentang ASN (nilai dasar ASN); SE Menteri PANRB Nomor 20 Tahun 2021",
    "Prinsip pelaporan pelanggaran (whistleblowing) di instansi pemerintah",
    "UU Nomor 28 Tahun 1999 Pasal 1 angka 5",
    f"{UUD} Pasal 27 ayat (3)",
    "UU Nomor 23 Tahun 2019 tentang PSDN untuk Pertahanan Negara, Pasal 7 ayat (3)",
    "UU Nomor 23 Tahun 2019 tentang PSDN untuk Pertahanan Negara (bela negara nonfisik)",
    "Keputusan Presiden Nomor 28 Tahun 2006 tentang Hari Bela Negara",
    "Materi wawasan kebangsaan (ancaman nonmiliter)",
    f"{UUD} Pasal 30 ayat (2)",
    f"{UUD} Pasal 36",
    "UU Nomor 24 Tahun 2009 tentang Bendera, Bahasa, dan Lambang Negara, serta Lagu Kebangsaan",
    "Kamus Besar Bahasa Indonesia (KBBI)",
    "Kaidah kalimat efektif bahasa Indonesia",
    "UU Nomor 24 Tahun 2009 Pasal 25–29 (fungsi bahasa negara)",
    "Ejaan Bahasa Indonesia yang Disempurnakan (EYD) Edisi V",
]
assert len(BASE_TWK_SOURCES) == len(base_bank.TWK) == 30

TKP_SOURCE = "Penyusunan mandiri; bobot 1–5 adalah penilaian penyusun berdasarkan nilai dasar ASN (bukan kunci resmi BKN)"
BASE_TIU_SOURCE = "Penyusunan mandiri; jawaban diperiksa ulang secara manual"


def normalize(text):
    return re.sub(r"\s+", " ", text.strip().lower())


def tokens(text):
    return set(re.findall(r"[a-z0-9]+", text.lower()))


# --------------------------------------------------------------------------- penyusunan soal
def binary_question(category, qid, topic, difficulty, question, options, correct, explanation, source, status, figure=None):
    item = {"id": qid, "category": category, "topic": topic, "difficulty": difficulty, "question": question}
    if figure:
        item["figure"] = figure
    item["options"] = [{"id": LETTERS[i], "text": text, "isCorrect": i == correct} for i, text in enumerate(options)]
    item.update({"explanation": explanation, "source": source, "reviewStatus": status})
    return item


def rebalance(options, correct, target):
    """Memindahkan jawaban benar ke posisi target dengan menukar dua opsi (opsi lain tetap)."""
    options = list(options)
    options[correct], options[target] = options[target], options[correct]
    return options, target


def build_twk():
    out = []
    for i, (row, source) in enumerate(zip(base_bank.TWK, BASE_TWK_SOURCES)):
        topic, diff, q, opts, correct, expl = row[:6]
        out.append(binary_question("TWK", f"TWK-{i + 1:03d}", topic, diff, q, opts, correct, expl, source, APPROVED,
                                   row[6] if len(row) > 6 else None))
    for k, (topic, diff, q, opts, correct, expl, source, status) in enumerate(TWK_EXTRA):
        opts, correct = rebalance(opts, correct, k % 5)
        out.append(binary_question("TWK", f"TWK-{len(out) + 1:03d}", topic, diff, q, opts, correct, expl, source, status))
    return out


def build_tiu():
    out = []
    for i, row in enumerate(base_bank.TIU):
        topic, diff, q, opts, correct, expl = row[:6]
        out.append(binary_question("TIU", f"TIU-{i + 1:03d}", topic, diff, q, opts, correct, expl, BASE_TIU_SOURCE, APPROVED,
                                   row[6] if len(row) > 6 else None))
    slot = 0
    for topic, diff, q, opts, correct, expl in TIU_EXTRA:
        if topic != "Perbandingan kuantitatif":  # opsi PK memiliki urutan baku sehingga tidak ditukar
            opts, correct = rebalance(opts, correct, slot % 5)
            slot += 1
        out.append(binary_question("TIU", f"TIU-{len(out) + 1:03d}", topic, diff, q, opts, correct, expl, TIU_SOURCE, APPROVED))
    for k, f in enumerate(FIGURAL):
        options, correct = rebalance(f["options"], f["correct"], (k + 2) % 5)
        out.append({
            "id": f"TIU-{len(out) + 1:03d}", "category": "TIU", "topic": "Figural", "difficulty": f["difficulty"],
            "question": f["question"], "figureSvg": f["figureSvg"], "figureAlt": f["figureAlt"],
            "options": [{"id": LETTERS[i], "text": alt, "svg": svg, "isCorrect": i == correct} for i, (alt, svg) in enumerate(options)],
            "explanation": f["explanation"],
            "source": "Penyusunan mandiri; gambar SVG dibuat terprogram dan jawaban diverifikasi oleh skrip build",
            "reviewStatus": APPROVED,
        })
    return out


def build_tkp():
    out = []
    for i, (topic, diff, q, opts, expl) in enumerate(base_bank.TKP):
        topic = "Jejaring Kerja" if topic == "Kerja Sama" else topic  # topik Kerja Sama tidak ada di target baru
        out.append({"id": f"TKP-{i + 1:03d}", "category": "TKP", "topic": topic, "difficulty": diff, "question": q,
                    "options": [{"id": LETTERS[j], "text": t, "score": s} for j, (t, s) in enumerate(opts)],
                    "explanation": expl, "source": TKP_SOURCE, "reviewStatus": APPROVED})
    rng = random.Random(2026)
    groups = [("Pelayanan Publik", PELAYANAN), ("Jejaring Kerja", JEJARING), ("Sosial Budaya", SOSIAL),
              ("Teknologi Informasi", TEKNOLOGI), ("Profesionalisme", PROFESIONALISME), ("Adaptasi", ADAPTASI),
              ("Integritas", INTEGRITAS)]
    counter = 0
    for topic, rows in groups:
        for diff, q, ranked, expl in rows:
            assert len(ranked) == 5 and len(set(ranked)) == 5, q
            scored = list(zip(ranked, [5, 4, 3, 2, 1]))
            best_pos = counter % 5
            counter += 1
            rest = scored[1:]
            rng.shuffle(rest)
            rest.insert(best_pos, scored[0])
            out.append({"id": f"TKP-{len(out) + 1:03d}", "category": "TKP", "topic": topic, "difficulty": diff, "question": q,
                        "options": [{"id": LETTERS[j], "text": t, "score": s} for j, (t, s) in enumerate(rest)],
                        "explanation": expl, "source": TKP_SOURCE, "reviewStatus": APPROVED})
    return out


# --------------------------------------------------------------------------- validasi
def validate(bank):
    problems = []
    all_ids = set()
    seen_keys = {}
    for category, items in bank.items():
        for q in items:
            label = q["id"]
            if label in all_ids:
                problems.append(f"{label}: id duplikat")
            all_ids.add(label)
            for field in ("question", "explanation", "topic", "source"):
                if not str(q.get(field, "")).strip():
                    problems.append(f"{label}: {field} kosong")
            if q["difficulty"] not in ("easy", "medium", "hard"):
                problems.append(f"{label}: difficulty tidak valid")
            if q["reviewStatus"] not in (APPROVED, NEEDS_REVIEW):
                problems.append(f"{label}: reviewStatus tidak valid")
            if q["topic"] not in TARGETS[category]:
                problems.append(f"{label}: topik {q['topic']} di luar daftar")
            opts = q["options"]
            if len(opts) != 5 or [o["id"] for o in opts] != list(LETTERS):
                problems.append(f"{label}: opsi harus 5 (A–E)")
            texts = [re.sub(r"\s+", " ", o["text"].strip()) for o in opts]  # peka huruf kapital (soal ejaan)
            if len(set(texts)) != 5:
                problems.append(f"{label}: teks opsi duplikat")
            if category == "TKP":
                scores = sorted(o.get("score") for o in opts)
                if scores != [1, 2, 3, 4, 5]:
                    problems.append(f"{label}: bobot TKP harus permutasi 1–5, ditemukan {scores}")
                if any("isCorrect" in o for o in opts):
                    problems.append(f"{label}: TKP tidak boleh memiliki isCorrect")
            else:
                if sum(o.get("isCorrect") is True for o in opts) != 1:
                    problems.append(f"{label}: harus tepat satu jawaban benar")
            for svg in [q.get("figureSvg")] + [o.get("svg") for o in opts]:
                if svg is not None and (not svg.startswith("<svg") or "<script" in svg.lower() or re.search(r"\son\w+=", svg)):
                    problems.append(f"{label}: SVG tidak aman/valid")
            key = normalize(q["question"]) + "|" + (q.get("figure") or "") + "|" + (q.get("figureSvg") or "")
            if key in seen_keys:
                problems.append(f"{label}: duplikat dengan {seen_keys[key]}")
            seen_keys[key] = label
    return problems


def near_duplicates(bank, threshold=0.8):
    """Deteksi soal yang sangat mirip (Jaccard token teks soal + jawaban kunci) antarsoal non-figural."""
    found = []
    for category, items in bank.items():
        sigs = []
        for q in items:
            if q.get("figureSvg"):
                continue
            key_opt = next((o["text"] for o in q["options"] if o.get("isCorrect") or o.get("score") == 5), "")
            stem = q["question"].replace("Hubungan yang tepat antara P dan Q adalah ...", "")
            sigs.append((q["id"], tokens(stem + " " + key_opt) - {"p", "q"}))
        for i in range(len(sigs)):
            for j in range(i + 1, len(sigs)):
                a, b = sigs[i][1], sigs[j][1]
                if a and b and len(a & b) / len(a | b) >= threshold:
                    found.append((sigs[i][0], sigs[j][0], round(len(a & b) / len(a | b), 2)))
    return found


def main():
    bank = {"TWK": build_twk(), "TIU": build_tiu(), "TKP": build_tkp()}
    problems = validate(bank)
    dups = near_duplicates(bank)

    print("=== Distribusi per topik ===")
    ok = True
    for category, items in bank.items():
        counts = Counter(q["topic"] for q in items)
        print(f"{category}: {len(items)}")
        for topic, target in TARGETS[category].items():
            flag = "OK" if counts[topic] == target else "SELISIH"
            ok &= counts[topic] == target
            print(f"   {topic:<26}{counts[topic]:>4} / {target:<4}{flag}")

    total = sum(len(v) for v in bank.values())
    print(f"TOTAL: {total}")
    print(f"Masalah validasi: {len(problems)}")
    for p in problems:
        print("  -", p)
    print(f"Kemiripan tinggi (>= 0.8): {len(dups)}")
    for d in dups:
        print("  -", d)

    # Statistik posisi kunci dan panjang opsi
    for category, items in bank.items():
        pos = Counter(next(i for i, o in enumerate(q["options"]) if o.get("isCorrect") or o.get("score") == 5) for q in items)
        print(f"Posisi kunci/bobot 5 {category}: " + ", ".join(f"{LETTERS[k]}={pos[k]}" for k in range(5)))
    tkp_longest = sum(1 for q in bank["TKP"] if max(q["options"], key=lambda o: len(o["text"]))["score"] == 5)
    print(f"TKP: opsi bobot 5 merupakan opsi terpanjang pada {tkp_longest}/{len(bank['TKP'])} soal")

    review = [q for items in bank.values() for q in items if q["reviewStatus"] == NEEDS_REVIEW]
    print(f"needs_review: {len(review)}")
    for q in review:
        print(f"  - {q['id']} ({q['topic']}): {q['question'][:90]}")

    if problems or dups or not ok or total != 550:
        print("BUILD GAGAL: perbaiki masalah di atas.")
        sys.exit(1)

    files = {"TWK": "twk.json", "TIU": "tiu.json", "TKP": "tkp.json"}
    for category, name in files.items():
        (OUT / name).write_text(json.dumps(bank[category], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    metadata = {
        "schemaVersion": 2,
        "disclaimer": "Soal latihan buatan penyusun untuk simulasi pribadi. Bukan soal resmi BKN dan bukan bocoran soal ujian.",
        "generator": "tools/question-bank/build.py",
        "totals": {c: len(v) for c, v in bank.items()} | {"ALL": total},
        "topics": {c: dict(Counter(q["topic"] for q in v)) for c, v in bank.items()},
        "difficulty": {c: dict(Counter(q["difficulty"] for q in v)) for c, v in bank.items()},
        "reviewStatus": dict(Counter(q["reviewStatus"] for v in bank.values() for q in v)),
        "needsReview": [{"id": q["id"], "topic": q["topic"], "source": q["source"]} for q in review],
        "fields": {
            "source": "Rujukan yang dipakai penyusun untuk memverifikasi soal.",
            "reviewStatus": "approved = sudah diverifikasi penyusun; needs_review = perlu dicek ulang dengan sumber primer.",
            "figureSvg": "Gambar soal figural (SVG inline, tanpa script).",
            "figureAlt": "Deskripsi teks gambar soal untuk pembaca layar.",
            "options[].svg": "Gambar opsi figural (SVG); options[].text menjadi teks alternatifnya.",
        },
    }
    (OUT / "question-metadata.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Build selesai: data/twk.json, data/tiu.json, data/tkp.json, data/question-metadata.json")


if __name__ == "__main__":
    main()
