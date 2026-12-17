"""Genera src/data/ejemplos.json: planes de ejemplo (Summer Camp 2026, Christmas Camp 2025, Vida Activa)
a partir de los Excel/PDF de HMA. Los datos de Summer vienen de /tmp/ej/fase{1,2,3}.json (valores de las pestañas)."""
import json, re, sys

def partir(t):
    """'Goblet Squat x8' -> ('Goblet Squat', 'x8'). Sin dosis -> (t, '')."""
    t = t.strip()
    m = re.match(r"^(.*?)\s+x\s*(\S.*)$", t)
    if m and m.group(1).strip():
        return m.group(1).strip(), "x" + m.group(2).strip()
    return t, ""

def bloque(nombre, tipo, formato, items=(), texto=None):
    return {"nombre": nombre, "tipo": tipo, "formato": formato, "texto_libre": texto,
            "lineas": [dict(zip(("t", "d"), partir(x))) for x in items if x and x.strip()]}

# ───────── Summer Camp 2026 ─────────
FOAM = "Bessons, isquios, glutis, lumbar, esquena alta, dorsal, quads, VL, add"
def es_sep(fila):
    v = [x.strip() for x in fila]
    if not any(v): return True
    return bool(re.match(r"^\d+'", v[0])) and not any(v[1:2]) or (bool(re.match(r"^\d+'", v[0])) and all(re.match(r"^\d+'|^$", x) for x in v))

def trozos(filas, col):
    """Bloques de la columna col: [(seccion, [líneas])...] separando por filas vacías, de minutos o cabeceras."""
    inicio = next(i for i, f in enumerate(filas) if f and "Bessons" in f[0]) + 1
    seccion, res, actual = "pre", [], []
    def cerrar():
        nonlocal actual
        if actual: res.append((seccion, actual))
        actual = []
    for f in filas[inicio:]:
        c0 = (f[0] if f else "").strip().upper()
        if c0 in ("PLYO + SPEED", "STRENGTH", "CARDIO"):
            cerrar(); seccion = c0
            if c0 == "CARDIO": break
            continue
        if es_sep(f): cerrar(); continue
        v = f[col].strip() if col < len(f) else ""
        if v: actual.append(v)
    cerrar()
    return res

def cardio(filas):
    i = next(i for i, f in enumerate(filas) if f and f[0].strip().upper() == "CARDIO")
    cab = filas[i]
    out = []
    for f in filas[i + 1:]:
        if not f or not f[0].strip(): continue
        if len(f) > 1 and len(cab) > 1:
            partes = [f"{cab[k].strip().capitalize()}: {f[k].strip()}" for k in range(1, len(f)) if f[k].strip() and k < len(cab) and cab[k].strip()]
            out.append({"t": f[0].strip(), "d": " · ".join(partes)})
        else:
            t, d = partir(f[0]); out.append({"t": t, "d": d})
    return out

MODELOS_SUMMER = [("Lineal A", "Dilluns"), ("Lineal B", "Dimarts"), ("Lateral A", "Dimecres"), ("Lateral B", "Dijous")]
fases = [json.load(open(f"/tmp/ej/fase{n}.json")) for n in (1, 2, 3)]
min1 = {1: fases[0][31], 2: fases[0][35]}  # minutos de Strength en la fase 1 (por modelo)
summer_modelos = []
for i, (nom, dia) in enumerate(MODELOS_SUMMER):
    periodos = {}
    for n, filas in enumerate(fases, start=1):
        col = i if n == 1 else 2 * i
        tz = trozos(filas, col)
        pre = [x for s, x in tz if s == "pre"]
        ply = [x for s, x in tz if s == "PLYO + SPEED"]
        st = [x for s, x in tz if s == "STRENGTH"]
        # Plyo + Speed: el último trozo son los tests; si hay más trozos, son todos plyo.
        if len(ply) > 2: ply = [sum(ply[:-1], []), ply[-1]]
        if len(st) > 2: st = [st[0], sum(st[1:], [])]
        pre += [[]] * (3 - len(pre)); ply += [[]] * (2 - len(ply)); st += [[]] * (2 - len(st))
        s1 = (min1[1][i] if i < len(min1[1]) else "12'").strip()
        s2 = (min1[2][i] if i < len(min1[2]) else "15'").strip()
        periodos[str(n)] = [
            bloque("Foam roller", "foam", "5'", texto=FOAM),
            bloque("Mobilitat", "calentamiento-estatico", "5'", pre[0]),
            bloque("Activació", "calentamiento-estatico", "2'", pre[1]),
            bloque("Dynamic", "calentamiento-dinamico", "10' Dirigit", pre[2]),
            bloque("Plyo + Speed", "entreno", "10'", ply[0]),
            bloque("Tests", "entreno", "5'", ply[1]),
            bloque("Strength 1", "entreno", s1, st[0]),
            bloque("Strength 2", "entreno", s2, st[1]),
            {**bloque("Cardio", "conditioning", "10'"), "lineas": cardio(filas)},
        ]
    summer_modelos.append({"nombre": nom, "dias": dia, "periodos": periodos})

