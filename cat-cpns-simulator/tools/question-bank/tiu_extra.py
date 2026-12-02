"""Soal TIU tambahan (non-figural). Setiap soal berbasis hitungan/logika diverifikasi dengan kode:
- numerik/deret/perbandingan kuantitatif: jawaban dihitung ulang dan dicocokkan (assert),
- analitis: diselesaikan dengan brute force untuk memastikan jawaban tunggal.
Format hasil: (topic, difficulty, question, [5 opsi], indeks_benar, pembahasan)
"""
from fractions import Fraction
from itertools import permutations, product
from math import comb, perm, gcd, lcm, isqrt

SOURCE = "Penyusunan mandiri; jawaban diverifikasi otomatis oleh skrip build"


def item(topic, difficulty, question, options, answer, explanation, computed=None):
    assert len(options) == 5 and len(set(options)) == 5, ("opsi harus 5 dan unik", question)
    assert answer in options, ("jawaban tidak ada di opsi", question, answer)
    if computed is not None:
        assert str(computed) == answer, ("hasil hitung tidak cocok", question, computed, answer)
    return (topic, difficulty, question, options, options.index(answer), explanation)


def rp(value):
    return "Rp" + f"{int(value):,}".replace(",", ".")


def unique(solutions, label):
    assert len(solutions) == 1, (label, len(solutions), solutions[:3])
    return solutions[0]


# ============================ ANALOGI VERBAL (20) ============================
ANALOGI = [
    item("Analogi verbal", "easy", "Sinonim kata AKURAT adalah ...", ["Cepat", "Tepat", "Lambat", "Ragu", "Kasar"], "Tepat",
         "Akurat berarti teliti, saksama, dan tepat. Sinonim yang paling sesuai adalah \"tepat\"."),
    item("Analogi verbal", "medium", "Sinonim kata ABSURD adalah ...", ["Mustahil", "Abstrak", "Lucu", "Rumit", "Samar"], "Mustahil",
         "Absurd berarti tidak masuk akal atau mustahil. Abstrak berarti tidak berwujud, sehingga maknanya berbeda."),
    item("Analogi verbal", "easy", "Sinonim kata KONKRET adalah ...", ["Nyata", "Kuat", "Padat", "Keras", "Utuh"], "Nyata",
         "Konkret berarti nyata, berwujud, dan dapat dilihat atau diraba."),
    item("Analogi verbal", "hard", "Sinonim kata RESIPROKAL adalah ...", ["Berulang", "Timbal balik", "Berlawanan", "Bertahap", "Sepihak"], "Timbal balik",
         "Resiprokal berarti berbalasan atau timbal balik. Sepihak justru merupakan lawan katanya."),
    item("Analogi verbal", "medium", "Sinonim kata NISCAYA adalah ...", ["Mungkin", "Pasti", "Barangkali", "Semoga", "Jarang"], "Pasti",
         "Niscaya berarti tentu atau pasti. Mungkin dan barangkali menyatakan ketidakpastian."),
    item("Analogi verbal", "easy", "Antonim kata SEMENTARA adalah ...", ["Sebentar", "Permanen", "Singkat", "Sejenak", "Kini"], "Permanen",
         "Sementara berarti tidak tetap. Lawan katanya adalah permanen atau tetap."),
    item("Analogi verbal", "medium", "Antonim kata KONVENSIONAL adalah ...", ["Tradisional", "Lazim", "Modern", "Kuno", "Umum"], "Modern",
         "Konvensional berarti berdasarkan kebiasaan atau tradisional. Lawan katanya adalah modern (inkonvensional). Tradisional, lazim, dan umum bermakna serupa dengan konvensional."),
    item("Analogi verbal", "easy", "Antonim kata PROLOG adalah ...", ["Dialog", "Monolog", "Epilog", "Katalog", "Analog"], "Epilog",
         "Prolog adalah bagian pembuka; epilog adalah bagian penutup."),
    item("Analogi verbal", "easy", "Antonim kata OPTIMISTIS adalah ...", ["Realistis", "Pesimistis", "Idealis", "Agresif", "Antusias"], "Pesimistis",
         "Optimistis berarti berpengharapan baik; lawannya pesimistis. Bentuk baku kata sifatnya adalah optimistis dan pesimistis."),
    item("Analogi verbal", "hard", "Antonim kata SPORADIS adalah ...", ["Jarang", "Acak", "Rutin", "Langka", "Terpencil"], "Rutin",
         "Sporadis berarti terjadi sekali-sekali atau tidak tentu. Lawan katanya adalah rutin, yaitu terjadi secara teratur. Jarang dan langka bermakna serupa dengan sporadis."),
    item("Analogi verbal", "medium", "KATA : HURUF = ... : ...",
         ["Kalimat : Kata", "Buku : Penulis", "Huruf : Abjad", "Paragraf : Halaman", "Kata : Makna"], "Kalimat : Kata",
         "Kata tersusun atas huruf; kalimat tersusun atas kata. Hubungannya adalah keseluruhan dan unsur penyusunnya."),
    item("Analogi verbal", "medium", "HUJAN DERAS : BANJIR = ... : ...",
         ["Kemarau panjang : Kekeringan", "Air : Sungai", "Banjir : Hujan", "Panas : Dingin", "Awan : Langit"], "Kemarau panjang : Kekeringan",
         "Hujan deras dapat menyebabkan banjir; kemarau panjang dapat menyebabkan kekeringan. Hubungannya adalah sebab dan akibat. \"Banjir : Hujan\" urutannya terbalik."),
    item("Analogi verbal", "medium", "HANGAT : PANAS = SEJUK : ...", ["Dingin", "Segar", "Sepoi", "Lembap", "Terik"], "Dingin",
         "Hangat adalah tingkat yang lebih rendah dari panas; sejuk adalah tingkat yang lebih rendah dari dingin. Hubungannya adalah gradasi."),
    item("Analogi verbal", "medium", "TERMOMETER : SUHU = BAROMETER : ...", ["Kelembapan", "Tekanan udara", "Kecepatan angin", "Suhu", "Curah hujan"], "Tekanan udara",
         "Termometer mengukur suhu, sedangkan barometer mengukur tekanan udara. Kelembapan diukur dengan higrometer dan kecepatan angin dengan anemometer."),
    item("Analogi verbal", "easy", "MAWAR : BUNGA = ... : ...",
         ["Kakaktua : Burung", "Ikan : Air", "Daun : Pohon", "Kucing : Harimau", "Sayap : Burung"], "Kakaktua : Burung",
         "Mawar adalah salah satu jenis bunga; kakaktua adalah salah satu jenis burung. Hubungannya adalah anggota dan kelompoknya. Daun-pohon dan sayap-burung adalah hubungan bagian dan keseluruhan."),
    item("Analogi verbal", "medium", "LEBAH : MADU = ... : ...",
         ["Ulat sutra : Benang sutra", "Sapi : Rumput", "Ayam : Kandang", "Ikan : Insang", "Kupu-kupu : Bunga"], "Ulat sutra : Benang sutra",
         "Lebah menghasilkan madu; ulat sutra menghasilkan benang sutra. Hubungannya adalah penghasil dan hasilnya."),
    item("Analogi verbal", "medium", "CERDIK : PANDAI = ... : ...",
         ["Rajin : Tekun", "Malas : Rajin", "Pintar : Bodoh", "Cepat : Lambat", "Kaya : Miskin"], "Rajin : Tekun",
         "Cerdik dan pandai memiliki makna yang mirip (sinonim). Pasangan yang juga sinonim adalah rajin dan tekun; pilihan lainnya berupa antonim."),
    item("Analogi verbal", "medium", "SUTRADARA : FILM = ARSITEK : ...", ["Bangunan", "Semen", "Tukang", "Kontraktor", "Lahan"], "Bangunan",
         "Sutradara mengarahkan pembuatan film; arsitek merancang bangunan. Hubungannya adalah perancang atau pengarah dan karyanya."),
    item("Analogi verbal", "easy", "GENDANG : DIPUKUL = SERULING : ...", ["Dipetik", "Ditiup", "Digesek", "Dipukul", "Ditekan"], "Ditiup",
         "Gendang dimainkan dengan cara dipukul, sedangkan seruling dimainkan dengan cara ditiup."),
    item("Analogi verbal", "hard", "BERANI : PENGECUT = ... : ...",
         ["Jujur : Pembohong", "Pintar : Cerdas", "Rajin : Tekun", "Kuat : Perkasa", "Ramah : Sopan"], "Jujur : Pembohong",
         "Berani adalah sifat; pengecut adalah sebutan bagi orang yang memiliki sifat sebaliknya. Pasangan yang sama adalah jujur dan pembohong."),
]

