import json
import sys
from pathlib import Path

import torch

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from mamba import forward, replay, net, model

with torch.inference_mode():
    text = "The capital of France is"
    states, meta = forward(text)
    assert len(states) == 25
    for i in range(24):
        replay(text, i)
    data = []
    for state in states:
        bins = state[0].reshape(5, 16, -1)
        data.append(bins.square().mean(-1).sqrt().tolist())
    logits = model.lm_head(net.norm_f(states[-1])).softmax(-1)
    for i, token in enumerate(meta["tokens"]):
        assert abs(logits[0,i].max().item()-token["predictions"][0][1])<1e-5
    (root/"mamba-network.json").write_text(json.dumps(dict(layers=data,tokens=meta["tokens"]),ensure_ascii=False,separators=(',',':'))+'\n')
    print(meta["tokens"][-1])