FMT_CAMP = lambda antes, partes, periodo: {
    "periodo": periodo, "columnas": ["Dosis"], "antes": antes, "partes": partes,
    "despues": [{"nombre": "Cardio", "minutos": 10, "tipo": "conditioning"}],
    "checklist": False, "acond": False, "inicios": [0], "referencia": None}

summer = {
    "nombre": "Summer Camp 2026 (ejemplo)", "tipo": "Camp", "num_meses": 3,
    "formato": FMT_CAMP([
        {"nombre": "Foam roller", "minutos": 5, "tipo": "foam"},
        {"nombre": "Mobilitat", "minutos": 5, "tipo": "calentamiento-estatico"},
        {"nombre": "Activació", "minutos": 2, "tipo": "calentamiento-estatico"},
        {"nombre": "Dynamic", "minutos": 10, "tipo": "calentamiento-dinamico"}],
        [{"nombre": "Plyo + Speed", "minutos": 10}, {"nombre": "Tests", "minutos": 5},
         {"nombre": "Strength 1", "minutos": 12}, {"nombre": "Strength 2", "minutos": 15}], "Fase"),
    "meses": [{"mes": n, "nombre": f"Fase {n}", "estructura": None, "tematica": None,
               "notas": None if n == 1 else "En el Excel, la Setmana 2 cambia el Warm Up (A↔B) y el orden de algún bloque de fuerza. Aquí está la Setmana 1 i 3."}
              for n in (1, 2, 3)],
    "modelos": summer_modelos,
}