# ============================ SILOGISME (20) ============================
SILOGISME = [
    item("Silogisme", "easy", "Semua dokter adalah lulusan perguruan tinggi.\nSebagian anggota klub adalah dokter.\nKesimpulan yang tepat adalah ...",
         ["Semua anggota klub adalah lulusan perguruan tinggi", "Sebagian anggota klub adalah lulusan perguruan tinggi",
          "Semua lulusan perguruan tinggi adalah dokter", "Tidak ada anggota klub yang lulusan perguruan tinggi", "Sebagian dokter bukan anggota klub"],
         "Sebagian anggota klub adalah lulusan perguruan tinggi",
         "Anggota klub yang dokter pasti lulusan perguruan tinggi. Karena sebagian anggota klub adalah dokter, sebagian anggota klub adalah lulusan perguruan tinggi."),
    item("Silogisme", "easy", "Tidak ada ikan yang bernapas dengan paru-paru.\nSemua hiu adalah ikan.\nKesimpulan yang tepat adalah ...",
         ["Sebagian hiu bernapas dengan paru-paru", "Tidak ada hiu yang bernapas dengan paru-paru", "Semua yang bernapas dengan insang adalah hiu",
          "Sebagian ikan adalah hiu yang bernapas dengan paru-paru", "Tidak dapat disimpulkan"],
         "Tidak ada hiu yang bernapas dengan paru-paru",
         "Semua hiu termasuk ikan, dan tidak ada ikan yang bernapas dengan paru-paru. Jadi, tidak ada hiu yang bernapas dengan paru-paru."),
    item("Silogisme", "easy", "Ani pergi ke Bandung atau ke Bogor.\nAni tidak pergi ke Bogor.\nKesimpulan yang tepat adalah ...",
         ["Ani pergi ke Bandung", "Ani tidak pergi ke mana-mana", "Ani pergi ke Bandung dan Bogor", "Ani mungkin pergi ke Bogor", "Tidak dapat disimpulkan"],
         "Ani pergi ke Bandung",
         "Bentuk silogisme disjungtif: p atau q, bukan q, maka p. Jadi, Ani pergi ke Bandung."),
    item("Silogisme", "easy", "Jika rajin belajar, maka lulus ujian.\nJika lulus ujian, maka mendapat beasiswa.\nKesimpulan yang tepat adalah ...",
         ["Jika mendapat beasiswa, maka rajin belajar", "Jika rajin belajar, maka mendapat beasiswa", "Jika tidak rajin belajar, maka tidak mendapat beasiswa",
          "Rajin belajar dan mendapat beasiswa", "Jika lulus ujian, maka rajin belajar"],
         "Jika rajin belajar, maka mendapat beasiswa",
         "Silogisme hipotetis: p → q dan q → r menghasilkan p → r."),
    item("Silogisme", "medium", "Ingkaran dari pernyataan \"Jika harga BBM naik, maka harga kebutuhan pokok naik\" adalah ...",
         ["Jika harga BBM tidak naik, maka harga kebutuhan pokok tidak naik", "Harga BBM naik dan harga kebutuhan pokok tidak naik",
          "Harga BBM tidak naik atau harga kebutuhan pokok naik", "Jika harga kebutuhan pokok naik, maka harga BBM naik", "Harga BBM tidak naik dan harga kebutuhan pokok naik"],
         "Harga BBM naik dan harga kebutuhan pokok tidak naik",
         "Ingkaran dari p → q adalah p ∧ ~q: harga BBM naik dan harga kebutuhan pokok tidak naik."),
    item("Silogisme", "medium", "Kontraposisi dari pernyataan \"Jika saya lapar, maka saya makan\" adalah ...",
         ["Jika saya makan, maka saya lapar", "Jika saya tidak lapar, maka saya tidak makan", "Jika saya tidak makan, maka saya tidak lapar",
          "Saya lapar dan saya tidak makan", "Saya tidak lapar atau saya makan"],
         "Jika saya tidak makan, maka saya tidak lapar",
         "Kontraposisi dari p → q adalah ~q → ~p, yang setara dengan pernyataan asalnya."),
    item("Silogisme", "easy", "Ingkaran dari pernyataan \"Semua siswa hadir\" adalah ...",
         ["Semua siswa tidak hadir", "Tidak ada siswa yang hadir", "Ada siswa yang tidak hadir", "Beberapa siswa hadir", "Siswa hadir sebagian"],
         "Ada siswa yang tidak hadir",
         "Ingkaran dari \"semua p\" adalah \"ada (beberapa) yang tidak p\"."),
    item("Silogisme", "medium", "Ingkaran dari pernyataan \"Beberapa pegawai datang terlambat\" adalah ...",
         ["Beberapa pegawai tidak datang terlambat", "Semua pegawai datang terlambat", "Tidak ada pegawai yang datang terlambat",
          "Ada pegawai yang datang tepat waktu", "Sebagian pegawai datang tepat waktu"],
         "Tidak ada pegawai yang datang terlambat",
         "Ingkaran dari \"beberapa/ada p\" adalah \"semua tidak p\", yaitu tidak ada pegawai yang datang terlambat."),
    item("Silogisme", "hard", "Semua kucing adalah hewan.\nSebagian hewan dapat terbang.\nKesimpulan yang tepat adalah ...",
         ["Sebagian kucing dapat terbang", "Semua kucing tidak dapat terbang", "Semua hewan adalah kucing",
          "Tidak dapat ditarik kesimpulan yang pasti tentang kucing dan kemampuan terbang", "Sebagian hewan adalah kucing yang dapat terbang"],
         "Tidak dapat ditarik kesimpulan yang pasti tentang kucing dan kemampuan terbang",
         "Hewan yang dapat terbang belum tentu termasuk kucing (term tengah tidak berdistribusi). Premis tidak cukup untuk menyimpulkan hubungan kucing dan kemampuan terbang."),
    item("Silogisme", "hard", "Jika lampu merah menyala, kendaraan berhenti.\nJika kendaraan berhenti, pejalan kaki menyeberang.\nPejalan kaki tidak menyeberang.\nKesimpulan yang tepat adalah ...",
         ["Lampu merah menyala", "Kendaraan berhenti", "Lampu merah tidak menyala", "Pejalan kaki menunggu lampu hijau", "Tidak dapat disimpulkan"],
         "Lampu merah tidak menyala",
         "Dari p → q dan q → r diperoleh p → r. Karena ~r, maka ~p (modus tollens): lampu merah tidak menyala."),
    item("Silogisme", "medium", "Ingkaran dari pernyataan \"Budi rajin dan pintar\" adalah ...",
         ["Budi tidak rajin dan tidak pintar", "Budi tidak rajin atau tidak pintar", "Budi rajin atau pintar", "Budi malas dan bodoh", "Jika Budi rajin, maka Budi pintar"],
         "Budi tidak rajin atau tidak pintar",
         "Menurut hukum De Morgan, ingkaran dari p ∧ q adalah ~p ∨ ~q."),
    item("Silogisme", "hard", "Pernyataan \"Jika hujan, saya membawa payung\" setara (ekuivalen) dengan ...",
         ["Hujan dan saya membawa payung", "Tidak hujan atau saya membawa payung", "Jika saya membawa payung, maka hujan",
          "Jika tidak hujan, maka saya tidak membawa payung", "Hujan atau saya tidak membawa payung"],
         "Tidak hujan atau saya membawa payung",
         "Implikasi p → q ekuivalen dengan ~p ∨ q."),
    item("Silogisme", "medium", "Semua pegawai tetap memiliki NIP.\nTidak ada tenaga magang yang memiliki NIP.\nKesimpulan yang tepat adalah ...",
         ["Sebagian tenaga magang adalah pegawai tetap", "Tidak ada tenaga magang yang merupakan pegawai tetap", "Semua yang memiliki NIP adalah pegawai tetap",
          "Sebagian pegawai tetap tidak memiliki NIP", "Tidak dapat disimpulkan"],
         "Tidak ada tenaga magang yang merupakan pegawai tetap",
         "Seandainya ada tenaga magang yang pegawai tetap, ia pasti memiliki NIP, padahal tidak ada tenaga magang yang memiliki NIP. Jadi, tidak ada tenaga magang yang merupakan pegawai tetap."),
    item("Silogisme", "hard", "Sebagian peserta pelatihan tidak membawa laptop.\nSemua peserta pelatihan adalah pegawai baru.\nKesimpulan yang tepat adalah ...",
         ["Semua pegawai baru membawa laptop", "Sebagian pegawai baru tidak membawa laptop", "Semua pegawai baru adalah peserta pelatihan",
          "Tidak ada pegawai baru yang membawa laptop", "Sebagian peserta pelatihan bukan pegawai baru"],
         "Sebagian pegawai baru tidak membawa laptop",
         "Peserta pelatihan yang tidak membawa laptop adalah pegawai baru. Jadi, sebagian pegawai baru tidak membawa laptop."),
    item("Silogisme", "medium", "Kamu boleh masuk ruang arsip hanya jika memiliki kartu akses.\nRina boleh masuk ruang arsip.\nKesimpulan yang tepat adalah ...",
         ["Rina mungkin tidak memiliki kartu akses", "Rina memiliki kartu akses", "Semua pemilik kartu akses adalah Rina",
          "Rina tidak boleh masuk", "Tidak dapat disimpulkan"],
         "Rina memiliki kartu akses",
         "\"p hanya jika q\" berarti p → q. Karena Rina boleh masuk (p), maka Rina memiliki kartu akses (q)."),
    item("Silogisme", "medium", "Lampu menyala jika dan hanya jika sakelar ditekan.\nLampu tidak menyala.\nKesimpulan yang tepat adalah ...",
         ["Sakelar ditekan", "Sakelar rusak", "Sakelar tidak ditekan", "Lampu rusak", "Tidak dapat disimpulkan"],
         "Sakelar tidak ditekan",
         "Biimplikasi p ↔ q berarti p dan q selalu bernilai sama. Karena lampu tidak menyala, sakelar tidak ditekan."),
    item("Silogisme", "medium", "Semua atlet rutin berolahraga.\nSemua orang yang rutin berolahraga memiliki daya tahan tubuh yang baik.\nDodi tidak memiliki daya tahan tubuh yang baik.\nKesimpulan yang tepat adalah ...",
         ["Dodi adalah atlet", "Dodi rutin berolahraga", "Dodi bukan atlet", "Dodi sedang sakit", "Tidak dapat disimpulkan"],
         "Dodi bukan atlet",
         "Atlet → rutin berolahraga → daya tahan baik. Karena Dodi tidak memiliki daya tahan baik, Dodi tidak rutin berolahraga dan bukan atlet."),
    item("Silogisme", "hard", "Rapat diadakan hari Senin atau hari Selasa.\nJika rapat diadakan hari Senin, Pak Andi hadir.\nPak Andi tidak hadir.\nKesimpulan yang tepat adalah ...",
         ["Rapat diadakan hari Senin", "Rapat diadakan hari Selasa", "Rapat dibatalkan", "Pak Andi sakit", "Tidak dapat disimpulkan"],
         "Rapat diadakan hari Selasa",
         "Dari modus tollens, rapat tidak diadakan hari Senin. Dengan silogisme disjungtif, rapat diadakan hari Selasa."),
    item("Silogisme", "medium", "Ingkaran dari pernyataan \"Saya pergi ke kantor atau saya bekerja dari rumah\" adalah ...",
         ["Saya tidak pergi ke kantor atau tidak bekerja dari rumah", "Saya tidak pergi ke kantor dan tidak bekerja dari rumah",
          "Saya pergi ke kantor dan bekerja dari rumah", "Jika saya tidak pergi ke kantor, saya bekerja dari rumah", "Saya bekerja dari rumah"],
         "Saya tidak pergi ke kantor dan tidak bekerja dari rumah",
         "Menurut hukum De Morgan, ingkaran dari p ∨ q adalah ~p ∧ ~q."),
    item("Silogisme", "hard", "Tidak ada karyawan bagian gudang yang bekerja di kantor pusat.\nSebagian anggota koperasi adalah karyawan bagian gudang.\nKesimpulan yang tepat adalah ...",
         ["Semua anggota koperasi bekerja di kantor pusat", "Sebagian anggota koperasi tidak bekerja di kantor pusat",
          "Tidak ada anggota koperasi yang bekerja di kantor pusat", "Sebagian karyawan kantor pusat adalah anggota koperasi", "Tidak dapat disimpulkan"],
         "Sebagian anggota koperasi tidak bekerja di kantor pusat",
         "Anggota koperasi yang merupakan karyawan gudang pasti tidak bekerja di kantor pusat. Jadi, sebagian anggota koperasi tidak bekerja di kantor pusat. Belum tentu tidak ada anggota koperasi yang bekerja di kantor pusat."),
]


