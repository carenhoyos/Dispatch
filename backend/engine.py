import json, math, os
from typing import Dict, List, Any, Optional

OBJ = {'01': 15, '02': 20, '07': 45, '03': 90, '06': 180}
NM = {'01': 'Emergencia', '02': 'Urgencia', '07': 'Priorizado', '03': 'Consulta', '06': 'Consulta banal'}
CP = {
    '01': {'TAM': 'P', 'TAB': 'M', 'VMD': 'S'},
    '02': {'TAM': 'M', 'TAB': 'P', 'VMD': 'S'},
    '07': {'TAM': 'N', 'TAB': 'M', 'VMD': 'P'},
    '03': {'TAM': 'X', 'TAB': 'N', 'VMD': 'P'},
    '06': {'TAM': 'X', 'TAB': 'X', 'VMD': 'P'}
}
CT = {'P': 'preferida', 'M': 'permitida', 'N': 'no recomendada', 'S': 'solo estabilización', 'X': 'no permitida'}
CV = {'P': 0.0, 'M': 0.35, 'N': 0.8, 'S': 0.5}

MATRIX_WEIGHTS = {
    '01': {'t': 0.70, 'u': 0.15, 'v': 0.08, 'l': 0.04, 'k': 0.03},
    '02': {'t': 0.35, 'u': 0.25, 'v': 0.15, 'l': 0.15, 'k': 0.10},
    '07': {'t': 0.25, 'u': 0.20, 'v': 0.25, 'l': 0.15, 'k': 0.15},
    '03': {'t': 0.15, 'u': 0.15, 'v': 0.25, 'l': 0.20, 'k': 0.25},
    '06': {'t': 0.10, 'u': 0.10, 'v': 0.25, 'l': 0.20, 'k': 0.35}
}