# ───────── Christmas Camp 2025 (PDF) ─────────
FOAM_X = "Bessons, isquios, glutis, lumbar, esquena alta, dorsal, quads, VL, add"
CARDIO_X = [{"t": "Bike", "d": "30/30 x6 (nuevos 10/20 x8)"}, {"t": "Correr 6x20m", "d": "x8 · 30\""}, {"t": "Trineu", "d": "4 x 40 · rec 30\""}]
XM = [
    ("Día 1", "Vector Vertical",
     ["Supine Hamstring Stretch x5c", "Hip Flexion Stretch x5c", "Wide T Spine Rotation x5c", "Ankle Mob x8c"],
     ["Glute bridge Uni w flexion x8c", "Supine Hip Flexion w band x5c"],
     ["Wall Drill Hold x3 5\"", "Lunge Forward x 20m", "Pes mort 1 cama x20m", "Straight Leg Walk x20m", "Linear Skip x20m", "B run x 20 m", "Bilateral Linear Pogos x20m", "Wicket Runs x2"],
     ["Landings from box x 5", "Seated jump x8", "Chest pass x 10", "Sprint 10mts x 3"],
     ["Goblet Squat x8", "Press de banca DB x8", "Banded deadbug x 5c"],
     ["DL x8", "Chin ups x 6", "Uni Calf Raise Hold x30\"c"]),
    ("Día 2", "Vector Lateral",
     ["HK Hamstring Stretch x5c", "Hip Flexion Stretch w Rotation x5c", "90/90 dynamic x 5c", "Hip rock x5c"],
     ["Circuit Mini band (rotacions uni/bi, passes laterals, 1 leg hold)"],
     ["Squat Lateral x5c", "Shuffle x20m", "Carioca x20m", "Lateral Skip x20m", "Crossover Skip x20m", "Shuffle Stop x20m", "Crossover continuous x5c", "Shuffle Go x2c"],
     ["Lat drop to bound w/ cable x 5c", "Shuffle side toss x 5c", "Hurdle lat jump to stick x 5c", "5-10 x3"],
     ["Lat squat x 6c", "HK lat landmine press x 6c", "Suitcase carry x 20 mts/c"],
     ["Landmine SLDL x 8c", "Hk cable row x 8c", "Koichi/Copenhagen plank x 5resp/c"]),
    ("Día 3", "Vector Horizontal",
     ["Spiderman x5c", "Leg Lowering Assistit x5c", "Add Rock x8c", "Downward Dog x6"],
     ["Glute bridge x 10", "Supine Hip Flexion w band x5c"],
     ["Wall drill load & lift x 5c", "Duck Walk x20m", "Pes mort 1 cama x20m", "B-skip x 20 mts", "Shuffle x20m", "Crossover Skip x20m", "B run x 20 m", "Back pedal x 20 mts", "Wicket Runs + stop x2"],
     ["Triple broad jump x 4", "3 P Sprint Start Chest Pass x5c", "4 - 3 (back pedal) - 7 sprint x 3", "CMJ Test x3"],
     ["Forward lunge x 8c", "Push up x 10", "Quadruped kb push/pull x5c"],
     ["Unilat hip lift x 6c", "Ring Rows x12", "Leg Curl x10"]),
]
christmas = {
    "nombre": "Christmas Camp 2025 (ejemplo)", "tipo": "Camp", "num_meses": 1,
    "formato": FMT_CAMP([
        {"nombre": "Foam roller", "minutos": 5, "tipo": "foam"},
        {"nombre": "Mobilitat", "minutos": 5, "tipo": "calentamiento-estatico"},
        {"nombre": "Activació", "minutos": 3, "tipo": "calentamiento-estatico"},
        {"nombre": "Dynamic", "minutos": 8, "tipo": "calentamiento-dinamico"}],
        [{"nombre": "Potència", "minutos": 10}, {"nombre": "Bloc 1", "minutos": 12}, {"nombre": "Bloc 2", "minutos": 12}], "Semana"),
    "meses": [{"mes": 1, "nombre": "Christmas 2025", "estructura": "4-3-3", "tematica": None,
               "notas": "Cardio para nuevos: bike 10/20 x8. Minutos de cada bloque orientativos: ajústalos en la sesión."}],
    "modelos": [{"nombre": n, "dias": d, "periodos": {"1": [
        bloque("Foam roller", "foam", "5'", texto=FOAM_X),
        bloque("Mobilitat", "calentamiento-estatico", "5'", mob),
        bloque("Activació", "calentamiento-estatico", "3'", act),
        bloque("Dynamic", "calentamiento-dinamico", "8'", dyn),
        bloque("Potència", "entreno", "10'", pot),
        bloque("Bloc 1", "entreno", "12'", b1),
        bloque("Bloc 2", "entreno", "12'", b2),
        {**bloque("Cardio", "conditioning", "10'"), "lineas": CARDIO_X},
    ]}} for n, d, mob, act, dyn, pot, b1, b2 in XM],
}

# ───────── Vida Activa (Desembre 26) ─────────
def va(nombre, sem):  # sem = [S1, S2, S3, S4]
    return {"t": nombre, "sem": sem}
def bva(nombre, formato, items):
    return {"nombre": nombre, "tipo": "entreno", "formato": formato, "texto_libre": None,
            "lineas": [{"t": n, "sem": s, "prog": p} for n, p, s in items]}
