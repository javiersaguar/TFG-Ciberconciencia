"""P10-E. Inferencia de un informe con el conjunto de F4.3 en el entorno local de ML."""
import hashlib
import json
from pathlib import Path
import statistics
import sys
from time import perf_counter_ns as now

import torch
import transformers
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from cti.extract import diccionario as dic
from cti.extract.informes import APT29, CARPETA, frases
from cti.extract.perfil_stix import DATOS, MODELO
from cti.extract.perfil_apt29 import MODELOS

REPORT = APT29[0]


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def analyze(models, pattern, terms, labels, threshold):
    texts = [f["texto"] for f in frases(REPORT) if f["tipo"] == "analisis"]
    scores = []
    with torch.no_grad():
        for tokenizer, model in models:
            outputs = []
            for i in range(0, len(texts), 64):
                batch = tokenizer(texts[i:i+64], truncation=True, max_length=128, padding=True,
                                  return_tensors="pt").to("cuda")
                with torch.autocast("cuda", dtype=torch.bfloat16):
                    outputs.extend(torch.sigmoid(model(**batch).logits.float()).cpu().tolist())
            scores.append(outputs)
    profile = set()
    for i, text in enumerate(texts):
        profile |= dic.predecir(text, pattern, terms) & set(labels)
        profile.update(t for j, t in enumerate(labels) if statistics.mean(s[i][j] for s in scores) >= threshold)
    torch.cuda.synchronize()
    return len(texts), sorted(profile)


def main(path):
    if not torch.cuda.is_available():
        raise RuntimeError("Se necesita CUDA para reproducir F4.3")
    directories = sorted(MODELOS.glob(f"{MODELO}-s*/mejor"))
    if len(directories) != 3:
        raise ValueError("Faltan modelos de F4.3")
    labels = json.loads((DATOS/"etiquetas.json").read_text())["espacio"]
    history = [json.loads((p.parent/"resultados.json").read_text()) for p in directories]
    threshold = statistics.median(h["seleccion"]["umbral"] for h in history)
    epochs = [h["historia"][-1]["segundos"] for h in history]
    terms = dic.diccionario()
    dev = [json.loads(line) for line in (DATOS/"dev.jsonl").read_text().splitlines()]
    remove = dic.podar(terms, dic.compilar(terms), dev, set(labels))
    terms = {t: v for t, v in terms.items() if t not in remove}
    pattern = dic.compilar(terms)
    nn = []
    start = now()
    for directory in directories:
        tokenizer = AutoTokenizer.from_pretrained(directory, local_files_only=True, trust_remote_code=False)
        model = AutoModelForSequenceClassification.from_pretrained(
            directory, local_files_only=True, use_safetensors=True, trust_remote_code=False).to("cuda").eval()
        if [model.config.id2label[i] for i in range(len(labels))] != labels:
            raise ValueError("Etiquetas de salida distintas")
        nn.append((tokenizer, model))
    torch.cuda.synchronize()
    load_ns = now()-start
    timings = []
    for i in range(4):
        torch.cuda.reset_peak_memory_stats()
        start = now()
        result = analyze(nn, pattern, terms, labels, threshold)
        elapsed = now()-start
        if not i:
            reference = result
            warmup_ns = elapsed
        elif reference != result or not result[1]:
            raise ValueError("Perfil vacío o inestable")
        else:
            timings.append(dict(ns=elapsed, bytes=torch.cuda.max_memory_allocated()))
    files = [CARPETA/f"{REPORT}.html", DATOS/"etiquetas.json", DATOS/"dev.jsonl"]
    for p in directories:
        files += [p.parent/"resultados.json", *sorted(p.glob("*"))]
    output = dict(name=MODELO, report=REPORT, sentences=result[0], techniques=len(result[1]),
                  profile_sha256=hashlib.sha256(json.dumps(result[1]).encode()).hexdigest(),
                  history_s=epochs, gpu=torch.cuda.get_device_name(), load_ns=load_ns, warmup_ns=warmup_ns,
                  records=timings, cuda=torch.version.cuda, torch=torch.__version__, transformers=transformers.__version__,
                  files={str(f): sha(f) for f in files if f.is_file()})
    with path.open("x") as out:
        json.dump(output, out, sort_keys=True, indent=2)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
