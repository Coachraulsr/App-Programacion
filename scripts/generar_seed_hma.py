"""Genera src/data/seed-hma.json a partir de las hojas de HMA exportadas a JSON.
Uso: python3 scripts/generar_seed_hma.py <dir con forca.json, model.json, setdes.json>"""
import json, re, sys, unicodedata
from pathlib import Path

src = Path(sys.argv[1])
forca = json.loads((src / "forca.json").read_text())
model = json.loads((src / "model.json").read_text())
setdes = json.loads((src / "setdes.json").read_text())
escalfament = json.loads((src / "escalfament.json").read_text())

# Patrones canónicos (nombre, grupo), con el vocabulario de HMA.
PATRONES = [
    ("Medball lineal", "Potencia"), ("Medball lateral", "Potencia"), ("Medball variant", "Potencia"),
    ("Salt vertical", "Potencia"), ("Salt lateral", "Potencia"), ("Salt variant", "Potencia"),
    ("Anti extensió bi", "Core"), ("Anti extensió uni", "Core"), ("Anti rotació", "Core"),
    ("Anti flexió lateral", "Core"),
    ("Press vertical bi", "Empuje"), ("Press vertical uni", "Empuje"),
    ("Press horitzontal bi", "Empuje"), ("Press horitzontal uni", "Empuje"),
    ("Genoll bi", "Rodilla"), ("Genoll uni", "Rodilla"), ("Genoll asimètric", "Rodilla"), ("Genoll lateral", "Rodilla"),
    ("Rem vertical bi", "Tracción"), ("Rem vertical uni", "Tracción"),
    ("Rem horitzontal bi", "Tracción"), ("Rem horitzontal uni", "Tracción"),
    ("Hinge bi", "Cadera"), ("Hinge uni", "Cadera"), ("Hinge asimètric", "Cadera"),
    ("Bridge bi", "Cadera"), ("Bridge uni", "Cadera"),
    ("Espatlla", "Correctivo"), ("Turmell", "Correctivo"), ("Maluc", "Correctivo"),
    ("Complementari", "Correctivo"), ("Osteogènic canells", "Correctivo"),
]