ACOND_VA = [{"t": "Farmer Carry", "d": "3 x 8 (8-12 kg)"}, {"t": "Sled Push: empènyer - estirar", "d": "x4 (10-30 kg)"}]
vida = {
    "nombre": "Vida Activa Desembre 26 (ejemplo)", "tipo": "Vida Activa", "num_meses": 1,
    "formato": {"periodo": "Mes", "columnas": ["S1", "S2", "S3", "S4"],
                "antes": [{"nombre": "Foam roller", "minutos": 5, "tipo": "foam"}, {"nombre": "Warm Up", "minutos": 10, "tipo": "calentamiento"}],
                "partes": [{"nombre": "Potència", "minutos": 8}, {"nombre": "Bloc 1", "minutos": 8}, {"nombre": "Bloc 2", "minutos": 8}],
                "despues": [{"nombre": "Acondicionament", "minutos": 5, "tipo": "conditioning"}],
                "checklist": False, "acond": False, "inicios": [0, 15, 45], "referencia": None},
    "meses": [{"mes": 1, "nombre": "Desembre 26", "estructura": "3-3-3", "tematica": None, "notas": None}],
    "modelos": [
        {"nombre": "Model A", "dias": "Dilluns-Dimarts", "periodos": {"1": [
            bloque("Foam roller", "foam", "5'", texto=""),
            bloque("Warm Up", "calentamiento", "10'", ["Stand Hip Stretch x5c", "Stand Ham Stretch x5c", "Stand Open Book x5c", "Prone Swimmer Wall x6", "Scapular Push Wall x8", "DL amb Foam x8", "March x20m"]),
            bva("Potència", "8'", [("Slam Throw", None, ["5c", "", "", ""]), ("Diagonal Jumps", None, ["5c", "", "", ""]), ("Plank 15cm Box", None, ["5 resp", "", "", ""])]),
            bva("Bloc 1", "8'", [("Press Out March", "Press Out Hold", ["5c", "", "6c", ""]), ("DB Row", None, ["8c", "", "6c", ""]), ("SQ Lateral Hold", "Supported Ring", ["15''", "", "20''", ""])]),
            bva("Bloc 2", "8'", [("TK to Stand", None, ["5c", "", "6c", ""]), ("Pes Mort amb goma ISO 3''", None, ["8", "", "6", ""]), ("Alternate DB Bench Press", None, ["8c", "", "10c", ""])]),
            {**bloque("Acondicionament", "conditioning", "5'"), "lineas": ACOND_VA},
        ]}},
        {"nombre": "Model B", "dias": "Dimecres-Dijous", "periodos": {"1": [
            bloque("Foam roller", "foam", "5'", texto=""),
            bloque("Warm Up", "calentamiento", "10'", ["Stand Hip Stretch x5c", "Stand Ham Stretch x5c", "Stand Open Book x5c", "Prone Swimmer Wall x6", "Joc: 1 - SQ · 2 - DL · 3 - Peu D · 4 - Peu E"]),
            bva("Potència", "8'", [("1 leg Chest Pass", None, ["5c", "", "", ""]), ("Front-Backward Band", None, ["5c", "", "", ""]), ("KB Swing amb goma", None, ["10", "", "", ""])]),
            bva("Bloc 1", "8'", [("Cable Row Backwards", None, ["6c", "", "8c", ""]), ("Step Down", None, ["6c", "", "5c", ""]), ("Stand Band Hip Flex Dynamic", None, ["8c", "", "10c", ""])]),
            bva("Bloc 2", "8'", [("Flexions", None, ["8", "", "6", ""]), ("Calf Raise Uni", None, ["8c", "", "10c", ""]), ("Stand Chop n Lift", None, ["6c", "", "8c", ""])]),
            {**bloque("Acondicionament", "conditioning", "5'"), "lineas": ACOND_VA},
        ]}},
    ],
}

json.dump([vida, christmas, summer], open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
for p in (vida, christmas, summer):
    for m in p["modelos"]:
        for k, bs in m["periodos"].items():
            print(p["nombre"][:14], m["nombre"], k, [(b["nombre"], len(b["lineas"])) for b in bs])