class DispatchEngine:
    def __init__(self, data_path: str = "backend/data/seed_data.json"):
        with open(data_path, "r", encoding="utf-8") as f:
            self.data = json.load(f)
        self.zonas = self.data["zonas"]
        self.mat = self.data["mat"]
        self.fac = self.data["fac"]

    def is_free(self, movil: Dict[str, Any]) -> bool:
        return movil.get("estado") in ["DISPONIBLE", "RETORNANDO"]

    def get_traffic_factor(self, td: str, hr: int, manual_factor: float = 1.0) -> float:
        hour_factors = self.fac.get(td, [])
        base = hour_factors[hr] if hr < len(hour_factors) else 1.0
        return base * manual_factor

    def calc_eta(self, zone_a: str, zone_b: str, traffic_factor: float) -> Dict[str, Any]:
        pair = self.mat.get(zone_a, {}).get(zone_b)
        if pair:
            return {"t": pair[0] * traffic_factor, "km": pair[2], "est": False}
        za = self.zonas.get(zone_a, {"lat": 6.25, "lon": -75.57})
        zb = self.zonas.get(zone_b, {"lat": 6.25, "lon": -75.57})
        km = math.hypot((za["lat"] - zb["lat"]) * 111, (za["lon"] - zb["lon"]) * 110) * 1.3
        return {"t": (km / 25.0) * 60.0 * traffic_factor, "km": round(km, 2), "est": True}

    def count_uncovered(self, ambulances: List[Dict[str, Any]], traffic_factor: float) -> int:
        unc = 0
        for k, z in self.zonas.items():
            if z.get("d") == "ALTA":
                # Check if any ambulance reaches within 20 mins
                reached = any(self.calc_eta(m.get("z"), k, traffic_factor)["t"] <= 20.0 for m in ambulances)
                if not reached:
                    unc += 1
        return unc

    def calculate_routes(self, origin_z: str, dest_z: str, traffic_factor: float) -> List[Dict[str, Any]]:
        base = self.calc_eta(origin_z, dest_z, traffic_factor)
        r1_t = round(base["t"], 1)
        r1_km = round(base["km"], 1)
        r2_km = round(base["km"] * 1.22, 1)
        r2_t = round(base["t"] * 1.15, 1)
        r3_km = round(base["km"] * 1.08, 1)
        r3_t = round(base["t"] * 1.30, 1)

        return [
            {"id": "fastest", "name": "Ruta A (Vía Directa / Waze Óptima)", "t": r1_t, "km": r1_km, "desc": "Menor tiempo de llegada calculado con tráfico actual.", "tag": "Recomendada"},
            {"id": "highway", "name": "Ruta B (Autopista / Vía Rápida)", "t": r2_t, "km": r2_km, "desc": "Mayor distancia, flujo continuo con menor congestión.", "tag": "Alternativa"},
            {"id": "arterial", "name": "Ruta C (Corredor Urbano)", "t": r3_t, "km": r3_km, "desc": "Vía secundaria por cuadrantes internos.", "tag": "Alternativa"}
        ]

    def evaluate_fleet(self, solicitud: Dict[str, Any], fleet: Dict[str, Dict[str, Any]], manual_traf: float = 1.0) -> Dict[str, Any]:
        cls = solicitud.get("cls", "01")
        dest_z = solicitud.get("z")
        hr = solicitud.get("hr", 10)
        td = solicitud.get("td", "LUNES_A_VIERNES")
        f = self.get_traffic_factor(td, hr, manual_traf)
        ob = OBJ.get(cls, 15)
        is_high = cls in ["01", "02"]

        all_mobiles = list(fleet.values())
        avail_amb = [m for m in all_mobiles if m.get("t") != "VMD" and self.is_free(m)]
        base_unc = self.count_uncovered(avail_amb, f)

        rank, excl, reas, vm = [], [], [], []

        for m in all_mobiles:
            t = m.get("t")
            cp = CP.get(cls, {}).get(t, "X")
            w = ""
            if m.get("estado") == "FUERA_SERVICIO":
                w = "Fuera de servicio / Novedad (R05)"
            elif m.get("anomalia"):
                w = f"Reportó anomalía: {m.get('anomalia')}"
            elif cp == "X":
                w = f"Tipo {t} no compatible clínicamente para {cls}"
            elif m.get("estado") == "EN_RUTA":
                if is_high and m.get("cls") and m.get("cls") not in ["01", "02"]:
                    e = self.calc_eta(m.get("z"), dest_z, f)
                    reas.append({"m": m, "eta": e["t"], "km": e["km"]})
                else:
                    w = "En ruta (solo desvío a 01/02, R06)"
            elif not self.is_free(m):
                w = f"Ocupada: {m.get('estado')}, libre en ~{m.get('lib', 0)} min"

            if w:
                excl.append({"m": m, "w": w})
                continue

            e = self.calc_eta(m.get("z"), dest_z, f)
            cost = e["km"] * m.get("ck", 0.0) + (e["t"] / 60.0) * m.get("ch", 0.0)
            meets = e["t"] <= ob

            dv = 0
            if t != "VMD":
                remaining_amb = [x for x in avail_amb if x.get("id") != m.get("id")]
                dv = max(0, self.count_uncovered(remaining_amb, f) - base_unc)

            item = {
                "m": m, "eta": e["t"], "km": e["km"], "est": e["est"],
                "cp": cp, "cost": cost, "meets": meets, "dv": dv
            }
            if is_high and t == "VMD":
                vm.append(item)
            else:
                rank.append(item)

        all_valid = rank + vm
        max_cost = max([c["cost"] for c in all_valid], default=1.0)
        W = MATRIX_WEIGHTS.get(cls, MATRIX_WEIGHTS['02'])
        any_meet = any(c["meets"] for c in rank)

        for c in all_valid:
            c["tm"] = {
                "t": min(c["eta"] / ob, 2.0) / 2.0,
                "u": 0.0 if c["meets"] else 1.0,
                "c": CV.get(c["cp"], 0.0),
                "k": c["cost"] / max_cost,
                "l": min(c["m"].get("n", 0) * 0.34 + (0.2 if c["m"].get("lib", 0) > 0 else 0.0), 1.0),
                "v": min(c["dv"] / 3.0, 1.0)
            }
            c["sc"] = (W["t"] * c["tm"]["t"]) + (W["u"] * c["tm"]["u"]) + (W["v"] * c["tm"]["v"]) + (W["l"] * c["tm"]["l"]) + (W["k"] * c["tm"]["k"])
            if is_high and any_meet and not c["meets"]:
                c["sc"] += 1.0

        if cls == "01":
            # LEXICOGRAPHIC DECISION FOR 01:
            rank.sort(key=lambda c: (round(c["eta"], 1), c["dv"], c["sc"]))
        else:
            rank.sort(key=lambda c: c["sc"])

        vm.sort(key=lambda c: c["eta"])
        reas.sort(key=lambda c: c["eta"])

        stab = None
        if is_high and vm:
            ba = rank[0] if rank else None
            if not ba or (not ba["meets"] and vm[0]["eta"] + 12.0 <= ba["eta"]):
                stab = {"v": vm[0], "a": ba}

        return {
            "solicitud_id": solicitud.get("id"),
            "cls": cls,
            "ob": ob,
            "traffic_factor": f,
            "rank": rank,
            "excl": excl,
            "reas": reas,
            "stab": stab,
            "is_lexicographic": (cls == "01"),
            "weights": W
        }