# ============================ ANALITIS (20) — diverifikasi brute force ============================
def _analitis():
    items = []
    days = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]

    # 1. Antrean
    people = "KLMNOP"
    sols = []
    for order in permutations(people):
        pos = {p: i + 1 for i, p in enumerate(order)}
        if pos["K"] == 1 and pos["N"] == 4 and pos["K"] < pos["L"] < pos["N"] and pos["O"] == pos["N"] - 1 and pos["P"] == pos["M"] + 1:
            sols.append(order)
    sol = unique(sols, "antrean")
    items.append(item("Analitis", "medium",
        "Enam orang (K, L, M, N, O, P) berdiri dalam satu antrean.\n- K berada paling depan.\n- N berada di posisi keempat.\n- L berada di antara K dan N.\n- O berdiri tepat di depan N.\n- P berdiri tepat di belakang M.\nSiapa yang berada di posisi kelima?",
        ["L", "M", "N", "O", "P"], "M",
        "K di posisi 1, N di posisi 4, dan O tepat di depan N sehingga O di posisi 3. L di antara K dan N, jadi L di posisi 2. Pasangan M-P menempati posisi 5-6. Posisi kelima adalah M.",
        computed=sol[4]))

    # 2. Lantai kantor
    units = ["Umum", "Hukum", "Humas", "Keuangan", "Perencanaan"]
    sols = []
    for order in permutations(units):
        fl = {u: i + 1 for i, u in enumerate(order)}
        if fl["Umum"] == 1 and fl["Humas"] == fl["Keuangan"] - 1 and fl["Hukum"] < fl["Humas"] and fl["Perencanaan"] > fl["Keuangan"]:
            sols.append(order)
    sol = unique(sols, "lantai")
    items.append(item("Analitis", "medium",
        "Lima bagian kantor (Umum, Hukum, Humas, Keuangan, Perencanaan) menempati lantai 1 sampai 5, satu bagian per lantai.\n- Bagian Umum berada di lantai 1.\n- Bagian Humas berada tepat di bawah bagian Keuangan.\n- Bagian Hukum berada di bawah bagian Humas.\n- Bagian Perencanaan berada di atas bagian Keuangan.\nBagian yang berada di lantai 3 adalah ...",
        ["Umum", "Hukum", "Humas", "Keuangan", "Perencanaan"], "Humas",
        "Umum di lantai 1. Urutan Hukum < Humas < Keuangan < Perencanaan dengan Humas tepat di bawah Keuangan hanya dapat menempati lantai 2–5 secara berurutan: Hukum (2), Humas (3), Keuangan (4), Perencanaan (5).",
        computed=sol[2]))

    # 3. Jadwal piket
    names = ["Ali", "Budi", "Citra", "Dewi"]
    sols = []
    for order in permutations(names):
        d = {n: i for i, n in enumerate(order)}
        if d["Budi"] == d["Citra"] + 1 and d["Dewi"] != 0 and d["Ali"] > d["Dewi"]:
            sols.append(order)
    sol = unique(sols, "piket")
    items.append(item("Analitis", "medium",
        "Empat pegawai (Ali, Budi, Citra, Dewi) mendapat jadwal piket Senin sampai Kamis, satu orang per hari.\n- Budi piket tepat sehari setelah Citra.\n- Dewi tidak piket hari Senin.\n- Ali piket setelah Dewi.\nPegawai yang piket hari Rabu adalah ...",
        ["Ali", "Budi", "Citra", "Dewi", "Tidak dapat ditentukan"], "Dewi",
        "Jika Citra-Budi menempati Selasa-Rabu atau Rabu-Kamis, Dewi harus piket di hari yang tidak memungkinkan Ali piket setelahnya. Satu-satunya susunan: Citra (Senin), Budi (Selasa), Dewi (Rabu), Ali (Kamis).",
        computed=sol[2]))

    # 4. Lomba lari
    runners = ["Ari", "Bima", "Cici", "Dedi", "Eka"]
    sols = []
    for order in permutations(runners):
        p = {r: i + 1 for i, r in enumerate(order)}
        if p["Eka"] not in (1, 5) and p["Bima"] == p["Ari"] + 1 and p["Cici"] < p["Ari"] and p["Dedi"] > p["Bima"] and p["Eka"] < p["Ari"]:
            sols.append(order)
    sol = unique(sols, "lari")
    items.append(item("Analitis", "hard",
        "Lima pelari (Ari, Bima, Cici, Dedi, Eka) menyelesaikan lomba tanpa ada yang finis bersamaan.\n- Eka bukan juara pertama dan bukan yang terakhir.\n- Bima finis tepat setelah Ari.\n- Cici finis sebelum Ari.\n- Dedi finis setelah Bima.\n- Eka finis sebelum Ari.\nSiapa yang finis di urutan ketiga?",
        ["Ari", "Bima", "Cici", "Dedi", "Eka"], "Ari",
        "Urutan yang memenuhi semua syarat hanya satu: Cici, Eka, Ari, Bima, Dedi. Urutan ketiga adalah Ari.",
        computed=sol[2]))

    # 5. Jujur-bohong
    suspects = ["Andi", "Beni", "Cahyo"]
    sols = []
    for culprit in suspects:
        statements = [culprit == "Beni", culprit != "Beni", culprit != "Cahyo"]
        if sum(statements) == 1:
            sols.append(culprit)
    culprit = unique(sols, "jujur-bohong")
    items.append(item("Analitis", "hard",
        "Salah satu dari tiga orang memecahkan vas. Hanya satu dari mereka yang berkata jujur.\n- Andi: \"Beni yang memecahkan.\"\n- Beni: \"Bukan saya.\"\n- Cahyo: \"Bukan saya.\"\nSiapa yang memecahkan vas?",
        ["Andi", "Beni", "Cahyo", "Andi dan Beni", "Tidak dapat ditentukan"], "Cahyo",
        "Jika Andi pelakunya, Beni dan Cahyo sama-sama jujur (dua orang jujur). Jika Beni pelakunya, Andi dan Cahyo jujur. Jika Cahyo pelakunya, hanya Beni yang jujur. Jadi, pelakunya Cahyo.",
        computed=culprit))

    # 6. Sandi angka
    code = lambda word: "-".join(str(ord(c) - 64) for c in word)
    assert code("MERAH") == "13-5-18-1-8"
    items.append(item("Analitis", "easy",
        "Jika kata MERAH disandikan menjadi 13-5-18-1-8, maka kata BIRU disandikan menjadi ...",
        ["2-9-18-21", "2-8-18-21", "3-9-18-21", "2-9-17-21", "2-9-18-20"], "2-9-18-21",
        "Setiap huruf diganti dengan nomor urutnya dalam abjad: B=2, I=9, R=18, U=21.",
        computed=code("BIRU")))

    # 7. Lusa
    today = (days.index("Jumat") - 2) % 7
    items.append(item("Analitis", "easy", "Jika lusa adalah hari Jumat, maka kemarin adalah hari ...",
        ["Senin", "Selasa", "Rabu", "Kamis", "Sabtu"], "Selasa",
        "Lusa (dua hari lagi) Jumat berarti hari ini Rabu, sehingga kemarin adalah Selasa.",
        computed=days[(today - 1) % 7]))

    # 8. 100 hari
    items.append(item("Analitis", "medium", "Hari ini adalah hari Senin. 100 hari lagi adalah hari ...",
        ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"], "Rabu",
        "100 dibagi 7 sisa 2. Dua hari setelah Senin adalah Rabu.",
        computed=days[(0 + 100) % 7]))

    # 9. Syarat pelamar
    candidates = {
        "Rudi (S1, pengalaman 1 tahun, tanpa sertifikasi)": ("S1", 1, False),
        "Sinta (D3, pengalaman 4 tahun, tanpa sertifikasi)": ("D3", 4, False),
        "Tari (SMA, belum berpengalaman, bersertifikasi profesi)": ("SMA", 0, True),
        "Umar (S1, pengalaman 1,5 tahun, tanpa sertifikasi)": ("S1", 1.5, False),
        "Vina (D3, pengalaman 3 tahun, tanpa sertifikasi)": ("D3", 3, False),
    }
    accepted = [name for name, (edu, exp, cert) in candidates.items() if (edu == "S1" and exp >= 2) or cert]
    accepted_name = unique(accepted, "pelamar")
    items.append(item("Analitis", "medium",
        "Pelamar diterima jika memenuhi salah satu syarat: (1) berijazah S1 dan berpengalaman minimal 2 tahun, atau (2) memiliki sertifikasi profesi. Pelamar yang diterima adalah ...",
        list(candidates.keys()), accepted_name,
        "Tidak ada pelamar S1 yang berpengalaman minimal 2 tahun (Rudi 1 tahun, Umar 1,5 tahun). Satu-satunya yang memenuhi syarat adalah Tari karena memiliki sertifikasi profesi.",
        computed=accepted_name))

    # 10. Pembagian tim
    members = "PQRST"
    valid = []
    for assign in product("XY", repeat=5):
        a = dict(zip(members, assign))
        if list(assign).count("X") == 3 and a["P"] != a["Q"] and a["R"] == a["S"] and a["T"] == "Y":
            valid.append(a)
    statements = {
        "R dan S berada di tim X": lambda a: a["R"] == "X" and a["S"] == "X",
        "P berada di tim X": lambda a: a["P"] == "X",
        "Q berada di tim Y": lambda a: a["Q"] == "Y",
        "T satu tim dengan R": lambda a: a["T"] == a["R"],
        "S berada di tim Y": lambda a: a["S"] == "Y",
    }
    always = [s for s, f in statements.items() if all(f(a) for a in valid)]
    must = unique(always, "tim")
    items.append(item("Analitis", "hard",
        "Lima pegawai (P, Q, R, S, T) dibagi menjadi tim X (3 orang) dan tim Y (2 orang).\n- P dan Q tidak boleh berada dalam satu tim.\n- R harus satu tim dengan S.\n- T berada di tim Y.\nPernyataan yang PASTI benar adalah ...",
        list(statements.keys()), must,
        "Tim Y hanya menyisakan satu tempat selain T, sehingga pasangan R-S harus berada di tim X. Anggota ketiga tim X adalah P atau Q, sehingga posisi P dan Q tidak pasti.",
        computed=must))

    # 11. Arah
    dist = isqrt(6 ** 2 + 8 ** 2)
    assert dist * dist == 100
    items.append(item("Analitis", "easy",
        "Seseorang berjalan 6 km ke arah utara, kemudian 8 km ke arah timur. Jarak terpendek dari titik awal ke posisinya sekarang adalah ...",
        ["8 km", "10 km", "12 km", "14 km", "2 km"], "10 km",
        "Lintasan membentuk segitiga siku-siku dengan sisi 6 km dan 8 km. Jaraknya √(6² + 8²) = √100 = 10 km.",
        computed=f"{dist} km"))

    # 12. Kekerabatan
    items.append(item("Analitis", "easy", "Rina adalah anak dari kakak perempuan ayah Budi. Hubungan Rina dengan Budi adalah ...",
        ["Adik", "Keponakan", "Sepupu", "Bibi", "Cucu"], "Sepupu",
        "Kakak perempuan ayah Budi adalah bibi Budi. Anak dari bibi adalah sepupu."))

    # 13. Peringkat nilai
    students = ["Ani", "Bayu", "Cika", "Doni", "Elsa"]
    sols = []
    for order in permutations(students):  # index 0 = tertinggi
        r = {s: i for i, s in enumerate(order)}
        if r["Elsa"] < r["Ani"] and r["Elsa"] < r["Bayu"] and r["Doni"] == 4 and r["Cika"] < r["Elsa"] and r["Bayu"] < r["Ani"]:
            sols.append(order)
    sol = unique(sols, "peringkat")
    items.append(item("Analitis", "medium",
        "Lima siswa (Ani, Bayu, Cika, Doni, Elsa) memperoleh nilai yang berbeda-beda.\n- Nilai Elsa lebih tinggi daripada Ani dan Bayu.\n- Doni memperoleh nilai terendah.\n- Nilai Cika lebih tinggi daripada Elsa.\n- Nilai Ani lebih rendah daripada Bayu.\nSiapa yang memperoleh nilai tertinggi kedua?",
        students, "Elsa",
        "Urutan dari tertinggi: Cika, Elsa, Bayu, Ani, Doni. Nilai tertinggi kedua adalah Elsa.",
        computed=sol[1]))

    # 14. Jam terlambat
    real_minutes = 6 * 60
    shown = 14 * 60 - (real_minutes // 60) * 2
    items.append(item("Analitis", "medium",
        "Sebuah jam dinding terlambat 2 menit setiap jam. Jam tersebut disetel tepat pada pukul 08.00. Saat waktu sebenarnya pukul 14.00, jam tersebut menunjukkan pukul ...",
        ["13.48", "13.52", "13.58", "14.12", "13.40"], "13.48",
        "Dari 08.00 sampai 14.00 berlalu 6 jam, sehingga keterlambatannya 6 × 2 = 12 menit. Jam menunjukkan 14.00 − 12 menit = 13.48.",
        computed=f"{shown // 60:02d}.{shown % 60:02d}"))

    # 15. Logic grid
    persons = ["Hana", "Indra", "Joko"]
    sols = []
    for cities in permutations(["Medan", "Makassar", "Malang"]):
        for jobs in permutations(["guru", "dokter", "perawat"]):
            c = dict(zip(persons, cities)); j = dict(zip(persons, jobs))
            who = {v: k for k, v in j.items()}
            if (j["Hana"] != "guru" and c["Hana"] != "Medan" and c[who["dokter"]] == "Makassar" and j["Joko"] == "guru"
                    and c["Indra"] != "Malang" and c[who["perawat"]] == "Medan"):
                sols.append((c, j))
    c, j = unique(sols, "grid")
    items.append(item("Analitis", "hard",
        "Hana, Indra, dan Joko tinggal di kota yang berbeda (Medan, Makassar, Malang) dan memiliki profesi yang berbeda (guru, dokter, perawat).\n- Hana bukan guru dan tidak tinggal di Medan.\n- Dokter tinggal di Makassar.\n- Joko adalah guru.\n- Indra tidak tinggal di Malang.\n- Perawat tinggal di Medan.\nJoko tinggal di kota ...",
        ["Medan", "Makassar", "Malang", "Medan atau Malang", "Tidak dapat ditentukan"], "Malang",
        "Joko guru, sehingga Hana dan Indra adalah dokter dan perawat. Perawat tinggal di Medan, sedangkan Hana tidak tinggal di Medan, jadi Hana dokter (Makassar) dan Indra perawat (Medan). Joko tinggal di Malang.",
        computed=c["Joko"]))

    # 16. Kalender
    items.append(item("Analitis", "medium",
        "Pada suatu tahun yang bukan tahun kabisat, tanggal 1 Januari jatuh pada hari Senin. Tanggal 1 Februari tahun tersebut jatuh pada hari ...",
        ["Rabu", "Kamis", "Jumat", "Senin", "Selasa"], "Kamis",
        "Januari memiliki 31 hari. 31 dibagi 7 sisa 3, sehingga 1 Februari jatuh tiga hari setelah Senin, yaitu Kamis.",
        computed=days[31 % 7]))

    # 17. Sandi dibalik
    items.append(item("Analitis", "easy", "Jika kata KERJA disandikan menjadi AJREK, maka kata TEKUN disandikan menjadi ...",
        ["NUKET", "NUTEK", "KETUN", "TUKEN", "NUKTE"], "NUKET",
        "Sandinya adalah membalik urutan huruf. TEKUN dibalik menjadi NUKET.",
        computed="TEKUN"[::-1]))

    # 18. Prinsip sarang merpati
    colors = 3
    items.append(item("Analitis", "hard",
        "Sebuah kotak berisi banyak bola merah, kuning, dan hijau. Tanpa melihat isinya, berapa bola minimal yang harus diambil agar pasti diperoleh dua bola berwarna sama?",
        ["2", "3", "4", "5", "6"], "4",
        "Dalam kemungkinan terburuk, tiga pengambilan pertama menghasilkan tiga warna berbeda. Pengambilan keempat pasti sama warnanya dengan salah satu bola sebelumnya.",
        computed=colors + 1))

    # 19. Barter
    apel_to_jeruk = Fraction(3, 2)
    salak = 4 * apel_to_jeruk * 2
    items.append(item("Analitis", "medium",
        "Harga 2 apel sama dengan harga 3 jeruk, dan harga 1 jeruk sama dengan harga 2 salak. Harga 4 apel sama dengan harga ... salak.",
        ["6", "8", "10", "12", "16"], "12",
        "4 apel = 2 × (2 apel) = 2 × 3 jeruk = 6 jeruk. 6 jeruk = 6 × 2 salak = 12 salak.",
        computed=int(salak)))

    # 20. Zona waktu
    arrive_wit = 8 + 5 + 2
    items.append(item("Analitis", "medium",
        "Pesawat berangkat dari Jakarta pukul 08.00 WIB menuju Jayapura dengan lama penerbangan 5 jam. Pesawat tiba di Jayapura pukul ... WIT.",
        ["13.00", "14.00", "15.00", "11.00", "16.00"], "15.00",
        "Pesawat tiba pukul 08.00 + 5 jam = 13.00 WIB. WIT lebih cepat 2 jam daripada WIB, sehingga waktu tiba adalah 15.00 WIT.",
        computed=f"{arrive_wit:02d}.00"))
    return items


ANALITIS = _analitis()

# ============================ NUMERIK (29) ============================
NUMERIK = [
    item("Numerik", "medium", "Pak Rudi menabung Rp2.000.000 dengan bunga tunggal 6% per tahun. Jumlah tabungannya setelah 9 bulan adalah ...",
         ["Rp2.060.000", "Rp2.090.000", "Rp2.120.000", "Rp2.108.000", "Rp2.180.000"], "Rp2.090.000",
         "Bunga 9 bulan = 2.000.000 × 6% × 9/12 = 90.000. Jumlah tabungan = 2.000.000 + 90.000 = Rp2.090.000.",
         computed=rp(2_000_000 + 2_000_000 * Fraction(6, 100) * Fraction(9, 12))),
    item("Numerik", "easy", "Sebuah barang dibeli seharga Rp80.000 dan dijual seharga Rp100.000. Persentase keuntungannya adalah ...",
         ["20%", "25%", "15%", "30%", "18%"], "25%",
         "Untung = 20.000. Persentase untung = 20.000 / 80.000 × 100% = 25%. Persentase dihitung dari harga beli.",
         computed=f"{Fraction(20_000, 80_000) * 100}%"),
    item("Numerik", "medium", "Sebuah barang dijual seharga Rp138.000 dengan keuntungan 15%. Harga beli barang tersebut adalah ...",
         ["Rp117.300", "Rp120.000", "Rp123.000", "Rp125.000", "Rp115.000"], "Rp120.000",
         "Harga jual = 115% × harga beli. Harga beli = 138.000 / 1,15 = Rp120.000.",
         computed=rp(Fraction(138_000) / Fraction(115, 100))),
    item("Numerik", "medium", "Perbandingan uang A dan B adalah 3 : 5. Jika selisih uang mereka Rp60.000, jumlah uang keduanya adalah ...",
         ["Rp180.000", "Rp200.000", "Rp240.000", "Rp300.000", "Rp160.000"], "Rp240.000",
         "Selisih 2 bagian = 60.000, sehingga 1 bagian = 30.000. Jumlah = 8 bagian = Rp240.000.",
         computed=rp(Fraction(60_000, 5 - 3) * (3 + 5))),
    item("Numerik", "easy", "Pada peta berskala 1 : 250.000, jarak dua kota adalah 8 cm. Jarak sebenarnya kedua kota tersebut adalah ...",
         ["2 km", "20 km", "200 km", "25 km", "16 km"], "20 km",
         "Jarak sebenarnya = 8 × 250.000 = 2.000.000 cm = 20 km.",
         computed=f"{8 * 250_000 // 100_000} km"),
    item("Numerik", "medium", "Hasil dari 2½ + 1¾ − ⅝ adalah ...", ["3⅜", "3⅝", "3¾", "4⅛", "3½"], "3⅝",
         "Ubah ke perdelapanan: 20/8 + 14/8 − 5/8 = 29/8 = 3⅝.",
         computed="3⅝" if Fraction(5, 2) + Fraction(7, 4) - Fraction(5, 8) == Fraction(29, 8) else None),
    item("Numerik", "easy", "Hasil dari √144 + 3³ − 5² adalah ...", ["12", "14", "16", "10", "24"], "14",
         "√144 = 12, 3³ = 27, 5² = 25. Jadi 12 + 27 − 25 = 14.",
         computed=isqrt(144) + 3 ** 3 - 5 ** 2),
    item("Numerik", "easy", "Harga suatu barang naik dari Rp40.000 menjadi Rp46.000. Persentase kenaikannya adalah ...",
         ["6%", "12%", "13%", "15%", "16%"], "15%",
         "Kenaikan = 6.000. Persentase = 6.000 / 40.000 × 100% = 15%.",
         computed=f"{Fraction(6_000, 40_000) * 100}%"),
    item("Numerik", "medium", "Kelas A terdiri atas 30 siswa dengan rata-rata nilai 70, sedangkan kelas B terdiri atas 20 siswa dengan rata-rata 80. Rata-rata nilai gabungan kedua kelas adalah ...",
         ["72", "74", "75", "76", "78"], "74",
         "Total nilai = 30 × 70 + 20 × 80 = 2.100 + 1.600 = 3.700. Rata-rata = 3.700 / 50 = 74. Rata-rata gabungan bukan (70 + 80)/2 karena jumlah siswanya berbeda.",
         computed=Fraction(30 * 70 + 20 * 80, 50)),
    item("Numerik", "hard", "Larutan gula 20 liter berkadar 10% dicampur dengan 30 liter larutan gula berkadar 20%. Kadar gula larutan campuran adalah ...",
         ["15%", "16%", "18%", "14%", "12%"], "16%",
         "Gula = 20 × 10% + 30 × 20% = 2 + 6 = 8 liter. Kadar = 8 / 50 × 100% = 16%.",
         computed=f"{Fraction(2 + 6, 50) * 100}%"),
    item("Numerik", "medium", "Kota P dan Q berjarak 210 km. Pukul 07.00 mobil A berangkat dari P ke Q dengan kecepatan 40 km/jam, dan pada saat yang sama mobil B berangkat dari Q ke P dengan kecepatan 30 km/jam. Kedua mobil berpapasan pukul ...",
         ["09.00", "09.30", "10.00", "10.30", "11.00"], "10.00",
         "Kecepatan saling mendekat = 40 + 30 = 70 km/jam. Waktu = 210 / 70 = 3 jam. Keduanya berpapasan pukul 07.00 + 3 jam = 10.00.",
         computed=f"{7 + 210 // 70:02d}.00"),
    item("Numerik", "hard", "Mobil A berangkat pukul 08.00 dengan kecepatan 50 km/jam. Mobil B berangkat dari tempat yang sama pukul 09.00 melalui jalur yang sama dengan kecepatan 75 km/jam. Mobil B menyusul mobil A pukul ...",
         ["10.00", "10.30", "11.00", "11.30", "12.00"], "11.00",
         "Saat B berangkat, A sudah 50 km di depan. Selisih kecepatan 25 km/jam, sehingga B menyusul setelah 50 / 25 = 2 jam, yaitu pukul 11.00.",
         computed=f"{9 + 50 // (75 - 50):02d}.00"),
    item("Numerik", "medium", "Sebuah pekerjaan dapat diselesaikan oleh 12 pekerja dalam 15 hari. Jika dikerjakan oleh 18 pekerja dengan kemampuan sama, pekerjaan tersebut selesai dalam ...",
         ["8 hari", "9 hari", "10 hari", "12 hari", "22 hari"], "10 hari",
         "Perbandingan berbalik nilai: 12 × 15 = 18 × t, sehingga t = 180 / 18 = 10 hari.",
         computed=f"{12 * 15 // 18} hari"),
    item("Numerik", "easy", "Sebuah trapesium memiliki sisi sejajar 10 cm dan 16 cm dengan tinggi 7 cm. Luas trapesium tersebut adalah ...",
         ["91 cm²", "112 cm²", "182 cm²", "80 cm²", "98 cm²"], "91 cm²",
         "Luas = ½ × (10 + 16) × 7 = ½ × 26 × 7 = 91 cm².",
         computed=f"{(10 + 16) * 7 // 2} cm²"),
    item("Numerik", "medium", "Sebuah tabung memiliki jari-jari 7 cm dan tinggi 10 cm. Volume tabung tersebut adalah ... (π = 22/7)",
         ["440 cm³", "1.540 cm³", "1.400 cm³", "3.080 cm³", "770 cm³"], "1.540 cm³",
         "V = π r² t = 22/7 × 7 × 7 × 10 = 1.540 cm³.",
         computed=f"{int(Fraction(22, 7) * 7 * 7 * 10):,} cm³".replace(",", ".")),
    item("Numerik", "medium", "Seorang pelari mengelilingi lapangan berbentuk lingkaran berdiameter 14 m sebanyak 3 kali. Jarak yang ditempuhnya adalah ... (π = 22/7)",
         ["44 m", "88 m", "132 m", "154 m", "462 m"], "132 m",
         "Keliling = π × d = 22/7 × 14 = 44 m. Tiga putaran = 3 × 44 = 132 m.",
         computed=f"{int(3 * Fraction(22, 7) * 14)} m"),
    item("Numerik", "medium", "Dari 40 pegawai, 25 orang menyukai teh, 20 orang menyukai kopi, dan 8 orang menyukai keduanya. Banyak pegawai yang tidak menyukai keduanya adalah ...",
         ["3", "5", "7", "8", "12"], "3",
         "Yang menyukai teh atau kopi = 25 + 20 − 8 = 37 orang. Yang tidak menyukai keduanya = 40 − 37 = 3 orang.",
         computed=40 - (25 + 20 - 8)),
    item("Numerik", "medium", "Dua buah dadu dilempar bersamaan satu kali. Peluang muncul mata dadu berjumlah 7 adalah ...",
         ["1/12", "1/9", "1/6", "7/36", "1/3"], "1/6",
         "Pasangan berjumlah 7: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1), yaitu 6 dari 36 kemungkinan. Peluang = 6/36 = 1/6.",
         computed=str(Fraction(sum(1 for a in range(1, 7) for b in range(1, 7) if a + b == 7), 36))),
    item("Numerik", "medium", "Dari 6 orang kandidat akan dipilih 3 orang untuk menjadi anggota tim (tanpa jabatan). Banyak cara pemilihan yang mungkin adalah ...",
         ["18", "20", "60", "120", "216"], "20",
         "Pemilihan tanpa memperhatikan urutan menggunakan kombinasi: C(6,3) = 6! / (3! × 3!) = 20.",
         computed=comb(6, 3)),
    item("Numerik", "medium", "Dari 5 orang kandidat akan dipilih ketua, sekretaris, dan bendahara. Banyak susunan pengurus yang mungkin adalah ...",
         ["10", "15", "60", "120", "125"], "60",
         "Jabatan berbeda sehingga urutan diperhatikan (permutasi): P(5,3) = 5 × 4 × 3 = 60.",
         computed=perm(5, 3)),
    item("Numerik", "hard", "Sebuah barang seharga Rp500.000 mendapat diskon 20%, kemudian dikenai PPN 11% dari harga setelah diskon. Harga yang harus dibayar adalah ...",
         ["Rp444.000", "Rp455.000", "Rp400.000", "Rp445.000", "Rp435.000"], "Rp444.000",
         "Setelah diskon: 500.000 × 80% = 400.000. PPN 11% = 44.000. Total = Rp444.000.",
         computed=rp(500_000 * Fraction(80, 100) * Fraction(111, 100))),
    item("Numerik", "easy", "Nilai 37,5% dari 640 adalah ...", ["220", "230", "240", "250", "256"], "240",
         "37,5% = 3/8. Jadi 3/8 × 640 = 240.",
         computed=int(Fraction(375, 1000) * 640)),
    item("Numerik", "hard", "Umur ayah sekarang tiga kali umur anaknya. Sepuluh tahun lagi, umur ayah menjadi dua kali umur anaknya. Umur ayah sekarang adalah ...",
         ["30 tahun", "36 tahun", "40 tahun", "45 tahun", "33 tahun"], "30 tahun",
         "Misal umur anak x, ayah 3x. Maka 3x + 10 = 2(x + 10), sehingga x = 10. Umur ayah = 30 tahun.",
         computed=f"{3 * next(x for x in range(1, 100) if 3 * x + 10 == 2 * (x + 10))} tahun"),
    item("Numerik", "medium", "Upah seorang pekerja Rp25.000 per jam. Untuk jam lembur, upahnya 1,5 kali upah normal. Dalam seminggu ia bekerja 40 jam normal dan 6 jam lembur. Upah yang diterimanya adalah ...",
         ["Rp1.150.000", "Rp1.200.000", "Rp1.225.000", "Rp1.250.000", "Rp1.300.000"], "Rp1.225.000",
         "Upah normal = 40 × 25.000 = 1.000.000. Upah lembur = 6 × 37.500 = 225.000. Total = Rp1.225.000.",
         computed=rp(40 * 25_000 + 6 * 25_000 * Fraction(3, 2))),
    item("Numerik", "hard", "Sudut terkecil yang dibentuk jarum jam dan jarum menit pada pukul 03.30 adalah ...",
         ["60°", "75°", "90°", "105°", "45°"], "75°",
         "Jarum menit berada di 180°. Jarum jam bergerak 0,5° per menit: 3 × 30° + 30 × 0,5° = 105°. Selisihnya 180° − 105° = 75°.",
         computed=f"{int(min(abs(180 - (90 + 15)), 360 - abs(180 - (90 + 15))))}°"),
    item("Numerik", "medium", "Lampu A berkedip setiap 6 detik, lampu B setiap 8 detik, dan lampu C setiap 10 detik. Jika ketiganya berkedip bersamaan sekarang, ketiganya akan berkedip bersamaan lagi setelah ...",
         ["24 detik", "48 detik", "60 detik", "120 detik", "240 detik"], "120 detik",
         "Waktu bersamaan berikutnya adalah KPK dari 6, 8, dan 10, yaitu 120 detik.",
         computed=f"{lcm(6, 8, 10)} detik"),
    item("Numerik", "medium", "Sebanyak 36 apel dan 48 jeruk akan dimasukkan ke dalam kantong sehingga setiap kantong berisi jumlah apel dan jumlah jeruk yang sama. Banyak kantong maksimal adalah ...",
         ["6", "8", "12", "16", "24"], "12",
         "Banyak kantong maksimal adalah FPB dari 36 dan 48, yaitu 12. Setiap kantong berisi 3 apel dan 4 jeruk.",
         computed=gcd(36, 48)),
    item("Numerik", "easy", "Hasil dari 2,5 jam + 45 menit + 1.800 detik dalam satuan menit adalah ...",
         ["195 menit", "210 menit", "225 menit", "240 menit", "255 menit"], "225 menit",
         "2,5 jam = 150 menit dan 1.800 detik = 30 menit. Totalnya 150 + 45 + 30 = 225 menit.",
         computed=f"{int(Fraction(5, 2) * 60 + 45 + 1800 // 60)} menit"),
    item("Numerik", "medium", "Suatu bakteri membelah menjadi dua setiap 20 menit. Jika mula-mula terdapat 500 bakteri, banyak bakteri setelah 2 jam adalah ...",
         ["3.000", "6.000", "16.000", "32.000", "64.000"], "32.000",
         "Dalam 2 jam terjadi 120 / 20 = 6 kali pembelahan. Jumlah bakteri = 500 × 2⁶ = 32.000.",
         computed=f"{500 * 2 ** (120 // 20):,}".replace(",", ".")),
]


# ============================ DERET (19) ============================
def series(difficulty, terms, options, explanation, letters=False):
    shown = ", ".join(str(t) for t in terms[:-1])
    kind = "Huruf" if letters else "Bilangan"
    unit = "deret" if not letters else "deret huruf"
    return item("Deret angka", difficulty, f"{kind} berikutnya dari {unit} {shown}, ... adalah ...", options, str(terms[-1]), explanation,
                computed=terms[-1])


def _deret():
    s = []
    s.append(series("easy", [2 * 3 ** k for k in range(5)], ["108", "126", "144", "162", "172"],
                    "Setiap suku dikalikan 3: 2, 6, 18, 54, 162."))
    s.append(series("easy", [100 - 7 * k for k in range(5)], ["70", "71", "72", "73", "74"],
                    "Setiap suku dikurangi 7: 100, 93, 86, 79, 72."))
    s.append(series("easy", [k ** 3 for k in range(1, 6)], ["100", "125", "120", "81", "216"],
                    "Deret bilangan kubik: 1³, 2³, 3³, 4³, sehingga berikutnya 5³ = 125."))
    primes = [p for p in range(2, 30) if all(p % d for d in range(2, p))][:7]
    s.append(series("easy", primes, ["15", "17", "19", "21", "16"],
                    "Deret bilangan prima: 2, 3, 5, 7, 11, 13, sehingga berikutnya 17."))
    t = [5]
    for d in [2, 4, 6, 8, 10]:
        t.append(t[-1] + d)
    s.append(series("medium", t, ["33", "34", "35", "36", "37"],
                    "Selisih antarsuku bertambah 2: +2, +4, +6, +8, +10. Jadi 25 + 10 = 35."))
    t = [3]
    for d in [1, 2, 4, 8, 16]:
        t.append(t[-1] + d)
    s.append(series("medium", t, ["26", "30", "32", "34", "36"],
                    "Selisih antarsuku dikali 2: +1, +2, +4, +8, +16. Jadi 18 + 16 = 34."))
    t = [2]
    for k in range(6):
        t.append(t[-1] * 2 if k % 2 == 0 else t[-1] + 3)
    s.append(series("medium", t, ["36", "37", "40", "68", "51"],
                    "Pola berselang: ×2, +3, ×2, +3, ... : 2, 4, 7, 14, 17, 34, sehingga berikutnya 34 + 3 = 37."))
    t = [1]
    for k in range(2, 7):
        t.append(t[-1] * k)
    s.append(series("medium", t, ["600", "720", "840", "240", "960"],
                    "Deret faktorial: 1!, 2!, 3!, 4!, 5!, sehingga berikutnya 6! = 720."))
    s.append(series("medium", [k * (k + 1) for k in range(1, 7)], ["40", "42", "44", "36", "48"],
                    "Pola n(n+1): 1×2, 2×3, 3×4, 4×5, 5×6, sehingga berikutnya 6×7 = 42."))
    s.append(series("medium", [2 ** k - 1 for k in range(1, 7)], ["62", "63", "64", "61", "65"],
                    "Pola 2ⁿ − 1: 1, 3, 7, 15, 31, sehingga berikutnya 2⁶ − 1 = 63. Bisa juga dilihat sebagai ×2 + 1."))
    s.append(item("Deret angka", "easy", "Suku berikutnya dari deret 1/2, 2/3, 3/4, 4/5, ... adalah ...",
                  ["5/6", "6/7", "5/7", "4/6", "6/5"], "5/6",
                  "Pembilang dan penyebut masing-masing bertambah 1, sehingga suku berikutnya 5/6.",
                  computed=f"{5}/{6}"))
    t = [96]
    for k in range(6):
        t.append(t[-1] // 2 if k % 2 == 0 else t[-1] + 4)
    s.append(series("hard", t, ["17", "19", "11", "30", "34"],
                    "Pola berselang: ÷2, +4, ÷2, +4, ... : 96, 48, 52, 26, 30, 15, sehingga berikutnya 15 + 4 = 19."))
    s.append(item("Deret angka", "hard", "Bilangan berikutnya dari deret 1, 10, 100, 2, 20, 200, 3, ... adalah ...",
                  ["4", "30", "300", "40", "13"], "30",
                  "Deret tersusun dalam kelompok tiga suku: n, 10n, 100n. Setelah 3, suku berikutnya adalah 10 × 3 = 30.",
                  computed=[x for n in range(1, 5) for x in (n, 10 * n, 100 * n)][7]))
    t = [1, 1, 2]
    while len(t) < 7:
        t.append(t[-1] + t[-2] + t[-3])
    s.append(series("hard", t, ["20", "21", "24", "26", "17"],
                    "Setiap suku adalah jumlah tiga suku sebelumnya: 2 + 4 + 7 = 13, sehingga berikutnya 4 + 7 + 13 = 24."))
    t = [10]
    for k in range(6):
        t.append(t[-1] + 3 if k % 2 == 0 else t[-1] - 4)
    s.append(series("medium", t, ["5", "6", "7", "14", "10"],
                    "Pola berselang: +3, −4, +3, −4, ... : 10, 13, 9, 12, 8, 11, sehingga berikutnya 11 − 4 = 7."))
    pos = [26]
    for d in [2, 3, 4, 5, 6]:
        pos.append(pos[-1] - d)
    letters = [chr(64 + p) for p in pos]
    s.append(series("hard", letters, ["E", "F", "G", "H", "D"],
                    "Posisi huruf: Z=26, X=24, U=21, Q=17, L=12 dengan selisih −2, −3, −4, −5. Berikutnya −6 = 6, yaitu huruf F.",
                    letters=True))
    combo = [f"{chr(64 + 2 * k - 1)}{2 * k}" for k in range(1, 6)]
    s.append(item("Deret angka", "easy", f"Suku berikutnya dari deret {', '.join(combo[:-1])}, ... adalah ...",
                  ["H10", "I9", "I10", "J10", "I12"], "I10",
                  "Huruf melompati satu huruf (A, C, E, G, I) dan angka bertambah 2 (2, 4, 6, 8, 10). Jadi suku berikutnya I10.",
                  computed=combo[-1]))
    odd = [3, 6, 12, 24]
    even = [5, 10, 15, 20]
    t = [v for pair in zip(odd, even) for v in pair]
    s.append(series("hard", t, ["20", "25", "30", "48", "29"],
                    "Dua pola berselang-seling: suku ganjil 3, 6, 12, 24 (×2) dan suku genap 5, 10, 15 (+5). Suku berikutnya adalah pola genap: 15 + 5 = 20."))
    s.append(series("hard", [p * p for p in primes[:6]], ["144", "156", "169", "196", "225"],
                    "Deret kuadrat bilangan prima: 2², 3², 5², 7², 11², sehingga berikutnya 13² = 169."))
    return s


DERET = _deret()


# ============================ PERBANDINGAN KUANTITATIF (16) ============================
PK_OPTS = ["P > Q", "P < Q", "P = Q", "P = 2Q", "Hubungan P dan Q tidak dapat ditentukan"]


def pk(difficulty, question, scenarios, explanation):
    """scenarios: daftar pasangan (P, Q) yang mungkin. Hubungan ditentukan dari seluruh skenario."""
    if all(p > q for p, q in scenarios):
        answer = "P > Q"
    elif all(p < q for p, q in scenarios):
        answer = "P < Q"
    elif all(p == q for p, q in scenarios):
        answer = "P = Q"
    else:
        answer = PK_OPTS[4]
    # pastikan opsi "P = 2Q" tidak ikut benar
    assert not all(p == 2 * q for p, q in scenarios), question
    return item("Perbandingan kuantitatif", difficulty, question + "\nHubungan yang tepat antara P dan Q adalah ...", PK_OPTS, answer, explanation,
                computed=answer)


PERBANDINGAN = [
    pk("easy", "P = 2⁵\nQ = 5²", [(2 ** 5, 5 ** 2)], "P = 32 dan Q = 25, sehingga P > Q."),
    pk("medium", "P = √50\nQ = 7", [(50 ** 0.5, 7)], "√49 = 7, sehingga √50 sedikit lebih besar dari 7 (≈ 7,07). Jadi P > Q."),
    pk("medium", "Diketahui x = 3y dan y > 0.\nP = x\nQ = 2y", [(3 * y, 2 * y) for y in (0.5, 1, 10)], "x = 3y dan y positif, sehingga 3y > 2y. Jadi P > Q."),
    pk("hard", "Diketahui x > 0.\nP = x²\nQ = x", [(x * x, x) for x in (0.5, 1, 2)],
       "Jika 0 < x < 1 maka x² < x; jika x = 1 maka sama; jika x > 1 maka x² > x. Hubungan tidak dapat ditentukan."),
    pk("medium", "P = 1/3 + 1/4\nQ = 0,6", [(Fraction(1, 3) + Fraction(1, 4), Fraction(6, 10))], "1/3 + 1/4 = 7/12 ≈ 0,583 < 0,6. Jadi P < Q."),
    pk("medium", "P = rata-rata dari 4, 8, 12\nQ = median dari 3, 9, 10, 11, 20",
       [(Fraction(4 + 8 + 12, 3), sorted([3, 9, 10, 11, 20])[2])], "Rata-rata P = 24/3 = 8. Median Q (data sudah terurut) = 10. Jadi P < Q."),
    pk("easy", "P = keliling persegi dengan sisi 9 cm\nQ = keliling persegi panjang berukuran 10 cm × 8 cm", [(4 * 9, 2 * (10 + 8))],
       "P = 4 × 9 = 36 cm dan Q = 2 × (10 + 8) = 36 cm. Jadi P = Q."),
    pk("medium", "P = (0,5)³\nQ = (0,5)²", [(Fraction(1, 2) ** 3, Fraction(1, 2) ** 2)],
       "P = 0,125 dan Q = 0,25. Bilangan antara 0 dan 1 makin kecil jika dipangkatkan lebih tinggi. Jadi P < Q."),
    pk("medium", "Diketahui 2x + 3 = 11 dan y² = 16 dengan y < 0.\nP = x\nQ = y", [((11 - 3) // 2, -4)], "x = 4, sedangkan y = −4 (karena y negatif). Jadi P > Q."),
    pk("hard", "P = harga awal barang A yang setelah didiskon 20% menjadi Rp80.000\nQ = harga awal barang B yang setelah naik 25% menjadi Rp125.000",
       [(Fraction(80_000) / Fraction(8, 10), Fraction(125_000) / Fraction(125, 100))],
       "P = 80.000 / 0,8 = 100.000 dan Q = 125.000 / 1,25 = 100.000. Jadi P = Q."),
    pk("medium", "P = jumlah sudut dalam segi lima\nQ = 500°", [((5 - 2) * 180, 500)], "Jumlah sudut dalam segi-n = (n − 2) × 180°. Untuk segi lima: 540°. Jadi P > Q."),
    pk("hard", "Diketahui a dan b bilangan positif dengan a < b.\nP = a/b\nQ = b/a", [(Fraction(a, b), Fraction(b, a)) for a, b in ((1, 2), (3, 4), (2, 9))],
       "Karena a < b, nilai a/b < 1 dan b/a > 1. Jadi P < Q."),
    pk("medium", "x adalah bilangan bulat yang lebih besar dari 3 dan lebih kecil dari 7.\nP = x\nQ = 5", [(x, 5) for x in range(4, 7)],
       "x dapat bernilai 4, 5, atau 6, sehingga P bisa lebih kecil, sama, atau lebih besar dari Q. Hubungan tidak dapat ditentukan."),
    pk("medium", "P = waktu tempuh 120 km dengan kecepatan 48 km/jam (dalam menit)\nQ = 150 menit", [(Fraction(120, 48) * 60, 150)],
       "P = 120/48 jam = 2,5 jam = 150 menit. Jadi P = Q."),
    pk("medium", "P = 3⁴ − 4³\nQ = 2⁴", [(3 ** 4 - 4 ** 3, 2 ** 4)], "P = 81 − 64 = 17 dan Q = 16. Jadi P > Q."),
    pk("easy", "P = volume kubus dengan rusuk 4 cm\nQ = volume balok berukuran 3 cm × 4 cm × 5 cm", [(4 ** 3, 3 * 4 * 5)],
       "P = 64 cm³ dan Q = 60 cm³. Jadi P > Q."),
]

TIU_EXTRA = ANALOGI + SILOGISME + ANALITIS + NUMERIK + DERET + PERBANDINGAN