def norm(s):
    s = unicodedata.normalize("NFKD", s.lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

# Texto del plan -> patrón canónico
def patron_plan(t):
    n = norm(t)
    if not n or "variante" in n and "-" not in t and "medball" not in n and "salto" not in n:
        return None
    if " - " in t and "variante" not in n:  # combinaciones tipo "Medball Lat - Medball lin"
        return None
    if "variante" in n:
        return "Medball variant" if "medball" in n else "Salt variant"
    uni = bool(re.search(r"\buni", n)) or "unilat" in n
    bi = bool(re.search(r"\bbi", n))
    if n.startswith("medball"):
        return "Medball lateral" if "lat" in n else "Medball lineal"
    if n.startswith("salto") or n.startswith("salt "):
        return "Salt lateral" if "lat" in n else "Salt vertical"
    if "antiextensio" in n.replace(" ", "") or "anti extensio" in n:
        return "Anti extensió uni" if uni else "Anti extensió bi"
    if "rotacio" in n:
        return "Anti rotació"
    if "flexio lateral" in n:
        return "Anti flexió lateral"
    if n.startswith("press"):
        eje = "vertical" if "vertical" in n else "horitzontal"
        return f"Press {eje} {'uni' if uni else 'bi'}"
    if n.startswith("genoll"):
        if re.search(r"\blateral\b", n): return "Genoll lateral"
        return "Genoll uni" if uni else "Genoll bi"
    if n.startswith("rem"):
        eje = "vertical" if "vertical" in n else "horitzontal"
        return f"Rem {eje} {'uni' if uni else 'bi'}"
    if n.startswith("hinge"):
        return "Hinge uni" if uni else "Hinge bi"
    if n.startswith("bridge"):
        return "Bridge uni" if uni else "Bridge bi"
    for c in ("Espatlla", "Turmell", "Maluc"):
        if n == norm(c): return c
    raise ValueError(f"Patrón no reconocido: {t!r}")

# Biblioteca: columna -> patrón (con marcadores que cambian el patrón a mitad de columna)
COLS = {
    0: "Press vertical bi", 1: "Press vertical uni", 2: "Press horitzontal bi", 3: "Press horitzontal uni",
    4: "Rem vertical bi", 5: "Rem vertical uni", 6: "Rem horitzontal bi", 7: "Rem horitzontal uni",
    8: "Genoll bi", 9: "Genoll uni", 10: "Genoll asimètric",
    11: "Hinge bi", 12: "Hinge uni", 13: "Hinge asimètric",
    14: "Anti extensió bi", 16: "Anti rotació", 18: "Anti flexió lateral",
    20: "Complementari", 21: "Complementari", 22: "Osteogènic canells",
    24: "Medball lineal", 25: "Medball lateral", 26: "Medball variant",
    27: "Salt vertical", 28: "Salt lateral", 29: "Salt variant",
}
MARCADORES = {"LATERAL": {8: "Genoll lateral"}, "BRIDGE": {12: "Bridge uni"},
              "TURMELL": {20: "Turmell", 21: "Turmell"}, "MALUC": {20: "Maluc", 21: "Maluc"},
              "Espatlla": {20: "Espatlla", 21: "Espatlla"}, "HINGE": {}}
IGNORAR_INICIO = ("S'ha de", "els presses", "S&G x", "Objectiu del mes", "Heel Off x", "Osteogènic x")
LATERALIDAD = {"bi": "bilateral", "uni": "unilateral", "asimètric": "asimètric", "lateral": "lateral"}

def lateralidad(p):
    ult = p.split()[-1]
    return LATERALIDAD.get(ult)

ejercicios, vistos = [], {}
def add_ej(nombre, patron):
    nombre = " ".join(nombre.split())
    k = norm(nombre)
    if not k or k in vistos: return vistos.get(k)
    e = {"nombre": nombre, "patron": patron, "lateralidad": lateralidad(patron) if patron else None}
    ejercicios.append(e); vistos[k] = e
    return e

actual = dict(COLS)
for r, fila in enumerate(forca):
    if r == 0: continue
    for c, val in enumerate(fila):
        v = val.strip()
        if not v: continue
        if r == 1 and v.isupper(): continue  # subcabeceras BILATERAL, UNILATERAL...
        if v in MARCADORES:
            actual.update(MARCADORES[v]); continue
        if v.startswith(IGNORAR_INICIO): continue
        # Bridge bilateral en la columna de hinge bi a partir de "Leg curl"
        if c == 11 and r >= 13: actual[11] = "Bridge bi"
        p = actual.get(c)
        if p: add_ej(v, p)

# Plan SET-DES
ETIQUETAS = ["Medball", "Salt", "Core", "Empuje", "Rodilla", "Core", "Tracción", "Cadera", "Correctivo"]
DIAS = {"A": "Dilluns-Dimarts", "B": "Dimecres-Dijous", "C": "Divendres-Dissabte"}
modelos = []
for m in ("A", "B", "C"):
    huecos = []
    for i, et in enumerate(ETIQUETAS):
        celdas = []
        for mes in range(4):
            texto_p = model[m][i][mes].strip()
            p = patron_plan(texto_p)
            if p is None and i in (0, 1):
                p = "Medball variant" if i == 0 else "Salt variant"
            ej = setdes[m][i][mes].strip()
            if ej and norm(ej) not in vistos:
                add_ej(ej, p)
            celdas.append({"mes": mes + 1, "patron": p, "texto": None if p else texto_p,
                           "ejercicio": vistos[norm(ej)]["nombre"] if ej else None})
        huecos.append({"etiqueta": et, "celdas": celdas})
    modelos.append({"nombre": f"Modelo {m}", "dias": DIAS[m], "huecos": huecos})

nombres_mes = ["Setembre", "Octubre", "Novembre", "Desembre"]
seed = {
    "patrones": [{"nombre": n, "grupo": g} for n, g in PATRONES],
    "ejercicios": ejercicios,
    "plan": {
        "nombre": "SET-DES 2026", "tipo": "grupo", "fecha_inicio": "2026-09-01", "num_meses": 4,
        "meses": [{"mes": i + 1, "nombre": nombres_mes[i], "estructura": setdes["estructura"][i],
                   "tematica": setdes["tematica"][i], "conditioning": setdes["conditioning"][i],
                   "tuning": setdes["tuning"][i]} for i in range(4)],
        "checklist": [{"marca": "S&G", "minimo": 2}, {"marca": "Objectiu del mes", "minimo": 3},
                      {"marca": "Heel Off", "minimo": 2}, {"marca": "Osteogènic", "minimo": 2}],
        "modelos": modelos,
    },
}
# Calentamiento (pestaña Escalfament)
CAL_COLS = {0: "Mobilitat maluc", 1: "Mobilitat maluc", 2: "Mobilitat maluc", 3: "Mobilitat maluc", 4: "Mobilitat maluc",
            5: "Mobilitat espatlla", 6: "Mobilitat espatlla", 7: "Mobilitat turmell",
            8: "Activació maluc", 9: "Activació espatlla", 10: "Activació turmell",
            11: "Dinàmic", 12: "Dinàmic", 13: "Dinàmic", 14: "Coordinació", 15: "Coordinació",
            16: "Jocs", 17: "Medball (escalfament)", 18: "Wall drill", 19: "Ground up"}
cal_pat = list(dict.fromkeys(CAL_COLS.values()))
# Nombres cortos acordados con Raúl (15-12-2026) para el calentamiento dinámico; la dosis (x5c…) va en su columna.
RENOMBRAR_CAL = {
    "En parejas, cono y pelota, vamos diciendo premisas (sentadillas, me toco la cabeza, giro 360... y a la señal, coger pelota de tenis o cono)": "Premisses + reacció (parelles)",
    "Deixe'm caure pilotes i l'han d'agafar": "Atrapar pilota",
    "Fent Pogos diem numero i han de fer una cosa": "Pogos + número",
    "Reaccio pilota paret": "Reacció pilota paret",
    "prono-gateig enrere-squat-up": "Prono · gateig enrere · squat up",
    "planxa invertida-quad plank-squat-up": "Planxa invertida · quad plank · squat up",
    "90/90-rotacio-HK-step up medball": "90/90 · rotació · HK · step up",
    "Stg Hip Hinge x5c": "Stg Hip Hinge",
    "Squat Press Out x5": "Squat Press Out",
    "Iso SSQ OH Side to Side x5c": "Iso SSQ OH Side to Side",
    "Pogos Alterns x10c": "Pogos Alterns"
}
cal_ej, cal_vistos = [], set()
for r, fila in enumerate(escalfament):
    if r == 0: continue
    for c, val in enumerate(fila):
        v = " ".join(val.split())
        if not v or c not in CAL_COLS: continue
        if r == 1 and c < 16: continue
        if r == 2 and c < 7: continue
        k = norm(v)
        if k in cal_vistos or k in vistos: continue
        cal_vistos.add(k); cal_ej.append({"nombre": RENOMBRAR_CAL.get(v, v), "patron": CAL_COLS[c], "lateralidad": None})
seed["calentamiento"] = {"patrones": [{"nombre": p, "grupo": "Calentamiento"} for p in cal_pat], "ejercicios": cal_ej}
print(len(cal_pat), "patrones de calentamiento,", len(cal_ej), "ejercicios de calentamiento")

out = Path(__file__).resolve().parent.parent / "src/data/seed-hma.json"
print(len(seed["patrones"]), "patrones,", len(ejercicios), "ejercicios")
sin = [e["nombre"] for e in ejercicios if not e["patron"]]
print("sin patrón:", sin)

# Plantilla "Model 4 mesos": solo patrones por hueco y mes (sin ejercicios), con la estructura y temática habituales.
import copy
COND = json.loads((Path(__file__).resolve().parent / "condicionament_model4.json").read_text(encoding="utf-8"))
plantilla = copy.deepcopy(seed["plan"])
plantilla.update({"nombre": "Model 4 mesos (HMA)", "fecha_inicio": None})
for i, m in enumerate(plantilla["meses"]):
    # Conditioning y Tuning preestablecidos del «Model 4 mesos» (copiados de la hoja, ver condicionament_model4.json)
    m.update({"nombre": f"Mes {i + 1}", "conditioning": COND["conditioning"][i], "tuning": COND["tuning"][i]})
for mod in plantilla["modelos"]:
    for h in mod["huecos"]:
        for c in h["celdas"]:
            c["ejercicio"] = None
seed["plantilla"] = plantilla

# Acondicionament: patrones de Conditioning (Airbike, Run…) y Tuning (Bíceps, Tríceps…) con sus ejercicios.
for grupo, pats in COND["patrones"].items():
    for pat, nombres in pats.items():
        seed["patrones"].append({"nombre": pat, "grupo": grupo})
        for n in nombres:
            seed["ejercicios"].append({"nombre": n, "patron": pat, "lateralidad": None})

out.write_text(json.dumps(seed, ensure_ascii=False, indent=1))
