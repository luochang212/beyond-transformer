import json
from pathlib import Path

import torch
from torch import nn

ROOT = Path(__file__).resolve().parents[1]
WIDTH = 12
torch.set_num_threads(1)

class Denoiser(nn.Module):
    def __init__(self, size):
        super().__init__()
        self.token = nn.Embedding(size, WIDTH)
        self.position = nn.Embedding(6, WIDTH)
        self.qkv = nn.Linear(WIDTH, WIDTH * 3, bias=False)
        self.hidden = nn.Linear(WIDTH * 2, 24)
        self.output = nn.Linear(24, size - 1)

    def forward(self, ids):
        x = self.token(ids) + self.position(torch.arange(ids.size(1)))
        q, k, v = self.qkv(x).chunk(3, -1)
        attention = (q @ k.transpose(1, 2) / WIDTH ** 0.5).softmax(-1)
        h = torch.cat([x, attention @ v], dim=-1)
        return self.output(self.hidden(h).tanh()), attention

def train(sentences, block, contexts):
    torch.manual_seed(74)
    vocab = "□" + "".join(sorted(set("".join(sentences))))
    net = Denoiser(len(vocab))
    batches = []
    for length in ([3, 6] if block else [6]):
        rows = [s[:length] for s in sentences if len(s) >= length]
        clean = torch.tensor([[vocab.index(c) for c in s] for s in rows])
        width = 3 if block else length
        masks = torch.arange(1, 2**width)[:, None].bitwise_and(2**torch.arange(width)).bool()
        masks = nn.functional.pad(masks, (length-width, 0))
        clean = clean.repeat_interleave(len(masks), dim=0)
        mask = masks.repeat(len(rows), 1)
        batches.append((clean.masked_fill(mask, 0), clean[mask]-1, mask))
    optimizer = torch.optim.AdamW(net.parameters(), lr=0.02)
    for epoch in range(450):
        optimizer.zero_grad()
        loss = sum(nn.functional.cross_entropy(net(x)[0][mask], y) for x,y,mask in batches)
        loss.backward()
        optimizer.step()
    print("Final loss", loss.item())
    params = {name.removesuffix(".weight"): value.tolist() for name, value in net.state_dict().items()}
    fixtures = []
    for s in contexts:
        logits, weights = net(torch.tensor([[vocab.index(c) for c in s]]))
        fixtures.append(dict(context=s, probability=logits[0].softmax(-1).tolist(), attention=weights[0].tolist()))
    return dict(vocab=vocab, **params), fixtures

def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":"))+"\n")

fixed = ["模型学习语言"]*3 + ["模型阅读文本","机器学习语言","模型学习知识","语言学习模型","机器阅读文本"]
variable = ["模型会学习终"]*4 + ["机器会学习终","语言会变化终","模型能阅读终","好啊终","好啊终"]
a, fa = train(fixed, False, ["□□□□□□","□□学习□□","□□□□文本","机器□□□□"])
b, fb = train(variable, True, ["□□□","模型会□□□","好□□","语言会□□□"])
save(ROOT / "denoiser.json", [a,b])
save(ROOT / "training/denoiser-reference.json", [fa,fb])
